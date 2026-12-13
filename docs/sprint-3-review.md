# Sprint 3 – Features & Polish: Review & Retrospective

**Sprint goal:** Go beyond the MVP with features a real help desk would use, make data persistent, polish the UI, and fix remaining bugs.

## Sprint review

| Story | Branch | Result |
|---|---|---|
| As a technician, I want tickets to survive restarts and redeploys | `feature/HEL-persistent-storage` | ✅ Firestore in production, memory locally |
| As a technician, I want to assign tickets to myself or a teammate | `feature/HEL-assign-notes` | ✅ Assignee field + "Me" button |
| As a technician, I want to add notes to a ticket | `feature/HEL-assign-notes` | ✅ Notes with author + time |
| As a manager, I want a history of what happened on a ticket | `feature/HEL-assign-notes` | ✅ Status/assignee/priority changes logged automatically |
| As a user, I want to categorize my issue | `feature/HEL-assign-notes` | ✅ Hardware / software / network / account / other |
| As a technician, I want to search and filter tickets | `feature/HEL-search-sort` | ✅ Search, 4 filters, 4 sort options |
| As a manager, I want quick numbers on the queue | `feature/HEL-search-sort` | ✅ Stats endpoint + clickable stat cards |
| As a technician, I want to edit tickets without leaving the list | `feature/HEL-ui-polish` | ✅ Slide-out detail drawer |
| As a user, I want the app to work on my phone | `feature/HEL-ui-polish` | ✅ Responsive layout |
| As a developer, I want bad requests handled cleanly | `fix/HEL-bug-fixes` | ✅ 2 crash bugs fixed with regression tests |
| As a developer, I want consistent code style enforced | `chore/HEL-linting` | ✅ ESLint in CI |

**By the numbers**
- Tests: 14 → **31**
- Pipeline: lint → test → Docker build + health check → deploy → smoke test
- Version bumped to **1.0.0**

### Bugs found and fixed
| Bug | Cause | Fix |
|---|---|---|
| Malformed JSON returned 500 | Body-parser errors hit the generic error handler | Return 400 with a clear message |
| `?q=a&q=b` crashed the list endpoint | Express turns repeated params into arrays | Coerce query params to single strings |
| Layout overflowed on phones | Grid columns defaulted to `min-width: auto` | `min-width: 0` on grid children |
| 💬 count included automatic events | Notes and events weren't distinguished | Entries tagged `event` vs `note` |

## Retrospective

### What went well
- Separating ticket logic from storage made adding Firestore low-risk: tests still run in memory, and the Firestore code is tested against a fake client
- The CI/CD pipeline from Sprint 2 meant every merge was tested and deployed automatically
- Writing a regression test for each bug fix

### What didn't go well
- **Couldn't deploy to Google Cloud.** Every Google account I have ended up with a closed billing account because of an outstanding balance I couldn't clear, so Cloud Run, Cloud Build and Firestore can't be enabled (`UREQ_PROJECT_BILLING_NOT_OPEN`). I gated the deploy job behind a `DEPLOY_ENABLED` variable so the pipeline stays green, and the setup script is ready to run the moment billing works.
- Couldn't run a Firestore emulator locally, so the real database is only exercised after deploying
- Some features grew bigger than planned (the detail drawer especially)

### What I'd do next
- Get billing sorted and run `scripts/setup-gcp.sh` to turn on automatic deploys
- Real login with roles (requester vs technician)
- Email notifications when a ticket is updated
- Database-side search for large ticket volumes
- End-to-end browser tests in CI
