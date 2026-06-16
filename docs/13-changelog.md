# 13 — Changelog

Recent commits, condensed. For the full history, see `git log`.

## 2026-06

### `f51ade1` — Move e2e test scripts into the repo at tests/e2e/
- 12 Python e2e scripts moved from `/tmp/test_*.py` (wiped on reboot)
  into version-controlled `tests/e2e/`. The 5 existing ones were
  copied; the 7 missing ones (api, anti_cheat, work_sites,
  departments, employees, photos, attendance) were written from
  scratch against the API spec.
- All 12 use `os.environ.get("TIKTOK_TEST_PASSWORD")` with a
  `/tmp/.tiktok_pwd` fallback.
- `verify.sh` now points at `$ROOT/tests/e2e/*.py`.
- Surfaced a real backend auth gap: `POST /api/v1/attendance/events`
  and `POST /api/v1/photos/presign-upload` bypass the org-membership
  middleware because the path doesn't include `/organizations/{org_id}/`.
  Documented in `docs/12-roadmap.md`.

### `fafea13` — Comprehensive documentation overhaul
- Replaced the loose collection of `docs/*.md` + `SETUP.md` +
  `setting_up.md` with a navigable, numbered structure under
  `docs/`. 13 docs, 2 per-app READMEs that point at `docs/`.
- New: `docs/02-architecture.md` (system diagrams + data flow),
  `docs/08-getting-started.md` (clone → run → verify), `docs/09-day-to-day.md`
  (common dev tasks), `docs/10-deployment.md` (build, ship, deploy),
  `docs/11-runbook.md` (ops + troubleshooting), `docs/12-roadmap.md`
  (recently wired + outstanding gaps), `docs/13-changelog.md`.
- Removed: `SETUP.md`, `setting_up.md`, and 4 stale docs.

### `6bd4f11` — Update SETUP.md: check off iOS build + deep links, add new TODOs
- Moved iOS build + mobile deep links to the "Recently wired" list
- Added Universal Links and the `super_admin` role gap to outstanding items
- Added `.kilocode` + `.kilo` to `backend/.gitignore`

### `786a67e` — Ignore editor state directories in backend working tree (backend)
- Same as `278c2db`, but in the backend submodule so the dirty flag is silenced

### `a7b310e` — Wire mobile deep links for invite flow
- Registered `tiktokattendance://` URL scheme on iOS (`CFBundleURLTypes`) and Android (intent-filter)
- Added React Navigation `linking` config in `mobile/App.tsx`
- Verified: `xcodebuild ... -sdk iphonesimulator` succeeds and the scheme is in the built `.app/Info.plist`

### `278c2db` — Ignore .kilo and .kilocode editor state directories
- Added `**/.kilo` and `**/.kilocode` to root `.gitignore`

### `6fe5a5e` — Slim iOS native deps and add missing RN 0.76 devDeps
- Dropped `react-native-background-geolocation` (and CocoaLumberjack + background-fetch transitive deps)
- Dropped `react-native-vision-camera`
- Upgraded `react-native-gesture-handler` 2.20.0 → 2.20.2
- Added `@react-native/codegen` + `@react-native/gradle-plugin` (RN 0.76 peer deps that were missing)
- Reshuffled `PrivacyInfo.xcprivacy` (same 3 categories)
- Result: iOS build went from broken to ** BUILD SUCCEEDED **

### `28477e3` — Update backend submodule after Rust refactor
- (Submodule pointer bump — see `6013c71`)

### `6013c71` — Enforce org-membership auth and split public/protected routers (backend)
- New `require_auth_and_org_access` middleware (JWT verify + path-based org check + active membership)
- Per-route ownership checks: `ensure_user_can_submit_event`, `ensure_user_can_run_anti_cheat_check`
- Every route module now exposes `public_router()` + `protected_router()` (sometimes `admin_router()`)
- CORS hardened: `CorsLayer::permissive()` → `build_cors(&config)` with `CORS_ALLOWED_ORIGINS` env
- JWT: `Validation::new(Algorithm::HS256)` + `set_required_spec_claims(&["exp", "iat"])`
- IP heuristic: hand-rolled string parsing replaced with `std::net::IpAddr`
- Hand-rolled base64 decoder replaced with `base64 = "0.22"`
- New migration: `20260612233900_push_subscriptions_owner.sql` (per-user push subs)
- Lint config: `[lints.rust] unsafe_code = "forbid"`, `[lints.clippy] all = "warn"`
- `#[cfg(test)]` blocks in middleware, anti_cheat, auth
- Verified: `make verify-e2e` 12/12 PASS, `cargo clippy -D warnings` clean, `cargo test` 14 passed

### `82e014a` — Add React Native employee attendance app
- Initial React Native 0.76 scaffold: login → home → clock in → history
- Zustand auth store, TanStack Query, react-native-keychain
- Native stubs in `src/native/`: geolocation, camera (placeholder), backgroundLocation, device

### `5ca46c6` — Add Next.js admin dashboard and invite registration
- Initial Next.js 15 admin: login, organizations CRUD
- Invite accept page (web) at `/invite/[token]`

### `f99cdf5` — Add setup docs, verification harness, and repo wiring
- The original `SETUP.md` (now superseded by `docs/08-getting-started.md`)
- `verify.sh` and the `Makefile`
- Repo wired with the backend as a submodule

### `59bf141` — Register backend as embedded repository
- Backend is a git submodule, not a regular subdirectory

## Earlier

The backend is a git submodule; for its own commit history (init, first Axum scaffold, etc.), see `cd backend && git log`.

## How to add an entry

When you land a meaningful change, add a bullet to the latest section. Keep it short — one line for the title, 3–5 bullets for the details. Mirror the commit message but link the change to user-visible behavior, not just the code.
