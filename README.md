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
│   │   └── main.py            # FastAPI entry point (GET /health)
│   ├── tests/                 # Backend unit and integration tests
│   └── requirements.txt
├── database/
│   ├── migrations/            # Database migration files
│   ├── schema.sql             # Database schema placeholder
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

- **Node.js** 18+ (tested with Node 22) and **npm**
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

## Environment Variables

Copy `.env.example` to `.env` before configuring external services in future phases:

```bash
cp .env.example .env
```

Never commit `.env` or real secrets to Git. Key variables listed in `.env.example`:

| Variable | Purpose |
| --- | --- |
| `APP_NAME`, `APP_ENV`, `DEBUG` | General application settings |
| `BACKEND_HOST`, `BACKEND_PORT`, `CORS_ORIGINS` | FastAPI server host, port, and allowed frontend origins |
| `VITE_API_BASE_URL` | Backend API base URL consumed by the Vite frontend |
| `DATABASE_URL` | Database connection string (later phase) |
| `SECRET_KEY`, `ACCESS_TOKEN_EXPIRE_MINUTES` | Authentication token configuration (later phase) |
| `OPENAI_API_KEY` | API key for AI classification/embedding features (later phase) |
| `S3_BUCKET_NAME`, `S3_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Object storage settings for complaint attachments (later phase) |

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

## Current Phase

This repository is initialized for **Phase 1**: folder layout, Git setup, React + TypeScript + Tailwind CSS frontend scaffold, and minimal FastAPI backend with a `/health` endpoint. Application features, authentication, database integration, and AI services will be built in subsequent phases.
