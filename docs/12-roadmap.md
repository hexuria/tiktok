# 12 — Roadmap

What's done, what's outstanding, and what's deliberately deferred.

## Recently wired

These landed in the last refactor and are **green** today (verified by `make verify`).

- [x] **iOS build** — `mobile/ios/Podfile` carries a
      `-Wno-error=non-modular-include-in-framework-module` workaround
      for RN 0.76 + Xcode 16. Verified with `xcodebuild ... -sdk
      iphonesimulator` reaching `** BUILD SUCCEEDED **`. The upstream
      fix lands in RN 0.78+, at which point the workaround can be
      removed.
- [x] **Mobile deep links** — `tiktokattendance://invite/<token>` opens
      the `AcceptInvite` screen via React Navigation's `linking`
      config. Custom URL scheme registered on iOS
      (`CFBundleURLTypes`) and Android (intent-filter on
      `MainActivity`).
- [x] **Org-membership authorization** — every protected route is
      wrapped in `require_auth_and_org_access`, which extracts the
      `org_id` from the path and verifies the JWT user is an active
      member. Per-route ownership checks for attendance submit,
      anti-cheat runs, liveness score, and photo upload.
- [x] **CORS hardening** — `CorsLayer::permissive()` replaced with an
      env-driven allowlist (`CORS_ALLOWED_ORIGINS`).
- [x] **JWT hardening** — `Algorithm::HS256` pinned, `exp` + `iat`
      claims required, `Arc<AppConfig>` → `&AppConfig` API simplification.
- [x] **Public/protected router split** — every route module exposes
      `public_router()` + `protected_router()` (and sometimes
      `admin_router()`). Easier to audit which routes need auth.
- [x] **`base64` crate** — replaced the hand-rolled decoder in
      `anti_cheat.rs` with `base64 = "0.22"`.
- [x] **Lint config** — `[lints.rust] unsafe_code = "forbid"`,
      `[lints.clippy] all = "warn"`. CI runs `cargo clippy -D warnings`.
- [x] **Per-route tests** — `#[cfg(test)]` blocks in `middleware`,
      `anti_cheat`, `auth`.

## Not yet wired (production-critical)

These are real for production but optional for the dev workflow. None of them block `make verify`; they're real-blockers for shipping to a real customer.

- [ ] **Real liveness SDK** (iProov / Onfido / FaceTec) — `stub_liveness_score`
      in `backend/src/routes/liveness.rs` is the swap point.
- [ ] **Real iOS App Attest crypto check** — `validate_ios_attest` in
      `backend/src/routes/anti_cheat.rs` validates the shape; the
      crypto check needs Apple's root certificate + `TEAM_ID` env var.
- [ ] **Real Android Play Integrity** — `validate_android_attest` calls
      `https://playintegrity.googleapis.com/v1/...:decodeIntegrityToken`
      with a service-account JSON. Not yet implemented.
- [ ] **R2 upload path** — the local-filesystem fallback at
      `/tmp/tiktok-selfies/` and `/tmp/tiktok-liveness/` works for
      dev/CI. The R2 S3 API call in `put_to_r2` is a stub. Switch
      the default to real R2 by setting `R2_ACCESS_KEY_ID` +
      `R2_SECRET_ACCESS_KEY` + `R2_BUCKET`.
- [ ] **APNs / FCM push delivery** — the outbox + scheduled reminders
      are in place. The actual notification send is a no-op. The
      `push_subscriptions` table is per-user (recently added a
      `user_id` column + index), so the data model is ready.
- [ ] **Universal Links** — `https://tiktokattendance.com/invite/<token>`
      → app. Needs a real domain, `apple-app-site-association`, and
      `assetlinks.json`. The custom scheme (`tiktokattendance://`)
      already works for email/SMS invite links.

## Known limitations and design gaps

- [ ] **`super_admin` role is a placeholder** — present in the
      `org_role` enum, the mobile types, the API spec, and the
      middleware role allowlist, but **no route currently grants it
      any power**. Reserved for the future platform-level admin
      feature (cross-org management, billing). Today the highest
      per-org privilege is `owner`.
