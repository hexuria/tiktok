# Setup

Everything you need to get the monorepo running, plus the API keys
that are real and the ones you can leave as-is for local dev.

## 0. Quick start

```bash
cd ~/Code/tiktok
make install           # pnpm install in admin + mobile, cargo deps in backend
make db-start          # ensure Postgres 17 is running on :5433
make backend           # terminal 1: backend on :3000
make admin             # terminal 2: admin on :3001
make verify            # terminal 3: runs all 12 e2e suites + builds
```

If `make verify` is all green, everything works. The full run takes
~3 minutes (Rust clippy is the slow part).

## 1. Prerequisites (already on your machine)

| Tool          | Version | Why                          |
|---------------|---------|------------------------------|
| macOS         | 26+     | you have this                |
| Homebrew      | latest  | for Postgres                 |
| Postgres 17   | running on :5433 | mobile + backend DB |
| Rust          | stable  | backend                      |
| Node 18+      | -       | admin + mobile               |
| pnpm          | 10.x    | monorepo uses pnpm           |
| Xcode 15+     | -       | mobile iOS (only if building)|
| CocoaPods     | -       | mobile iOS native deps       |

You already have all of these. Just make sure Postgres 17 is running:

```bash
make db-start
```

The data is in `/opt/homebrew/var/postgresql@17/`. The role `uriah`
has no password (we connect via `trust` on localhost).

## 2. Environment variables

There are three env files in the project:

```
backend/.env    # required
admin/.env      # optional
mobile/         # no .env; the API base is hardcoded in src/api.ts
```

### `backend/.env` (required)

```dotenv
# --- Database ---
DATABASE_URL=postgres://uriah@localhost:5433/tiktok

# --- HTTP ---
SERVER_ADDR=0.0.0.0:3000

# --- JWT ---
# 32+ bytes of random. Change this in production.
JWT_SECRET=dev-secret-please-rotate-in-prod
JWT_ACCESS_TTL_SECONDS=86400

# --- Cloudflare R2 (optional for MVP) ---
# R2 is used to store selfies + liveness videos. If you don't fill
# these in, the backend falls back to writing to /tmp/tiktok-selfies
# and /tmp/tiktok-liveness/ for local development. Nothing else breaks.
R2_BUCKET=attendance-selfies
R2_ACCOUNT_ID=replace-me
R2_ACCESS_KEY_ID=replace-me
R2_SECRET_ACCESS_KEY=replace-me

# --- Anti-cheat (optional) ---
# IP_INTEL_PROVIDER controls VPN/hosting detection:
#   heuristic (default) - no external API, conservative
#   ipinfo               - calls ipinfo.io (free tier: 50k req/month, no key)
#   ipapi                - calls ipapi.co (free tier: 1k req/day, no key)
#
# When set to a non-heuristic provider, add *_TOKEN env vars if your
# plan needs them (e.g. IPINFO_TOKEN=...).
IP_INTEL_PROVIDER=heuristic
```

### `admin/.env` (optional)

```dotenv
# URL the admin's API client points at. Defaults to http://localhost:3000
# when unset. Set this to the LAN IP of your dev box when testing from
# a real device.
NEXT_PUBLIC_API_BASE=http://localhost:3000
```

### Mobile (no env file)

`src/api.ts` auto-selects the right base URL at build time:

```ts
const API_BASE =
  Platform.OS === "ios" ? "http://localhost:3000"
                         : "http://10.0.2.2:3000";
```

For a real device, edit that line to your dev box's LAN IP.

## 3. API keys you actually need to get

The "real" stack of third-party services you'll want for production
deployment. Everything else is dev-only fallbacks.

| Service                          | Needed for             | Free tier | Setup |
|----------------------------------|------------------------|-----------|-------|
| Cloudflare R2                    | selfie / liveness storage | 10GB / month | https://dash.cloudflare.com/?to=/:account/r2 |
| ipinfo.io OR ipapi.co            | VPN detection (real)   | 50k-1k req/day | https://ipinfo.io (no key needed)  |
| Apple Developer Account          | App Attest + APNs (iOS) | $99/year | https://developer.apple.com/programs/ |
| Google Play Console              | Play Integrity (Android) | $25 one-time | https://play.google.com/console |
| iProov / Onfido / FaceTec        | real liveness check    | enterprise pricing | sales-led |

You do NOT need any of these for the scaffold to work. The defaults
fall back gracefully to local storage + heuristic checks.

## 4. Where to put each key

