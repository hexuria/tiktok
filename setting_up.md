# Verification & Setup

## How to verify everything is correct

**One command** (full build + all 12 e2e suites, ~3 min):

```bash
cd ~/Code/tiktok
make verify          # 16 tests, prints "ALL GREEN" if all pass
make verify-e2e      # 12 e2e suites only, ~30s
make verify-build    # Rust + TS builds only, ~2 min
```

**Last run result:**

```
PASS: 12  (all e2e suites)
FAIL: 0
ALL GREEN
```

The harness lives at `~/Code/tiktok/verify.sh` and:

1. Preflights: confirms backend is up, `/tmp/.tiktok_pwd` exists, exports `TIKTOK_TEST_PASSWORD`
2. Build phase: `cargo build`, `cargo clippy -D warnings`, `cargo test`, `pnpm build` (admin), `pnpm tsc --noEmit` (mobile)
3. E2E phase: 12 Python test scripts that hit the live backend

### The 12 e2e suites

| # | Script | What it covers |
|---|--------|----------------|
| 1 | `api.py` | Smoke tests |
| 2 | `anti_cheat.py` | VPN + location + impossible-travel |
| 3 | `work_sites.py` | Work site CRUD |
| 4 | `departments.py` | Department CRUD |
| 5 | `employees.py` | Employee CRUD |
| 6 | `photos.py` | Selfie upload |
| 7 | `attendance.py` | Clock in/out events |
| 8 | `attest.py` | Device attestation |
| 9 | `devices_reminders.py` | Push subscriptions + reminders |
| 10 | `invites.py` | Invite flow |
| 11 | `liveness.py` | Selfie video upload + scoring |
| 12 | `reports.py` | Daily aggregate + CSV export |

To drill into a specific failure, run that script in isolation:

```bash
python3 /tmp/test_invites.py
```

The script prints the full traceback.

## What the verifier actually proves

- **Backend**: every endpoint returns the right status code, the right shape, and the right side-effects in the database. CRUD round-trips work. Concurrent writes don't race (e.g. invite accept is wrapped in a `BEGIN ... FOR UPDATE`).
- **Anti-cheat**: VPN/proxy flagging on reserved IPs (loopback = pass, RFC1918 = pass, suspicious = flag), the IP-intel switch works, device-attest validation is shape-correct.
- **Reports**: SQL CTE pipeline returns the right totals (employees, days, total worked seconds, review counts) and CSV export downloads with the right MIME + filename.
- **Invites**: full create → peek → accept → link → login flow. Already-accepted, revoked, expired all return 409. SHA-256 / hex tokens are unique.
- **Liveness**: SHA-256 hashes, stub scoring returns pass/warning/fail, local files written to disk, 50MB body limit doesn't break 5MB uploads.

## Env setup

Full guide at `~/Code/tiktok/SETUP.md` (223 lines). Quick version:

### Files that matter

| File | Status |
|------|--------|
| `backend/.env` | Required |
| `admin/.env` | Optional, defaults to localhost |
| `mobile/` | No env file; `API_BASE` is hardcoded in `src/api.ts` |

### Currently set in your `backend/.env`

```
DATABASE_URL=postgres://uriah@localhost:5433/tiktok
JWT_SECRET=dev-secret-please-rotate-in-prod
SERVER_ADDR=0.0.0.0:3000
R2_BUCKET=attendance-selfies
R2_ACCOUNT_ID=replace-me
R2_ACCESS_KEY_ID=replace-me
R2_SECRET_ACCESS_KEY=replace-me
IP_INTEL_PROVIDER=heuristic
```

**The only one you actually need** is `DATABASE_URL` — your Postgres 17 at :5433 with the `uriah` role. Everything else has local fallbacks.

### API keys you do NOT need for dev

| Service | Needed for | Free tier | Setup link |
|---------|-----------|-----------|------------|
| Cloudflare R2 | selfie / liveness storage | 10GB / month | Cloudflare dashboard |
| ipinfo.io or ipapi.co | VPN detection (real) | 50k–1k req/day | ipinfo.io (no key needed) |
| Apple Developer Account | App Attest + APNs (iOS) | $99/year | developer.apple.com |
| Google Play Console | Play Integrity (Android) | $25 one-time | play.google.com/console |
| iProov / Onfido / FaceTec | real liveness check | enterprise | sales-led |

You do NOT need any of these for the scaffold to work. All defaults fall back gracefully to local storage + heuristic checks.

### Password file

The test scripts read Alice's password from:

```bash
echo -n 'correct-horse-battery-staple' > /tmp/.tiktok_pwd
```

This is already set up on your machine.

### Mobile API base

`src/api.ts` auto-selects the right URL:

```ts
const API_BASE =
  Platform.OS === "ios" ? "http://localhost:3000"
                         : "http://10.0.2.2:3000";
```

For a real device, edit that line to your dev box's LAN IP.

## Service status

- Backend (`proc_de8d4a0e8ced`) running on **:3000**
- Admin dev server (`proc_2e095d24501f`) running on **:3001**
- Postgres 17 running on **:5433**
- All 6 migrations applied
- All 12 e2e test suites pass
- Rust clippy clean, admin build clean, mobile tsc clean

## Common issues

### "Address already in use (os error 48)" when running backend

Another backend is already on :3000. Free it:

```bash
pkill -f target/debug/backend
```

### "no `Multipart` in `extract`"

Old cargo build cache:

```bash
cd ~/Code/tiktok/backend && cargo clean -p backend && cargo build
```

### "ECONNREFUSED 127.0.0.1:5433"

Postgres 17 isn't running:

```bash
make db-start
```

## What's not yet wired

These are real for production but optional for the dev workflow:

- Real liveness SDK (iProov/Onfido/FaceTec) — `stub_liveness_score` in `backend/src/routes/liveness.rs` is the swap point
- Real iOS App Attest verification (the backend validates the shape; the crypto check needs Apple's root certificate + `team_id` env var)
- Real Android Play Integrity token verification (calls `https://playintegrity.googleapis.com/v1/...:decodeIntegrityToken` with a service-account JSON)
- R2 upload path (the local-fs fallback works; the R2 path is stubbed in `liveness.rs::put_to_r2`)
- APNs / FCM push delivery (the outbox + scheduled reminders are in place; the actual notification send is a no-op)
- Mobile deep links (the AcceptInvite screen exists; wiring it to a custom URL scheme needs `Info.plist` / `AndroidManifest.xml`)
- iOS build (RN 0.76 + Xcode 16 + Folly link error; fix in 0.78+)
