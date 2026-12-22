"""YouTube helpers: video-id parsing, metadata and timestamped transcripts."""

from __future__ import annotations

import os
import re
import time
from collections import OrderedDict
from dataclasses import asdict, dataclass, field
from threading import Lock

import httpx
import requests
from youtube_transcript_api import (
    AgeRestricted,
    CouldNotRetrieveTranscript,
    InvalidVideoId,
    IpBlocked,
    NoTranscriptFound,
    RequestBlocked,
    TranscriptsDisabled,
    VideoUnavailable,
    VideoUnplayable,
    YouTubeTranscriptApi,
)
from youtube_transcript_api.proxies import GenericProxyConfig, WebshareProxyConfig

_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
_URL_PATTERNS = [
    re.compile(r"(?:v=|vi=)([A-Za-z0-9_-]{11})"),
    re.compile(r"youtu\.be/([A-Za-z0-9_-]{11})"),
    re.compile(r"youtube(?:-nocookie)?\.com/(?:embed|shorts|live|v|e)/([A-Za-z0-9_-]{11})"),
]


class VideoError(Exception):
    """An error with a message that is safe to show to the user.

    `ai_fallback` is True when the transcript couldn't be read but Gemini could still
    watch the video itself (captions disabled, IP blocked by YouTube, and so on).
    """

    def __init__(self, message: str, status: int = 400, ai_fallback: bool = False):
        super().__init__(message)
        self.message = message
        self.status = status
        self.ai_fallback = ai_fallback


def extract_video_id(url_or_id: str) -> str | None:
    s = (url_or_id or "").strip()
    if _ID_RE.match(s):
        return s
    for pat in _URL_PATTERNS:
        m = pat.search(s)
        if m:
            return m.group(1)
    return None


@dataclass
class Segment:
    start: float
    duration: float
    text: str


@dataclass
class Video:
    video_id: str
    title: str
    author: str
    thumbnail: str
    language: str = ""
    language_code: str = ""
    is_generated: bool = False
    duration: float = 0.0
    segments: list[Segment] = field(default_factory=list)
    # "youtube" = real captions; "none" = no captions, the client should ask Gemini to transcribe.
    transcript_source: str = "youtube"
    transcript_note: str = ""

    def to_dict(self) -> dict:
        return asdict(self)


def fmt_ts(seconds: float) -> str:
    s = int(seconds)
    h, rem = divmod(s, 3600)
    m, sec = divmod(rem, 60)
    return f"{h}:{m:02d}:{sec:02d}" if h else f"{m}:{sec:02d}"


def transcript_for_llm(segments: list[Segment], block_seconds: int = 30, max_chars: int = 700_000) -> str:
    """Group segments into ~30s blocks prefixed with [m:ss] so the model can cite times."""
    lines: list[str] = []
    buf: list[str] = []
    block_start = 0.0
    for seg in segments:
        if buf and seg.start - block_start >= block_seconds:
            lines.append(f"[{fmt_ts(block_start)}] {' '.join(buf)}")
            buf = []
        if not buf:
            block_start = seg.start
        buf.append(seg.text)
    if buf:
        lines.append(f"[{fmt_ts(block_start)}] {' '.join(buf)}")
    text = "\n".join(lines)
    if len(text) > max_chars:
        text = text[:max_chars] + "\n[... transcript truncated ...]"
    return text


# --------------------------------------------------------------------------- #
# Small in-memory LRU cache (helps locally; serverless instances may not share it)
# --------------------------------------------------------------------------- #

_cache: "OrderedDict[str, Video]" = OrderedDict()
_cache_lock = Lock()
_CACHE_SIZE = 64


def _cache_get(video_id: str) -> Video | None:
    with _cache_lock:
        v = _cache.get(video_id)
        if v:
            _cache.move_to_end(video_id)
        return v


def _cache_put(video: Video) -> None:
    with _cache_lock:
        _cache[video.video_id] = video
        _cache.move_to_end(video.video_id)
        while len(_cache) > _CACHE_SIZE:
            _cache.popitem(last=False)


# --------------------------------------------------------------------------- #
# Transcript fetching
# --------------------------------------------------------------------------- #

def _proxy_config():
    """Optional proxy, because YouTube blocks most cloud/datacenter IPs."""
    user, pwd = os.getenv("WEBSHARE_PROXY_USERNAME"), os.getenv("WEBSHARE_PROXY_PASSWORD")
    if user and pwd:
        return WebshareProxyConfig(proxy_username=user, proxy_password=pwd)
    url = os.getenv("YT_PROXY_URL")
    if url:
        return GenericProxyConfig(http_url=url, https_url=url)
    return None


