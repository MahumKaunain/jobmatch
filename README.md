# JobMatch

**Know your match before you apply.** JobMatch is a full-stack job-application tracker. Paste a job description and it
extracts the required skills with an LLM, scores your resume against them out of 100, lists the skills you're missing,
and tracks every application through your pipeline. A background connector also pulls fresh remote jobs from a public API.

![CI](https://github.com/MahumKaunain/jobmatch/actions/workflows/ci.yml/badge.svg)

**Live demo:** [jobmatch-mk.vercel.app](https://jobmatch-mk.vercel.app)
> The API runs on Render's free plan, so the first request after a period of inactivity can take up to a minute while the server wakes up.

---

## Features

- **Resume match score**: weighted 0–100 score (required skills 80%, nice-to-have 20%) with matched and missing skills
- **LLM skill extraction** using any OpenAI-compatible API, with JSON validation, retries, and a keyword fallback so the app still works when the LLM is down
- **Application tracker**: Saved → Applied → Interview → Offer / Rejected, with notes, filtering and sorting
- **Dashboard** built on one MongoDB `$facet` aggregation: applications per week, response rate, pipeline counts, and your most-missed skills
- **Job connector**: scheduled sync from the Remotive API, with validation, HTML clean-up and idempotent upserts (no duplicates)
- **Auto re-scoring**: update your resume and every saved application is re-scored in one bulk write
- **JWT auth**, bcrypt password hashing, rate-limited login, per-user data isolation
- Responsive UI with light and dark mode

## Tech stack

| Layer | Tech |
|---|---|
| Frontend | React 19, TypeScript, Vite, React Router |
| Backend | Node.js, Express 5, TypeScript, Zod validation |
| Database | MongoDB with Mongoose (indexes, aggregation pipelines, bulk writes) |
| AI | OpenAI-compatible chat completions API (OpenAI, Gemini, Groq or local Ollama) |
| Testing | Jest, Supertest, mongodb-memory-server |
| DevOps | GitHub Actions CI, Docker, Docker Compose, nginx |

## Architecture

```mermaid
flowchart LR
  UI[React + TypeScript<br/>Vite SPA] -->|REST / JSON + JWT| API[Express API<br/>TypeScript]
  API --> DB[(MongoDB)]
  API -->|extract skills| LLM[LLM API<br/>OpenAI-compatible]
  API -.->|fallback| KW[Keyword extractor]
  CRON[node-cron scheduler] --> CONN[Remotive connector]
  CONN -->|fetch → validate → upsert| DB
```

**How a job gets scored**

1. `POST /api/applications/analyze` receives the job description.
2. `services/llm.ts` asks the LLM for strict JSON, validates it with Zod, and retries on bad output. After the retries it falls back to `services/skills.ts` keyword matching.
3. Skill names are normalised ("ReactJS", "React.js" → "React") so they compare correctly.
4. `services/matcher.ts` computes the weighted score and the missing skills, required ones first.

## API

All routes except auth need `Authorization: Bearer <token>`.

| Method | Route | Description |
|---|---|---|
| POST | `/api/auth/register` | Create account, returns JWT |
| POST | `/api/auth/login` | Log in, returns JWT |
| GET | `/api/auth/me` | Current user |
| GET / PUT | `/api/profile/resume` | Read / save resume text (re-scores all applications) |
| POST | `/api/applications/analyze` | Score a job description without saving |
| POST | `/api/applications` | Analyse and save an application |
| GET | `/api/applications?status=&sort=` | List (filter by status, sort by newest or score) |
| GET / PATCH / DELETE | `/api/applications/:id` | Read, update status or notes, delete |
| GET | `/api/stats` | Dashboard aggregation |
| GET | `/api/jobs?q=&page=` | Browse and search connector jobs (paginated) |
| POST | `/api/jobs/sync` | Run the connector now |
| POST | `/api/jobs/:id/track` | Turn a fetched job into a scored application |

Errors always come back as `{ "error": "...", "details"?: [...] }`.

## Run it locally

**Requirements:** Node.js 20+, and MongoDB (local, or a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster).

```bash
# 1. API
cd server
cp .env.example .env          # set MONGO_URI and JWT_SECRET; LLM_API_KEY is optional
npm install
npm run dev                   # http://localhost:4000

# 2. Web (in a second terminal)
cd client
npm install
npm run dev                   # http://localhost:5173
```

**Or run everything with Docker:**

```bash
docker compose up --build     # http://localhost:8080
```

**LLM options** (set in `server/.env`):

| Provider | `LLM_BASE_URL` | Example `LLM_MODEL` |
|---|---|---|
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` |
| Google Gemini | `https://generativelanguage.googleapis.com/v1beta/openai` | `gemini-2.0-flash` |
| Groq | `https://api.groq.com/openai/v1` | `llama-3.1-8b-instant` |
| Ollama (local, free) | `http://localhost:11434/v1` | `llama3.2` (any non-empty `LLM_API_KEY`, e.g. `ollama`) |

Model names change often, so check your provider's docs for current ones. With no `LLM_API_KEY`, JobMatch uses the built-in keyword extractor.

## Tests

```bash
cd server
npm test               # unit tests + API tests against an in-memory MongoDB
npm run test:coverage
```

- **Unit tests:** skill normalisation and extraction, the scoring formula, LLM JSON parsing, retry and fallback (with a mocked `fetch`), and connector validation.
- **API tests:** auth flows, validation errors, CRUD, users being unable to read or change each other's data, re-scoring, the stats aggregation, and connector idempotency.

The first run downloads a MongoDB binary for `mongodb-memory-server` (about 100 MB). It's cached after that.

CI runs type-checking, tests with coverage, and production builds for both apps on every push and pull request.

## Deploying (free tiers)

- **Database:** MongoDB Atlas (M0 free cluster)
- **API:** Render web service, root `server`, build `npm ci && npm run build`, start `npm start`, plus env vars from `.env.example`
- **Web:** Vercel or Netlify, root `client`, build `npm run build`, output `dist`. Set `VITE_API_URL` to your Render URL and `CLIENT_ORIGIN` on the API to your Vercel URL. On Vercel, add a rewrite of all paths to `/index.html` for client-side routing.

## Design decisions

- **Why a fallback extractor?** LLM calls fail: rate limits, timeouts, malformed JSON. The app validates every LLM response with a schema and degrades gracefully instead of throwing a 500.
- **Why normalise skills?** Without it, "React.js" in a job and "ReactJS" on a resume would count as a miss.
- **Why `$facet`?** The dashboard needs five different summaries. One aggregation gets them in a single database round trip.
- **Why upsert on `(source, externalId)`?** It makes the connector idempotent, so re-running a sync never duplicates jobs. A unique index enforces it.
- **Security:** every query is filtered by the logged-in user's id, request bodies are validated with `.strict()` schemas (a client can't set fields like `user`), passwords are hashed with bcrypt, and login is rate-limited.

## Roadmap

- PDF resume upload with text extraction
- Email reminders for follow-ups
- Semantic skill matching with embeddings
