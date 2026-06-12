# TikTok Attendance Admin

Next.js admin dashboard for the tiktok attendance backend.

## Local setup

```bash
cd ~/Code/tiktok/admin
cp .env.example .env.local  # already done for dev
pnpm install
pnpm dev
```

The dashboard runs on `http://localhost:3001` and talks to the backend at
`http://localhost:3000` (configured in `.env.local`).

## Current screens

- `/` - login
- `/organizations` - list + create
- `/organizations/[id]` - detail + edit (name, timezone)

## Next screens to build

- work sites / geofences (Google Maps)
- employees
- attendance events review
- reports
