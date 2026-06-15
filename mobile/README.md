# TikTok Attendance — Mobile

React Native 0.76 employee app for iOS and Android. Lives in `mobile/`.

**All documentation is in [`docs/`](../docs/).** Start at [`docs/05-mobile-app.md`](../docs/05-mobile-app.md).

## Local setup (TL;DR)

```bash
cd ~/Code/tiktok/mobile
pnpm install
cd ios && pod install && cd ..

# iOS simulator (Mac only)
pnpm ios

# Android emulator
pnpm android
```

The app talks to the backend at `http://localhost:3000` (iOS sim) or `http://10.0.2.2:3000` (Android emu). For a real device, edit `src/api.ts` to point at the dev box's LAN IP.

See [`docs/08-getting-started.md`](../docs/08-getting-started.md) for the full setup, and [`docs/09-day-to-day.md`](../docs/09-day-to-day.md) for the daily workflow.
