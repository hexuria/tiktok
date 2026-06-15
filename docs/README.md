# TikTok Attendance — Documentation

The source of truth for everything about the platform. Numbered for navigation; read in order for the full picture, or jump to the section you need.

## Table of contents

### What & why

- [**01-product.md**](01-product.md) — What we're building, who it's for, MVP scope
- [**02-architecture.md**](02-architecture.md) — System components, data flow, deployment topology

### Reference

- [**03-database.md**](03-database.md) — Schema overview, how to add a migration
- [**schema.sql**](schema.sql) — Full database schema (Postgres + PostGIS)
- [**04-api.md**](04-api.md) — REST API reference (all endpoints, request/response shapes)
- [**05-mobile-app.md**](05-mobile-app.md) — Mobile app: screens, flows, deep links, native stubs
- [**06-admin-app.md**](06-admin-app.md) — Admin dashboard: screens, flows
- [**07-anti-cheat.md**](07-anti-cheat.md) — Anti-cheat design and heuristics

### How to

- [**08-getting-started.md**](08-getting-started.md) — For new engineers: clone → install → run → verify
- [**09-day-to-day.md**](09-day-to-day.md) — Common dev tasks: run, test, lint, debug
- [**10-deployment.md**](10-deployment.md) — Build, ship, deploy to production
- [**11-runbook.md**](11-runbook.md) — Operations & troubleshooting

### Project state

- [**12-roadmap.md**](12-roadmap.md) — Recently wired, outstanding gaps, known limitations
- [**13-changelog.md**](13-changelog.md) — Recent commits, condensed

## Reading order for new engineers

1. `01-product.md` (5 min) — understand the product
2. `02-architecture.md` (10 min) — understand the system
3. `08-getting-started.md` (15 min) — get it running
4. `09-day-to-day.md` (10 min) — learn the daily workflow
5. `03-database.md` + `04-api.md` (skim) — reference as needed
6. `05-mobile-app.md` or `06-admin-app.md` — depending on what you'll work on
