# 08 — Getting Started

For new engineers: clone the repo, get the three apps running, run the verification harness. About 15 minutes on a Mac with the prerequisites installed.

## 0. Prerequisites

You need these on your dev machine. Versions known to work:

| Tool | Version | Why | Install |
|---|---|---|---|
| macOS | 13+ (Apple Silicon recommended) | iOS build needs Xcode | — |
| Homebrew | latest | for Postgres | `brew.sh` |
| Postgres 17 | 17.x (NOT 16) | DB | `brew install postgresql@17` |
| Rust | stable (1.80+) | backend | `rustup.rs` |
| Node | 20+ (LTS) | admin + mobile | `nodejs.org` or `nvm` |
| pnpm | 10.x | monorepo | `npm install -g pnpm` |
| Xcode | 15+ | iOS build | App Store |
| Xcode CLT | latest | command-line tools | `xcode-select --install` |
| CocoaPods | latest | iOS native deps | `sudo gem install cocoapods` |
| JDK | 17 | Android build | `brew install openjdk@17` |
| Android Studio | latest | Android SDK | developer.android.com |

Quick check:

```bash
psql --version    # psql (PostgreSQL) 17.x
cargo --version   # cargo 1.80+
node --version    # v20.x or later
pnpm --version    # 10.x
xcodebuild -version  # Xcode 15.0+
```

## 1. Clone the repo

```bash
cd ~/Code
git clone <repo-url> tiktok
cd tiktok
```

The backend is a git submodule, so it clones as an empty directory on first checkout. Initialize it:

```bash
git submodule update --init --recursive
```

Verify:

```bash
ls backend/src/main.rs
```

## 2. Install dependencies

```bash
cd ~/Code/tiktok
make install
```

This runs:
- `cargo fetch` in `backend/`
- `pnpm install` in `admin/`
- `pnpm install` in `mobile/`

## 3. Start Postgres

The dev Postgres runs on `:5433` (not the default `:5432`) to avoid collisions.

```bash
make db-start
```

Confirm it's up:

```bash
make db-status
psql -U uriah -h localhost -p 5433 -d tiktok -c "select 1;"
```

If `psql` errors with `connection refused`, see [`11-runbook.md`](11-runbook.md) § "Postgres won't start".

## 4. Configure env

### Backend

The repo has `backend/.env.example`. For dev, copy it to `backend/.env`:

```bash
cp backend/.env.example backend/.env
```

The defaults are wired for the local dev DB. The only field you MUST set is `DATABASE_URL`; everything else has a local fallback.

### Admin

`admin/.env.local` exists with the dev defaults. No changes needed for local dev.

## 5. Run the three apps

Open three terminals.

**Terminal 1 — backend (port 3000):**

```bash
make backend
```

First run compiles (~2 min). Watch for `migrations applied` and `server listening on 0.0.0.0:3000`. The backend auto-applies any pending migrations on startup.

**Terminal 2 — admin (port 3001):**

```bash
make admin
```

Open `http://localhost:3001`. Log in with seed credentials (see below).

**Terminal 3 — mobile (optional, for the mobile app):**

```bash
make ios          # or `make android`
```

This boots the Metro bundler and the iOS simulator. First run will install the iOS pods (~75 pods, ~1 min).

## 6. Seed data (optional, for trying it out)

The test scripts in `tests/e2e/test_*.py` create their own fixtures. If you want a stable seed user for manual exploration:

```bash
# from repo root
TIKTOK_TEST_PASSWORD=$(cat /tmp/.tiktok_pwd) python3 tests/e2e/test_api.py
```

This creates Alice (`alice@example.com`) as a member of Acme Ltd with the password you wrote to `/tmp/.tiktok_pwd`.

## 7. Run the verification harness

```bash
make verify
```

This runs:

1. **Preflight**: checks backend on :3000, admin on :3001, `/tmp/.tiktok_pwd` exists
2. **Build phase**: `cargo build`, `cargo clippy -D warnings`, `cargo test`, `pnpm build` (admin), `pnpm tsc --noEmit` (mobile)
3. **E2E phase**: 12 Python test scripts that hit the live backend

Expected final output:

```
PASS: 16
FAIL: 0
ALL GREEN
```

(16 = 4 backend checks + 12 e2e suites. The 4 backend checks are: cargo build, clippy, cargo test, admin build. Mobile tsc is in the build phase too.)

If anything fails, see [`11-runbook.md`](11-runbook.md) § "Common errors".

## 8. What to read next

- [`09-day-to-day.md`](09-day-to-day.md) — the daily workflow: run, test, lint, debug
- [`02-architecture.md`](02-architecture.md) — how the three apps fit together
- [`03-database.md`](03-database.md) — if you'll touch the schema
- [`05-mobile-app.md`](05-mobile-app.md) / [`06-admin-app.md`](06-admin-app.md) — depending on what you'll work on

## Day-1 checklist

A reasonable end-of-day-1 state for a new engineer:

- [ ] All three apps run locally
- [ ] `make verify` is green
- [ ] You've logged into the admin and seen the org list
- [ ] You've logged into the mobile simulator and clocked in (with the placeholder selfie)
- [ ] You've opened a Postgres shell and SELECTed from `attendance_events`
- [ ] You've read [`01-product.md`](01-product.md) and [`02-architecture.md`](02-architecture.md)
- [ ] You've read [`09-day-to-day.md`](09-day-to-day.md) end-to-end
