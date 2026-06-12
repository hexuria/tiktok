# TikTok Attendance App — Product Requirements Document

## 1. Product Summary

Build a cross-platform employee attendance app that lets employees clock in and clock out from their mobile devices while validating their location with geofencing, selfie capture, GPS data, and anti-cheat checks.

The product supports multiple organizations. Each organization has its own employees, work sites, admins, attendance records, and reports.

## 2. Primary Users

### Employees

Employees use the mobile app to:

- Log in with company credentials or invite link.
- Select their organization if they belong to multiple organizations.
- Clock in and clock out.
- Take a required selfie during clock events.
- Allow location access.
- View their attendance history.
- Receive warnings if geofence, selfie, VPN, or location checks fail.

### Organization Admins / Managers

Admins use the web dashboard to:

- Create and manage organizations.
- Add employees.
- Invite employees.
- Create office/work sites with geofences.
- View live attendance activity.
- Review exceptions and suspicious clock events.
- Export reports.
- Manually correct attendance when needed.

### System Owner / Super Admin

A platform-level admin can:

- Manage all organizations.
- View platform health.
- Manage plans/billing later.
- Manage global anti-cheat rules.

## 3. Goals

The MVP should deliver:

1. Multi-organization support.
2. Employee clock in / clock out.
3. GPS capture at clock event time.
4. Selfie capture at clock event time.
5. Geofence validation against office/work sites.
6. Basic anti-cheat checks for:
   - VPN/proxy risk.
   - Mock location risk.
   - Root/jailbreak risk.
   - Device fingerprinting.
   - Impossible travel detection.
7. Admin dashboard for managing organizations, employees, sites, and attendance.
8. Postgres + PostGIS database.
9. Cloudflare R2 photo storage.
10. Google Maps integration for site/geofence management.

## 4. Non-Goals for MVP

The MVP should not include:

- Payroll processing.
- Payroll tax compliance.
- Full biometric face matching.
- Complex shift scheduling.
- Overtime calculations.
- Employee messaging/chat.
- Hardware kiosk mode.
- Advanced workforce planning.

Face matching can be added later, but the MVP should focus on reliable selfie capture, auditability, and anti-cheat scoring.

## 5. Recommended Tech Stack

### Mobile App

- React Native
- TypeScript
- React Navigation
- React Query / TanStack Query
- Zustand or Redux Toolkit for local state
- react-native-maps
- react-native-geolocation-service or expo-location
- react-native-vision-camera or expo-camera
- react-native-device-info
- react-native-permissions
- react-native-keychain for secure token storage
- react-native-firebase or expo-notifications for push notifications

### Backend

- Rust
- Axum
- SQLx or Diesel for Postgres
- PostGIS support
- JWT access tokens
- Refresh token rotation
- Cloudflare R2 S3-compatible upload
- Redis later for rate limiting/session storage if needed

### Database

- Postgres
- PostGIS extension
- UUID primary keys
- Geography columns for location/geofence data
- JSONB columns for anti-cheat payloads

### Admin Dashboard

- React
- Next.js
- TypeScript
- Tailwind CSS
- React Query
- Google Maps JavaScript API
- Mapbox can be substituted later if needed

### Infrastructure

- Cloudflare R2 for selfie storage
- Cloudflare CDN in front of backend
- Object storage presigned uploads
- HTTPS everywhere
- Environment-based configuration
- Structured JSON logs

## 6. Core Functional Requirements

### 6.1 Organization Management

The system must support multiple organizations.

Requirements:

- Create organization.
- Update organization name, timezone, logo, status.
- Assign admins and managers.
- Assign employees.
- Each organization has isolated data.

### 6.2 Employee Management

Admins must be able to:

- Invite employees by email or phone.
- Add employee name, employee number, department, and role.
- Deactivate employees.
- Reactivate employees.
- View employee attendance history.

Employees must be able to:

- Accept invitation.
- Create or link account.
- Log in.
- View assigned organization.
- Clock in/out if active.

### 6.3 Work Sites and Geofencing

Admins must be able to create work sites.

Each work site should include:

- Site name.
- Address.
- Latitude/longitude.
- Radius in meters.
- Optional polygon boundary.
- Status: active/inactive.

Clock events must be checked against the selected work site.

Geofence result should include:

- Inside/outside.
- Distance from site center.
- GPS accuracy.
- Whether accuracy was acceptable.
- Whether the event passed or failed geofence validation.

### 6.4 Clock In / Clock Out

Employees must be able to:

- Clock in.
- Clock out.
- Add an optional note if allowed by organization settings.
- View clock event confirmation.

The app must capture:

- Timestamp.
- GPS location.
- GPS accuracy.
- Device ID.
- IP address.
- App version.
- OS version.
- Selfie image key.
- Anti-cheat signals.

Clock out should preferably require the same selfie/location validation as clock in, but this can be configurable per organization.

