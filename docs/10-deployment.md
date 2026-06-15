# 10 — Deployment

How to ship the three apps to production. The target topology is:

```mermaid
graph LR
  CDN[CDN / WAF<br/>HTTPS only]

  subgraph App Tier
    BE1[Backend Pod 1]
    BE2[Backend Pod 2]
    BE3[Backend Pod N]
  end

  subgraph Data Tier
    PG_M[(Postgres 17<br/>+ PostGIS<br/>primary)]
    PG_R[(Postgres 17<br/>read replica)]
    R2[(Cloudflare R2<br/>selfies + liveness)]
  end

  subgraph Clients
    iOS[iOS App<br/>TestFlight / App Store]
    AND[Android App<br/>Play Internal / Play Store]
    WEB[Admin<br/>Static host<br/>Vercel / S3+CloudFront]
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
  iOS -->|HTTPS| CDN
  AND -->|HTTPS| CDN
  WEB -->|HTTPS| CDN
```

## Build artifacts

| App | Artifact | Size (rough) |
|---|---|---|
| Backend | `target/release/backend` (static-ish Linux binary) | ~30 MB stripped |
| Admin | `admin/.next/` (Next.js standalone build) | ~50 MB |
| Mobile iOS | `mobile/ios/build/Release-iphoneos/TiktokAttendanceMobile.app` | ~10 MB |
| Mobile Android | `mobile/android/app/build/outputs/apk/release/app-release.apk` | ~15 MB |

## Backend deployment

### Containerize

```dockerfile
# backend/Dockerfile
FROM rust:1.80-slim AS builder
WORKDIR /app
COPY . .
RUN cargo build --release --locked

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=builder /app/target/release/backend /usr/local/bin/backend
EXPOSE 3000
ENTRYPOINT ["/usr/local/bin/backend"]
```

Multi-stage keeps the final image ~80 MB.

### Required env (prod)

```dotenv
DATABASE_URL=postgres://<user>:<pwd>@<host>:5432/tiktok
JWT_SECRET=<long-random-string-min-32-bytes>      # rotate
SERVER_ADDR=0.0.0.0:3000
RUST_LOG=info,json
CORS_ALLOWED_ORIGINS=https://admin.example.com

# Cloudflare R2 (real values, not "replace-me")
R2_BUCKET=attendance-prod
R2_ACCOUNT_ID=<cloudflare-account-id>
R2_ACCESS_KEY_ID=<r2-key>
R2_SECRET_ACCESS_KEY=<r2-secret>

# IP intel (optional but recommended)
IP_INTEL_PROVIDER=ipinfo
IPINFO_TOKEN=<ipinfo-token>
```

### Migrations at deploy time

Migrations are applied at backend startup. For zero-downtime:

1. Run the new code with the **old** schema first (forward-compatible)
2. Apply the migration (idempotent if written with `IF NOT EXISTS`)
3. Cut traffic to the new pods

For destructive changes:

1. Deploy code that works with both schemas (often: a new nullable column)
2. Backfill data
3. Deploy code that requires the new column
4. In a separate deploy, drop the old column

There is no automatic rollback. To roll back, deploy the previous container image and write a forward-only migration that reverses the change.

### Database

For production:

- **Postgres 17** with the **postgis** extension
- **Point-in-time recovery** enabled (WAL archiving)
- **Read replica** for read-heavy admin pages (the reports route)
- **Connection pool**: `sqlx` defaults are fine for ≤ 50 concurrent connections. Above that, tune the pool size in `backend/src/db.rs`.

Backup strategy:

| Frequency | Retention | Mechanism |
|---|---|---|
| Continuous (PITR) | 7 days | WAL archiving to S3/R2 |
| Daily snapshot | 30 days | `pg_dump` + object storage |
| Weekly snapshot | 1 year | `pg_basebackup` to cold storage |

Restore drill: do this at least quarterly. The full procedure is in [`11-runbook.md`](11-runbook.md) § "Restore from backup".

### Object storage

Cloudflare R2 bucket setup:

1. Create a bucket (e.g. `attendance-prod`) in the Cloudflare dashboard
2. Create an API token with **Object Read & Write** scoped to that bucket
3. Set the four `R2_*` env vars
4. Configure a CORS rule to allow `PUT` from your admin and mobile origins (or use presigned URLs only and skip CORS)
5. Set a lifecycle rule to delete selfies after N days (per org retention policy)

### Health checks

The backend exposes `GET /healthz` (no auth) returning `200 ok` if the process is up. Use this for k8s liveness/readiness probes.

For deeper checks (DB reachable, R2 reachable), build a `GET /readyz` that pings Postgres. (Not yet implemented — tracked in [`12-roadmap.md`](12-roadmap.md).)

## Admin deployment

The admin is a Next.js 15 app. Build:

```bash
cd admin
pnpm install --frozen-lockfile
pnpm build      # outputs .next/
```

Deploy to a Node host (Vercel, Fly, Render, or self-hosted):

- Vercel: zero-config; set `NEXT_PUBLIC_API_BASE` in the project env
- Self-hosted: `pnpm start` (runs `next start` on port 3001)
- Static export: not supported (the dashboard is fully client-rendered, but the login page uses cookies/localStorage and needs to be SSR-inert)

