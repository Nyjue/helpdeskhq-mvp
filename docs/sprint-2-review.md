# Sprint 2 – CI/CD Automation: Review & Retrospective

**Sprint goal:** Every code change is tested automatically, and every merge to `main` deploys to Google Cloud Run with no manual steps.

## Sprint review

### What got done
| Story | Result |
|---|---|
| As a developer, I want tests to run on every PR so broken code can't be merged | ✅ CI runs on every PR and push |
| As a developer, I want more test coverage so I can trust the pipeline | ✅ 9 → 14 tests, ~97% line coverage, coverage report in CI |
| As a developer, I want the Docker image verified in CI | ✅ CI builds the image, starts the container and checks `/api/health` |
| As a developer, I want merges to `main` to deploy automatically | ⚠️ Deploy job built (`deploy-cloudrun`), blocked by GCP billing (see Sprint 3) |
| As a developer, I want deployments to be secure | ✅ Keyless auth with Workload Identity Federation (no JSON keys in GitHub) |
| As a developer, I want to know a deploy actually worked | ⚠️ Smoke test step built; runs once deploys are unblocked |
| As a developer, I want GCP setup to be repeatable | ✅ `scripts/setup-gcp.sh` sets up IAM, WIF, Firestore and GitHub secrets |

### Pipeline
```
PR opened ──► Run tests (+coverage) ──► Build Docker image + health check
                                                    │
merge to main ─────────────────────────────────────►├──► Deploy to Cloud Run ──► Smoke test live URL
```

### Demo
- Open a PR → watch the **Run tests** and **Build Docker image** checks
- Merge → the **Deploy to Cloud Run** job runs and posts the live URL in the job summary
- `GET /api/health` shows the commit `version` that's live

## Retrospective

### What went well
- Splitting the app (`app.js`) from the server (`server.js`) in Sprint 1 made testing easy
- AI tools sped up writing tests and the workflow YAML a lot
- Feature branches + PRs kept each change small and easy to review

### What didn't go well
- Docker Desktop wouldn't start locally because of a WSL error (`wsl --update` failed). Worked around it by letting CI build and run the container instead.
- Mixed up Google accounts: gcloud was logged in with a different account than the Cloud Console, which caused "permission denied" on deploy.
- The Sprint 1 Cloud Run deploy was manual and easy to get wrong.

### What we'll do differently
- Check `gcloud auth list` and `gcloud config list` before doing anything in GCP
- Script one-time setup (`setup-gcp.sh`) instead of clicking through the console
- Let the pipeline handle deploys so they're the same every time

### Action items for Sprint 3
- Persist tickets (they currently reset when Cloud Run restarts)
- Add features beyond the MVP: assigning tickets, notes, search/sort, editing
- Polish the UI and fix remaining bugs
