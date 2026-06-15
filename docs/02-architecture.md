# 02 — Architecture

## High-level

```mermaid
graph TB
  subgraph Client
    MA[Mobile App<br/>React Native]
    AA[Admin Dashboard<br/>Next.js]
  end

  subgraph Edge
    CDN[CDN / TLS]
  end

  subgraph Backend
    API[Rust API<br/>Axum]
    AUTH[Auth + Org Authz]
    AC[Anti-Cheat<br/>Scoring]
    GEO[Geofence<br/>PostGIS]
  end

  subgraph Storage
    PG[(Postgres 17<br/>+ PostGIS)]
    R2[(Cloudflare R2<br/>selfies, liveness)]
    FS[/Local FS<br/>/tmp/tiktok-selfies<br/>/tmp/tiktok-liveness/]
  end

  subgraph External
    IP[IP-Intel<br/>ipinfo / ipapi]
    ATT[iOS App Attest<br/>Android Play Integrity]
    PUSH[APNs / FCM]
  end

  MA -->|HTTPS| CDN
  AA -->|HTTPS| CDN
  CDN --> API
  API --> AUTH
  API --> AC
  API --> GEO
  API --> PG
  API --> R2
  API -.->|dev fallback| FS
  AC --> IP
  MA -->|attestation| ATT
  ATT --> API
  API -->|outbox| PUSH
```

## Components

### `backend/` — Rust API server

- **Framework**: Axum 0.8 on Tokio
- **DB driver**: SQLx 0.8 (Postgres + uuid + chrono features)
- **Auth**: argon2 password hashing, JWT (HS256) with explicit `exp` + `iat` validation
- **Authorization**: every protected route is wrapped by `require_auth_and_org_access`, which:
  1. Extracts the bearer JWT
  2. Verifies the signature and required claims
  3. Reads `org_id` from the path (`/api/v1/organizations/{org_id}/...`)
  4. Confirms the JWT user is an **active member** of that org
- **CORS**: env-driven allowlist (`CORS_ALLOWED_ORIGINS`, default `http://localhost:5173,http://127.0.0.1:5173`)
- **Migrations**: `backend/migrations/*.sql`, applied at startup via SQLx
- **Storage**: presigned Cloudflare R2 PUT URLs for selfies + liveness. Falls back to a local filesystem store at `/tmp/tiktok-selfies/` and `/tmp/tiktok-liveness/` when R2 env vars are blank (dev mode)

### `admin/` — Next.js 15 web dashboard

- **Framework**: Next.js App Router + TypeScript + Tailwind
- **API client**: native `fetch` against `NEXT_PUBLIC_API_BASE` (default `http://localhost:3000/api/v1`)
- **Auth**: stores the JWT in localStorage, sends it as `Authorization: Bearer ...`
- **No SSR data fetching** — the dashboard is a client-side SPA on top of the API
- **Screens (today)**: login, organization list/detail/create
- **Screens (next)**: employees, work sites (with map), attendance review, reports

### `mobile/` — React Native 0.76 employee app

- **Framework**: React Native 0.76 (TypeScript, Hermes)
- **Navigation**: React Navigation 6 (native stack)
- **State**: Zustand for auth + small client state; TanStack Query for server cache
- **Secure storage**: `react-native-keychain` for the JWT
- **Native modules (today)**: `@react-native-community/geolocation` (foreground only)
- **Native modules (planned, not yet wired)**: `react-native-vision-camera` for selfies, `react-native-background-geolocation` for background tracking. The current code returns a placeholder JPEG and foreground-polls location, so the dev flow works without them
- **Deep links**: `tiktokattendance://invite/<token>` opens the `AcceptInvite` screen via React Navigation's `linking` config. Custom URL scheme registered on iOS (`CFBundleURLTypes`) and Android (intent-filter on `MainActivity`)

## Backend router layout

Every route module exposes `public_router()` + `protected_router()` (and sometimes `admin_router()`). The main router in `main.rs` merges them under a `state` and wraps the protected ones in `require_auth_and_org_access`.

