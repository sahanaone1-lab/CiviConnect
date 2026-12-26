# Git Collaboration Workflow – CivicConnect

This guide explains how our 5-member team collaborates on **CivicConnect – Smart Complaint Management** using a single shared GitHub repository and separate feature branches.

Repository URL: `https://github.com/sahanaone1-lab/CiviConnect.git`

---

## Golden Rules

1. **Never push directly to `main`.** All changes enter `main` through a reviewed Pull Request (PR).
2. **Work only on your assigned feature branch.**
3. **Pull the latest `main` before starting new work** and before opening a PR.
4. **Never commit secrets.** Do not stage `.env`, API keys, tokens, passwords, certificates, or real personal/Aadhaar data.
5. **Communicate before editing shared files** (see [How to Avoid Editing the Same Files](#how-to-avoid-editing-the-same-files)).

---

## Branch Strategy & Team Ownership

| Branch | Owner | Primary Scope |
| --- | --- | --- |
| `main` | Team (PR-only) | Stable, verified, production-ready code |
| `feature/frontend` | Member 1 | Citizen UI, shared components, layouts, styling (`frontend/src/components/`, `frontend/src/pages/citizen/`, `frontend/src/hooks/`, `frontend/src/services/`, `frontend/src/layouts/`, `frontend/src/types/`, `frontend/src/utils/`) |
| `feature/backend` | Member 2 | FastAPI routes, schemas, core config, tests (`backend/app/api/`, `backend/app/schemas/`, `backend/app/core/`, `backend/tests/`, non-AI services) |
| `feature/database-auth` | Member 3 | Database schema, migrations, seed data, models, auth pages (`database/`, `backend/app/models/`, `frontend/src/pages/auth/`) |
| `feature/ai-engine` | Member 4 | AI prompts, embeddings, evaluation, AI service logic (`ai/`, `backend/app/services/classification.py`, `backend/app/services/duplicate_detection.py`, `backend/app/services/priority_engine.py`, `backend/app/services/department_router.py`) |
| `feature/municipal-dashboard` | Member 5 | Municipal staff/admin views & escalation UI (`frontend/src/pages/municipal/`, supporting municipal widgets) |

> **Tip:** Agree on exact shared interfaces (API endpoints, JSON request/response shapes, TypeScript types) in team chat or `docs/` before parallel implementation begins.

---

## 1. Clone the Repository

Each team member runs this **once** on their machine:

```bash
git clone https://github.com/sahanaone1-lab/CiviConnect.git
cd CiviConnect
```

Configure your own Git identity (replace with your name and GitHub email):

```bash
git config --global user.name "Your Name"
git config --global user.email "your-email@example.com"
```

After cloning, follow the setup instructions in [README.md](../README.md) to install frontend dependencies (`npm install`), create the Python virtual environment (`backend/.venv`), and copy `.env.example` to `.env`.

> **Note:** GitHub no longer accepts account passwords for Git over HTTPS. Authenticate using GitHub CLI (`gh auth login`), a Personal Access Token (PAT) stored in your OS credential helper, or an SSH key. Never save tokens inside the project folder or Git URLs.

---

## 2. Create and Switch Branches

First make sure you are on an up-to-date `main`:

```bash
git switch main
git pull origin main
```

Create your assigned feature branch and switch to it (run only **your own** command):

- **Member 1 (Frontend):**
  ```bash
  git switch -c feature/frontend
  ```
- **Member 2 (Backend):**
  ```bash
  git switch -c feature/backend
  ```
- **Member 3 (Database & Auth):**
  ```bash
  git switch -c feature/database-auth
  ```
- **Member 4 (AI Engine):**
  ```bash
  git switch -c feature/ai-engine
  ```
- **Member 5 (Municipal Dashboard):**
  ```bash
  git switch -c feature/municipal-dashboard
  ```

> If your branch already exists on GitHub, fetch and switch to it instead of `-c`:
> ```bash
> git fetch origin
> git switch feature/<your-branch-name>
> ```

Check which branch you are currently on at any time:

```bash
git branch
```

The branch marked with `*` is your active branch.

---

## 3. Pull the Latest `main` Changes

Do this **daily** and **before opening a Pull Request** so your branch stays compatible with merged work:

```bash
# 1. Save or commit your local changes first (or run `git stash` if unfinished)
git status

# 2. Fetch latest refs from GitHub
git fetch origin

# 3. Update local main
git switch main
git pull origin main

# 4. Switch back to your feature branch and merge main into it
git switch feature/<your-branch-name>
git merge main
```

We recommend `git merge main` rather than `rebase` for team beginners because it preserves history and avoids force-pushing.

If you stashed unfinished work in step 1, restore it with `git stash pop`.

---

## 4. Commit and Push Code

Check what changed before staging:

```bash
git status
git diff
```

Stage **only** the files you intended to change (avoid blindly running `git add .` if you have stray files):

```bash
git add path/to/file1 path/to/file2
```

Verify `.env` or secret files are **not** listed under "Changes to be committed" via `git status`.

Commit with a clear, descriptive message using a short prefix (`feat:`, `fix:`, `docs:`, `chore:`, `test:`, `refactor:`):

```bash
git commit -m "feat(frontend): add complaint submission form scaffold"
```

Push your feature branch to GitHub:

- **First time pushing this branch:**
  ```bash
  git push -u origin feature/<your-branch-name>
  ```
- **Subsequent pushes on the same branch:**
  ```bash
  git push
  ```

---

## 5. Create Pull Requests (PRs)

Once a meaningful piece of work is pushed and tested locally:

1. Pull the latest `main` into your branch (see [Section 3](#3-pull-the-latest-main-changes)) and re-verify:
   - Frontend builds cleanly: `cd frontend && npm run build`
   - Backend starts cleanly and `GET /health` returns `{"status": "ok"}`
2. Open the repository on GitHub: `https://github.com/sahanaone1-lab/CiviConnect`
3. Click **Compare & pull request** (or go to **Pull requests → New pull request**).
4. Set:
   - **Base branch:** `main`
   - **Compare branch:** `feature/<your-branch-name>`
5. Write a clear PR title and description including:
   - What changed and why
   - How you tested it
   - Any new environment variables added to `.env.example` or dependencies added
   - Screenshots (for UI changes)
6. Request a review from **at least one** teammate.
7. Address review feedback by committing and pushing to the **same** feature branch (the PR updates automatically).
8. After approval and passing checks, merge the PR on GitHub (prefer **Squash and merge** or **Create a merge commit** consistently across the team).
9. Back on your machine, update local `main` and merge it into your branch before continuing:
   ```bash
   git switch main
   git pull origin main
   git switch feature/<your-branch-name>
   git merge main
   ```

---

## 6. Resolve Merge Conflicts

A merge conflict happens when two branches edit the same lines of the same file. Git will pause the merge and list the conflicted files.

### Step-by-step resolution

1. Check which files have conflicts:
   ```bash
   git status
   ```
2. Open each conflicted file in Antigravity / your editor. Look for conflict markers:
   ```text
   <<<<<<< HEAD
   your current branch code
   =======
   incoming code from main
   >>>>>>> main
   ```
3. Discuss with your teammate if you are unsure which version should win. Edit the file to keep the correct combined code and **remove all three marker lines** (`<<<<<<<`, `=======`, `>>>>>>>`).
4. Test that the app still compiles and runs after your edits.
5. Stage the resolved files and finish the merge commit:
   ```bash
   git add path/to/resolved-file
   git commit -m "merge: resolve conflict with main"
   ```
6. Push your updated branch:
   ```bash
   git push
   ```

### Need to back out safely?

If a merge gets confusing and you want to start over before committing:

```bash
git merge --abort
```

---

## 7. How to Avoid Editing the Same Files

1. **Stick to your owned folders** listed in the [Branch Strategy & Team Ownership](#branch-strategy--team-ownership) table.
2. **Coordinate before modifying shared entry/config files:**
   - `frontend/src/App.tsx` (routing)
   - `frontend/package.json` & `frontend/package-lock.json`
   - `backend/app/main.py` (router registration)
   - `backend/requirements.txt`
   - `.env.example`
   - `docker-compose.yml`
   - `README.md`
3. **Keep modules small and separated:**
   - Member 2 & Member 3 add separate routers/models files rather than putting everything in `main.py`.
   - Member 1 & Member 5 build separate page/component files under `pages/citizen/` and `pages/municipal/`.
   - Member 4 puts AI logic inside `ai/` and the dedicated AI service modules rather than rewriting API route files.
4. **Open small, frequent PRs.** Smaller PRs are easier to review and far less likely to conflict than huge multi-week branches.
5. **Announce dependency changes.** If you add an npm or pip package, let the team know so everyone runs `npm install` or `pip install -r requirements.txt` after pulling `main`.
6. **Never edit lockfiles manually.** If `package-lock.json` conflicts, check out `main`'s copy (`git checkout --theirs frontend/package-lock.json`) and re-run `npm install` inside `frontend/`.

---

## Recommended GitHub Repository Settings (Repo Owner)

To enforce this workflow on GitHub:

1. Go to **Settings → Branches → Add branch protection rule** (or **Rules → Rulesets**).
2. Target branch: `main`.
3. Enable:
   - **Require a pull request before merging** (at least 1 approval)
   - **Require conversation resolution before merging**
   - **Block force pushes**
   - **Do not allow bypassing** (optional, once the team is comfortable)
4. Under **Settings → Collaborators**, invite all 4 teammates with **Write** access.