def _clean(text: str) -> str:
    return re.sub(r"\s+", " ", text.replace("\n", " ")).strip()


def _pick_transcript(transcript_list):
    transcripts = list(transcript_list)
    if not transcripts:
        raise VideoError("This video has no captions.", 422, ai_fallback=True)

    def rank(t) -> tuple[int, int]:
        is_en = t.language_code.lower().startswith("en")
        return (0 if is_en else 1, 1 if t.is_generated else 0)

    return sorted(transcripts, key=rank)[0]


def _with_retry(fn, attempts: int = 3):
    for i in range(attempts):
        try:
            return fn()
        except requests.RequestException:
            if i == attempts - 1:
                raise
            time.sleep(0.6 * (i + 1))


def _fetch_transcript(video_id: str):
    if os.getenv("FORCE_AI_TRANSCRIPT"):  # testing aid: behave as if YouTube blocked us
        raise VideoError("Captions skipped (FORCE_AI_TRANSCRIPT is set).", 503, ai_fallback=True)
    api = YouTubeTranscriptApi(proxy_config=_proxy_config())
    try:
        transcript = _pick_transcript(_with_retry(lambda: api.list(video_id)))
        fetched = _with_retry(transcript.fetch)
    except VideoError:
        raise
    except (TranscriptsDisabled, NoTranscriptFound):
        raise VideoError("This video has no captions.", 422, ai_fallback=True)
    except (VideoUnavailable, InvalidVideoId):
        raise VideoError("That video is unavailable. Check the link and try again.", 404)
    except AgeRestricted:
        raise VideoError("This video is age-restricted, so it can't be summarized.", 422)
    except VideoUnplayable:
        raise VideoError("This video can't be played (it may be private or region-locked).", 422)
    except (RequestBlocked, IpBlocked):
        raise VideoError("YouTube blocked the transcript request from this server.", 503, ai_fallback=True)
    except CouldNotRetrieveTranscript as e:
        raise VideoError(f"Couldn't retrieve the transcript: {str(e).splitlines()[0]}", 502, ai_fallback=True)
    except requests.RequestException:
        raise VideoError("Couldn't reach YouTube for the transcript.", 503, ai_fallback=True)

    segments = []
    for snip in fetched:
        text = _clean(getattr(snip, "text", "") or "")
        if text and text not in ("[Music]", "[Applause]"):
            segments.append(Segment(float(snip.start), float(snip.duration), text))
    if not segments:
        raise VideoError("The captions for this video are empty.", 422, ai_fallback=True)
    return transcript, segments


def _fetch_meta(video_id: str) -> tuple[int, dict]:
    """oEmbed metadata. Returns (status, data); status 0 means a network error."""
    try:
        r = httpx.get(
            "https://www.youtube.com/oembed",
            params={"url": f"https://www.youtube.com/watch?v={video_id}", "format": "json"},
            timeout=8,
        )
        return r.status_code, (r.json() if r.status_code == 200 else {})
    except (httpx.HTTPError, ValueError):
        return 0, {}


def get_video(video_id: str) -> Video:
    """Metadata + transcript. If the transcript can't be read but Gemini could watch the
    video, returns a Video with no segments and transcript_source="none"."""
    cached = _cache_get(video_id)
    if cached:
        return cached

    try:
        transcript, segments = _fetch_transcript(video_id)
    except VideoError as e:
        if not e.ai_fallback:
            raise
        status, meta = _fetch_meta(video_id)
        if status in (400, 404):
            raise VideoError("That video is unavailable or private. Check the link and try again.", 404)
        return Video(
            video_id=video_id,
            title=meta.get("title") or "YouTube video",
            author=meta.get("author_name") or "",
            thumbnail=f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg",
            language="AI transcript",
            is_generated=True,
            transcript_source="none",
            transcript_note=e.message,
        )

    _, meta = _fetch_meta(video_id)
    last = segments[-1]
    video = Video(
        video_id=video_id,
        title=meta.get("title") or "Untitled video",
        author=meta.get("author_name") or "",
        thumbnail=f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg",
        language=transcript.language,
        language_code=transcript.language_code,
        is_generated=bool(transcript.is_generated),
        duration=last.start + last.duration,
        segments=segments,
    )
    _cache_put(video)
    return video
