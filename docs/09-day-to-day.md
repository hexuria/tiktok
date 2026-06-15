# 09 — Day-to-Day

The workflow you'll use 90% of the time: run, test, lint, debug, commit.

## Make targets

The `Makefile` at the repo root is the entry point for almost everything. Run `make help` for the full list.

### Run

| Target | What it does |
|---|---|
| `make backend` | `cargo run` in `backend/` (port 3000) |
| `make admin` | `pnpm dev` in `admin/` (port 3001) |
| `make ios` | Boot the iOS simulator and run the mobile app |
| `make android` | Boot the Android emulator and run the mobile app |
| `make mobile-start` | Start Metro bundler alone (no simulator) |

`make backend` will refuse to start if :3000 is already bound — see "Port-in-use" in [`11-runbook.md`](11-runbook.md).

### Database

| Target | What it does |
|---|---|
| `make db-start` | Start Postgres 17 on :5433 (idempotent) |
| `make db-stop` | Stop Postgres 17 |
| `make db-status` | Show whether Postgres is up |
| `make db-shell` | Open a psql shell |
| `make db-migrate` | Run `sqlx migrate run` (normally the backend does this at startup) |
| `make db-reset` | DROP + recreate the database (**DESTRUCTIVE** — prompts for confirmation) |

### Verify / test / lint

| Target | What it does | Time |
|---|---|---|
| `make verify` | Full: preflight + 4 builds + 12 e2e suites | ~3 min |
| `make verify-e2e` | Just the 12 Python e2e suites (no builds) | ~30 s |
| `make verify-build` | Just the 4 builds (no e2e) | ~2 min |
| `make test` | `cargo test` + `pnpm exec tsc --noEmit` (admin + mobile) | ~30 s |
| `make lint` | `cargo clippy -D warnings` + `pnpm exec tsc` (admin + mobile) | ~30 s |
| `make fmt` | `cargo fmt` | <5 s |

### Cleanup

| Target | What it does |
|---|---|
| `make kill-ports` | Kill any process holding :3000, :3001, :8081 (**DESTRUCTIVE** — silent) |
| `make clean` | `cargo clean` + `rm -rf .next node_modules` |
| `make clean-local-photos` | `rm -rf /tmp/tiktok-selfies` |
| `make nuke` | `clean` + clean-local-photos + `rm -rf backend/target` |

## The 12 e2e suites

`make verify-e2e` runs these Python scripts against the live backend. They live in `/tmp/test_*.py` (outside the repo, on purpose — they were created during the build of each feature and pinned to the running backend).

| # | Script | Coverage |
|---|---|---|
| 1 | `test_api.py` | Smoke: login, /me, orgs, slug validation |
| 2 | `test_anti_cheat.py` | VPN + location + impossible-travel |
| 3 | `test_work_sites.py` | Work site CRUD |
| 4 | `test_departments.py` | Department CRUD |
| 5 | `test_employees.py` | Employee CRUD |
| 6 | `test_photos.py` | Selfie upload |
| 7 | `test_attendance.py` | Clock in/out events + geofence |
| 8 | `test_attest.py` | Device attestation |
| 9 | `test_devices_reminders.py` | Push subscriptions + reminders |
| 10 | `test_invites.py` | Invite flow (create → peek → accept → login) |
| 11 | `test_liveness.py` | Selfie video upload + scoring |
| 12 | `test_reports.py` | Daily aggregate + CSV export |

To drill into a failure:

```bash
python3 /tmp/test_invites.py
```

The script prints the full traceback. **Note**: the e2e suite is not in the repo. If you lose `/tmp/test_*.py`, recreate them by following the request shapes in [`04-api.md`](04-api.md) (the suite is essentially a 1:1 codification of the API).

## Common dev tasks

### Add a backend route

1. Pick the module. There are 16: `auth`, `me`, `organizations`, `departments`, `employees`, `work_sites`, `attendance`, `photos`, `liveness`, `anti_cheat`, `devices`, `reminders`, `reports`, `invites`, `health`.
2. Edit `backend/src/routes/<module>.rs`:
   - Add the handler fn
   - Add the path + method to either `public_router()` (no auth) or `protected_router()` (auth + org membership)