| Module | Public paths | Protected paths (require auth + org membership) |
|---|---|---|
| `health` | `GET /healthz` | — |
| `auth` | `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh` | — |
| `me` | — | `GET /me`, `PATCH /me` |
| `organizations` | — | `POST /organizations`, `GET/PATCH /organizations/{id}`, `GET /organizations` |
| `departments` | — | CRUD under `/organizations/{org_id}/departments` |
| `employees` | — | CRUD under `/organizations/{org_id}/employees` |
| `work_sites` | — | CRUD under `/organizations/{org_id}/work-sites` |
| `attendance` | — | `POST/GET /organizations/{org_id}/attendance/events`, `GET/PATCH /organizations/{org_id}/attendance/events/{id}` |
| `photos` | `POST /photos/local-upload/{token}` (dev fallback only) | `POST /photos/presign-upload`, `POST /photos/confirm-upload` |
| `liveness` | `POST /liveness/frames`, `GET /liveness/frames/{id}` | `POST /liveness/score` |
| `anti_cheat` | `POST /anti-cheat/location-consistency`, `POST /anti-cheat/impossible-travel`, `GET /anti-cheat/health` | `POST /anti-cheat/vpn-check`, `POST /anti-cheat/attest` |
| `devices` | — | `POST/GET/DELETE /devices`, `POST /devices/register` |
| `reminders` | — | CRUD under `/organizations/{org_id}/reminders` |
| `reports` | — | `GET /organizations/{org_id}/reports/daily`, `GET .../reports/export.csv` |
| `invites` | `GET /invites/{token}`, `POST /invites/{token}/accept` | `POST /invites`, `GET /invites`, `POST /invites/{token}/revoke` |

## Data flow: employee clocks in

```mermaid
sequenceDiagram
  participant App as Mobile App
  participant API as Backend
  participant R2 as R2 / Local FS
  participant DB as Postgres

  Note over App: 1. User taps Clock In

  App->>App: Capture GPS (foreground geolocation)
  App->>App: Capture selfie (placeholder JPEG or real camera)

  App->>API: POST /photos/presign-upload
  API-->>App: { upload_url, object_key, expires_at }

  alt Real R2 mode
    App->>R2: PUT selfie bytes to upload_url
  else Local FS fallback (dev)
    App->>API: PUT selfie bytes to /photos/local-upload/{token}
    API->>R2: write to /tmp/tiktok-selfies/...
  end

  App->>API: POST /attendance/events
  Note over App,API: payload: { org_id, employee_id, work_site_id,<br/>captured_at, lat, lng, accuracy_m,<br/>device_id, platform, os_version, app_version,<br/>selfie { object_key, content_type, captured_at },<br/>anti_cheat { vpn, mock_location, device_attest } }

  API->>DB: SELECT work_sites WHERE id = $1
  API->>DB: ST_Distance(geog, point) <= radius_m  -- geofence check
  API->>DB: Compute risk score from anti-cheat signals
  API->>DB: INSERT attendance_events + audit log
  API-->>App: { event_id, verdict, risk_score, risk_flags, geofence: { inside, distance_m } }

  App->>App: Show pass / warning / failure
```

## Data flow: invite accept (deep link)

```mermaid
sequenceDiagram
  participant Email as Email / SMS
  participant OS as OS
  participant App as Mobile App
  participant API as Backend

  Email->>OS: tiktokattendance://invite/abc123...
  OS->>App: openURL (cold or warm start)
  App->>App: React Navigation linking config matches "invite/:token"
  App->>App: navigate to AcceptInvite with { token: "abc123..." }

  App->>API: GET /invites/{token}
  API-->>App: { organization_id, organization_name, employee_id, employee_name, expires_at, ... }

  App->>App: User enters full name, email/phone, password
  App->>API: POST /invites/{token}/accept { email, phone, password, full_name }
  API->>DB: BEGIN; SELECT FOR UPDATE invite
  API->>DB: INSERT user, INSERT membership
  API->>DB: UPDATE invite SET accepted_at = now()
  API->>DB: COMMIT
  API-->>App: { user_id, employee_id, organization_id }

  App->>API: POST /auth/login (same credentials)
  API-->>App: { access_token, refresh_token }
  App->>App: Store JWT in keychain, navigate to Home
```

