# 06 — Admin App

Next.js 15 web dashboard for organization admins. Lives in `admin/`.

## Tech

- **Framework**: Next.js 15 (App Router) + React 19 RC + TypeScript
- **Styling**: Tailwind CSS 3.4
- **API client**: native `fetch` in `src/lib/api.ts` (small wrapper that prepends `NEXT_PUBLIC_API_BASE` and attaches the JWT)
- **Auth**: stores the JWT in `localStorage`. Sends it as `Authorization: Bearer ...`.
- **No SSR data fetching** — every page is `"use client"` and fetches in `useEffect`. This keeps auth state local and avoids hydration mismatches.
- **Maps**: Google Maps via the `@types/google.maps` types package. The `MapPinPicker` component is used on the work-sites page; the API key is read from `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` (not yet set in dev).

## Source layout

```
admin/
├── README.md
├── .env.example
├── .env.local                    — local env (NEXT_PUBLIC_API_BASE)
├── package.json
├── tsconfig.json
├── tailwind.config.ts
├── postcss.config.mjs
├── next.config.mjs
└── src/
    ├── app/
    │   ├── layout.tsx            — root layout (Tailwind, font, globals)
    │   ├── page.tsx              — login
    │   ├── attendance/page.tsx
    │   ├── invite/[token]/page.tsx
    │   └── organizations/
    │       ├── page.tsx          — list + create
    │       └── [id]/
    │           ├── page.tsx      — detail + edit
    │           ├── departments/page.tsx
    │           ├── employees/
    │           │   ├── page.tsx
    │           │   └── [empId]/page.tsx
    │           ├── work-sites/page.tsx
    │           └── reports/page.tsx
    ├── components/
    │   ├── NavShell.tsx
    │   └── MapPinPicker.tsx
    └── lib/
        └── api.ts                — apiGet/apiPost/apiPatch/apiDelete + getToken
```

## Screens

| Route | Page | Purpose |
|---|---|---|
| `/` | `LoginPage` | Email + password sign-in. Stores the JWT in localStorage on success. |
| `/attendance` | `AttendancePage` | Lists all attendance events across the user's orgs. Filter by org, status, review status, event type. Inline approve/reject with a manager note. |
| `/invite/[token]` | `InviteAcceptPage` | Mirrors the mobile `AcceptInviteScreen`. Lets a recipient accept an invite from the web. |
| `/organizations` | `OrganizationsPage` | Lists the user's orgs, plus a form to create a new one. |
| `/organizations/[id]` | `OrganizationDetailPage` | Edit name + timezone. |
| `/organizations/[id]/departments` | `DepartmentsPage` | CRUD departments. |
| `/organizations/[id]/employees` | `EmployeesPage` | List + invite + edit + suspend. |
| `/organizations/[id]/employees/[empId]` | `EmployeeDetailPage` | Per-employee attendance history + devices. |
| `/organizations/[id]/work-sites` | `WorkSitesPage` | CRUD sites. Map picker for lat/lng. |
| `/organizations/[id]/reports` | `ReportsPage` | Daily aggregate + CSV export. |

## API client

`src/lib/api.ts` exports:

```ts
apiGet<T>(path: string): Promise<T>
apiPost<T>(path: string, body: unknown): Promise<T>
apiPatch<T>(path: string, body: unknown): Promise<T>
apiDelete<T>(path: string): Promise<T>
getToken(): string | null
setToken(token: string): void
clearToken(): void
```

All calls prepend `NEXT_PUBLIC_API_BASE` (default `http://localhost:3000/api/v1`) and attach the bearer token if present. Errors are returned as thrown exceptions with a normalized `{ code, message }` shape.

## Auth

- On successful login, the JWT is stored in `localStorage` under `tiktok_admin_token`.
- `NavShell` reads the token and shows the user email + logout button. If the token is missing, the user is redirected to `/`.
- Token expiry is handled by a 401 response: the page clears the token and redirects to `/`.

> **Security note:** localStorage is fine for the MVP because the API is locked down by CORS allowlist and the JWT is short-lived (24h default). For higher security, move the token to an `HttpOnly` cookie via a Next.js API proxy.

## How to run

```bash
cd admin
pnpm install
pnpm dev          # next dev on :3001
```

For a real device, set `NEXT_PUBLIC_API_BASE` in `.env.local` to the dev box's LAN IP. The default points at `http://localhost:3000/api/v1`.

## What works without a backend

- The login page renders
- Static pages render (they show empty data with a loading spinner)

## What needs a backend running

- Everything else

## What's still to build

- Bulk invite (CSV upload)
- Per-org settings page (GPS accuracy threshold, retention, anti-cheat thresholds)
- Audit log view
- Super-admin platform view (cross-org)

These are tracked in [`12-roadmap.md`](12-roadmap.md).
