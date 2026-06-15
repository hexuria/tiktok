# 01 — Product

## What it is

A multi-organization employee attendance platform. Employees clock in and out from a mobile app; the app captures a selfie and GPS, the backend validates the event against a geofence, scores anti-cheat signals, and stores the result. Admins manage organizations, employees, and work sites from a web dashboard, and review events that need human attention.

## Primary users

### Employees (mobile app)

- Log in with email/phone + password, or accept an invite link
- See their assigned organization
- Clock in and clock out, with required selfie + GPS capture
- View their attendance history
- Receive visible warnings when geofence, selfie, VPN, or location checks fail

### Organization admins / managers (web dashboard)

- Create and manage their organization
- Invite employees (by email or phone)
- Add employees to departments
- Create office / work sites with geofences
- Review flagged attendance events
- Export reports (CSV)
- Manually correct attendance with an audit trail

### System owner (reserved, not yet shipped)

A platform-level admin who can manage all organizations, view platform health, and later manage plans/billing and global anti-cheat rules. The `super_admin` role exists in the schema and middleware allowlist but no route currently grants it any power. Tracked in [`12-roadmap.md`](12-roadmap.md).

## MVP scope

The MVP delivers:

1. Multi-organization support with per-organization data isolation
2. Employee clock in / clock out with selfie + GPS capture
3. PostGIS geofence validation against office work sites
4. Server-side risk scoring for:
   - VPN / proxy / Tor detection (heuristic + optional ipinfo/ipapi integration)
   - Mock-location detection (Android: client flag; iOS: limited)
   - Device integrity (iOS App Attest, Android Play Integrity — shape validated, crypto check pending)
   - Impossible-travel detection
   - GPS accuracy threshold
5. Admin dashboard for managing organizations, employees, sites, attendance, reports
6. Postgres 17 + PostGIS for storage
7. Cloudflare R2 for selfie / liveness storage (with a local-filesystem fallback for dev)
8. Invites, org membership, role-based access (`owner` / `admin` / `manager` / `employee`)

## Explicitly out of scope (MVP)

- Payroll processing, tax compliance
- Full biometric face matching (a stub liveness scorer is in place; real SDK is a follow-up)
- Complex shift scheduling
- Overtime calculations
- Employee messaging / chat
- Hardware kiosk mode
- Workforce planning

Face matching and liveness can be added later. The MVP focuses on reliable capture, auditability, and risk scoring — not on proving identity.

## Tech stack

| Layer | Choice | Notes |
|---|---|---|
| Mobile | React Native 0.76 (TypeScript) | iOS + Android from one codebase |
| Navigation | React Navigation 6 | Native stack |
| State | Zustand | Auth + small client state |
| Data fetching | TanStack Query 5 | Server cache, retries |
| Secure storage | `react-native-keychain` | JWT in platform keychain |
| Backend | Rust 2024 edition + Axum 0.8 | Async, multi-thread |
| DB driver | SQLx 0.8 | Compile-time checked queries (offline mode in dev) |
| Database | Postgres 17 + PostGIS 3.4 | Geography columns for geofencing |
| Auth | argon2 password hash + JWT (HS256) | JWT validated for `exp` + `iat` |
| Object storage | Cloudflare R2 (S3-compatible) | Selfie + liveness uploads |
| Admin | Next.js 15 + Tailwind | React Server Components |
| Build | Cargo + pnpm | All three apps |

## Privacy & compliance notes

Because the app collects location and selfie data:

- Employee consent is required (first launch shows a permission intro)
- Clear privacy policy needed before public deployment
- Configurable data retention per organization
- Employees can be deactivated (data preserved for audit, but they're locked out)
- HTTPS for all API calls
- JWT stored in platform keychain on mobile
- Every admin override writes an audit log row (who / what / why / when / from-where)

## Privacy-preserving design decisions

- **GPS and selfie are captured at event time and submitted together** — they cannot be backdated, edited, or replaced after the fact
- **The selfie cannot be uploaded from the camera roll** for required clock events (the camera module is camera-only)
- **EXIF GPS is not trusted** — iOS and Android strip image metadata, so the app captures GPS separately as structured data
- **Anti-cheat is risk scoring, not absolute truth** — admins can override any decision and the override is logged

## Glossary

| Term | Meaning |
|---|---|
| Organization | A tenant. Has its own employees, work sites, admins, data. |
| Membership | A user's role + status within an organization. |
| Work site | A physical location with a center point + radius (and optional polygon). |
| Attendance event | One clock-in or clock-out. The atomic unit of attendance data. |
| Geofence | The geographic boundary (radius or polygon) that defines a work site. |
| Risk score | A 0–100 number representing how suspicious an event is. |
| Verdict | `pass` / `warning` / `fail` derived from risk score. |
| Liveness | Verification that the selfie came from a live person, not a photo. |
| Invite | A token-based link that lets a new employee join an organization. |
| Attestation | A cryptographic proof of device integrity (App Attest on iOS, Play Integrity on Android). |
