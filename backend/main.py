"""VidSum API: YouTube transcripts + streaming Gemini summaries and chat.

Runs locally with `python main.py` (also serves the built React app) and on Vercel as a
serverless function (see /api/index.py and /vercel.json). It's stateless: the browser sends
the transcript with every summary or chat request, so any instance can answer.
"""

from __future__ import annotations

import hmac
import json
import logging
import os
import time
from functools import lru_cache
from pathlib import Path
from typing import AsyncIterator, Literal

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from google import genai
from google.genai import types
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

import prompts
from youtube import Segment, VideoError, extract_video_id, get_video, transcript_for_llm

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")
load_dotenv()

log = logging.getLogger("vidsum")
logging.basicConfig(level=logging.INFO)

ERROR_MARKER = "\n\n[[VIDSUM_ERROR]]"
# Tells the client to discard what it has so far: a model failed mid-answer and another takes over.
RESET_MARKER = "[[VIDSUM_RESET]]"

# "-latest" aliases always point at Google's current generation, so they don't go stale.
MODELS = [
    {"id": "gemini-flash-latest", "label": "Gemini Flash", "hint": "Smart and fast. Recommended"},
    {"id": "gemini-flash-lite-latest", "label": "Gemini Flash-Lite", "hint": "Fastest responses"},
    {"id": "gemini-pro-latest", "label": "Gemini Pro", "hint": "Most thorough. May need a paid key"},
]
MODEL_IDS = {m["id"] for m in MODELS}
DEFAULT_MODEL = MODELS[0]["id"]
# Tried in order when the chosen model is overloaded, rate-limited or unavailable.
FALLBACKS = ["gemini-flash-latest", "gemini-flash-lite-latest", "gemini-2.5-flash"]
# Watching a whole video is token-heavy: start with the lighter model.
TRANSCRIBE_MODELS = ["gemini-flash-lite-latest", "gemini-flash-latest", "gemini-2.5-flash"]

app = FastAPI(title="VidSum API", version="2.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in os.getenv("CORS_ORIGINS", "*").split(",")],
    allow_methods=["*"],
    allow_headers=["*"],
)


# --------------------------------------------------------------------------- #
# Keys & access
# --------------------------------------------------------------------------- #

def env_key() -> str | None:
    return (os.getenv("GOOGLE_API_KEY") or os.getenv("GEMINI_API_KEY") or "").strip() or None


def access_code() -> str | None:
    return (os.getenv("APP_ACCESS_CODE") or "").strip() or None


def require_access(
    x_access_code: str | None = Header(default=None),
    x_gemini_key: str | None = Header(default=None),
) -> None:
    """If APP_ACCESS_CODE is set, the server's own Gemini key is only usable with the code.
    Visitors who bring their own key don't need it."""
    code = access_code()
    if not code or (x_gemini_key or "").strip():
        return
    if not hmac.compare_digest((x_access_code or "").strip().encode(), code.encode()):
        raise HTTPException(401, "This app needs an access code. Enter it in Settings.")


@lru_cache(maxsize=32)
def _client(api_key: str, timeout_s: int) -> genai.Client:
    return genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(
            # Max wait for the server to respond / between streamed chunks.
            timeout=timeout_s * 1000,
            # One attempt per model: our own fallback chain switches to another model
            # immediately instead of the SDK retrying an overloaded one with backoff.
            retry_options=types.HttpRetryOptions(attempts=1),
        ),
    )


def client_for(user_key: str | None, timeout_s: int = 40) -> genai.Client:
    key = (user_key or "").strip() or env_key()
    if not key:
        raise HTTPException(
            401,
            "No Gemini API key configured. Set GOOGLE_API_KEY on the server or enter a key in Settings.",
        )
    return _client(key, timeout_s)


def check_model(model: str) -> str:
    return model if model in MODEL_IDS else DEFAULT_MODEL


# --------------------------------------------------------------------------- #
# Gemini streaming
# --------------------------------------------------------------------------- #

def _error_parts(e: Exception) -> tuple[int, str]:
    """(HTTP status, Google's own message) from a google-genai error, if available."""
    code = getattr(e, "code", None)
    reason = str(getattr(e, "message", None) or e)
    # Google sometimes wraps the real message in a JSON string: {"error": {"message": ...}}
    if reason.lstrip().startswith("{"):
        try:
            reason = json.loads(reason).get("error", {}).get("message") or reason
        except (ValueError, AttributeError):
            pass
    return (code if isinstance(code, int) else 0), reason


def _is_model_missing(code: int, low: str) -> bool:
    return code == 404 and (
        "no longer available" in low or "is not found for api version" in low or "not supported for" in low
    )


def is_retryable(e: Exception) -> bool:
    """Worth trying the next model? (overload, quota, timeouts, retired model)"""
    code, reason = _error_parts(e)
    low = (reason + " " + str(e)).lower()
    if code in (429, 500, 503, 504) or _is_model_missing(code, low):
        return True
    return any(t in low for t in ("timeout", "timed out", "deadline", "overloaded", "high demand"))


