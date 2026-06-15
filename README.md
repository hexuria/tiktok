# TikTok Attendance

A multi-organization employee attendance platform. Three apps in one monorepo:

| App | Path | Stack | Purpose |
|---|---|---|---|
| Backend | `backend/` | Rust + Axum + Postgres 17 + PostGIS | API, anti-cheat, attendance state |
| Admin | `admin/` | Next.js 15 | Web dashboard for org managers |
| Mobile | `mobile/` | React Native 0.76 (iOS + Android) | Employee clock in/out |

## Quick start

```bash
cd ~/Code/tiktok
make install           # pnpm install in admin + mobile, cargo fetch in backend
make db-start          # ensure Postgres 17 is running on :5433
make backend           # terminal 1: backend on :3000
make admin             # terminal 2: admin dashboard on :3001
make verify            # terminal 3: full e2e harness (12 suites + builds)
```

If `make verify` prints `ALL GREEN`, the system works end-to-end.

## Documentation

All documentation lives in [`docs/`](docs/). Start here:

- **New to the project?** Read [`docs/08-getting-started.md`](docs/08-getting-started.md)
- **Want the product context?** [`docs/01-product.md`](docs/01-product.md)
- **Working on the database?** [`docs/03-database.md`](docs/03-database.md)
- **Working on the API?** [`docs/04-api.md`](docs/04-api.md)
- **Working on mobile or admin?** [`docs/05-mobile-app.md`](docs/05-mobile-app.md) / [`docs/06-admin-app.md`](docs/06-admin-app.md)
- **Daily dev tasks** (verify, lint, test, debug): [`docs/09-day-to-day.md`](docs/09-day-to-day.md)
- **Deploying to production:** [`docs/10-deployment.md`](docs/10-deployment.md)
- **Operating the deployed system:** [`docs/11-runbook.md`](docs/11-runbook.md)
- **What's done, what's next:** [`docs/12-roadmap.md`](docs/12-roadmap.md)

## Layout

```
tiktok/
├── backend/           # Rust API server (embedded as a git submodule)
├── admin/             # Next.js dashboard
├── mobile/            # React Native employee app
├── docs/              # All documentation (this is the source of truth)
├── infra/             # docker-compose for local Postgres
├── Makefile           # Dev workflow shortcuts
├── verify.sh          # Master verification harness
└── README.md          # You are here
```

## License

Private.
