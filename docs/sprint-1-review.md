# Sprint 1 – MVP: Review & Retrospective

**Sprint goal:** A working ticket tracker that shows the full workflow: feature branches, PRs, Docker and a cloud deploy.

## Sprint review

| Story | Result |
|---|---|
| Set up Express server with a health check | ✅ `feature/HEL-express-server` |
| Create, view, update and delete tickets through an API | ✅ `feature/HEL-ticket-api` |
| Simple dashboard to submit and track tickets | ✅ `feature/HEL-ticket-ui` |
| Containerize the app | ✅ `feature/HEL-docker` |
| Automated tests + CI on pull requests | ✅ `feature/HEL-tests-ci` (9 tests) |
| README with setup and AI usage | ✅ `docs/HEL-readme` |
| Deploy to Google Cloud Run | ⚠️ Attempted manually |

Six PRs merged into a protected `main`.

## Retrospective

**Went well**
- Small feature branches made each PR easy to review
- Splitting `app.js` from `server.js` made the API easy to test

**Didn't go well**
- Docker Desktop failed to start locally because of a WSL error
- The manual Cloud Run deploy ran into Google account/project permission problems

**Changes for Sprint 2**
- Automate deployment so it doesn't depend on my local setup
- Script the GCP setup instead of clicking through the console
