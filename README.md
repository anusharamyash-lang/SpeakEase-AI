# SpeakEase AI

An AI-powered English speaking, communication, and personalized learning assistant.

## What it does

- **ChatGPT-style text conversations** with an English tutor that adapts to Beginner (A1–A2), Intermediate (B1–B2), or Advanced (C1–C2) levels
- **Live Speaking mode** — full-screen real-time voice conversation with animated orb, streaming AI responses via WebSocket
- **AI Role-Play** across six scenarios: job interview, college presentation, restaurant, meeting people, group discussion, and workplace meeting
- **Speaking evaluation** — per-session reports with grammar corrections, pronunciation feedback, fluency and coherence scores
- **Vocabulary Builder** — save words, look them up, track learning status
- **Pronunciation Trainer** — listen to reference pronunciations, record your own, score with Azure Speech
- **Daily Challenges** — adaptive exercises targeting your weakest skill
- **Progress Dashboard** — CEFR estimate, skill trends, Recharts visualizations, streak counter

---

## Project structure

```
speak-ease-ai/
├── frontend/          React + Vite + Tailwind CSS v4 + Framer Motion
│   ├── src/
│   │   ├── pages/     One file per route (Chat, Live, Roleplay, Progress, …)
│   │   ├── layouts/   AppLayout (collapsible sidebar)
│   │   ├── components/ui/   Toast, Modal, ScoreCard, EmptyState, LoadingSpinner
│   │   ├── hooks/     useWebSocket, useAudioCapture, useAudioPlayer
│   │   ├── services/  api.js  (all backend calls)
│   │   └── context/   AuthContext
├── backend/           Python + FastAPI + SQLAlchemy
│   ├── app/
│   │   ├── api/       auth, chat, speaking, roleplay, evaluation, vocabulary, progress, challenges, speech, pronunciation, ws
│   │   ├── ai/        provider (OpenAI-compatible), prompts, errors
│   │   ├── speech/    engine (TTS + pronunciation), audio_util, lexicon
│   │   ├── evaluation/ scoring, metrics
│   │   ├── services/  repository, tutor, adaptive, reports, deps
│   │   ├── models/    entities.py (all SQLAlchemy models)
│   │   ├── schemas/   requests.py
│   │   ├── core/      config, security, rate_limit
│   │   ├── database/  base, session
│   │   └── main.py
│   ├── requirements.txt
│   └── .env.example
└── docker-compose.yml   Local PostgreSQL
```

---

## Quick start (local development)

### 1. Start the database

```bash
docker compose up -d db
```

This starts PostgreSQL 16 on port 5432. Data is stored in a Docker volume.

### 2. Configure the backend

```bash
cp backend/.env.example backend/.env
# Edit backend/.env
```

Minimum required keys:

| Variable | Purpose |
|---|---|
| `OPENAI_API_KEY` | Required for conversations, STT, TTS. The app shows a clear message instead of inventing responses when this is missing. |
| `DATABASE_URL` | Defaults to the Docker Compose database — no change needed for local dev. |
| `JWT_SECRET` | Change this before any real use. |

Optional (adds audio pronunciation scoring and native British/American voices):

| Variable | Purpose |
|---|---|
| `AZURE_SPEECH_KEY` | Azure Speech Services API key |
| `AZURE_SPEECH_REGION` | Azure region, e.g. `eastus` |

### 3. Install and run the backend

```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload
```

The API starts on `http://localhost:8000`. Swagger docs at `http://localhost:8000/docs`.

### 4. Configure and run the frontend

```bash
cd frontend
cp .env.example .env
# VITE_API_URL and VITE_WS_URL can remain empty for local dev
# (the Vite dev server proxy handles /api and /ws automatically)

npm install
npm run dev
```

Frontend starts on `http://localhost:5173`.

---

## AI provider configuration

SpeakEase uses an OpenAI-compatible API. To use a different provider (Groq, Azure OpenAI, local Ollama, etc.) set:

```env
OPENAI_API_KEY=your-key
OPENAI_BASE_URL=https://api.groq.com/openai/v1
OPENAI_CHAT_MODEL=llama-3.1-8b-instant
OPENAI_STT_MODEL=whisper-large-v3-turbo
OPENAI_TTS_MODEL=tts-1
```

If the STT or TTS models are not supported by your provider, Azure Speech fills both roles when `AZURE_SPEECH_KEY` and `AZURE_SPEECH_REGION` are set.