- [ ] **Mobile selfie is a placeholder** — `mobile/src/native/camera.ts`
      returns a 67-byte placeholder JPEG. The e2e suite accepts this
      because the backend's local-fs photo store accepts any
      `image/jpeg` bytes. **Before production**, add
      `react-native-vision-camera` (or equivalent) and wire
      `captureSelfie()` to a real camera.
- [ ] **Mobile background location is foreground-only** —
      `mobile/src/native/backgroundLocation.ts` uses
      `@react-native-community/geolocation` in a `setInterval` poll.
      The watch stops when the app is backgrounded. **Before
      production**, add `react-native-background-geolocation` or a
      custom CLLocationManager / Foreground Service.
- [ ] **Mobile device attestation is a stub** —
      `mobile/src/native/device.ts::detectMockLocation` returns
      `false`. Real impl needs `Settings.Secure.LOCATION_MODE` on
      Android and the App Attest / Play Integrity attestation payloads
      from the real SDKs.
- [ ] **No iOS Release-mode build verified** — only Debug
      iphonesimulator. Optimize + code-sign differences in Release
      could surface new issues.
- [ ] **No Android build verified** — only iOS. Could have AGP / NDK
      issues we haven't seen.
- [x] **e2e test scripts are in the repo** — moved from `/tmp/test_*.py`
      to `tests/e2e/`. Use `os.environ.get("TIKTOK_TEST_PASSWORD")` with
      a `/tmp/.tiktok_pwd` fallback. Verified: `make verify-e2e` is
      12/12 PASS.
- [ ] **Push subscriptions `user_id` has no backfill** — the
      `20260612233900_push_subscriptions_owner.sql` migration adds
      the column as nullable. Existing rows will have `NULL user_id`.
      Fine for fresh deploys; for an upgrade-in-place, add a backfill
      step.
- [ ] **Anti-cheat thresholds are hard-coded** — the scoring fns in
      `anti_cheat.rs` and `attendance.rs` use constants. A per-org
      `settings` JSONB column on `organizations` would let admins
      tune thresholds without a deploy.
- [ ] **No structured metrics** — the backend logs but doesn't emit
      Prometheus / OpenTelemetry metrics. See
      [`10-deployment.md`](10-deployment.md) § "Observability" for
      what's recommended.
- [ ] **No `/readyz` endpoint** — `/healthz` only confirms the
      process is up. A `/readyz` that pings the DB and R2 is the
      right signal for k8s readiness probes.
- [ ] **Auth gap on top-level routes** — `require_auth_and_org_access`
      only enforces when the path contains `/organizations/{org_id}/...`.
      Routes mounted at the top level (e.g. `POST /api/v1/attendance/events`,
      `POST /api/v1/photos/presign-upload`) bypass the middleware
      even though they're registered in the protected router. Fix:
      either move the org_id into the path, or have the middleware
      also read the org_id from the body / a query param.
      Symptom: a request without an `Authorization` header to
      `POST /api/v1/attendance/events` returns 201 (event created),
      not 401.

## Deferred from the original PRD

These are real features that are explicitly **not** in the MVP. They might be picked up later, or not.

- [ ] Payroll processing, tax compliance
- [ ] Full biometric face matching (a stub liveness scorer is in
      place; a real SDK is the next step)
- [ ] Complex shift scheduling
- [ ] Overtime calculations
- [ ] Employee messaging / chat
- [ ] Hardware kiosk mode
- [ ] Workforce planning

## Tech debt to keep an eye on

- The `ensure_user_in_org_with_any_role` middleware builds a dynamic
  SQL string by concatenating `m.role = $N` fragments. Inputs are
  validated against a fixed allowlist, so it's not an injection
  risk, but it's stylistically inconsistent with the rest of the
  new code. A `sqlx::QueryBuilder` or `ANY($N::org_role[])` would
  be cleaner.
- The error response envelope is documented in
  [`04-api.md`](04-api.md) § 13, but the per-route `AppError`
  mapping in `backend/src/error.rs` could be tightened — a few
  routes still leak `anyhow` error details in 500 responses.
- The mobile app has no end-to-end test that runs against a real
  simulator. The Python e2e suite tests the API, not the app.
- The admin and mobile share zero code (no shared package). For a
  small set of types (User, Organization), this is fine; for a
  large set, extract a shared `packages/contracts` or similar.
