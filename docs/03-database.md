# 03 — Database

Postgres 17 + PostGIS 3.4. All data lives in the `public` schema. Migrations are plain SQL files in `backend/migrations/`, applied at backend startup via SQLx.

## Entity overview

```mermaid
erDiagram
  USERS ||--o{ ORGANIZATION_MEMBERSHIPS : "is a member of"
  ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERSHIPS : "has members"
  ORGANIZATIONS ||--o{ DEPARTMENTS : "has"
  DEPARTMENTS ||--o{ EMPLOYEES : "groups"
  ORGANIZATIONS ||--o{ EMPLOYEES : "employs"
  EMPLOYEES ||--o{ ATTENDANCE_EVENTS : "produces"
  WORK_SITES ||--o{ ATTENDANCE_EVENTS : "validates against"
  EMPLOYEES ||--o{ ATTENDANCE_SESSIONS : "has sessions"
  ATTENDANCE_SESSIONS ||--o{ ATTENDANCE_EVENTS : "contains"
  ORGANIZATIONS ||--o{ WORK_SITES : "has"
  ORGANIZATIONS ||--o{ INVITATIONS : "issues"
  USERS ||--o{ INVITATIONS : "accepts"
  USERS ||--o{ REFRESH_TOKENS : "owns"
  USERS ||--o{ DEVICES : "owns"
  USERS ||--o{ PUSH_SUBSCRIPTIONS : "owns"
  DEVICES ||--o{ PUSH_SUBSCRIPTIONS : "subscribes"
  ATTENDANCE_EVENTS ||--o{ VPN_CHECKS : "has"
  ATTENDANCE_EVENTS ||--o{ MOCK_LOCATION_CHECKS : "has"
  ATTENDANCE_EVENTS ||--o{ GEOFENCE_CHECKS : "has"
  ATTENDANCE_EVENTS ||--o{ LIVENESS_FRAMES : "has"
  ORGANIZATIONS ||--o{ REMINDERS : "schedules"
  USERS ||--o{ AUDIT_LOGS : "performs"
  ORGANIZATIONS ||--o{ AUDIT_LOGS : "scoped to"
```

## Tables (high level)

| Table | Purpose |
|---|---|
| `users` | Login accounts. Identified by email or phone. Holds the argon2 password hash. |
| `organizations` | Tenants. Each has a `slug` (URL-safe) and a `timezone`. |
| `organization_memberships` | A user's role (`owner` / `admin` / `manager` / `employee` / `super_admin`) and status (`pending` / `active` / `suspended` / `removed`) within an org. The org-access middleware reads this table. |
| `departments` | Optional grouping inside an org. |
| `employees` | People who clock in. Linked to a `user_id` and a `department_id`. Has its own `status` (`active` / `inactive` / `terminated`). |
| `work_sites` | A physical location with a `center GEOGRAPHY(POINT)` and `radius_m`. Geofence is computed via `ST_Distance(geog, point) <= radius_m`. |
| `attendance_events` | One row per clock-in / clock-out. Holds the GPS, the selfie object key, the device fingerprint, and the anti-cheat scores (`vpn_risk_score`, `mock_location_risk_score`, `device_integrity_risk_score`, plus a composite `risk_score` and a `verdict`). |
| `attendance_sessions` | A clock-in / clock-out pair. Status: `open` / `closed` / `flagged` / `voided`. |
| `geofence_checks` | One row per geofence evaluation. Linked to the event. |
| `vpn_checks` | One row per VPN/IP check. Holds the IP, the verdict, the country/city, and the raw provider payload. |
| `mock_location_checks` | One row per mock-location check. |
| `liveness_frames` | Frames uploaded for liveness scoring. Holds the R2 object key and the stub scoring result. |
| `invitations` | Token-based invite links. Status: `pending` / `accepted` / `revoked` / `expired`. |
| `refresh_tokens` | Opaque hashed tokens. Rotated on use. |
| `devices` | Device fingerprint. Holds the platform, OS version, app version, and trust level. |
| `push_subscriptions` | Web Push subscriptions (planned for APNs / FCM). Has a `user_id` so we can push per-user. |
| `reminders` | Scheduled reminders. The send is a no-op today; the outbox + cron are in place. |
| `audit_logs` | Every admin override writes a row. Who, what, why, when, from-where. |

## Enums

| Enum | Values |
|---|---|
| `org_role` | `super_admin`, `owner`, `admin`, `manager`, `employee` |
| `member_status` | `pending`, `active`, `suspended`, `removed` |
| `employee_status` | `active`, `inactive`, `terminated` |
| `work_site_status` | `active`, `inactive` |
| `attendance_event_type` | `clock_in`, `clock_out`, `break_start`, `break_end` |
| `attendance_session_status` | `open`, `closed`, `flagged`, `voided` |
| `geofence_result` | `inside`, `outside`, `unknown` |
| `integrity_result` | `pass`, `warning`, `fail`, `unknown` |

