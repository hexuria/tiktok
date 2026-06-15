# 04 — API Reference

Base path for all API routes:

```text
/api/v1
```

All authenticated routes require:

```http
Authorization: Bearer <access_token>
```

Most request and response bodies should use JSON. File uploads should use presigned Cloudflare R2 URLs, not direct multipart uploads to the API.

## Conventions

- **Timestamps** are RFC 3339 strings with a `Z` suffix (UTC). The backend serializes everything as `TIMESTAMPTZ`; the mobile and admin apps parse with `new Date(...)` / `Date.parse(...)`.
- **IDs** are UUIDs (RFC 4122). The backend uses `gen_random_uuid()` from pgcrypto.
- **Errors** follow a consistent envelope: `{ "error": { "code": "STRING_CODE", "message": "human readable" } }`. See [§ 13 Error Response Format](#13-error-response-format) below.
- **Authentication** is JWT (HS256) issued by `POST /auth/login` or `POST /auth/register`. The token's `exp` and `iat` claims are required. Refresh via `POST /auth/refresh`.
- **Authorization** for org-scoped routes: the path must include `/organizations/{org_id}/...`. The middleware checks the JWT user is an **active member** of that org. See [`02-architecture.md`](../02-architecture.md) § "Authorization".
- **Pagination** uses `?limit=N&offset=M` where applicable.
- **Filtering** uses query params with snake_case names matching the column.

## Server source of truth

The route definitions in `backend/src/routes/*.rs` are the source of truth for the API shape. This document is regenerated from them when the API changes. If you find a discrepancy, fix the code first, then update this doc in the same PR.

## 1. Auth

### POST `/auth/register`

Create a user account.

Request:

```json
{
  "email": "employee@example.com",
  "password": "string",
  "full_name": "Employee Name",
  "phone": "+8613800000000"
}
```

Response:

```json
{
  "user": {
    "id": "uuid",
    "email": "employee@example.com",
    "full_name": "Employee Name",
    "status": "active"
  },
  "access_token": "jwt",
  "refresh_token": "opaque-token"
}
```

### POST `/auth/login`

Login with email/phone and password.

Request:

```json
{
  "email": "employee@example.com",
  "password": "string",
  "device": {
    "device_id": "device-uuid",
    "platform": "ios",
    "os_version": "17.0",
    "app_version": "1.0.0"
  }
}
```

Response:

```json
{
  "user": {},
  "memberships": [],
  "access_token": "jwt",
  "refresh_token": "opaque-token"
}
```

### POST `/auth/refresh`

Rotate refresh token.

Request:

```json
{
  "refresh_token": "opaque-token"
}
```

Response:

```json
{
  "access_token": "jwt",
  "refresh_token": "new-opaque-token"
}
```

### POST `/auth/logout`

Revoke refresh token/session.

Request:

```json
{
  "refresh_token": "opaque-token"
}
```

Response:

```json
{
  "success": true
}
```

### POST `/auth/forgot-password`

Request password reset.

Request:

```json
{
  "email": "employee@example.com"
}
```

Response:

```json
{
  "success": true
}
```

### POST `/auth/reset-password`

Reset password with token.

Request:

```json
{
  "token": "reset-token",
  "new_password": "string"
}
```

Response:

```json
{
  "success": true
}
```

## 2. Current User / Me

### GET `/me`

Return current user and accessible memberships.

Response:

```json
{
  "user": {
    "id": "uuid",
    "email": "employee@example.com",
    "full_name": "Employee Name",
    "phone": "+8613800000000",
    "status": "active"
  },
  "memberships": [
    {
      "organization_id": "uuid",
      "organization_name": "Acme Ltd",
      "role": "employee",
      "status": "active"
    }
  ]
}
```

### GET `/me/organizations`

List organizations the user belongs to.

Response:

```json
{
  "items": [
    {
      "id": "uuid",
      "name": "Acme Ltd",
      "slug": "acme-ltd",
      "role": "employee",
      "status": "active"
    }
  ]
}
```

## 3. Organizations

### POST `/organizations`

Create an organization.

Requires: `owner`, `admin`, or `super_admin`.

Request:

```json
{
  "name": "Acme Ltd",
  "slug": "acme-ltd",
  "timezone": "Asia/Shanghai",
  "settings": {
    "require_selfie_clock_in": true,
    "require_selfie_clock_out": true,
    "gps_accuracy_threshold_m": 50,
    "allow_manual_override": true
  }
}
```

Response:

```json
{
  "organization": {}
}
```

### GET `/organizations/{organization_id}`

Get organization details.

### PATCH `/organizations/{organization_id}`

Update organization details/settings.

Request:

```json
{
  "name": "Acme Ltd",
  "settings": {
    "gps_accuracy_threshold_m": 40
  }
}
```

### GET `/organizations/{organization_id}/stats`

Get summary stats:

- Active employees
- Today's clock-ins
- Late arrivals
- Flagged events
- Open sessions

## 4. Memberships and Invitations

### POST `/organizations/{organization_id}/memberships`

Invite or add a member.

Request:

```json
{
  "email": "employee@example.com",
  "role": "employee",
  "send_invite": true
}
```

Response:

```json
{
  "membership": {},
  "invitation": {}
}
```

### PATCH `/organizations/{organization_id}/memberships/{membership_id}`

Update member role/status.

Request:

```json
{
  "role": "manager",
  "status": "active"
}
```

### DELETE `/organizations/{organization_id}/memberships/{membership_id}`

Remove member.

### POST `/organizations/{organization_id}/invitations`

Create invitation.

Request:

```json
{
  "email": "employee@example.com",
  "phone": "+8613800000000",
  "role": "employee"
}
```

### POST `/invitations/{token}/accept`

Accept invitation.

Request:

```json
{
  "full_name": "Employee Name",
  "password": "string"
}
```

## 5. Employees

### GET `/organizations/{organization_id}/employees`

List employees.

Query params:

- `status=active|inactive|terminated`
- `department_id=uuid`
- `search=name/email/employee_number`
- `page`
- `limit`

Response:

```json
{
  "items": [
    {
      "id": "uuid",
      "organization_id": "uuid",
      "user_id": "uuid",
      "department_id": "uuid",
      "employee_number": "EMP-001",
      "display_name": "Employee Name",
      "phone": "+8613800000000",
      "email": "employee@example.com",
      "status": "active"
    }
  ],
  "page": 1,
  "limit": 50,
  "total": 1
}
```

### POST `/organizations/{organization_id}/employees`

Create employee.

Request:

```json
{
  "user_id": "uuid",
  "department_id": "uuid",
  "employee_number": "EMP-001",
  "display_name": "Employee Name",
  "phone": "+8613800000000",
  "email": "employee@example.com",
  "status": "active"
}
```

### GET `/organizations/{organization_id}/employees/{employee_id}`

Get employee detail.

### PATCH `/organizations/{organization_id}/employees/{employee_id}`

Update employee.

Request:

```json
{
  "display_name": "Employee Name",
  "department_id": "uuid",
  "status": "active"
}
```

### DELETE `/organizations/{organization_id}/employees/{employee_id}`

Deactivate/delete employee.

## 6. Departments

### GET `/organizations/{organization_id}/departments`

List departments.

### POST `/organizations/{organization_id}/departments`

Create department.

Request:

```json
{
  "name": "Operations"
}
```

### PATCH `/organizations/{organization_id}/departments/{department_id}`

Update department.

### DELETE `/organizations/{organization_id}/departments/{department_id}`

Delete department.

## 7. Work Sites / Geofences

### GET `/organizations/{organization_id}/work-sites`

List work sites.

Response:

```json
{
  "items": [
    {
      "id": "uuid",
      "name": "Main Office",
      "address": "Shanghai, China",
      "center_lat": 31.2304,
      "center_lng": 121.4737,
      "radius_m": 100,
      "status": "active"
    }
  ]
}
```

### POST `/organizations/{organization_id}/work-sites`

Create work site.

Request:

```json
{
  "name": "Main Office",
  "address": "Shanghai, China",
  "center_lat": 31.2304,
  "center_lng": 121.4737,
  "radius_m": 100,
  "boundary": [
    [121.4730, 31.2300],
    [121.4740, 31.2300],
    [121.4740, 31.2310],
    [121.4730, 31.2310],
    [121.4730, 31.2300]
  ],
  "status": "active"
}
```

Notes:

- `boundary` uses `[longitude, latitude]` pairs.
- If `boundary` is provided, PostGIS polygon check can be used.
- If `boundary` is not provided, radius check is used.

### GET `/organizations/{organization_id}/work-sites/{work_site_id}`

Get work site.

### PATCH `/organizations/{organization_id}/work-sites/{work_site_id}`

Update work site.

### DELETE `/organizations/{organization_id}/work-sites/{work_site_id}`

Deactivate/delete work site.

### GET `/organizations/{organization_id}/work-sites/{work_site_id}/preview`

Return map-friendly geofence preview.

Response:

```json
{
  "id": "uuid",
  "center": {
    "lat": 31.2304,
    "lng": 121.4737
  },
  "radius_m": 100,
  "boundary": [
    {
      "lat": 31.2304,
      "lng": 121.4737
    }
  ]
}
```

## 8. Devices

### POST `/devices/register`

Register current employee device.

Request:

```json
{
  "organization_id": "uuid",
  "employee_id": "uuid",
  "device_id": "device-uuid",
  "platform": "ios",
  "device_model": "iPhone 15",
  "os_version": "17.0",
  "app_version": "1.0.0",
  "attestation": {
    "provider": "app_attest",
    "payload": "opaque-attestation-payload"
  }
}
```

Response:

```json
{
  "device": {
    "id": "uuid",
    "device_id": "device-uuid",
    "attestation_status": "pass",
    "trust_score": 90,
    "risk_flags": []
  }
}
```

### PATCH `/devices/{device_id}/trust`

Admin update device trust.

Request:

```json
{
  "trust_score": 100,
  "risk_flags": []
}
```

## 9. Photos / Cloudflare R2 Presigned Uploads

### POST `/photos/presign-upload`

Create a presigned upload URL for selfie.

Request:

```json
{
  "organization_id": "uuid",
  "employee_id": "uuid",
  "content_type": "image/jpeg",
  "purpose": "attendance_selfie"
}
```

Response:

```json
{
  "upload_url": "https://<r2-presigned-url>",
  "object_key": "attendance/<org-id>/<employee-id>/<uuid>.jpg",
  "bucket": "attendance-selfies",
  "expires_at": "2026-01-01T00:00:00Z"
}
```

Flow:

1. Mobile requests presigned upload.
2. Mobile captures selfie.
3. Mobile uploads directly to Cloudflare R2 using `upload_url`.
4. Mobile submits attendance event with `object_key`.
5. Backend verifies object exists or trusts the presigned upload record.

### POST `/photos/confirm-upload`

Confirm uploaded object.

Request:

```json
{
  "object_key": "attendance/<org-id>/<employee-id>/<uuid>.jpg"
}
```

Response:

```json
{
  "success": true
}
```

## 10. Attendance

### POST `/attendance/events`

Create clock event.

Requires active employee.

Request:

```json
{
  "organization_id": "uuid",
  "employee_id": "uuid",
  "event_type": "clock_in",
  "captured_at": "2026-01-01T09:00:00+08:00",
  "location": {
    "lat": 31.2304,
    "lng": 121.4737,
    "accuracy_m": 12.5,
    "altitude_m": 8.0,
    "heading_degrees": 180.0,
    "speed_mps": 0.2
  },
  "selected_work_site_id": "uuid",
  "selfie": {
    "bucket": "attendance-selfies",
    "object_key": "attendance/<org-id>/<employee-id>/<uuid>.jpg",
    "content_type": "image/jpeg"
  },
  "device": {
    "device_id": "device-uuid",
    "platform": "ios",
    "os_version": "17.0",
    "app_version": "1.0.0"
  },
  "anti_cheat": {
    "vpn": {
      "risk_score": 5,
      "result": "pass",
      "payload": {}
    },
    "mock_location": {
      "risk_score": 0,
      "result": "pass",
      "payload": {}
    },
    "device_integrity": {
      "risk_score": 0,
      "result": "pass",
      "payload": {}
    }
  },
  "metadata": {
    "note": "On site"
  }
}
```

Response:

```json
{
  "event": {
    "id": "uuid",
    "event_type": "clock_in",
    "captured_at": "2026-01-01T09:00:00+08:00",
    "geofence": {
      "result": "inside",
      "distance_m": 18.2,
      "accuracy_ok": true
    },
    "overall_risk_score": 5,
    "requires_review": false,
    "status": "accepted"
  }
}
```

Backend responsibilities:

- Validate employee is active.
- Validate selected work site belongs to organization.
- Validate selfie object key format.
- Store event.
- Run PostGIS geofence check.
- Store geofence check.
- Store VPN/mock-location/device checks.
- Calculate overall risk.
- Create or close attendance session.
- Return whether event needs review.

### GET `/attendance/events`

List attendance events.

Query params:

- `organization_id`
- `employee_id`
- `event_type`
- `from`
- `to`
- `requires_review`
- `review_status`
- `page`
- `limit`

### GET `/attendance/events/{event_id}`

Get attendance event detail.

### PATCH `/attendance/events/{event_id}/review`

Review event.

Requires admin/manager.

Request:

```json
{
  "review_status": "approved",
  "review_note": "Employee confirmed on site."
}
```

### POST `/attendance/sessions`

Create manual session if needed.

Requires admin/manager.

Request:

```json
{
  "organization_id": "uuid",
  "employee_id": "uuid",
  "work_site_id": "uuid",
  "clock_in_event_id": "uuid",
  "clock_out_event_id": "uuid"
}
```

### GET `/attendance/sessions`

List attendance sessions.

Query params:

- `organization_id`
- `employee_id`
- `work_site_id`
- `status`
- `from`
- `to`
- `requires_review`
- `page`
- `limit`

### GET `/attendance/sessions/{session_id}`

Get session detail.

### PATCH `/attendance/sessions/{session_id}`

Update session review or correction.

Request:

```json
{
  "status": "closed",
  "total_worked_seconds": 28800,
  "review_note": "Manual correction after manager approval."
}
```

### POST `/attendance/sessions/{session_id}/override`

Create manual override.

Request:

```json
{
  "action": "mark_present",
  "reason": "GPS failed due to office basement signal",
  "clock_in_at": "2026-01-01T09:00:00+08:00",
  "clock_out_at": "2026-01-01T18:00:00+08:00"
}
```

### GET `/attendance/reports/daily`

Daily attendance report.

Query params:

- `organization_id`
- `date`
- `department_id`

### GET `/attendance/reports/monthly`

Monthly attendance report.

Query params:

- `organization_id`
- `month`
- `employee_id`
- `department_id`

### GET `/attendance/reports/export`

Export CSV/XLSX.

Query params:

- `organization_id`
- `from`
- `to`
- `format=csv|xlsx`

## 11. Anti-Cheat

### POST `/anti-cheat/ip-check`

Check IP risk.

Request:

```json
{
  "organization_id": "uuid",
  "employee_id": "uuid",
  "ip_address": "1.2.3.4"
}
```

Response:

```json
{
  "ip_address": "1.2.3.4",
  "is_vpn": false,
  "is_proxy": false,
  "is_tor": false,
  "is_hosting_provider": false,
  "risk_score": 5,
  "result": "pass"
}
```

### POST `/anti-cheat/location-consistency`

Compare IP location to GPS location.

Request:

```json
{
  "ip_country": "CN",
  "ip_city": "Shanghai",
  "gps_lat": 31.2304,
  "gps_lng": 121.4737
}
```

Response:

```json
{
  "result": "pass",
  "risk_score": 10,
  "reason": "IP city and GPS city match."
}
```

### POST `/anti-cheat/impossible-travel`

Check whether employee moved impossibly fast from previous event.

Request:

```json
{
  "organization_id": "uuid",
  "employee_id": "uuid",
  "previous_lat": 31.2304,
  "previous_lng": 121.4737,
  "previous_at": "2026-01-01T09:00:00+08:00",
  "current_lat": 31.2310,
  "current_lng": 121.4740,
  "current_at": "2026-01-01T09:05:00+08:00"
}
```

Response:

```json
{
  "result": "pass",
  "distance_m": 95.0,
  "seconds": 300,
  "speed_mps": 0.32,
  "risk_score": 0
}
```

## 12. Audit Logs

### GET `/organizations/{organization_id}/audit-logs`

List audit logs.

Query params:

- `actor_user_id`
- `action`
- `resource_type`
- `from`
- `to`
- `page`
- `limit`

## 13. Error Response Format

Use consistent JSON errors:

```json
{
  "error": {
    "code": "GEOFENCE_OUTSIDE",
    "message": "Clock event is outside the selected work site.",
    "details": {
      "distance_m": 250.4,
      "radius_m": 100
    }
  }
}
```

Common error codes:

- `UNAUTHORIZED`
- `FORBIDDEN`
- `VALIDATION_ERROR`
- `EMPLOYEE_INACTIVE`
- `WORK_SITE_INACTIVE`
- `GEOFENCE_OUTSIDE`
- `GPS_ACCURACY_TOO_LOW`
- `SELFIE_REQUIRED`
- `DEVICE_UNTRUSTED`
- `VPN_DETECTED`
- `MOCK_LOCATION_DETECTED`
- `IMPOSSIBLE_TRAVEL`
- `REVIEW_REQUIRED`

## 14. Recommended Risk Thresholds

Example thresholds:

```json
{
  "gps_accuracy_threshold_m": 50,
  "vpn_warning_score": 40,
  "vpn_fail_score": 75,
  "mock_location_fail_score": 70,
  "device_integrity_fail_score": 70,
  "overall_warning_score": 40,
  "overall_fail_score": 75
}
```

Recommended behavior:

- `0-39`: accept
- `40-74`: accept but flag for review
- `75-100`: reject or require manager approval
