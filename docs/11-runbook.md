# 11 — Runbook

What to do when things break, and how to operate the deployed system. Each section has a clear **"you'll know it's this when..."** symptom, the cause, and the fix.

## Common dev errors

### "Address already in use (os error 48)" — backend won't start

Another backend is bound to :3000.

```bash
# find it
lsof -nP -iTCP:3000 -sTCP:LISTEN
# kill it
kill -9 <pid>
# or, if it's a stale cargo process
pkill -f target/debug/backend
```

`make backend` will refuse to start and tell you the PID. Use `make kill-ports` to free 3000/3001/8081 in one shot (**destructive — kills whatever's on those ports**).

### "ECONNREFUSED 127.0.0.1:5433" — Postgres not running

```bash
make db-start
make db-status    # confirm
```

If `make db-start` doesn't bring it up, the data dir might be corrupted:

```bash
# from the Makefile
PG_DATA := /opt/homebrew/var/postgresql@17
ls -la $PG_DATA
# if PG_VERSION is missing or the dir is empty, initdb:
/opt/homebrew/opt/postgresql@17/bin/initdb -D $PG_DATA -U uriah --auth=trust
make db-start
```

### "no `Multipart` in `extract`"

Old cargo build cache.

```bash
cd backend
cargo clean -p backend
cargo build
```

### "Address already in use" on the iOS simulator

The simulator has multiple devices. The default in `mobile/ios/Pods/...` may be locked.

```bash
xcrun simctl list devices booted    # see what's running
xcrun simctl shutdown all
open -a Simulator                   # boots the default
```

### "Makefile:32: *** extraneous `endef`. Stop."

The Makefile was hand-edited. Restore:

```bash
git checkout Makefile
```

### "permission denied for schema public"

The migration was applied by a different role. Re-apply as the dev role:

```bash
psql -U uriah -h localhost -p 5433 -d tiktok \
    -c "drop schema public cascade; create schema public;"
cd backend && sqlx migrate run
```

### `pnpm ios` fails with `non-modular-include-in-framework-module`

RN 0.76 + Xcode 16 + Folly. The Podfile already has a workaround at `mobile/ios/Podfile:39-50`. If you regenerated the Pods:

```bash
cd mobile/ios
pod deintegrate
pod install
```

The upstream fix lands in RN 0.78+. Tracked in [`12-roadmap.md`](12-roadmap.md).

### iOS build hangs on `Bundle React Native code and images`

The Metro bundler isn't running. Start it in a separate terminal:

```bash
make mobile-start
```

Then reload the simulator (Cmd-R).

## Common prod errors

### 5xx spike

1. Check the backend logs (`tail -f /var/log/tiktok-attendance.log` or your log aggregator).
2. Is the DB reachable? `psql $DATABASE_URL -c "select 1"`.
3. Is the connection pool exhausted? Look for `connection pool timed out` in the logs. Restart the backend pods to clear the pool.
4. Is R2 reachable? `curl -I https://<accountid>.r2.cloudflarestorage.com`.
5. Recent deploy? Roll back to the previous image (see [`10-deployment.md`](10-deployment.md) § "Rollback").

### `401 Unauthorized` for users who should be logged in

The JWT expired (24h default) or the secret was rotated. Have the user re-login.

If a whole org is affected: check that the org still exists (`SELECT * FROM organizations WHERE id = '...';`) and that the membership is `active` (`SELECT * FROM organization_memberships WHERE user_id = '...' AND organization_id = '...';`).

### `403 Forbidden` on a route the user should have access to

The user is not an **active member** of the org. Either:

- The membership was suspended (`status != 'active'`)
- The membership is missing entirely

```sql
select * from public.organization_memberships
where user_id = '<user-uuid>';

-- re-activate:
update public.organization_memberships
set status = 'active'
where user_id = '<user-uuid>' and organization_id = '<org-uuid>';
```

### `409 Conflict` from the invite endpoint

The invite is already accepted, revoked, or expired. Check:

```sql
select * from public.invitations where token = '<token>';
```

`status` is one of `pending`, `accepted`, `revoked`, `expired`. If it's `accepted`, the user needs to log in directly.

### `413 Payload Too Large` on photo upload

The default body limit is 60 MB. The actual selfie should be < 5 MB. If the mobile is uploading raw HEIC, compress first.

To raise the limit temporarily: edit `DefaultBodyLimit::max(60 * 1024 * 1024)` in `backend/src/main.rs`. Don't raise it in prod without thinking about memory pressure.

### CORS error in the browser console

The admin origin isn't in `CORS_ALLOWED_ORIGINS`. Add it:

```bash
# in the env / .env
CORS_ALLOWED_ORIGINS=https://admin.example.com,https://admin-staging.example.com
```

Restart the backend.

## Operational tasks

### Rotate `JWT_SECRET`

> This invalidates every active JWT. All users will be logged out.

1. Set the new value in the secret store / env.
2. Roll the backend pods one at a time (so a misconfig doesn't lock everyone out simultaneously).
3. Communicate to users: "You've been logged out. Please log in again."

### Restore from backup

> This is a destructive operation. Take a snapshot of the current state first.

1. Get the most recent backup: `aws s3 cp s3://tiktok-backups/db/pg_dump-2026-06-12.dump ./`
2. Stop the backend (no writes during restore).
3. Restore: `pg_restore --clean --if-exists --no-owner --no-privileges -d tiktok ./pg_dump-2026-06-12.dump`
4. If the restore fails, check the PITR WAL archive: `pg_basebackup --progress --checkpoint=fast` then replay WAL to the target time.
5. Start the backend. Run `make verify` to confirm.

### Disable an organization

> Reversible. Sets `status = 'suspended'` on the org and all its memberships.

```sql
update public.organizations set status = 'suspended', updated_at = now()
where id = '<org-uuid>';

update public.organization_memberships set status = 'suspended'
where organization_id = '<org-uuid>';

-- audit
insert into public.audit_logs (actor_user_id, organization_id, action, reason)
values (null, '<org-uuid>', 'org.suspend', 'manual disable');
```

The middleware (`require_auth_and_org_access`) checks both the org and the membership status, so a suspended user gets 403 on the next request.

### Delete a user (GDPR right-to-erasure)

> Cascades to memberships, devices, refresh tokens, push subs. Does **not** delete attendance events (audit trail). For full erasure, redact PII columns manually.

```sql
delete from public.users where id = '<user-uuid>';
```

If the user has attendance events you must also redact, do it in the same transaction.

### Add a new anti-cheat threshold

The thresholds are hard-coded today (in `backend/src/routes/anti_cheat.rs` and `backend/src/routes/attendance.rs`). To change for a specific org, add a per-org `settings` JSONB column on `organizations` and read it in the scoring fn. Tracked in [`12-roadmap.md`](12-roadmap.md).

## Database operations

### Long-running query

Find it:

```sql
select pid, now() - query_start as duration, state, query
from pg_stat_activity
where state = 'active' and now() - query_start > interval '5 seconds'
order by duration desc;
```

Cancel it: `select pg_cancel_backend(<pid>);` (graceful) or `select pg_terminate_backend(<pid>);` (force).

### Vacuum and analyze

Run weekly:

```sql
vacuum (analyze, verbose) public.attendance_events;
vacuum (analyze, verbose) public.vpn_checks;
vacuum (analyze, verbose) public.mock_location_checks;
```

For busy tables, consider autovacuum tuning:

```sql
alter table public.attendance_events set (
    autovacuum_vacuum_scale_factor = 0.05,
    autovacuum_analyze_scale_factor = 0.02
);
```

### Check disk usage

```sql
select schemaname, relname,
       pg_size_pretty(pg_total_relation_size(relid)) as total_size
from pg_stat_user_tables
order by pg_total_relation_size(relid) desc
limit 20;
```

If a table is unexpectedly large, look for orphaned rows (e.g. selfies whose R2 object was deleted).

## Health checks

| Check | How | Expected |
|---|---|---|
| Backend liveness | `GET /healthz` | `200 ok` |
| DB reachable | `select 1` via psql | 0 rows, no error |
| R2 reachable | `curl -I <bucket>.r2.cloudflarestorage.com` | `200` or `403` (auth is fine) |
| Admin reachable | `GET https://admin.example.com` | `200` |
| Mobile app build | App Store Connect / Play Console | Latest version is "Ready for Sale" / "Published" |

Set up a synthetic check (Pingdom, Uptime Robot, Checkly) that hits `/healthz` every minute and alerts on 2 consecutive failures.

## What to do when you're paged at 3am

1. Acknowledge the page.
2. Check the status page. Is it us or a third party (Cloudflare, R2, App Store)?
3. If us: check the backend logs and the DB.
4. If a deploy caused it: roll back. Don't debug in prod.
5. If it's a third-party outage: post to the status page, set expectations, and wait it out.
6. After the incident, write a postmortem: timeline, root cause, action items.
