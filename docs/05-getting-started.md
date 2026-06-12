# TikTok Attendance App — Getting Started

## Recommended Build Order

Build one vertical slice first, then expand.

The first vertical slice should be:

```text
Employee login
  → organization selected
  → work site exists
  → employee clocks in with selfie + GPS
  → backend validates geofence
  → admin dashboard shows the attendance event
```

Do not start with every feature. Start with the smallest path that proves the product works end-to-end.

## Phase 1 — Repo Skeleton

Create a monorepo:

```text
tiktok/
  backend/
    Axum API
    SQLx migrations
    auth
    organization APIs
    attendance APIs
  mobile/
    React Native employee app
    login
    clock in/out
    selfie + GPS
  admin/
    Next.js admin dashboard
    login
    employees
    work sites
    attendance review
  infra/
    docker-compose.yml
    local Postgres/PostGIS
    local MinIO optional
  docs/
    PRD
    schema
    API endpoints
    screen flow
```

## Phase 2 — Backend First

Backend should come first because mobile and admin depend on it.

### 1. Initialize backend

```bash
cd ~/Code/tiktok
cargo new backend --bin
cd backend
```

### 2. Add backend dependencies

```bash
cargo add axum tokio serde serde_json sqlx uuid chrono tracing tracing-subscriber tower-http dotenvy
cargo add sqlx --features postgres,uuid,chrono,runtime-tokio-rustls
cargo add argon2 jsonwebtoken
```

If the SQLx feature command fails because of a typo, use:

```bash
cargo add sqlx --features postgres,uuid,chrono,runtime-tokio-rustls
```

### 3. Add migrations

```bash
mkdir -p migrations
cp ../docs/02-database-schema.sql migrations/0001_init.sql
```

### 4. Add local Postgres/PostGIS

Create `infra/docker-compose.yml`:

```yaml
services:
  db:
    image: postgis/postgis:16-3.4
    container_name: tiktok-postgres
    environment:
      POSTGRES_USER: tiktok
      POSTGRES_PASSWORD: tiktok
      POSTGRES_DB: tiktok
    ports:
      - "5432:5432"
    volumes:
      - tiktok-postgres:/var/lib/postgresql/data

volumes:
  tiktok-postgres:
```

Run:

```bash
cd ~/Code/tiktok
docker compose -f infra/docker-compose.yml up -d
```

### 5. Backend environment

Create `backend/.env.example`:

```env
DATABASE_URL=postgres://tiktok:tiktok@localhost:5432/tiktok
JWT_SECRET=replace-me-with-a-long-random-secret
R2_BUCKET=attendance-selfies
R2_ACCOUNT_ID=replace-me
R2_ACCESS_KEY_ID=replace-me
R2_SECRET_ACCESS_KEY=replace-me
```

### 6. First backend endpoints

Implement only these first:

```text
GET  /healthz
POST /api/v1/auth/register
POST /api/v1/auth/login
GET  /api/v1/me
POST /api/v1/organizations
GET  /api/v1/organizations/{id}
```

Acceptance criteria:

- `GET /healthz` returns `ok`
- DB migration applies cleanly
- User can register
- User can login
- Login returns JWT
- Authenticated user can call `/me`

## Phase 3 — Admin Dashboard

After backend auth and organization APIs work, build admin.

Initialize:

```bash
cd ~/Code/tiktok
npx create-next-app@latest admin --ts --tailwind --eslint --app
```

First admin screens:

```text
/login
/dashboard
/organizations
/organizations/[id]
/organizations/[id]/employees
/organizations/[id]/work-sites
/attendance
```

First admin tasks:

- Login page
- Store JWT in memory/localStorage
- Dashboard shell
- Organization list/detail
- Employee list
- Work site list

Do not build reports yet.

## Phase 4 — Mobile App

For this app, prefer React Native CLI bare or Expo Dev Client, not plain managed Expo, because anti-cheat may need native modules.

Initialize React Native:

```bash
cd ~/Code/tiktok
npx @react-native-community/cli@latest init mobile --pm npm
```

Alternative with Expo Dev Client:

```bash
cd ~/Code/tiktok
npx create-expo-app@latest mobile --template blank-typescript
cd mobile
npx expo install expo-dev-client expo-location expo-camera expo-secure-store
```

Recommended React Native packages:

```bash
npm install @react-navigation/native @react-navigation/native-stack
npm install @tanstack/react-query zustand
npm install react-native-maps
npm install react-native-geolocation-service
npm install react-native-vision-camera
npm install react-native-permissions
npm install react-native-device-info
npm install react-native-keychain
```

First mobile screens:

```text
Splash
Login
OrganizationSelection
Home
ClockInCapture
ClockOutCapture
AttendanceHistory
Profile
```

First mobile tasks:

- Login
- Store JWT securely
- Load `/me`
- Show active organization
- Show Home
- Capture selfie
- Capture GPS
- Submit clock event to backend

## Phase 5 — Attendance Vertical Slice

Build the first real end-to-end flow.

Backend endpoints needed:

```text
POST /api/v1/photos/presign-upload
POST /api/v1/attendance/events
GET  /api/v1/organizations/{id}/work-sites
GET  /api/v1/attendance/events
```

Mobile flow:

```text
Home
  → Clock In
  → Camera selfie
  → GPS capture
  → Work site confirmation
  → Submit
  → Success screen
```

Admin flow:

```text
Attendance
  → See event
  → See selfie
  → See GPS
  → See geofence result
```

Acceptance criteria:

- Employee can clock in
- Backend stores event
- Backend stores selfie object key
- Backend validates geofence with PostGIS
- Admin can see the event

## Phase 6 — Anti-Cheat MVP

Add after the attendance vertical slice works.

Backend:

```text
POST /api/v1/devices/register
POST /api/v1/anti-cheat/ip-check
POST /api/v1/anti-cheat/location-consistency
POST /api/v1/anti-cheat/impossible-travel
```

Mobile:

- Android mock location check
- Device fingerprint
- VPN warning UI
- Low GPS accuracy warning
- Device untrusted warning

Admin:

- Risk flags on event detail
- Review/approve/reject
- Audit log entry for manual decisions

## Phase 7 — Hardening

After MVP:

- Push notifications
- Offline queue
- Cloudflare R2 lifecycle rules
- Data retention settings
- Rate limiting
- Audit log export
- Face matching/liveness optional
- MDM/company-managed device support

## Suggested First 3 Days

### Day 1

- Repo skeleton
- Backend Axum app
- Docker Postgres/PostGIS
- Migrations
- Health endpoint
- Register/login endpoints

### Day 2

- Organization CRUD
- Employee CRUD
- Admin login/dashboard shell
- Employee list page

### Day 3

- Work site CRUD
- Google Maps pin/radius
- Mobile login
- Mobile Home screen
- Clock in capture screen

## Important Product Notes

- Do not rely on image EXIF GPS metadata.
- Capture GPS separately from the selfie.
- Selfie should be camera-only, not camera-roll upload.
- Anti-cheat should be risk scoring, not absolute truth.
- Every admin override must be audited.
- Start with one vertical slice before building all features.
