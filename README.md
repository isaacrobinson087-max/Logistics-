# KINETIC — Logistics Website & Operations Prototype

**Current development focus:** secure the private Cloudflare practice backend; preserve the cinematic frontend.

## Where things live
- **Code:** https://github.com/isaacrobinson087-max/Logistics-
- **Hosting target:** Cloudflare Pages (Git-connected to this repository).
- **Production branch:** `main`.
- **Cloudflare URL:** https://kinetic-logistics.pages.dev (owner-confirmed deployment; verify latest runtime separately).

## What has been built
Five public website views: Home, About, Book & Track, Contact and Account. The homepage uses a short truck-arrival film, simple welcome typography and short supporting sections, without 3D/cursor motion. Browser-local booking, assignment, rider updates and tracking-reference lookup are demonstrations only.

The real logistics backend, login, multi-company access, rider GPS, ETA, payments and WhatsApp messaging are **not connected**. Do not enter real customer information, collect payments or present the demonstration as a live courier service.

## New Cloudflare Pages workflow
The repository now includes a dependency-free build pipeline, syntax/asset checks, production output under `dist/`, static hosting headers and GitHub Actions checks.

**Cloudflare Pages settings:**
- GitHub repository: `isaacrobinson087-max/Logistics-`
- Production branch: `main`
- Framework: None
- Build command: `npm run build`
- Build output directory: `dist`
- Root directory: repository root

Full one-time connection steps: [docs/CLOUDFLARE_SETUP.md](docs/CLOUDFLARE_SETUP.md).

After connecting GitHub to Cloudflare Pages, pushes to `main` will deploy automatically. Check `/api/health` and the Cloudflare deployment dashboard to verify the currently running revision.

The old GitHub Pages publishing workflow is currently retained as a fallback. Disable it **after** the Cloudflare site is verified; do not maintain two public preview hosts indefinitely.

## Development checks
No dependencies or code downloads needed for the user. For developers:
```
npm run check
npm run build
```
The output is a static `dist/` website ready for Cloudflare Pages.

## Production readiness
Before accepting actual orders: confirm asset licenses, add secure authentication/company isolation, protected booking and status APIs, real-time sync, verified location updates with consent, audit logs, and real phone/device testing.

## Cloudflare practice backend (new)
Server-side Pages Functions are in `functions/api/`. The D1 schema is in `migrations/0001_practice.sql`; the private rate quota is in `migrations/0002_practice_rate_limits.sql`.
- `GET /api/health` — confirms API readiness, DB binding and practice mode
- `POST /api/bookings` — synthetic bookings only; disabled until opt-in
- `GET /api/track/:ref` — read-only synthetic tracking lookup

**Not activated:** These endpoints are committed, but require a Cloudflare Pages project,
the existing `kinetic-practice` D1 database, `DB` binding, both migrations, the dashboard
variable `DEMO_API_ENABLED=true` and a private Cloudflare secret `DEMO_API_KEY` (at least 32 random characters). Both booking and tracking require the private request header. Keep disabled until deployment and quota migration are verified. The homepage and existing local-browser demo are
deliberately not switched to these endpoints yet. Never use genuine customer information.
See [backend setup](docs/CLOUDFLARE_BACKEND.md).
