# TikTok Attendance — Admin

Next.js admin dashboard for the tiktok attendance backend. Lives in `admin/`.

**All documentation is in [`docs/`](../docs/).** Start at [`docs/06-admin-app.md`](../docs/06-admin-app.md).

## Local setup (TL;DR)

```bash
cd ~/Code/tiktok/admin
cp .env.example .env.local      # already done for dev
pnpm install
pnpm dev                        # serves on http://localhost:3001
```

The dashboard talks to the backend at `http://localhost:3000` by default. Set `NEXT_PUBLIC_API_BASE` in `.env.local` to override.

See [`docs/08-getting-started.md`](../docs/08-getting-started.md) for the full setup, and [`docs/09-day-to-day.md`](../docs/09-day-to-day.md) for the daily workflow.
