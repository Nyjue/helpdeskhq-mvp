# HelpDeskHQ

[![CI/CD](https://github.com/Nyjue/helpdeskhq-mvp/actions/workflows/ci.yml/badge.svg)](https://github.com/Nyjue/helpdeskhq-mvp/actions/workflows/ci.yml)

An IT help desk ticket tracker. Users submit tickets, and technicians assign, work, and close them, with a full activity history on every ticket.

Built as the final project for my Software Development course across three sprints.

| | |
|---|---|
| **Live app** | Not deployed: blocked by a Google Cloud billing issue (see [Deployment status](#deployment-status)) |
| **Jira** | https://nyjue.atlassian.net (project `HEL`) |
| **Confluence** | _add your space URL here_ |

![Dashboard](docs/screenshots/dashboard.png)

![Ticket detail](docs/screenshots/ticket-detail.png)

---

## Features

**Tickets**
- Create tickets with a title, description, category (hardware, software, network, account, other), priority and requester
- Edit any field from a slide-out detail panel
- Move tickets through **Open → In progress → Closed**
- Assign tickets to a technician, or click **Me** to take one
- Add notes to a ticket (what you tried, next steps)
- Automatic activity history for status, assignee and priority changes
- Delete with confirmation

**Finding work**
- Search across titles, descriptions, people and ticket numbers (`#12`)
- Filter by status, priority, category, and assignee (me / unassigned)
- Sort by newest, oldest, priority or recently updated
- Stat cards (open, in progress, high-priority open, unassigned, average time to close) that double as one-click filters

**Under the hood**
- Tickets persist in **Firestore** in production, and in memory for local dev and tests
- REST API with input validation and clear JSON errors
- Responsive layout down to phone width; keyboard-friendly (Enter opens a ticket, Esc closes it)

## Tech stack

| Layer | Tool |
|---|---|
| Backend | Node.js 20, Express |
| Frontend | HTML, CSS, vanilla JavaScript |
| Database | Google Cloud Firestore (memory store locally) |
| Testing | Node's built-in test runner, built-in coverage |
| Linting | ESLint 9 |
| Container | Docker |
| CI/CD | GitHub Actions |
| Hosting | Google Cloud Run |
| Auth to GCP | Workload Identity Federation (no stored keys) |
| Planning / docs | Jira, Confluence |

## Architecture

```
Browser (public/)  ──HTTP──►  Express app (src/app.js)
                                 │
                                 ├── /api/health
                                 └── /api/tickets  (src/routes/tickets.js: validation)
                                          │
                                   Ticket store (src/store/index.js: business logic)
                                          │
                          ┌───────────────┴───────────────┐
                    memory.js (dev/tests)          firestore.js (production)
```

The store logic (filters, activity history, stats) is separate from storage, so the same code runs against memory or Firestore. `STORAGE=firestore` switches backends.

## Project structure

```
helpdeskhq-mvp/
├── src/
│   ├── app.js               # Express app, health check, error handling
│   ├── server.js            # Starts the server, seeds demo data
│   ├── routes/tickets.js    # /api/tickets endpoints + validation
│   └── store/
│       ├── index.js         # Ticket logic: filters, history, stats
│       ├── memory.js        # In-memory backend
│       └── firestore.js     # Firestore backend
├── public/                  # Frontend (index.html, styles.css, app.js)
├── tests/                   # 31 API, store and Firestore-backend tests
├── scripts/setup-gcp.sh     # One-time GCP + GitHub secrets setup
├── docs/                    # Sprint reviews, screenshots
├── .github/workflows/ci.yml # CI/CD pipeline
├── Dockerfile
└── docker-compose.yml
```

## Run it locally

Requires Node.js 20+.

```bash
git clone https://github.com/Nyjue/helpdeskhq-mvp.git
cd helpdeskhq-mvp
npm install
npm start
```

Open http://localhost:8080. Data is kept in memory locally and resets when you restart.

| Command | What it does |
|---|---|
| `npm start` | Start the app |
| `npm run dev` | Start with auto-restart on file changes |
| `npm test` | Run the test suite |
| `npm run test:coverage` | Run tests with a coverage report |
| `npm run lint` | Lint the code |

### With Docker

```bash
docker build -t helpdeskhq .
docker run -p 8080:8080 helpdeskhq
# or
docker compose up --build
```

### Environment variables

| Variable | Default | Description |
|---|---|---|
| `PORT` | `8080` | Port to listen on (Cloud Run sets this) |
| `STORAGE` | `memory` | `firestore` to use Firestore |
| `SEED_DATA` | `true` | Set `false` to skip demo tickets (only seeds an empty store) |
| `APP_VERSION` | `dev` | Commit SHA shown in `/api/health` (set by CI) |

## Deployment status

The app is fully containerized and the deploy pipeline is built, but it **is not live on Google Cloud**. Every Google account I tried has a billing account that Google closed over an outstanding balance, and Cloud Run won't enable without open billing (`UREQ_PROJECT_BILLING_NOT_OPEN`).

What's in place and ready to go once billing works:
- `scripts/setup-gcp.sh` sets up the project, the deploy service account, Workload Identity Federation, Firestore and the GitHub secrets in one command
- The `Deploy to Cloud Run` job in CI is gated on the `DEPLOY_ENABLED` repo variable, so it's **skipped** (not failing) until setup runs
- Lint, tests and the Docker build + container health check run on every PR and push, and all pass

To run it yourself: `npm install && npm start`, or `docker compose up --build`.

## CI/CD pipeline

`.github/workflows/ci.yml` runs on every pull request and every push to `main`:

```
PR / push ──► Lint + test (with coverage) ──► Build Docker image + health check
                                                          │
                                   main only ─────────────┴──► Deploy to Cloud Run ──► Smoke test live URL
```

1. **Lint and test**: ESLint, then 31 tests with a coverage report
2. **Build Docker image**: builds the image, runs it, checks `/api/health`
3. **Deploy to Cloud Run** (main only, once `DEPLOY_ENABLED` is set): keyless auth through Workload Identity Federation, deploys from source, then smoke-tests the live URL and posts it in the job summary

`main` is branch-protected, so every change goes through a PR and the pipeline.

### One-time cloud setup

```bash
gcloud auth login
bash scripts/setup-gcp.sh <GCP_PROJECT_ID>
```

This enables the APIs, creates a deployer service account, sets up Workload Identity Federation for this repo, creates the Firestore database, and saves the GitHub secrets (`GCP_PROJECT_ID`, `WIF_PROVIDER`, `WIF_SERVICE_ACCOUNT`) and the `STORAGE=firestore` variable.

## API

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Status, deployed version and storage backend |
| GET | `/api/tickets` | List tickets. Query: `status`, `priority`, `category`, `assignee` (empty = unassigned), `q`, `sort` (`newest`, `oldest`, `priority`, `updated`) |
| GET | `/api/tickets/stats` | Counts by status, priority and category; open high-priority; unassigned; avg resolution hours |
| GET | `/api/tickets/:id` | Get one ticket with its activity history |
| POST | `/api/tickets` | Create: `{ title, description?, category?, priority?, requester?, assignee? }` |
| PATCH | `/api/tickets/:id` | Update any field; include `updatedBy` to credit the change |
| POST | `/api/tickets/:id/notes` | Add a note: `{ text, author? }` |
| DELETE | `/api/tickets/:id` | Delete a ticket |

Errors always come back as JSON: `{ "errors": ["..."] }` with a 400, 404, 413 or 500 status.

```bash
curl -X POST http://localhost:8080/api/tickets \
  -H "Content-Type: application/json" \
  -d '{"title":"Cannot connect to VPN","priority":"high","category":"network","requester":"jsmith"}'
```

## Development process

The project ran as three sprints in Jira:

| Sprint | Goal | Docs |
|---|---|---|
| 1 | MVP: core ticket features, Docker, first deploy | [Sprint 1](docs/sprint-1-review.md) |
| 2 | CI/CD: automated tests and deployment to Cloud Run | [Sprint 2](docs/sprint-2-review.md) |
| 3 | Features beyond the MVP, persistence, polish, bug fixes | [Sprint 3](docs/sprint-3-review.md) |

**Git workflow**
- `main` is protected; all work goes through pull requests
- Branches are named for the Jira work: `feature/HEL-*`, `fix/HEL-*`, `docs/HEL-*`, `chore/HEL-*`
- The pipeline must pass before merging; merges deploy automatically

## AI tool usage

The course is about using modern development tools, AI included. This is how I used them:

| Tool | What I used it for |
|---|---|
| **Claude** | Generated most of the code across all three sprints: Express API, storage layer, frontend, tests, Dockerfile, GitHub Actions workflow and GCP setup script. Also drafted the README, sprint reviews and Confluence pages. |
| **GitHub Copilot** | _fill in if you use it_ |

**How I worked with it**
- Every change went through its own branch and PR, so each AI-assisted change was reviewed and tested by the pipeline before merging
- Commits made with AI help include a `Co-Authored-By` trailer, so the history shows where AI was involved
- I ran the app, deployed it, and checked it in the browser myself

**Where AI got it wrong or needed fixing**
- The first test script (`node --test tests/`) failed on Node 22 and had to be changed to `node --test`
- The first version of the redesigned dashboard overflowed off-screen on phones; fixed with `min-width: 0` on the grid columns
- The activity count first counted automatic status changes as "comments"; fixed by tagging entries as `event` or `note`
- Edge cases (malformed JSON, repeated query params) crashed with a 500 until they were caught in testing and fixed in `fix/HEL-bug-fixes`

## Known limitations / future work

- No login: "You are" is a name field, not real authentication
- No email notifications to requesters
- Search filters in the app rather than in the database, which is fine for a help desk's volume but wouldn't scale to very large datasets

## Author

Nyjuel Bennett, Newberry College