## Storage topology

| What | Where | How |
|---|---|---|
| Users, orgs, employees, events | Postgres 17 (PostGIS) | `backend/migrations/*.sql` |
| Selfies (production) | Cloudflare R2 bucket `attendance-selfies` | Presigned PUT URL from `/photos/presign-upload` |
| Selfies (dev) | `/tmp/tiktok-selfies/` | `POST /photos/local-upload/{token}` |
| Liveness frames (production) | Cloudflare R2 bucket `attendance-liveness` | Presigned PUT URL |
| Liveness frames (dev) | `/tmp/tiktok-liveness/` | Local upload |
| Auth | JWT (HS256) signed with `JWT_SECRET` | Stateless |
| Refresh tokens | `refresh_tokens` table in Postgres | Rotated on use |
| Audit log | `audit_logs` table in Postgres | One row per admin override |

## Process topology (dev)

```mermaid
graph LR
  subgraph "Localhost"
    PG[Postgres 17<br/>:5433]
    BE[Backend<br/>:3000]
    AD[Admin<br/>:3001]
    MB[Metro bundler<br/>:8081]
    SIM[iOS Simulator]
  end

  PG --> BE
  BE --> AD
  MB --> SIM
  SIM -->|http://localhost:3000| BE
```

## Process topology (production, target)

```mermaid
graph LR
  subgraph Edge
    CDN[CDN / WAF<br/>HTTPS only]
  end

  subgraph Region
    BE1[Backend Pod 1]
    BE2[Backend Pod 2]
    BE3[Backend Pod N]
  end

  subgraph Data
    PG_M[(Postgres<br/>primary)]
    PG_R[(Postgres<br/>read replica)]
    R2[(Cloudflare R2)]
  end

  subgraph CI/CD
    GH[GitHub]
    R[Container Registry]
  end

  CDN --> BE1
  CDN --> BE2
  CDN --> BE3
  BE1 --> PG_M
  BE2 --> PG_M
  BE3 --> PG_M
  BE1 --> PG_R
  BE2 --> PG_R
  BE3 --> PG_R
  BE1 --> R2
  BE2 --> R2
  BE3 --> R2
  GH -->|push| R
  R -->|pull| BE1
  R -->|pull| BE2
  R -->|pull| BE3
```

## Design constraints

- **All admin and mobile requests go through the same `/api/v1` namespace** as the public health/auth/invite endpoints, so a single load balancer and TLS cert covers all three clients.
- **The backend is stateless.** All session state lives in Postgres (or in the JWT itself). This lets the backend scale horizontally without sticky sessions.
- **Selfies and liveness frames are uploaded directly to R2** via presigned URLs, not through the backend. This keeps the backend's memory and bandwidth low and lets R2 absorb the load.
- **Anti-cheat is risk scoring, not blocking.** Every event is persisted; the verdict decides whether it appears in the admin's review queue. There is no "drop the event" path.
- **All admin overrides write an audit log row.** This is non-negotiable for auditability.

## Where to look in the code

| Want to understand | Look at |
|---|---|
| How a route is wired | `backend/src/main.rs` (router merge) and `backend/src/routes/<module>.rs` (`public_router` + `protected_router`) |
| How auth works | `backend/src/middleware.rs` + `backend/src/jwt.rs` |
| How the geofence check works | `backend/src/routes/attendance.rs::check_geofence` |
| How the anti-cheat score is computed | `backend/src/routes/anti_cheat.rs::score_ip` + the `vpn_risk_score` / `mock_location_risk_score` fields on the event |
| How the mobile app talks to the API | `mobile/src/api.ts` + `mobile/src/auth.ts` |
| How the mobile app navigates | `mobile/App.tsx` (linking config + stack) |
| How the admin talks to the API | `admin/app/api/...` + `admin/app/login/...` |
