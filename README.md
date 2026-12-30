# CivicConnect – Smart Complaint Management

CivicConnect is a smart civic issue reporting and complaint management platform. Citizens can report local issues such as potholes, garbage overflow, drainage problems, water leakage, and broken streetlights. The municipal portal uses category and title rules to route reports, highlights possible duplicates and supports citizen review of completed work.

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
├── .env.example               # Template for environment variables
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
npm install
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

Run both servers. Vite proxies `/api` to FastAPI on 127.0.0.1 port 8000. The backend creates the schema on startup. The first feed is empty until members post. There is no external municipal or identity service.

- Register with a synthetic 12-digit ID beginning with `0000`. Never use real Aadhaar data. Choose a unique username starting with a letter and a password of 12–128 characters.
- Save the recovery code before continuing to login. Resetting a password rotates this code and revokes all sessions. Remember Me extends the session from 12 hours to 30 days.
- Reports require one to four JPEG, PNG or WebP images of at most 5 MB and 20 megapixels each. Photos are resized, re-encoded and stored in SQLite. Settings lets you add a public neighbourhood, bio and photo. Nearby discovery matches neighbourhood text in report locations.
- A report's bell subscribes to issue activity. Follow an author from their profile. Affected By shows neighbours who marked your reports.
## Authority portal

Start the API once to apply the additive SQLite schema. Local administrators can grant access to a registered test account using the following transaction from the repository root. Replace `staff_username` and choose an exact department name from `backend/app/workflow.py`. Use a dedicated staff account. A staff flag alone grants no authority access.

```sh
sqlite3 backend/data/civic.sqlite <<'SQL'
PRAGMA foreign_keys=ON;
BEGIN IMMEDIATE;
UPDATE citizens SET staff=1 WHERE handle='staff_username';
INSERT INTO authority_scope(citizen,department,supervisor,jurisdiction)
 SELECT id,'Roads and Infrastructure Department',0,'Chennai'
 FROM citizens WHERE handle='staff_username';
COMMIT;
SQL
```

Officers work within their department. A supervisor (supervisor=1) can change priority and assign staff within scope, with a mandatory recorded reason. The explicit department `*` grants cross-department access. Jurisdiction is a profile label. Demo and regular staff work in separate queues. Disable an account's authority access by setting its staff flag to 0. Profiles and citizen reports remain visible in the authenticated social feed.

Sign in at `/login`. The authority home is `/municipal/dashboard`. Management, individual tickets and Completed Issues open in separate tabs using the same HttpOnly session cookie. Use another browser profile for the citizen. Only the reporting citizen can confirm or reopen a resolution. Enter a reason in the feedback field to reopen. Resolution photos are uploaded with the confirmed work submission.

The Critical, High and Low queues have configurable targets of 24, 72 and 168 hours since submission. Set `CIVIC_TARGET_CRITICAL`, `CIVIC_TARGET_HIGH` or `CIVIC_TARGET_LOW` before starting the server. Existing Medium records retain their priority and appear under Low for Footpaths & Parks or Other, and High otherwise. Within a queue, score combines severity, safety and public facility keywords, affected residents and age in days. The detail page shows each contribution. No verified population density, coordinates or live AI predictions are available. Duplicate suggestions use category, locality and text overlap. CSV downloads exclude free text, resident identity, exact location and images.

## Storage and deployment

The backend reads `CIVIC_DATA` (default `backend/data`) and `CIVIC_HTTPS` from the process environment. Keep the SQLite database and generated `identity.key` private and backed up together. The key is needed for ID lookup, recovery and session tokens. The remaining variables in `.env.example` are reserved for future integrations.

For a hosted demo, serve the frontend build over HTTPS, enable history fallback to index.html, proxy same-origin `/api` requests to FastAPI, and set `CIVIC_HTTPS=1` for Secure cookies. JSON POSTs require the `X-Civic: 1` header. This build targets small communities. It refreshes a full feed snapshot on changes, focus and every 30 seconds. Add pagination, shared rate limiting and managed media storage before large deployments.

## Integration tests

Run in the activated backend environment. Tests use temporary SQLite storage.

```sh
pip install -r requirements-test.txt
python -m unittest discover -s tests -v
```

For the browser workflow run `npm run test:authority` from frontend after installing dependencies. It launches Chrome, a temporary API and a local Vite server with isolated SQLite data. It uses `backend/.venv/bin/python` by default. Set PYTHON to an absolute interpreter path if needed.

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

## Hackathon demo

Run `python -m app.seed_authority` in the activated backend environment. This includes the original `app.seed_demo` fixtures and adds two department officers and four reports. Reruns preserve existing reports and credentials. No fixtures are created at server startup.

- Open `backend/data/demo-credentials.txt` privately for the coordinator `demo_authority` and the 15 residents.
- Open `backend/data/authority-credentials.txt` for `demo_roads` and `demo_water`. Both files use the configured CIVIC_DATA directory and are excluded from Git.
- Use the coordinator to open Complaint Management and search for “Deep pothole near the school crossing”. Open the ticket, mark it viewed, start work, add a remark, then attach a fictional repair photo and enter resolution remarks. Confirm the submission.
- Sign in as `priya_sharma` in a private window. Review the notification and confirm or reopen. Check the authority archive and timeline.

All demo portraits, photos, classifications and department activity are fictional. No government service is contacted.
