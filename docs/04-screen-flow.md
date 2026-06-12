# TikTok Attendance App — Screen Flow

## 1. Mobile Employee App

### 1.1 First Launch Flow

```text
Splash
  ↓
Permission intro
  ↓
Location permission request
  ↓
Camera permission request
  ↓
Notification permission request
  ↓
Login / Accept invite
  ↓
Organization selection
  ↓
Home
```

### 1.2 Login / Invite Flow

```text
Login screen
  ├─ Email/phone + password
  ├─ Forgot password
  └─ Accept invite link
        ↓
     Create password / link account
        ↓
     Organization selection
```

Invite flow details:

- Employee receives invite link.
- App opens invite screen.
- Employee enters/verifies email or phone.
- Employee sets password if new account.
- Backend validates invitation token.
- Employee is linked to organization.
- Employee lands on Home.

### 1.3 Organization Selection

Shown when a user belongs to multiple organizations.

```text
Choose organization
  ├─ Acme Ltd
  ├─ Goldcoders
  └─ Another Company
        ↓
     Home
```

After selection, store active organization locally.

### 1.4 Home Screen

Main employee screen.

Elements:

- Current organization name.
- Current date/time.
- Current attendance state:
  - Not clocked in
  - Clocked in
  - On break
- Primary button:
  - Clock In
  - Clock Out
- Secondary actions:
  - History
  - Profile
  - Permissions
  - Help

Flow:

```text
Home
  ├─ Tap Clock In
  │     ↓
  │  Clock In capture screen
  │     ↓
  │  Upload/submit
  │     ↓
  │  Confirmation
  │
  ├─ Tap Clock Out
  │     ↓
  │  Clock Out capture screen
  │     ↓
  │  Upload/submit
  │     ↓
  │  Confirmation
  │
  ├─ Tap History
  │     ↓
  │  Attendance history
  │
  └─ Tap Profile
        ↓
     Profile/settings
```

### 1.5 Clock In Flow

```text
Home
  ↓
Clock In capture screen
  ↓
Validate prerequisites
  ↓
Capture selfie
  ↓
Capture GPS
  ↓
Select/confirm work site
  ↓
Submit event
  ↓
Backend validation
  ↓
Success / warning / rejection
```

Detailed steps:

1. Employee taps Clock In.
2. App checks:
   - Location permission granted.
   - Camera permission granted.
   - Active organization selected.
   - Employee status active.
   - No open clock-in session.
3. App opens camera screen.
4. App captures selfie from camera only.
5. App captures current GPS location.
6. App checks GPS accuracy.
7. App sends GPS to backend or includes it in event request.
8. Backend returns nearby/selected work site.
9. App confirms site:
   - "You are clocking in at Main Office"
10. App uploads selfie to Cloudflare R2 using presigned URL.
11. App submits clock event with:
    - event_type
    - captured_at
    - GPS
    - selfie object key
    - device info
    - anti-cheat signals
12. Backend returns result:
    - accepted
    - accepted with review warning
    - rejected
13. App shows confirmation.

Success screen:

```text
Clock in successful

Main Office
09:02 AM
GPS accuracy: 12 m
Selfie captured
Status: Accepted
```

Warning screen:

```text
Clock in submitted for review

Reason:
- GPS accuracy is low
- VPN detected
- You are near the edge of the geofence

Your manager may review this event.
```

Rejection screen:

```text
Clock in rejected

Reason:
- You are outside the selected work site.

Please move closer to Main Office and try again.
```

### 1.6 Clock Out Flow

Clock out should mirror clock in.

```text
Home
  ↓
Clock Out capture screen
  ↓
Capture selfie
  ↓
Capture GPS
  ↓
Confirm work site
  ↓
Submit event
  ↓
Backend closes attendance session
  ↓
Confirmation
```

Confirmation:

```text
Clock out successful

Main Office
06:01 PM
Total worked: 8h 59m
Status: Accepted
```

### 1.7 Attendance History

```text
History
  ├─ Today
  ├─ This week
  ├─ This month
  └─ Custom date range
        ↓
     Attendance list
        ↓
     Event/session detail
```

List item fields:

- Date
- Clock in time
- Clock out time
- Work site
- Total hours
- Status:
  - Accepted
  - Needs review
  - Rejected
  - Manual override

Detail screen fields:

- Clock in event
- Clock out event
- GPS location
- Work site
- Selfie thumbnail
- Risk flags
- Review status
- Manager note if available

### 1.8 Profile / Settings