def friendly_llm_error(e: Exception, watching_video: bool = False) -> str:
    code, reason = _error_parts(e)
    low = (reason + " " + str(e)).lower()
    short = reason.strip().splitlines()[0][:160] if reason.strip() else ""

    if "api key not valid" in low or "api_key_invalid" in low or code == 401:
        return "The Gemini API key was rejected. Check the key in Settings or on the server."
    if code == 429 or "resource_exhausted" in low or "quota" in low:
        if watching_video:
            return (
                "This video is too long for your API key's current Gemini limits (watching video uses "
                "about 100 tokens per second). Try a shorter video, wait a minute, or enable billing "
                "on your Gemini key."
            )
        return "Gemini rate limit or quota reached. Wait a minute, or switch to another model in Settings."
    if _is_model_missing(code, low):
        return "That model isn't available for this API key. Pick another model in Settings."
    if code in (503, 500) or "overloaded" in low or "high demand" in low:
        return "Gemini is overloaded right now. Try again in a few seconds."
    if code == 504 or "timeout" in low or "timed out" in low or "deadline" in low:
        return "Gemini took too long to respond. Please try again."
    if watching_video and code in (400, 403, 404):
        return (
            "Gemini couldn't open this video. It may be private, age-restricted, region-locked, "
            f"a live stream, or longer than the model supports. (Gemini: {short})"
        )
    if code == 403:
        return f"Gemini refused the request: {short}"
    return f"Generation failed: {short or str(e)[:200]}"


# Models that just reported overload/quota are skipped for a while (per server instance),
# so users don't wait on a request that is very likely to fail again.
_COOLDOWN_S = 120
_cooling: dict[str, float] = {}


def _order(models: list[str]) -> list[str]:
    chain = list(dict.fromkeys(models))  # de-duplicate, keep order
    now = time.monotonic()
    healthy = [m for m in chain if _cooling.get(m, 0) <= now]
    cooling = [m for m in chain if _cooling.get(m, 0) > now]
    return healthy + cooling  # still try cooling models last rather than giving up


async def stream_text(
    client: genai.Client,
    models: list[str],
    contents,
    config: types.GenerateContentConfig,
    watching_video: bool = False,
) -> AsyncIterator[str]:
    """Stream text from the first model in `models` that works.

    Falls back to the next model on overload/quota/timeout errors. If a model fails after
    it already sent text, RESET_MARKER tells the client to discard that partial answer
    and the next model starts over."""
    chain = _order(models)
    last_error: Exception | None = None
    for i, candidate in enumerate(chain):
        started = False
        try:
            stream = await client.aio.models.generate_content_stream(
                model=candidate, contents=contents, config=config
            )
            async for chunk in stream:
                if chunk.text:
                    started = True
                    yield chunk.text
            _cooling.pop(candidate, None)
            return
        except Exception as e:
            last_error = e
            log.warning("Model %s failed: %s", candidate, str(e)[:200])
            retryable = is_retryable(e)
            if retryable:
                _cooling[candidate] = time.monotonic() + _COOLDOWN_S
            if not retryable or i == len(chain) - 1:
                break
            if started:
                yield RESET_MARKER
    yield ERROR_MARKER + friendly_llm_error(last_error or Exception("unknown error"), watching_video)


def with_fallbacks(model: str) -> list[str]:
    return [check_model(model), *FALLBACKS]


def text_stream(gen: AsyncIterator[str]) -> StreamingResponse:
    return StreamingResponse(
        gen,
        media_type="text/plain; charset=utf-8",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


# --------------------------------------------------------------------------- #
# Request models
# --------------------------------------------------------------------------- #

class VideoRequest(BaseModel):
    url: str = Field(max_length=2000)


class SegmentIn(BaseModel):
    start: float
    duration: float = 0
    text: str = Field(max_length=5000)


class VideoIn(BaseModel):
    """The transcript, sent by the browser so the server can stay stateless."""

    video_id: str = Field(pattern=r"^[A-Za-z0-9_-]{11}$")
    title: str = Field(default="", max_length=500)
    author: str = Field(default="", max_length=200)
    segments: list[SegmentIn] = Field(default_factory=list, max_length=40_000)


class SummaryRequest(BaseModel):
    video: VideoIn
    style: str = "takeaways"
    model: str = DEFAULT_MODEL
    language: str = Field(default="auto", max_length=40)


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=20_000)


class ChatRequest(BaseModel):
    video: VideoIn
    messages: list[ChatMessage] = Field(min_length=1)
    model: str = DEFAULT_MODEL
    language: str = Field(default="auto", max_length=40)


class TranscribeRequest(BaseModel):
    video_id: str = Field(pattern=r"^[A-Za-z0-9_-]{11}$")


