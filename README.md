# VidSum: AI YouTube summarizer

Paste a YouTube link and get a streaming AI summary. You can chat with the video and tap any timestamp to jump the player to that moment. It works on phones, tablets and desktops, can be added to a phone's home screen, and deploys to Vercel.

## Features

- **Six summary styles:** Key takeaways, Chapters, Deep dive, ELI5, Study notes (with a self-quiz), Action items
- **Clickable timestamps:** every `[4:05]` the AI cites becomes a chip that seeks the embedded player
- **Chat with the video:** answers stream in, are grounded in the transcript, and cite timestamps
- **Interactive transcript:** search with highlights, follows playback, click any line to jump
- **Works without captions:** if YouTube has no captions, or blocks the server, Gemini watches the video and writes the transcript itself
- **Any-language output**, **history on the device**, **copy, download and share**, **dark and light themes**
- **Mobile-first and installable (PWA)**, with an Android share target
- **Resilient AI:** automatic model fallback, a 2-minute cooldown for overloaded models, and timeouts
- **Optional access code**, so a public deployment can't drain your API key

## Stack

React 19, TypeScript, Vite, Tailwind CSS v4 · FastAPI, Google Gen AI SDK, youtube-transcript-api · Gemini · Vercel (static site plus a Python serverless function)

## Run locally

You need Python 3.10+ and Node 18+.

```powershell
copy .env.example .env          # then put your GOOGLE_API_KEY in .env
pip install -r backend/requirements.txt
./start.ps1                     # builds the UI on first run; serves on http://localhost:8000
./start.ps1 -Rebuild            # after changing frontend code
```

Hot-reload development:

```bash
cd backend && uvicorn main:app --reload --port 8000     # terminal 1
cd frontend && npm install && npm run dev                # terminal 2 → http://localhost:5173
```

## Deploy to Vercel

1. Push this folder to a GitHub repository. `.env` is ignored, so your key is never committed.
2. In Vercel, click **Add New → Project** and import the repository. Leave the framework preset as **Other** and the root directory as `./`. `vercel.json` already sets the build.
3. Under **Settings → Environment Variables**, add:
   | Name | Value |
   |---|---|
   | `GOOGLE_API_KEY` | your Gemini key (required) |
   | `APP_ACCESS_CODE` | a code people must enter (strongly recommended for a public URL) |
   | `WEBSHARE_PROXY_USERNAME` / `WEBSHARE_PROXY_PASSWORD` or `YT_PROXY_URL` | optional proxy for faster, cheaper transcripts |
4. Click **Deploy**. After changing environment variables, redeploy.

Or use the CLI: `npm i -g vercel`, then `vercel`, then `vercel --prod`.

**About YouTube on Vercel:** YouTube blocks transcript requests from most cloud IPs. Without a proxy, VidSum falls back to Gemini watching the video. This works, but it takes longer (about a minute for long videos) and uses more tokens. It happens only once per video per device, because the transcript is saved. A residential proxy makes transcripts instant again.

The serverless function's `maxDuration` is 300 s. That needs Vercel's Fluid Compute, which is on by default for new projects. If your project uses a lower limit, lower it in `vercel.json`.

## Layout

```
api/index.py     Vercel entry point (imports the FastAPI app)
backend/         FastAPI app: main.py (routes, Gemini), youtube.py (transcripts), prompts.py
frontend/        React app: src/components, src/lib
vercel.json      build, function and routing config for Vercel
legacy/          the original Streamlit prototype
```

A full walkthrough of the code and concepts is in `developer_guide.md`. It is local only and not committed.