```text
Profile
  ├─ Name
  ├─ Email
  ├─ Phone
  ├─ Employee number
  ├─ Department
  ├─ Active organization
  ├─ Device info
  ├─ Permissions
  ├─ Privacy consent
  └─ Logout
```

Permissions screen:

```text
Permissions
  ├─ Location: Required
  ├─ Camera: Required
  ├─ Notifications: Optional
  └─ Open device settings
```

### 1.9 Offline Queue

If offline:

```text
Capture event
  ↓
Store locally encrypted
  ↓
Show pending
  ↓
Retry when online
```

Important:

- GPS and selfie must be captured at event time.
- Do not allow changing old GPS/selfie later.
- Pending events should be clearly marked.
- Backend should reject stale pending submissions if too old.

## 2. Admin Web Dashboard

### 2.1 Admin Main Flow

```text
Admin login
  ↓
Dashboard
  ├─ Organizations
  ├─ Employees
  ├─ Work sites
  ├─ Attendance
  ├─ Exceptions
  ├─ Reports
  └─ Settings
```

### 2.2 Dashboard

Dashboard cards:

- Active employees
- Clocked in now
- Today's arrivals
- Late arrivals
- Flagged events
- Pending reviews

Quick actions:

- Add employee
- Add work site
- Export today's attendance
- View exceptions

### 2.3 Organizations Screen

```text
Organizations
  ↓
Organization detail
  ├─ Overview
  ├─ Members
  ├─ Departments
  ├─ Work sites
  ├─ Settings
  └─ Audit logs
```

Organization settings:

- Name
- Timezone
- Logo
- GPS accuracy threshold
- Require selfie clock in
- Require selfie clock out
- Allow manual override
- VPN warning threshold
- Mock location threshold
- Data retention policy

### 2.4 Employees Screen

```text
Employees
  ├─ List employees
  ├─ Invite employee
  ├─ Edit employee
  ├─ Suspend employee
  └─ View attendance
```

Employee detail:

- Name
- Employee number
- Department
- Email/phone
- Status
- Devices
- Attendance history
- Risk flags

### 2.5 Work Sites / Geofence Screen

```text
Work sites
  ↓
Map screen
  ├─ Search address
  ├─ Drop pin
  ├─ Set radius
  ├─ Optional polygon
  ├─ Save site
  └─ Preview geofence
```

Work site form:

- Site name
- Address
- Map pin
- Radius in meters
- Optional polygon
- Status

Map behavior:

- Use Google Maps.
- Admin searches address.
- Admin places pin.
- Admin drags radius circle.
- Admin optionally draws polygon.
- Preview saved geofence.

### 2.6 Attendance Screen

```text
Attendance
  ├─ Events
  ├─ Sessions
  ├─ Exceptions
  └─ Reports
```

Filters:

- Date range
- Employee
- Department
- Work site
- Status
- Risk level
- Requires review

### 2.7 Exceptions / Review Screen

```text
Exceptions
  ↓
Event detail
  ├─ Employee
  ├─ Timestamp
  ├─ Work site
  ├─ GPS location
  ├─ Selfie
  ├─ Distance from geofence
  ├─ GPS accuracy
  ├─ VPN risk
  ├─ Mock location risk
  ├─ Device integrity
  ├─ Impossible travel
  └─ Manager decision
```

Manager actions:

- Approve
- Reject
- Mark as manual override
- Add note

Audit log should record:

- Who reviewed
- What changed
- Why changed
- Timestamp
- IP/user agent

### 2.8 Reports Screen

Report types:

- Daily attendance
- Monthly attendance
- Late arrivals
- Early departures
- Flagged events
- Manual overrides
- Department summary

Export options:

- CSV
- XLSX
- PDF later

### 2.9 Settings Screen

Settings:

- Organization profile
- Members
- Departments
- Work sites
- Anti-cheat thresholds
- Privacy/consent text
- Data retention
- Notification templates

## 3. Key UX Rules

1. Clock event should be fast.
   - Target: employee can clock in within 10-20 seconds.

2. Selfie must be camera-only.
   - No camera roll selection for required attendance selfie.

3. GPS must be captured at event time.
   - Do not rely on image EXIF metadata.

4. Show clear failure reasons.
   - Outside geofence
   - Low GPS accuracy
   - VPN detected
   - Mock location detected
   - Device untrusted

5. Admins need auditability.
   - Every override should have a reason.

6. Privacy must be visible.
   - Employees should understand that GPS and selfie are collected for attendance.