---

## Feature behavior without API keys

| Feature | No `OPENAI_API_KEY` | No Azure keys |
|---|---|---|
| Text chat | Shows configuration message | Works |
| Live speaking | Shows configuration message | Works (OpenAI TTS) |
| Evaluation grammar/vocabulary/coherence | Skipped — not invented | Works |
| Pronunciation score | Skipped — not invented | Skipped — not invented |
| TTS voice | Fails (no key) | Works (OpenAI) |
| Daily challenge generation | Falls back to built-in bank | Works |

The app never invents scores, pronounces fake percentages, or simulates AI responses when a required API key is missing.

---

## Deployment

### Frontend — Vercel

1. Connect your GitHub repo to Vercel.
2. Set the root directory to `frontend`.
3. Add environment variable: `VITE_API_URL=https://your-backend.onrender.com/api`
4. Deploy.

### Backend — Render

1. Create a new **Web Service** pointing to the `backend` directory.
2. Build command: `pip install -r requirements.txt`
3. Start command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
4. Add all environment variables from `.env.example`.
5. For the database, use Render PostgreSQL or Supabase and set `DATABASE_URL`.

### CORS

Add your Vercel frontend URL to the `CORS_ORIGINS` environment variable:

```env
CORS_ORIGINS=https://speakease.vercel.app,http://localhost:5173
```

---

## API reference

Interactive docs at `http://localhost:8000/docs` (Swagger UI) after starting the backend.

Key endpoints:

| Method | Path | Description |
|---|---|---|
| POST | `/api/auth/register` | Create account |
| POST | `/api/auth/login` | Sign in, get JWT |
| GET | `/api/auth/profile` | Current user |
| PATCH | `/api/auth/preferences` | Update level, accent, voice, etc. |
| POST | `/api/chat` | Send message, get reply |
| POST | `/api/chat/stream` | Streaming reply (SSE) |
| GET | `/api/chat/history` | Past conversations |
| POST | `/api/speaking/start` | Begin speaking/roleplay session |
| POST | `/api/speaking/end` | End session, get report |
| WS | `/ws/speaking?token=…&session_id=…` | Real-time voice conversation |
| GET | `/api/roleplay/scenarios` | All 6 scenarios |
| POST | `/api/roleplay/start` | Start text role-play |
| GET | `/api/progress/overview` | Full progress data |
| GET | `/api/vocabulary` | Word list |
| POST | `/api/vocabulary/lookup` | Look up a word |
| GET | `/api/challenges/today` | Today's challenge |
| POST | `/api/challenges/complete` | Submit response |
| GET | `/api/pronunciation/words` | Practice word list |
| POST | `/api/pronunciation/practice` | Submit recording for scoring |
| GET | `/api/health` | Service status |

---

## Database

Tables created automatically on first startup via SQLAlchemy `create_all`:

`users`, `user_profiles`, `user_preferences`, `conversations`, `messages`, `speaking_sessions`, `speaking_transcripts`, `evaluation_results`, `grammar_mistakes`, `pronunciation_results`, `pronunciation_attempts`, `vocabulary`, `learning_progress`, `daily_exercises`, `roleplay_scenarios`

To inspect or reset: connect to the database with `psql speakease -U speakease` or any GUI tool.

---

## Security

- Passwords hashed with bcrypt (cost 12)
- JWT authentication (HS256) with configurable expiry
- Rate limiting in memory per endpoint (register, login, chat, TTS, STT)
- User records are always filtered by `user_id` — no cross-user data access
- Audio is not stored — WAV bytes are processed in memory and discarded
- Recording consent is required before the WebSocket opens
- Input validation via Pydantic on all request bodies

---

## Scoring transparency

Every score in SpeakEase carries a `source` field that tells you exactly how it was produced:

| Source | Meaning |
|---|---|
| `measured` | Calculated from audio timing data (WPM, pause ratio) |
| `azure` | Returned by Azure Speech pronunciation assessment |
| `ai_assessment` | LLM review of the transcript text |
| `hybrid` | Blend of `measured` and `ai_assessment` |
| `unavailable` | The required service was not configured — no placeholder |

A CEFR level estimate is never presented as a certified exam result. It is explicitly labelled as an estimate based on the average of recent scored sessions, with a confidence rating and a reason.