Required env:

```dotenv
NEXT_PUBLIC_API_BASE=https://api.example.com/api/v1
# NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=<key>     # for the work-sites map picker
```

## Mobile deployment

### iOS — TestFlight → App Store

1. **App Store Connect** setup:
   - Create the app record
   - Set the bundle ID to `com.example.tiktokattendance`
   - Create an App Attest key (for the real iOS attestation flow)
   - Create an APNs key (for push notifications — not yet wired)

2. **Build**:
   ```bash
   cd mobile/ios
   pod install
   xcodebuild -workspace TiktokAttendanceMobile.xcworkspace \
              -scheme TiktokAttendanceMobile \
              -configuration Release \
              -archivePath build/TiktokAttendanceMobile.xcarchive \
              archive
   ```

3. **Sign + export**:
   ```bash
   xcodebuild -exportArchive \
              -archivePath build/TiktokAttendanceMobile.xcarchive \
              -exportPath build/release \
              -exportOptionsPlist ExportOptions.plist
   ```
   `ExportOptions.plist` defines the provisioning profile + signing identity.

4. **Upload to TestFlight**:
   ```bash
   xcrun altool --upload-app --type ios --file build/release/TiktokAttendanceMobile.ipa
   # or, in Xcode 14+:
   xcrun notarytool ...  # for macOS apps; iOS uses Transporter
   open -a Transporter
   ```

5. **Submit to App Store**: in App Store Connect → My Apps → TestFlight → select the build → submit for review.

6. **Privacy manifest**: `mobile/ios/TiktokAttendanceMobile/PrivacyInfo.xcprivacy` must be accurate. App Store Connect will warn if your declared API reasons don't match Apple's required-reasons list.

### Android — Play Internal → Play Store

1. **Google Play Console** setup:
   - Create the app
   - Set up a Play Integrity API key
   - Upload a service-account JSON for backend-side token verification

2. **Build**:
   ```bash
   cd mobile/android
   ./gradlew assembleRelease
   # APK: app/build/outputs/apk/release/app-release.apk
   # AAB (preferred for Play): ./gradlew bundleRelease
   ```

3. **Sign**: configure a `release` signing config in `android/app/build.gradle` with your keystore. Never commit the keystore.

4. **Upload to Play Internal**:
   ```bash
   fastlane supply --track internal --aab android/app/build/outputs/bundle/release/app-release.aab
   # or upload via the Play Console web UI
   ```

5. **Promote to Production**: Play Console → Release management → Create release → Promote from internal.

## DNS, TLS, edge

| Record | Type | Value |
|---|---|---|
| `api.example.com` | A / CNAME | the backend load balancer |
| `admin.example.com` | A / CNAME | the admin host |

Use a managed TLS cert (Let's Encrypt via cert-manager, or Cloudflare's automatic HTTPS).

CDN configuration (Cloudflare in front of the backend):

- Cache static GETs (admin assets, mobile app bundles)
- Don't cache anything under `/api/`
- Enable HTTP/2 and HTTP/3
- Enable bot protection on `/auth/login` and `/auth/register`

## Observability

The backend uses `tracing` and `tracing-subscriber`. In prod:

- Set `RUST_LOG=info,json` to get structured JSON logs
- Ship logs to a log aggregator (CloudWatch, Datadog, Loki)
- Set up alerts on:
  - 5xx rate > 1% over 5 min
  - p99 latency > 500ms over 5 min
  - DB connection pool exhaustion
  - R2 4xx rate > 0.5% (presigned URL misconfig)

Metrics to emit (suggested):

- `attendance_events_total{verdict=pass|warning|fail}`
- `attendance_events_per_org{org_id=...}`
- `auth_login_total{result=success|failure}`
- `photo_upload_bytes_total`
- `vpn_check_score_histogram`

Not yet implemented; tracked in [`12-roadmap.md`](12-roadmap.md).

## Rollback

| App | Rollback |
|---|---|
| Backend | Re-deploy the previous container image. The DB schema is forward-only, so the previous code must be forward-compatible with the current schema (a "shrink → migrate → expand" pattern). |
| Admin | Re-deploy the previous build. Stateless. |
| Mobile iOS | Cannot un-publish. Stop the rollout in App Store Connect; for an emergency, submit a hotfix build. |
| Mobile Android | Halt the rollout in Play Console; users who haven't updated keep the previous version. For an emergency, publish a hotfix. |

## Pre-launch checklist

- [ ] `JWT_SECRET` is at least 32 random bytes
- [ ] `R2_*` env vars point at a real bucket, not `replace-me`
- [ ] `CORS_ALLOWED_ORIGINS` lists the admin origin (not `*`)
- [ ] HTTPS-only at the edge
- [ ] DB backups are running and the restore drill succeeded in the last 90 days
- [ ] `make verify` is green against the production build
- [ ] Privacy manifest / data safety form is accurate
- [ ] Push notification certificates (APNs, FCM) are uploaded
- [ ] At least one on-call rotation is in place
- [ ] Status page URL is decided