| Key                          | Where                                            |
|------------------------------|--------------------------------------------------|
| R2 account ID                | `backend/.env` -> `R2_ACCOUNT_ID`                |
| R2 access key                | `backend/.env` -> `R2_ACCESS_KEY_ID`             |
| R2 secret                    | `backend/.env` -> `R2_SECRET_ACCESS_KEY`         |
| ipinfo token (optional)      | `backend/.env` -> `IPINFO_TOKEN`                 |
| Apple App Attest team ID     | baked into iOS native project (Xcode)            |
| Apple APNs key               | backend service account (not in repo)            |
| Google Play Integrity key    | baked into Android native project (Gradle)       |
| Liveness SDK key             | backend env, when you wire iProov/Onfido         |

The current `backend/.env` has placeholder R2 values (`replace-me`).
Leave them until you actually want to test R2 upload.

## 5. First-run sanity check

```bash
make verify
```

Expected output (last 5 lines):

```
PASS: 16
FAIL: 0
ALL GREEN
```

If you see FAIL, the summary lists which suite failed. Run that one
script in isolation for the full traceback:

```bash
python3 /tmp/test_invites.py
```

The test scripts are not part of the repo (they live in `/tmp/`); they
were created during the build of each feature and pinned to the running
backend. Treat them as the "manual QA harness".

## 6. Re-running the test suite

```bash
make verify          # full build + 12 e2e suites
make verify-e2e      # 12 e2e suites only (fast, ~30s)
make verify-build    # builds only (no e2e)
```

Each suite creates + cleans its own fixture data (employees, invites,
liveness frames, etc.). They can be re-run idempotently.

## 7. Common issues

### "Address already in use (os error 48)" when running `make backend`

Another backend is already on :3000. The Makefile has a port guard
that explains this; use `make status` to see what's bound, then
`pkill -f target/debug/backend` to free the port.

### "Makefile:32: *** extraneous `endef`. Stop."

The Makefile was hand-edited at some point. Run `git checkout Makefile`
to recover, then re-apply your env tweaks.

### "no `Multipart` in `extract`"

Old `cargo` build cache. `cargo clean -p backend && cargo build`.

### "ECONNREFUSED 127.0.0.1:5433"

Postgres 17 isn't running. `make db-start`.

### "permission denied for schema public"

The migration is owned by a different role. Re-run as `uriah`:

```bash
psql -U uriah -h localhost -p 5433 -d tiktok -c "drop schema public cascade; create schema public;"
cd backend && sqlx migrate run
```

## 8. What's not yet wired

These are real for production but optional for the dev workflow:

- [ ] Real liveness SDK (iProov/Onfido/FaceTec) — `stub_liveness_score`
      in `backend/src/routes/liveness.rs` is the swap point
- [ ] Real iOS App Attest verification (the backend validates the
      shape; the crypto check needs Apple's root certificate +
      `team_id` env var)
- [ ] Real Android Play Integrity token verification (calls
      `https://playintegrity.googleapis.com/v1/...:decodeIntegrityToken`
      with a service-account JSON)
- [ ] R2 upload path (the local-fs fallback works; the R2 path
      is stubbed in `liveness.rs::put_to_r2`)
- [ ] APNs / FCM push delivery (the outbox + scheduled reminders
      are in place; the actual notification send is a no-op)
- [ ] Universal Links (`https://tiktokattendance.com/invite/<token>`
      → app) — needs a real domain, `apple-app-site-association`, and
      `assetlinks.json`. The custom scheme (`tiktokattendance://`) is
      wired and works for email/SMS invite links.
- [ ] `super_admin` role — present in the `org_role` enum, the mobile
      types, the API spec, and the middleware role allowlist, but no
      route currently grants it any power. Reserved for the future
      platform-level admin feature (cross-org management, billing).
      Today the highest per-org role (`owner`) is what admins get.

### Recently wired

- [x] iOS build — `mobile/ios/Podfile` carries a
      `-Wno-error=non-modular-include-in-framework-module` workaround
      for RN 0.76 + Xcode 16. Verified with `xcodebuild ... -sdk
      iphonesimulator` reaching `** BUILD SUCCEEDED **`. The upstream
      fix lands in RN 0.78+, at which point the workaround can be
      removed.
- [x] Mobile deep links — `tiktokattendance://invite/<token>` opens
      the `AcceptInvite` screen via React Navigation's `linking`
      config. Custom URL scheme registered on iOS
      (`CFBundleURLTypes`) and Android (intent-filter on
      `MainActivity`).