## How to add a migration

Migrations are forward-only SQL files named `<UTC-timestamp>_<snake_case_description>.sql`. The convention is `YYYYMMDDhhmmss`.

1. Pick a timestamp in the future. The current convention is to use the date + a counter (`20260612022249` is the fifth migration on 2026-06-12).
2. Create the file:

   ```bash
   # from repo root
   ts=$(date -u +%Y%m%d%H%M%S)
   touch "backend/migrations/${ts}_add_my_thing.sql"
   ```

3. Write the SQL. Use `IF NOT EXISTS` / `IF EXISTS` where possible so the migration is idempotent (helps when replaying against a partially-migrated DB).

   ```sql
   -- example: add a column with a default
   ALTER TABLE public.employees
       ADD COLUMN IF NOT EXISTS employee_number TEXT;
   CREATE INDEX IF NOT EXISTS employees_employee_number_idx
       ON public.employees (employee_number);
   ```

4. Run the backend once. Migrations are applied at startup:

   ```bash
   make backend
   ```

   The startup log line `migrations applied` confirms success. If a migration fails, the backend will refuse to start and print the SQL error.

5. Or apply manually with the SQLx CLI:

   ```bash
   cd backend
   cargo install sqlx-cli --no-default-features --features rustls,postgres
   sqlx migrate run
   ```

6. (If the migration touches code) update the affected `backend/src/routes/*.rs` and run:

   ```bash
   cd backend
   cargo build
   cargo test
   cargo clippy --all-targets --locked -- -D warnings
   ```

7. Verify the full e2e harness still passes:

   ```bash
   make verify
   ```

## Migration rollback

Migrations are forward-only. There is no automatic rollback. To roll back:

1. Write a new migration that reverses the change (e.g. `DROP COLUMN`, `DROP TABLE`).
2. If the migration is destructive and was already deployed, **back up the data first** with `pg_dump` or a snapshot.
3. Coordinate with anyone else who has a copy of the DB.

## Schema snapshots and the reference file

`docs/schema.sql` is a snapshot of the **initial** migration. It is a reference for new engineers, not a live source of truth. The live source of truth is the chain of `backend/migrations/*.sql` files in chronological order.

If you want to regenerate `docs/schema.sql` from the current migrations:

```bash
# from repo root
# 1. Spin up a fresh DB
docker compose -f infra/docker-compose.yml up -d
# 2. Apply all migrations
cd backend && sqlx migrate run
# 3. Dump the schema only (no data)
pg_dump --schema-only --no-owner --no-privileges \
    -U tiktok -h localhost -d tiktok \
    > ../docs/schema.sql
```

## Local Postgres

The dev Postgres runs on **`localhost:5433`** (not the default 5432) so it doesn't collide with Homebrew's default install.

- **Image**: `postgis/postgis:16-3.4` (via `infra/docker-compose.yml`)
- **DB**: `tiktok`
- **Role**: `uriah` (no password, `trust` auth on localhost)
- **Connection string**: `postgres://uriah@localhost:5433/tiktok`

Useful commands:

```bash
make db-start                # start Postgres (idempotent)
make db-stop                 # stop Postgres
make db-status               # show whether it's running
make db-shell                # open a psql shell
make db-migrate              # run sqlx migrations manually
make db-reset                # DROP + recreate the database (DESTRUCTIVE)
```

If the schema is corrupted (e.g. a half-applied migration from a broken deploy), reset it:

```bash
psql -U uriah -h localhost -p 5433 -d tiktok \
    -c "drop schema public cascade; create schema public;"
cd backend && sqlx migrate run
```

## Data integrity rules

- All foreign keys are `ON DELETE` cascading or restricting, depending on the relationship. Membership is hard-deleted with the user. Attendance events are preserved when an employee is deactivated.
- `created_at` and `updated_at` are filled by `DEFAULT now()` and maintained in the application code where the application is the source of truth.
- UUIDs are `gen_random_uuid()` (pgcrypto). All IDs are `UUID` — no `SERIAL`.
- All time columns are `TIMESTAMPTZ` — never `TIMESTAMP`. The backend serializes as RFC 3339 strings with a `Z` suffix.
- All money- or counter-shaped values use `BIGINT` or `NUMERIC(10, 4)`. Floats are used only for lat/lng and risk scores.

## Backups

For production, see [`10-deployment.md`](10-deployment.md) § "Backups". For local dev, the data lives in the `tiktok-postgres` Docker volume; you can snapshot it with `docker volume create ... && docker run --rm -v tiktok-postgres:/from -v $PWD:/to busybox tar czf /to/pg-snapshot.tar.gz -C /from .`.
