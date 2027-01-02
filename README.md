# Society Snap

**Hack Smack | KAIROS 2027 | Sathyabama Institute of Science and Technology, Chennai**

[Open Society Snap](https://society-snap.vercel.app/) - [Sign in](https://society-snap.vercel.app/login) - [API health](https://civiconnect-xzhh.onrender.com/health) - [Deployment guide](docs/DEPLOYMENT.md)

Society Snap lets a resident report a street problem, neighbours show how many people it affects, and municipal staff document the repair. The resident who filed the report has the final say. They can confirm the work or reopen the complaint with a reason.

## Demo sign-in

Use the **username** field on the [login page](https://society-snap.vercel.app/login). Open the citizen and municipal accounts in separate browser profiles or use one normal and one private window. Tabs in the same profile share a session.

| Username | Demo password | What to try |
| --- | --- | --- |
| `priya_sharma` | `abc123456789` | Report an issue, inspect personal progress and review the affected residents on each report. |
| `demo_citizen_sb` | `abc123456789` | Participate as a second resident. React, comment, bookmark and follow. |
| `vikram_p` | `abc123456789` | Inspect a report awaiting citizen review. Look for `CC-00006` if its status has not changed. |
| `demo_roads` | `abc123456789` | Review road complaints, record progress and submit repair evidence. |
| `demo_water` | `abc123456789` | Compare the water team's queue with the roads queue. |
| `demo_authority` | `abc123456789` | Inspect supervisor controls, change priority with a reason and assign work. |

These are shared fictional accounts. Changes persist and other reviewers may see them. Use only fictional details and non-sensitive photographs. Leave existing examples intact. Use a report you create for any change, especially deletion. Use a separate test account for password recovery. The demo password is shared across roles, including privileged demo accounts. Keep this environment isolated from real residents and municipal records.

## Walkthrough for reviewers

### 1. File a complaint and keep its ticket number

Sign in as `priya_sharma` and open [Report an Issue](https://society-snap.vercel.app/report). Use a distinctive landmark so you can find the report again.

| Field | Sample entry |
| --- | --- |
| Title | Deep pothole at the east school crossing |
| Category | Road Damage & Potholes |
| Location | Demo School, East Gate, Chennai |
| Description | The broken surface spans the crossing beside the east gate. Pedestrians have to step into traffic. |
| Photo evidence | One to four different JPG, PNG or WebP photographs, up to 5 MB each |

Select files together or in batches. Try selecting five, remove one preview and add a replacement. Check the four previews before pressing **Submit Report**. Save the returned `CC-xxxxx` ticket number. Open **My Complaints** and verify the title, location, photos and status. The report should also appear in **Profile > My Reports**.

### 2. Show community impact without filing a second complaint

1. In a separate session, sign in as `demo_citizen_sb`. Open **Explore Issues** and search for the title or landmark.
2. Note the count. Press **I'm affected too** (**Affected** on mobile). The count should increase by one. Refresh and check that it stays selected. Press again to withdraw, then select it once more for the next step.
3. Comment on the report, reply to a comment, bookmark it and copy its share link. Check **Bookmarks** and open the link while signed in. Use **Follow** on the complaint for issue updates. Open the author's profile to follow the person separately.
4. Return to the reporter's session. Check **Notifications** and **Profile > Affected By**. Find the ticket by title, ID or participant name. Expand **View Affected Citizens** and check the second resident's name and reaction time. The list groups people by complaint.
5. Compare **View Progress** in both sessions. The reporter also has **View Complaint Details**. Another resident cannot delete the report, read its private conversation or decide whether the repair is complete.

### 3. Inspect routing, priority and possible duplicates

Sign in as `demo_roads`. Find the ticket under **Complaint Management**. If a report has been reassigned, use the supervisor account to inspect its department and officer.

- **Routing.** Check the category, department, original photographs and first timeline entries. The API applies category and title rules when a complaint is submitted.
- **Priority.** Open the ticket to inspect the queue score and its factors. Severity contributes 40, 25 or 5 points for Critical, High or Low. Safety terms add 30, a public facility adds 15, affected residents add up to 30 and age adds up to 14. Default targets are 24, 72 and 168 hours respectively.
- **Possible duplicates.** In a test dataset, create a second report with the same category and location and repeat two words such as `school` and `crossing`. Open an authority detail page and look for **Possible duplicates in this locality**. The comparison uses normalized locality, matching category and at least two shared words of five or more letters across the title and description. Staff decide whether the reports are related. The app keeps both tickets.
- **Supervisor review.** Use `demo_authority` to open **Supervisor controls**. Inspect department and officer choices. For a test ticket, enter a reason before changing priority or reassignment. Verify the change in its history and check the receiving team's queue.

### 4. Document the work and contact the reporter

1. As an authorized officer, open the ticket, choose **Mark as Viewed**, enter an inspection note and press **Add remark**. Choose **Start Work**.
2. Use **Contact Citizen** to start a private conversation. As the reporter, open **Chat with Authority** on the same complaint. Send a test reply and a non-sensitive image. Check that the other resident sees only the public discussion.
3. Add a description of the completed work and one to four resolution photographs. Select **Mark as Resolved** and confirm submission.
4. Verify **Awaiting Citizen Confirmation**. The officer has submitted evidence. The reporter still needs to decide whether the repair is satisfactory.

### 5. Verify the repair or reopen it

As the original reporter, open **My Complaints** and expand the ticket. Compare the initial evidence with the completion photos, officer remarks and timeline.

| Decision | Action | Expected result |
| --- | --- | --- |
| Work needs attention | Enter a reason under **Citizen feedback** and choose **Reopen complaint**. | The ticket returns to active work as **Reopened**. Earlier evidence stays in the history. |
| Work is satisfactory | Choose **Confirm resolved** after the officer submits proof. | The ticket becomes **Confirmed Resolved**. Check **Completed Issues** in the municipal session. |
| Leave a note | Enter feedback and choose **Add feedback** when available. | The comment appears in the complaint history. |

To see both paths on one ticket, reopen first, repeat the municipal work steps and then confirm the new proof. **Completed Issues** distinguishes work awaiting a decision from citizen-confirmed resolutions.

### 6. Check owner deletion

Create a disposable complaint. On your own post, choose the trash button labelled **Delete complaint**. Try **Cancel**, reload and verify it remains. Then choose **Confirm delete**. Check Home, My Complaints, Profile, saved reports and the municipal queue after refresh. The report should disappear. Deletion is available at every status to the reporting citizen. The backend records a deletion timestamp and retains the underlying audit history and stored evidence. There is no restore button in the app.

## Other features to check

| Screen | Review steps |
| --- | --- |
| Home | Filter by category, priority, status and locality. Switch between date order and **Most Affected Citizens**. Clear filters. Expand long descriptions and progress inline. |
| Explore Issues | Search titles, descriptions, categories and locations. Open a shared ticket link and check that it identifies the right report. |
| Notifications and Municipal Updates | Review reaction, comment and status alerts, mark notifications read and compare the latest departmental updates with the ticket timeline. |
| Profile | Compare report, active, resolved, reaction and following counts with the visible records. Inspect the latest and most supported complaints. Filter and sort My Reports. |
| Affected By and Following | Sort complaint groups by impact or recency. Expand and collapse a participant list. Search the following directory, open a profile and unfollow it. |
| Edit Profile and Settings | On a personal test account change the display name, bio, locality or photo. Reload and compare the public profile with the owner's view. |
| Public discussion | Post a comment, reply and remove your own test comment. Check deleted-comment history where authorized. |
| Municipal dashboard and Profile | Compare workload, pending work, cases in progress, solved cases and average completion time. Filter the management list and export CSV. Check that the export excludes resident identities, exact addresses, descriptions and photos. |
| Authentication | Register with a unique synthetic 12-digit ID starting with `0000`, a username of 3-24 characters starting with a letter and a 12-128 character password. Save the recovery code privately. Test logout, Remember Me and Forgot Password on your own account. Never enter a real Aadhaar number. |

## System architecture

| Layer | Implementation in this repository |
| --- | --- |
| Browser | React, TypeScript, Vite and Tailwind CSS on Vercel. React Router handles citizen and municipal routes. |
| API | Vercel rewrites `/api/*` to FastAPI on Render. Uvicorn runs the service. The API authenticates requests with HttpOnly cookies and checks role, ownership and jurisdiction. |
| Data | Supabase Auth and PostgreSQL hold accounts, complaints, reactions, events, comments, chat records, media metadata and notifications. Row-level security and server checks restrict access. |
| Photos | The browser uploads through short-lived S3 PUT URLs. The API verifies the objects. CloudFront serves public images and thumbnails. Private attachments use authorized, expiring links. |
| Updates | The client refreshes after actions, listens for inbox updates when available and checks visible signed-in tabs every 30 seconds. |

The KAIROS pitch proposes a future AWS deployment using Route 53, API Gateway, ECS Fargate, CloudFormation and CloudWatch. The current deployment uses Vercel and Render with S3, IAM and CloudFront for media. Classification and priority scoring are rule-based. The pitch sets targets of at least 85% classification accuracy and at most 10 seconds per classification. This repository does not establish measured results for either target. The complaint form accepts photographs only.

## Project structure

The tree shows the main application paths relative to the repository root. Open [the router](frontend/src/routes/AppRouter.tsx) to see which pages are active.

```text
frontend/
  public/                       Society Snap logo, illustrations and public assets
  src/
    components/
      feed/                     Shared cards, photo gallery, reactions, comments, progress and chat
      common/                   Shared avatars, search and navigation controls
      layout/                   Branding, desktop and mobile navigation
      ui/                       Reusable interface controls
    hooks/useCivicFeed.tsx      Session, dashboard state, pagination and mutations
    layouts/                    Public and authenticated page layouts
    pages/
      auth/                     Login, registration and recovery
      citizen/                  Feed, Explore, reporting, saved items and updates
        profile/                Impact, reports, affected citizens, following and editing
      municipal/                Queues, ticket details, proof and officer statistics
    routes/AppRouter.tsx        Routes and citizen/municipal access gates
    services/                   Supabase helpers
    types/                      Shared data types
    utils/                      API client, media upload and navigation
  tests/                        Playwright browser checks
  vercel.json                   Production API and single-page app rewrites
  vite.config.ts                Development proxy and public configuration
backend/
  app/
    main.py                     FastAPI startup, request limits, CORS and health
    api.py                      Login, feed, complaint actions, profiles and progress
    api_supabase.py             Database health and reference endpoints
    communication.py            Comments, replies and complaint conversations
    media.py                    Upload authorization and completion
    workflow.py                 Category and title rules
    performance.py              Scoped reads, caching and statistics
    core/                       Environment validation and Supabase clients
    services/                   S3, CloudFront and database helpers
  tests/                        API, workflow, login, media and permissions tests
database/
  migrations/                   Numbered SQL changes 001 through 012
  schema.sql                    Schema reference
  seed.sql                      Seed reference
infrastructure/aws/             S3 CORS, lifecycle and IAM configuration examples
docs/                           Deployment and team workflow guides
render.yaml                     Render backend service definition
```

## Local development

For a website review, use the hosted demo above. Running a separate instance requires Node.js 22, npm, Python 3.13, a configured Supabase project and AWS media resources. Use an isolated test project for development.

1. Copy [backend/.env.example](backend/.env.example) to `backend/.env` and [frontend/.env.example](frontend/.env.example) to `frontend/.env` if those files do not already exist.
2. Configure Supabase, a stable private identity hash secret, allowed origins, S3 and CloudFront on the server. Only the public Supabase URL, publishable key and API base belong in browser configuration. Keep service keys, real passwords and private environment files out of Git.
3. Review [the migrations](database/migrations/) against the database's migration history. Check communication support in 010, S3 metadata in 011 and legacy storage restrictions in 012. Do not reset or reseed an existing project. The hosted demo accounts are specific to the hosted dataset.
4. Start each service in its own terminal from the repository root.

**Backend on Windows PowerShell**

```powershell
cd backend
py -3.13 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000
```

**Frontend**

```sh
cd frontend
npm ci
npm run dev
```

Open [local Society Snap](http://localhost:5173) and [API health](http://127.0.0.1:8000/health). On macOS or Linux, use `python3 -m venv .venv` and `source .venv/bin/activate` for the backend. The development proxy sends `/api` to port 8000.

## Verification and troubleshooting

From `backend/` with the virtual environment active, run the focused tests.

```sh
python -m unittest tests.test_login tests.test_post_actions tests.test_profiles tests.test_performance tests.test_s3_storage tests.test_deployment
```

From `frontend/` with Chrome installed, check the production build and browser workflows.

```sh
npm run build
npm run test:feed
npm run test:profile
```

The browser tests simulate writes. The deployment check, `npm run test:deployment`, also needs the backend Python interpreter. See [deployment verification](docs/DEPLOYMENT.md#6-local-development-and-verification). Older SQLite fixtures and authority scripts are outside this Supabase workflow.

| Symptom | First check |
| --- | --- |
| Slow first visit or a gateway error | Check the API health link. A sleeping API instance can take time to start. Check My Complaints before resubmitting a report. |
| Login returns an untrusted origin error | Check that the backend's `CORS_ORIGINS` includes the exact frontend origin. |
| A photo upload fails before the report is sent | Check S3's rule for the frontend origin, PUT, Content-Type and Cache-Control. Compare [the CORS example](infrastructure/aws/s3-cors.json). Keep bucket public access blocked. |
| A photo uploads but its preview fails | Check the stored object and thumbnail keys, CloudFront origin access and the configured distribution domain. |
| Chat is missing | Verify the reporting account, assigned officer, whether staff started the thread and whether migration 010 is present. |
| One session replaces another | Use separate browser profiles for separate roles. |

## Hack Smack team

| Member | Contribution |
| --- | --- |
| S Sanjith Kumar | Team lead, backend and AWS integration |
| Sahana S | Frontend and FastAPI routes |
| Sai Vaishnavi S | Municipal dashboard and schemas |
| S Sreejith Nair | Deployment and decision logic |
| Sanjith S S | Database, migrations, models and authentication |

See [team Git workflow](docs/GIT_WORKFLOW.md) for branch and review conventions.
