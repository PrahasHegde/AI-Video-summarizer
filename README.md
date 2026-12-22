<div align="center">

<img src="frontend/public/icon.svg" alt="VidSum logo" width="88" height="88" />

# VidSum

**Watch less. Know more.**<br/>
AI summaries, chat and a searchable transcript for any YouTube video, with every timestamp one tap away.

[![License: MIT](https://img.shields.io/badge/License-MIT-f9553a.svg)](LICENSE)
![React](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?logo=fastapi&logoColor=white)
![Gemini](https://img.shields.io/badge/Google-Gemini-8e75b2?logo=googlegemini&logoColor=white)
![Vercel](https://img.shields.io/badge/Deploy-Vercel-000000?logo=vercel&logoColor=white)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FPrahasHegde%2FAI-Video-summarizer&env=GOOGLE_API_KEY,APP_ACCESS_CODE&envDescription=Gemini%20API%20key%20and%20an%20optional%20access%20code&envLink=https%3A%2F%2Faistudio.google.com%2Fapikey)

</div>

<p align="center">
  <img src="docs/screenshots/desktop.png" alt="VidSum on desktop: player, transcript and summary side by side" width="100%" />
</p>

<p align="center">
  <img src="docs/screenshots/mobile-home.png" alt="Home screen on a phone" width="24%" />
  <img src="docs/screenshots/mobile-summary.png" alt="Summary with timestamp chips on a phone" width="24%" />
  <img src="docs/screenshots/mobile-chat.png" alt="Chatting with a video on a phone" width="24%" />
</p>

---

## Table of contents

- [Overview](#overview)
- [Features](#features)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [Deployment](#deployment)
- [API reference](#api-reference)
- [Project structure](#project-structure)
- [Troubleshooting](#troubleshooting)
- [Contributing](#contributing)
- [License](#license)

## Overview

VidSum turns a YouTube link into something you can read, search and question in seconds. It reads the video's transcript, asks Google Gemini for a structured summary, and links every point back to the exact moment in the video. If captions aren't available, Gemini watches the video itself and writes the transcript.

It's a mobile-first web app you can add to your phone's home screen, and it deploys to Vercel with one click.

## Features

| | |
|---|---|
| **Six summary styles** | Key takeaways, Chapters, Deep dive, ELI5, Study notes with a self-quiz, and Action items |
| **Clickable timestamps** | Every `[4:05]` the AI cites becomes a chip that seeks the embedded player |
| **Key-moments timeline** | A seek bar under the player with a marker for every moment the summary cites |
| **Instant start** | The player opens the moment you paste a link; the transcript loads in the background |
| **Chat with the video** | Answers stream in, are grounded in the transcript, and cite their sources; suggested questions to get started |
| **Interactive transcript** | Full-text search with highlighting, follows playback, click any line to jump |
| **Works without captions** | When captions are missing or blocked, Gemini watches the video and streams a timestamped transcript |
| **Any output language** | Summarize a Hindi video in English, or an English video in Kannada; 18 languages built in |
| **History on the device** | Recent videos, summaries, chats and AI transcripts are saved locally, so reopening a video is instant |
| **Export and share** | Copy, download as Markdown, or use the native share sheet |
| **Installable PWA** | Home-screen install, offline app shell, and an Android share target ("Share → VidSum" from the YouTube app) |
| **Resilient AI** | Automatic model fallback (even mid-answer), a cooldown for overloaded models, and timeouts |
| **Private deployments** | An optional access code protects your API key on a public URL |
| **Native-feeling mobile UX** | Bottom tab bar, collapsible mini-player that keeps playing, and a keyboard-aware chat |
| **Keyboard shortcuts** | `K` play/pause, `J`/`L` ±10 s, `1`–`3` tabs, `/` search, `?` help; paste a link anywhere on the home screen |
| **Polished UI** | Dark and light themes, the Inter typeface, smooth page transitions, skeleton loading, reduced-motion support |

## Tech stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS v4, react-markdown (sanitized), lucide-react |
| **Backend** | Python, FastAPI, Pydantic, Google Gen AI SDK (async streaming), youtube-transcript-api |
| **AI** | Google Gemini: Flash, Flash-Lite and Pro via `-latest` aliases; multimodal video understanding for the fallback |
| **Hosting** | Vercel: static frontend on the CDN, plus a Python serverless function for `/api/*` |

## Architecture

```
┌──────────────── Browser (React SPA) ────────────────┐
│  YouTube IFrame player · Summary · Chat · Transcript │
│  localStorage: settings + history                    │
└───────────────┬─────────────────────▲───────────────┘
                │ JSON / streamed text │
┌───────────────▼─────────────────────┴───────────────┐
│  FastAPI (Vercel serverless function or Uvicorn)     │
│  /api/video       captions + metadata                │
│  /api/transcribe  Gemini watches the video (fallback)│
│  /api/summarize   streaming markdown summary         │
│  /api/chat        streaming grounded answers         │
└───────┬───────────────────────────────┬─────────────┘
        ▼                               ▼
   YouTube captions / oEmbed      Google Gemini API
```

**Design highlights**

- **Stateless API.** The browser sends the transcript with each request, so any serverless instance can answer without a database or cache.
- **Streaming end to end.** Gemini chunks are forwarded through `StreamingResponse` and rendered as they arrive using the Fetch Streams API.
- **Grounded output.** The transcript is split into `[m:ss]` blocks, and the prompts require timestamp citations. The UI turns those citations into seek buttons.

## Getting started

### Prerequisites

- Python 3.10+
- Node.js 18+
- A Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey) (free tier available)

### Installation

```bash
git clone https://github.com/PrahasHegde/AI-Video-summarizer.git
cd AI-Video-summarizer

cp .env.example .env              # then set GOOGLE_API_KEY in .env
pip install -r backend/requirements.txt
cd frontend && npm install && cd ..
```

### Run (production build, one command)

```powershell
./start.ps1          # builds the UI on first run and serves everything at http://localhost:8000
./start.ps1 -Rebuild # rebuild after frontend changes
```

The script also prints a LAN address so you can open the app on your phone over the same Wi-Fi.

### Run (development, hot reload)

```bash
# Terminal 1: API
cd backend && uvicorn main:app --reload --port 8000

# Terminal 2: UI at http://localhost:5173 (proxies /api to :8000)
cd frontend && npm run dev
```

## Configuration

All configuration uses environment variables: in `.env` locally, or in the Vercel dashboard.

| Variable | Required | Description |
|---|---|---|
| `GOOGLE_API_KEY` | **Yes** | Gemini API key used by the server |
| `APP_ACCESS_CODE` | Recommended for public URLs | Visitors must enter this code, or their own Gemini key, before the server's key is used |
| `WEBSHARE_PROXY_USERNAME` / `WEBSHARE_PROXY_PASSWORD` | No | Residential proxy for YouTube caption requests (see [Deployment](#deployment)) |
| `YT_PROXY_URL` | No | Any HTTP(S) proxy, e.g. `http://user:pass@host:port` |
| `CORS_ORIGINS` | No | Comma-separated allowed origins (default `*`) |
| `FORCE_AI_TRANSCRIPT` | No | Testing aid: skip captions and always use the Gemini transcript |

Users can also enter their own Gemini key, model, output language and theme in the in-app **Settings**. These are stored only in their browser.

## Deployment

### Vercel (recommended)

1. Click **Deploy with Vercel** above, or import the repository at [vercel.com/new](https://vercel.com/new). Leave the framework preset as **Other**; `vercel.json` already defines the build.
2. Add `GOOGLE_API_KEY`, and preferably `APP_ACCESS_CODE`, under **Settings → Environment Variables**.
3. Deploy. Every push to `main` then deploys to production, and other branches get preview URLs.

| Setting | Value (from `vercel.json`) |
|---|---|
| Install | `cd frontend && npm ci` |
| Build | `cd frontend && npm run build` |
| Output | `frontend/dist` |
| API | `api/index.py` (FastAPI, `maxDuration: 300`) |

> **YouTube and cloud IPs.** YouTube often blocks caption requests from datacenter IPs, including Vercel's. VidSum handles this automatically by falling back to Gemini video understanding. That's slower and uses more tokens the first time, then it's cached on the device. For instant transcripts in production, configure a residential proxy with the variables above.

> **Function duration.** `maxDuration: 300` requires Vercel Fluid Compute, which is on by default for new projects. Lower it in `vercel.json` if your plan needs a smaller limit.

### Self-hosting

Run `python backend/main.py` on any machine with Python. It serves both the API and the built frontend on port `8000`. Put it behind HTTPS (for example with a Caddy or Cloudflare tunnel) to enable PWA install and clipboard access.

## API reference

The interactive OpenAPI docs are at `/docs` when running locally.

| Method | Endpoint | Body | Response |
|---|---|---|---|
| `GET` | `/api/config` | none | Models, summary styles, and server flags |
| `GET` | `/api/health` | none | `{ "ok": true }` |
| `POST` | `/api/access` | none | `200` if the access code (header) is valid |
| `POST` | `/api/video` | `{ url }` | Metadata and timestamped segments (`transcript_source: "youtube" \| "none"`) |
| `POST` | `/api/transcribe` | `{ video_id }` | Streamed text: `[m:ss] text` lines written by Gemini |
| `POST` | `/api/summarize` | `{ video, style, model, language }` | Streamed markdown |
| `POST` | `/api/chat` | `{ video, messages[], model, language }` | Streamed markdown |

**Headers:** `X-Access-Code` (when `APP_ACCESS_CODE` is set) and `X-Gemini-Key` (optional; use your own key). If an error happens mid-stream, the response ends with a `[[VIDSUM_ERROR]]` marker followed by the message.

## Project structure

```
├── api/index.py          # Vercel serverless entry point
├── backend/
│   ├── main.py           # FastAPI app: routes, streaming, model fallback, access control
│   ├── youtube.py        # Video-ID parsing, captions, metadata, proxy support
│   └── prompts.py        # Prompt templates for every summary style, chat and transcription
├── frontend/
│   ├── public/           # PWA manifest, service worker, icons
│   └── src/
│       ├── App.tsx       # App state, routing, history
│       ├── components/   # Home, VideoView, Summary/Chat/Transcript panels, Settings, …
│       └── lib/          # API client, storage, YouTube player hook, formatting
├── docs/screenshots/     # Images used in this README
├── vercel.json           # Build, routing and function configuration
├── requirements.txt      # Python dependencies
└── legacy/               # Original Streamlit prototype
```

## Troubleshooting

| Problem | Solution |
|---|---|
| "Gemini is overloaded" or "rate limit reached" | Temporary on Google's side or free-tier limits. VidSum falls back automatically; you can also choose Flash-Lite in Settings |
| "The Gemini API key was rejected" | Check `GOOGLE_API_KEY`. On Vercel, redeploy after changing environment variables |
| "Gemini is watching the video" appears every time on Vercel | Expected without a proxy, because YouTube blocks cloud IPs. Configure a proxy for instant captions |
| "Couldn't transcribe this video" | The video may be private, age-restricted, live or very long; try another video or a proxy |
| The UI looks outdated after a deploy | The service worker served a cached app shell. Reload once more |

## Contributing

Contributions are welcome.

1. Fork the repository and create a branch: `git checkout -b feature/my-feature`
2. Make your changes, and run `cd frontend && npm run build` to type-check and build
3. Commit with a clear message and open a pull request

Please open an issue first for larger changes, so we can discuss the approach.

## License

Released under the [MIT License](LICENSE). © 2026 Prahas Hegde.

<sub>VidSum is not affiliated with YouTube or Google. Summaries are AI-generated and may contain mistakes, so check important details against the video.</sub>
