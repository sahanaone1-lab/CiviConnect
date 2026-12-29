# CivicConnect – Smart Complaint Management

CivicConnect is a smart civic issue reporting and complaint management platform. Citizens can report local issues such as potholes, garbage overflow, drainage problems, water leakage, and broken streetlights. In later phases, the platform will use AI to classify complaints, assign priorities, detect duplicates, and route tickets to the appropriate municipal department.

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
- A local database administrator can grant municipal access to an existing test account. Run the following from the project root after replacing `staff_username` with the registered lowercase username. Refresh the page to see the municipal navigation.

```sh
sqlite3 backend/data/civic.sqlite "UPDATE citizens SET staff=1 WHERE handle='staff_username'"
```

## Storage and deployment

The backend reads `CIVIC_DATA` (default `backend/data`) and `CIVIC_HTTPS` from the process environment. Keep the SQLite database and generated `identity.key` private and backed up together. The key is needed for ID lookup, recovery and session tokens. The remaining variables in `.env.example` are reserved for future integrations.

For a hosted demo, serve the frontend build over HTTPS, enable history fallback to index.html, proxy same-origin `/api` requests to FastAPI, and set `CIVIC_HTTPS=1` for Secure cookies. JSON POSTs require the `X-Civic: 1` header. This build targets small communities. It refreshes a full feed snapshot on changes, focus and every 30 seconds. Add pagination, shared rate limiting and managed media storage before large deployments.

## Integration tests

Run in the activated backend environment. Tests use temporary SQLite storage.

```sh
pip install -r requirements-test.txt
python -m unittest discover -s tests -v
```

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

Run `python -m app.seed_demo` once in the activated backend environment. This local administrator command creates 15 fictional residents, one demo coordinator, 15 reports and the associated interactions and updates. Reruns leave existing records and credentials alone. A conflicting username stops the initial import. No data is seeded at server startup.

Open `backend/data/demo-credentials.txt` locally for the generated passwords. Keep this file private. It is excluded from Git. When using a custom CIVIC_DATA directory, use the same directory for seeding and serving.

1. Sign in as `priya_sharma`. Check My Complaints for the water leak awaiting confirmation. Open it to compare the original photo and the completion photo on the timeline.
2. To demonstrate the full workflow, submit a new Footpaths & Parks complaint using `backend/demo_media/d2.jpg`. Copy the ticket ID.
3. In a separate private browser window, sign in as `demo_authority`. Open Complaint Management, search for the ticket, publish work updates and choose Work completed. Attach `backend/demo_media/d3.jpg` and publish the confirmation request.
4. Return to Priya’s window. Open Notifications and select the new alert. Review the photo, leave feedback and confirm or reopen.

Only demo accounts generate simulated cases. The demo coordinator can manage all six simulated departments and cannot update regular complaints. The classifier uses category and title examples, not live computer vision. Confidence values and officer activity are fictional. All demo portraits and issue photos are synthetic.
