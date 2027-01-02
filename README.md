# CivicConnect – Smart Complaint Management

CivicConnect is a smart civic issue reporting and complaint management platform. Citizens can report local issues such as potholes, garbage overflow, drainage problems, water leakage, and broken streetlights. The municipal portal uses category and title rules to route reports, highlights possible duplicates and supports citizen review of completed work.

## Deployment

See [Production deployment and verification](docs/DEPLOYMENT.md) for the Render service, Vercel rewrites, Supabase settings, S3 CORS and CloudFront policy. Start with [backend/.env.example](backend/.env.example) and [frontend/.env.example](frontend/.env.example). Keep credentials out of Git.

## Project Structure

```text
CivicConnect/
├── frontend/                  # React + TypeScript + Vite + Tailwind CSS app
│   ├── src/
│   │   ├── components/        # Reusable UI components
│   │   ├── pages/
│   │   │   ├── citizen/       # Citizen-facing pages
│   │   │   ├── municipal/     # Municipal staff/admin pages
│   │   │   └── auth/          # Authentication pages
│   │   ├── hooks/             # Custom React hooks
│   │   ├── services/          # API client and service wrappers
│   │   ├── layouts/           # Shared page layouts
│   │   ├── types/             # Shared TypeScript types
│   │   └── utils/             # Utility helpers
│   ├── index.html
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
├── backend/                   # FastAPI + Uvicorn backend API
│   ├── app/
│   │   ├── api/               # Route handlers / routers
│   │   ├── models/            # Database models
│   │   ├── schemas/           # Pydantic request/response schemas
│   │   ├── services/          # Business logic & AI/storage service stubs
│   │   ├── core/              # Configuration & core utilities
│   │   └── main.py            # FastAPI entry point and request middleware
│   ├── tests/                 # Backend unit and integration tests
│   └── requirements.txt
├── database/
│   ├── migrations/            # Database migration files
│   ├── schema.sql             # SQLite tables and relationships
│   └── seed.sql               # Seed data placeholder
├── ai/
│   ├── embeddings/            # Embedding pipelines and configs
│   ├── prompts/               # Prompt templates
│   └── evaluation/            # Model evaluation scripts and datasets
├── docs/                      # Project documentation
├── docker-compose.yml         # Placeholder for container orchestration
├── .env.example               # Links to separate environment templates
├── .gitignore
└── README.md
```

## Prerequisites

- **Node.js** 22.12+ (tested with Node 22) and **npm**
- **Python** 3.11+ (tested with Python 3.13)
- **Git**

## Frontend Setup & Run

From the project root:

```bash
cd frontend
npm ci
npm run dev
```

The development server runs at `http://localhost:5173`.

To verify the production build and TypeScript types:

```bash
cd frontend
npm run build
```

## Backend Setup & Run

From the project root:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

> **Windows (PowerShell):** replace `source .venv/bin/activate` with `.venv\Scripts\Activate.ps1`.

The API server runs at `http://127.0.0.1:8000`:
- Health check: `GET http://127.0.0.1:8000/health`
- Interactive API docs (Swagger UI): `http://127.0.0.1:8000/docs`

## Local demo

Run both servers. Vite proxies `/api` to FastAPI on 127.0.0.1 port 8000. Connect the API to an existing Supabase project with the required schema and use S3 for uploads. There is no external municipal or identity service.

- Register with a synthetic 12-digit ID beginning with `0000`. Never use real Aadhaar data. Choose a unique username starting with a letter and a password of 12–128 characters.
- Save the recovery code before continuing to login. Resetting a password rotates this code and revokes all sessions. Remember Me sets 30-day cookies at login.
- Reports require one to four JPEG, PNG or WebP images of at most 5 MB and 20 megapixels each. Public images are delivered from S3 through CloudFront. Settings lets you add a public neighbourhood, bio and photo. Nearby discovery matches neighbourhood text in report locations.
- A report's bell subscribes to issue activity. Follow an author from their profile. Affected By shows neighbours who marked your reports.
## Authority portal

Use existing Supabase staff accounts with the correct department, ward and supervisor settings. The legacy SQLite fixtures are incompatible with the current API.

Sign in at `/login`. The authority home is `/municipal/dashboard`. Management, individual tickets and Completed Issues open in separate tabs using the same HttpOnly session cookie. Use another browser profile for the citizen. Only the reporting citizen can confirm or reopen a resolution. Enter a reason in the feedback field to reopen. Resolution photos are uploaded with the confirmed work submission.

The Critical, High and Low queues have configurable targets of 24, 72 and 168 hours since submission. Set `CIVIC_TARGET_CRITICAL`, `CIVIC_TARGET_HIGH` or `CIVIC_TARGET_LOW` before starting the server. Existing Medium records retain their priority and appear under Low for Footpaths & Parks or Other, and High otherwise. Within a queue, score combines severity, safety and public facility keywords, affected residents and age in days. The detail page shows each contribution. No verified population density, coordinates or live AI predictions are available. Duplicate suggestions use category, locality and text overlap. CSV downloads exclude free text, resident identity, exact location and images.

## Integration tests

Follow the [verification steps](docs/DEPLOYMENT.md#6-local-development-and-verification). The current API uses Supabase for authentication and PostgreSQL, with no local database or local media directory. Legacy SQLite seed commands and the standalone live Supabase integration script are outside the deployment workflow.

## Team & Git Workflow

This project is developed collaboratively by a 5-member team using one shared GitHub repository and separate feature branches. See [docs/GIT_WORKFLOW.md](docs/GIT_WORKFLOW.md) for the full guide on cloning, branching, syncing with `main`, pull requests, resolving merge conflicts, and avoiding file conflicts.

| Branch | Member | Focus |
| --- | --- | --- |
| `main` | Team (PR-only) | Stable production-ready code |
| `feature/frontend` | Member 1 | Citizen UI & shared frontend |
| `feature/backend` | Member 2 | FastAPI routes, schemas & core |
| `feature/database-auth` | Member 3 | Database, migrations, models & auth |
| `feature/ai-engine` | Member 4 | AI prompts, embeddings & services |
| `feature/municipal-dashboard` | Member 5 | Municipal staff dashboard UI |

## Security & Privacy Notes

- Do **not** commit `.env`, API keys, credentials, or real Aadhaar/personal data.
- Keep secrets in local environment variables or a secret manager.