3. If the route is org-scoped, the path must be `/api/v1/organizations/{org_id}/...` so the middleware can extract the org ID. Use `Extension<AuthUser>` to read the JWT user.
4. Add a test in `/tmp/test_<module>.py` (or extend an existing one).
5. Run:
   ```bash
   cd backend
   cargo build
   cargo clippy --all-targets --locked -- -D warnings
   cargo test
   cd ..
   make verify
   ```
6. Update [`docs/04-api.md`](04-api.md) in the same PR.

### Add a DB migration

See [`03-database.md`](03-database.md) § "How to add a migration".

### Add a mobile screen

1. Create `mobile/src/screens/MyNewScreen.tsx`.
2. Add the route to `RootStackParamList` in `mobile/src/navigation.ts`.
3. Add the `<Stack.Screen>` in `mobile/App.tsx` (decide whether it goes in the `token == null` branch, the `token != null` branch, or the always-available `AcceptInvite` branch).
4. Run:
   ```bash
   cd mobile
   pnpm exec tsc --noEmit
   ```
5. Reload the simulator (Cmd-R on iOS, R-R on Android).

### Add an admin page

1. Create `admin/src/app/<route>/page.tsx` (must be `"use client"`).
2. Use `useEffect` to fetch via `apiGet` from `@/lib/api`.
3. Wrap in `<NavShell>` (from `@/components/NavShell`).
4. Run:
   ```bash
   cd admin
   pnpm exec tsc --noEmit
   ```

### Debug a failing e2e

1. Find the script: `ls /tmp/test_*.py | xargs grep -l "<feature>"`.
2. Run it standalone: `python3 /tmp/test_<feature>.py`.
3. Read the traceback. Most failures are:
   - **401 / 403**: missing or wrong JWT, or missing org membership
   - **409**: trying to create a duplicate (slug, invite, etc.)
   - **400**: validation error (bad shape)
   - **500**: server error — check `/tmp/backend.log`
4. If it's a 500, the backend log usually says exactly what failed. `tail -50 /tmp/backend.log`.

### Look at backend logs

```bash
tail -f /tmp/backend.log
```

The backend uses `tracing` with `tracing-subscriber`; in dev mode the format is human-readable. For JSON logs (better for grep), set `RUST_LOG=info` and rebuild.

### Look at Postgres

```bash
make db-shell
```

Useful queries:

```sql
-- recent events
select id, organization_id, employee_id, event_type, captured_at, verdict
from public.attendance_events
order by captured_at desc
limit 20;

-- membership check (debug "I should be a member of this org but 403")
select * from public.organization_memberships
where user_id = '<user-uuid>' and organization_id = '<org-uuid>';

-- pending invites
select * from public.invitations
where status = 'pending' and expires_at > now();
```

### Reset the database

```bash
make db-reset    # prompts for confirmation
```

This drops and recreates the `tiktok` database, then re-applies all migrations. All seed data is lost.

### Test the deep link

```bash
# iOS
xcrun simctl openurl booted "tiktokattendance://invite/abc123"

# Android
adb shell am start -a android.intent.action.VIEW -d "tiktokattendance://invite/abc123"
```

You need a valid invite token from `make db-shell` to land on a real invite. `abc123` will hit the GET /invites/{token} which 404s, but you'll see the navigation work.

### Commit

```bash
# from repo root
git status
git diff
git add <files>
git commit -m "<imperative subject>

<body explaining what and why>"
```

The repo's commit style:

- Short, imperative subject (50 chars or less)
- Optional body wrapped at 72 chars
- No scope prefix (`feat:`, `fix:`) — just the action
- Examples: "Enforce org-membership auth and split public/protected routers", "Wire mobile deep links for invite flow", "Slim iOS native deps and add missing RN 0.76 devDeps"

## Pre-PR checklist

Before you open a PR:

- [ ] `make verify` is green
- [ ] `cargo clippy -D warnings` is clean
- [ ] `pnpm exec tsc --noEmit` is clean in both `admin/` and `mobile/`
- [ ] Any new routes are documented in `docs/04-api.md`
- [ ] Any schema changes have a migration + an update to the entity diagram in `docs/03-database.md`
- [ ] The PR description explains the user-visible change and any rollout notes