async def resolve_transcript(v: VideoIn) -> tuple[str, str, list[Segment]]:
    """Use the transcript the client sent; fall back to fetching it (handy for API users)."""
    if v.segments:
        segs = [Segment(s.start, s.duration, s.text) for s in v.segments]
        return v.title, v.author, segs
    try:
        full = await run_in_threadpool(get_video, v.video_id)
    except VideoError as e:
        raise HTTPException(e.status, e.message)
    if not full.segments:
        raise HTTPException(409, "This video has no transcript yet. Generate one first.")
    return full.title, full.author, full.segments


# --------------------------------------------------------------------------- #
# Routes
# --------------------------------------------------------------------------- #

@app.get("/api/config")
def config():
    return {
        "has_server_key": bool(env_key()),
        "requires_access_code": bool(access_code()),
        "models": MODELS,
        "default_model": DEFAULT_MODEL,
        "styles": [{"id": k, "label": v["label"]} for k, v in prompts.STYLES.items()],
    }


@app.get("/api/health")
def health():
    return {"ok": True}


@app.post("/api/access", dependencies=[Depends(require_access)])
def check_access():
    return {"ok": True}


@app.post("/api/video", dependencies=[Depends(require_access)])
async def video(req: VideoRequest):
    video_id = extract_video_id(req.url)
    if not video_id:
        raise HTTPException(400, "That doesn't look like a YouTube link.")
    try:
        v = await run_in_threadpool(get_video, video_id)
    except VideoError as e:
        raise HTTPException(e.status, e.message)
    return v.to_dict()


@app.post("/api/transcribe", dependencies=[Depends(require_access)])
async def transcribe(req: TranscribeRequest, x_gemini_key: str | None = Header(default=None)):
    """Gemini watches the video and streams a timestamped transcript ("[m:ss] text" lines).
    Used when YouTube captions are missing or blocked."""
    client = client_for(x_gemini_key, timeout_s=240)  # watching a long video takes a while
    contents = types.Content(
        role="user",
        parts=[
            types.Part(file_data=types.FileData(file_uri=f"https://www.youtube.com/watch?v={req.video_id}")),
            types.Part(text=prompts.TRANSCRIBE_PROMPT),
        ],
    )
    config = types.GenerateContentConfig(
        temperature=0.1,
        media_resolution=types.MediaResolution.MEDIA_RESOLUTION_LOW,
    )
    return text_stream(stream_text(client, TRANSCRIBE_MODELS, contents, config, watching_video=True))


@app.post("/api/summarize", dependencies=[Depends(require_access)])
async def summarize(req: SummaryRequest, x_gemini_key: str | None = Header(default=None)):
    client = client_for(x_gemini_key)
    title, author, segments = await resolve_transcript(req.video)
    config = types.GenerateContentConfig(
        system_instruction=prompts.summary_system(title, author, req.language),
        temperature=0.3,
    )
    user = prompts.summary_user(req.style, transcript_for_llm(segments))
    return text_stream(stream_text(client, with_fallbacks(req.model), user, config))


@app.post("/api/chat", dependencies=[Depends(require_access)])
async def chat(req: ChatRequest, x_gemini_key: str | None = Header(default=None)):
    client = client_for(x_gemini_key)
    title, author, segments = await resolve_transcript(req.video)
    config = types.GenerateContentConfig(
        system_instruction=prompts.chat_system(title, author, transcript_for_llm(segments), req.language),
        temperature=0.4,
    )
    contents = [
        types.Content(
            role="user" if m.role == "user" else "model",
            parts=[types.Part(text=m.content)],
        )
        for m in req.messages[-30:]
        if m.content.strip()
    ]
    if not contents or contents[-1].role != "user":
        raise HTTPException(400, "The last message must be from the user.")
    return text_stream(stream_text(client, with_fallbacks(req.model), contents, config))


@app.exception_handler(HTTPException)
async def http_error(_: Request, exc: HTTPException):
    return JSONResponse({"error": exc.detail}, status_code=exc.status_code)


@app.exception_handler(Exception)
async def unhandled_error(_: Request, exc: Exception):
    log.exception("Unhandled error")
    return JSONResponse({"error": "Something went wrong on the server. Please try again."}, status_code=500)


# --------------------------------------------------------------------------- #
# Serve the built React app (frontend/dist) when running locally.
# On Vercel the CDN serves it and only /api/* reaches this app.
# --------------------------------------------------------------------------- #

DIST = ROOT / "frontend" / "dist"
if DIST.exists() and not os.getenv("VERCEL"):
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    async def spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(404, "Not found")
        candidate = (DIST / full_path).resolve()
        if full_path and candidate.is_file() and DIST in candidate.parents:
            return FileResponse(candidate)
        return FileResponse(DIST / "index.html")


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=int(os.getenv("PORT", "8000")), reload=False)