### 6.5 Selfie Capture

The mobile app must capture a selfie at the moment of clock event.

Requirements:

- Use native camera.
- Prevent uploading from camera roll for required selfie.
- Compress image before upload.
- Upload to Cloudflare R2 through presigned URL.
- Store only object key in database.
- Store capture timestamp.
- Later, optionally run face matching or liveness detection.

Important note:

Do not rely only on EXIF GPS metadata from the image. iOS and Android may strip image metadata. The app should capture GPS separately and store it as structured location data on the attendance event.

### 6.6 Anti-Cheat

The system should score each clock event for risk.

Checks:

1. VPN/proxy risk
   - Check public IP against VPN/proxy/Tor/anonymous proxy databases.
   - Compare IP geolocation to captured GPS location.
   - Flag large mismatch between IP country/city and GPS country/city.

2. Mock location detection
   - Android: detect mock location providers and developer mock settings.
   - iOS: limited detection, but check for abnormal location provider behavior.

3. Device integrity
   - Android: Play Integrity API.
   - iOS: App Attest where possible.
   - Flag rooted/jailbroken devices when detectable.

4. Device fingerprint
   - Store device ID, platform, model, OS version, app version.
   - Flag sudden device changes.

5. Impossible travel
   - Compare current event location with previous event location.
   - Flag if movement speed is unrealistic.

6. Location accuracy
   - Require GPS accuracy below configured threshold, for example 50 meters.
   - Reject or flag low-accuracy locations.

7. Auditability
   - Store raw anti-cheat payloads in JSONB.
   - Store final risk score and flags.
   - Admins can review and override.

Anti-cheat is not perfect. The MVP should treat anti-cheat as risk scoring, not absolute proof.

## 7. Data Model Summary

Main entities:

- users
- organizations
- organization_memberships
- departments
- employees
- work_sites
- attendance_events
- attendance_sessions
- geofence_checks
- device_trust_records
- vpn_checks
- mock_location_checks
- audit_logs
- invitations
- refresh_tokens

See `docs/database-schema.sql` for detailed SQL.

## 8. API Summary

Main API groups:

- Auth
- Current user
- Organizations
- Employees
- Departments
- Work sites
- Attendance
- Device trust
- Anti-cheat
- Photos
- Reports
- Audit logs

See `docs/api-endpoints.md` for detailed endpoints.

## 9. Screen Flow Summary

Mobile employee app:

1. Splash
2. Permissions
3. Login / Invite accept
4. Organization selection
5. Home
6. Clock in flow
7. Clock out flow
8. Attendance history
9. Profile/settings

Admin web dashboard:

1. Login
2. Dashboard
3. Organizations
4. Employees
5. Work sites/geofences
6. Attendance
7. Exceptions/reviews
8. Reports
9. Settings

See `docs/screen-flow.md` for detailed screen flow.

## 10. MVP Acceptance Criteria

The MVP is complete when:

- An admin can create an organization.
- An admin can invite employees.
- An employee can accept invite and log in.
- An admin can create a work site with geofence radius.
- An employee can clock in with selfie and GPS.
- Backend validates geofence using PostGIS.
- Backend stores selfie object key from Cloudflare R2.
- Backend records VPN, mock location, and device risk signals.
- Admin can view attendance events and risk flags.
- Admin can export attendance records.
- Mobile app prevents selecting selfie from camera roll for required clock events.
- Database schema supports multiple organizations and PostGIS location queries.

## 11. Privacy and Compliance Notes

Because this app collects location and selfie data, the product should include:

- Employee consent screen.
- Clear privacy policy.
- Data retention policy.
- Ability to deactivate employees.
- Encryption at rest for sensitive data.
- HTTPS for all API calls.
- Secure token storage on mobile.
- Audit logs for admin overrides.
- Configurable retention for selfies and location data.

## 12. Suggested Build Phases

### Phase 1 — Foundation

- Create project folders.
- Set up backend Axum app.
- Set up Postgres/PostGIS schema.
- Set up auth.
- Set up organization/employee models.
- Set up admin dashboard shell.

### Phase 2 — Attendance Core

- Mobile login.
- Mobile clock in/out.
- GPS capture.
- Selfie capture.
- Cloudflare R2 presigned upload.
- Backend attendance event creation.
- PostGIS geofence validation.

### Phase 3 — Anti-Cheat MVP

- Device registration.
- Device fingerprint.
- VPN/IP risk checks.
- Mock location checks.
- Risk scoring.
- Admin exception review.

### Phase 4 — Admin Operations

- Attendance dashboard.
- Reports.
- Manual overrides.
- Employee management.
- Work site management.
- Google Maps geofence UI.

### Phase 5 — Hardening

- Push notifications.
- Offline queue.
- Rate limiting.
- Audit log hardening.
- Face matching/liveness optional.
- MDM/company-managed device support.
