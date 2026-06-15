# 05 — Mobile App

React Native 0.76 employee app for iOS + Android. Lives in `mobile/`.

## Tech

- **Framework**: React Native 0.76 + TypeScript (Hermes engine)
- **Navigation**: React Navigation 6 (native stack)
- **State**: Zustand for auth + small client state; TanStack Query 5 for server cache
- **Secure storage**: `react-native-keychain` for the JWT
- **Geolocation**: `@react-native-community/geolocation` (foreground only)
- **Camera**: currently a placeholder (see [Native modules](#native-modules) below)
- **Permissions**: `react-native-permissions` (declared; not yet deeply wired)
- **Build**: pnpm + Xcode (iOS) + Gradle (Android)

## Source layout

```
mobile/
├── App.tsx                       — Root navigator; linking config; auth gate
├── index.js                      — AppRegistry entry
├── app.json                      — App name + displayName
├── package.json
├── tsconfig.json
├── babel.config.js               — babel + module-resolver for @/ alias
├── metro.config.js
├── ios/                          — Xcode project + Podfile
│   ├── Podfile                   — CocoaPods config; carries a Folly workaround
│   ├── Podfile.lock
│   └── TiktokAttendanceMobile/
│       ├── Info.plist            — Bundle config; URL scheme
│       └── PrivacyInfo.xcprivacy — Apple privacy manifest
├── android/                      — Gradle project
│   └── app/src/main/
│       ├── AndroidManifest.xml   — URL scheme intent-filter
│       └── ...
└── src/
    ├── api.ts                    — fetch wrapper, API_BASE, setToken/getToken
    ├── auth.ts                   — keychain-backed token load/save/clear
    ├── store.ts                  — Zustand auth store (login/logout/hydrate)
    ├── navigation.ts             — RootStackParamList
    ├── types.ts                  — API response types
    ├── submit.ts                 — clock-event submission pipeline
    ├── offlineQueue.ts           — pending events stored when offline
    ├── queueFlusher.ts           — replays the queue when online
    ├── native/
    │   ├── geolocation.ts        — ensureLocationPermission + getCurrentPosition
    │   ├── camera.ts             — ensureCameraPermission + captureSelfie
    │   ├── backgroundLocation.ts — foreground geofence polling
    │   └── device.ts             — device info + mock-location detection
    └── screens/
        ├── LoginScreen.tsx
        ├── HomeScreen.tsx
        ├── ClockInScreen.tsx
        ├── AttendanceHistoryScreen.tsx
        └── AcceptInviteScreen.tsx
```

## Screens (current)

| Screen | Purpose | Auth required |
|---|---|---|
| `LoginScreen` | Email/phone + password sign-in. | no |
| `HomeScreen` | Active org, today's status, "Clock In" / "Clock Out" CTA, link to history. | yes |
| `ClockInScreen` | Capture selfie + GPS, confirm work site, submit. | yes |
| `AttendanceHistoryScreen` | List of past events for the employee. | yes |
| `AcceptInviteScreen` | Opens from the `tiktokattendance://invite/<token>` deep link. Creates the user account from the invite. | no |

The conditional render in `App.tsx` shows `Login` when there's no token and `Home` + the rest of the authenticated stack when there is. `AcceptInvite` is always in the navigator so the deep link can land there regardless of auth state.

## Screens (planned)

- `OrganizationSelectionScreen` — shown when a user belongs to multiple orgs
- `ClockOutScreen` — mirror of `ClockInScreen`
- `ProfileScreen` — name, email, device, permissions
- `PermissionsScreen` — list of granted/denied permissions + deep link to OS settings
- `OfflineQueueScreen` — list of pending events that will be retried

## Flows

### Login

```text
LoginScreen
  → user enters email + password
  → POST /auth/login
  → on success, store JWT in keychain, set Zustand auth, navigate to Home
```

### Clock in

```text
HomeScreen
  → tap "Clock In"
  → ClockInScreen
  → ensure location + camera permission
  → capture GPS (foreground geolocation, 4s timeout)
  → capture selfie (placeholder JPEG — see Native modules below)
  → fetch work sites; if exactly one is in range, auto-select; else prompt
  → POST /photos/presign-upload  →  PUT selfie bytes
  → POST /attendance/events  →  verdict
  → show pass / warning / failure with risk flags
  → back to Home
```

### Accept invite (deep link)

```text
User taps tiktokattendance://invite/<token> in email/SMS
  → iOS/Android opens the app (cold or warm)
  → React Navigation linking config matches "invite/:token"
  → navigate to AcceptInviteScreen with { token }
  → screen calls GET /invites/<token> to load details
  → user confirms full name, email/phone, password
  → POST /invites/<token>/accept
  → POST /auth/login (same credentials)
  → store JWT in keychain, navigate to Home
```

### Offline

`offlineQueue.ts` and `queueFlusher.ts` implement a small durable queue:

- `submitEvent` writes the event payload to AsyncStorage and registers a network listener.
- When the network returns, the flusher retries each pending event in order, with the original `captured_at` timestamp preserved.
- The backend rejects events older than the configured staleness window (default 7 days).

## Native modules

### `geolocation.ts` — wired

- Uses `@react-native-community/geolocation`.
- Foreground only. If the app is backgrounded, the OS suspends JS and the watch stops.
- For dev / typecheck-only flow, falls back to a hard-coded position after 4 seconds.

### `camera.ts` — placeholder

- Currently returns a 67-byte placeholder JPEG (`PLACEHOLDER_JPEG`).
- The backend's local-fs photo store accepts any `content-type=image/jpeg` bytes, so the flow works end-to-end without a real camera.
- **The intended production impl is `react-native-vision-camera`** with `useCameraDevice()` + `useCameraFormat()` + `camera.takePhoto()`. That module is **not currently in `package.json`** (we dropped it to fix the iOS Folly build; see [`12-roadmap.md`](12-roadmap.md) § "Recently wired"). Re-add before production.

### `backgroundLocation.ts` — placeholder

- Foreground polling using `@react-native-community/geolocation`.
- Geofence evaluation is a haversine-distance check in JS, with a 25m shrink buffer to reduce false positives at the edge.
- **The intended production impl is `react-native-background-geolocation`** (commercial) or a custom CLLocationManager / Foreground Service solution. Not currently in `package.json`.

### `device.ts` — stub

- `getDeviceInfo` returns a synthetic device ID for dev.
- `detectMockLocation` is a stub (returns `false`).
- Real impl on Android reads `Settings.Secure.LOCATION_MODE` and the `mock_location` app-allowlist. On iOS, App Attest attestation is the trustworthy signal.

## Deep links

Custom URL scheme: **`tiktokattendance`**

- **iOS**: registered in `mobile/ios/TiktokAttendanceMobile/Info.plist` via `CFBundleURLTypes`.
- **Android**: registered in `mobile/android/app/src/main/AndroidManifest.xml` as a `VIEW` + `BROWSABLE` + `DEFAULT` intent-filter with `scheme="tiktokattendance" host="invite"`.
- **Routing**: `mobile/App.tsx` passes a `linking` prop to `NavigationContainer`:

  ```ts
  const linking: LinkingOptions<RootStackParamList> = {
    prefixes: ["tiktokattendance://"],
    config: { screens: { AcceptInvite: "invite/:token" } },
  };
  ```

Test:

```bash
# iOS simulator
xcrun simctl openurl booted "tiktokattendance://invite/abc123"

# Android emulator
adb shell am start -a android.intent.action.VIEW -d "tiktokattendance://invite/abc123"
```

Universal Links (`https://tiktokattendance.com/invite/<token>` → app) are not yet wired; tracked in [`12-roadmap.md`](12-roadmap.md).

## API base

`mobile/src/api.ts` auto-selects the right base URL:

```ts
const API_BASE =
  Platform.OS === "ios" ? "http://localhost:3000"
                         : "http://10.0.2.2:3000";
```

For a real device, edit that line to the dev box's LAN IP. The admin has the same convention in `admin/.env.local` (`NEXT_PUBLIC_API_BASE`).

## iOS Folly workaround

`mobile/ios/Podfile` carries a `post_install` hook that adds `-Wno-error=non-modular-include-in-framework-module` to every pod's `OTHER_CPLUSPLUSFLAGS`. This works around the RN 0.76 + Xcode 16 Folly error. The upstream fix lands in RN 0.78+. Tracked in [`12-roadmap.md`](12-roadmap.md).

After editing the Podfile, re-run `pod install` to regenerate the project.

## Privacy manifest

`mobile/ios/TiktokAttendanceMobile/PrivacyInfo.xcprivacy` declares the API categories the app touches:

- `NSPrivacyAccessedAPICategoryUserDefaults` (CA92.1, 1C8F.1) — for storing the org ID and last-known app state
- `NSPrivacyAccessedAPICategorySystemBootTime` (35F9.1) — for "X minutes since boot" anti-cheat signals
- `NSPrivacyAccessedAPICategoryDiskSpace` (E174.1) — for the offline event queue

## How to run

```bash
cd mobile
pnpm install
cd ios && pod install && cd ..

# iOS simulator (Mac only)
pnpm ios

# Android emulator
pnpm android

# Metro bundler alone (for debugging)
pnpm start
```

## What works without a simulator

- `pnpm exec tsc --noEmit` — full TypeScript typecheck
- All screens are pure React Native components; the happy path needs no native-code changes

## What still needs a real device

- Real GPS readings
- Real camera capture
- Background location (currently foreground-only)
- Push notification delivery (the outbox is in place; the send is a no-op)
- iOS Keychain persistence (in dev, the token is kept in memory)

## Testing the e2e from the app

The Python e2e harness in [`/tmp/test_*.py`](../README.md) is the manual QA harness. The mobile app's API calls match the wire shapes those scripts assert. If a route changes shape, the Python suite will fail first — fix the script and the mobile code in the same PR.
