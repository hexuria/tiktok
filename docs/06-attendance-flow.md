# Attendance Event Flow

## Mobile flow (target)

1. User taps Clock In on Home
2. Mobile captures selfie (camera, no camera-roll)
3. Mobile captures GPS + accuracy
4. Mobile POSTs to `/photos/presign-upload` -> gets a presigned R2 URL
5. Mobile PUTs selfie bytes directly to R2
6. Mobile POSTs to `/attendance/events` with:
   - employee_id, organization_id, event_type, captured_at
   - location lat/lng/accuracy
   - selfie object_key + bucket
   - device info (device_id, platform, os_version, app_version)
   - anti-cheat signals (mock location boolean, VPN risk score, IP country)
7. Backend runs PostGIS geofence check
8. Backend computes risk score from anti-cheat signals
9. Backend persists event + geofence_check + audit log
10. Backend returns pass / review / reject decision
11. Mobile shows confirmation

## Backend endpoints to add

- `POST /api/v1/photos/presign-upload` -> presigned R2 PUT URL
- `POST /api/v1/photos/confirm-upload` -> mark object as live (optional)
- `POST /api/v1/attendance/events` -> create clock event (the main one)
- `GET  /api/v1/attendance/events` -> list events (for admin review)
- `GET  /api/v1/attendance/events/{id}` -> event detail
- `PATCH /api/v1/attendance/events/{id}/review` -> approve / reject

## Decision: presign vs direct upload

- Presign via R2 presigned PUT URL.
- For dev/CI without real R2 creds, the backend will fall back to a "local store" mode
  that returns a `data:` URL the mobile can PUT to a debug endpoint.
- Detection: if R2 creds are blank in env, use local mode.

## Decision: risk scoring

Composite score 0-100 from:

- `vpn_risk_score` (0-100) - from client + optional IP check
- `mock_location_risk_score` (0-100) - Android: client detects mock apps
- `device_integrity_risk_score` (0-100) - client attests Play Integrity / App Attest
- `gps_accuracy_penalty` (0-40) - 0 if accuracy<=20m, +40 if accuracy>100m
- `geofence_outside_penalty` (0-50) - 0 if inside, 50 if outside
- `impossible_travel_penalty` (0-30) - based on previous event

Verdict:
- 0-39 -> accepted
- 40-74 -> accepted_with_review
- 75-100 -> rejected

## R2 mode behavior

Mode detected at startup from env:
- `R2_ACCESS_KEY_ID` + `R2_SECRET_ACCESS_KEY` + `R2_BUCKET` set -> real presign
- blank -> local mode (returns `/api/v1/photos/local-upload/{token}` for the PUT
  and stores the bytes in `/tmp/tiktok-selfies/`)

This lets the e2e test work without real R2 creds.
