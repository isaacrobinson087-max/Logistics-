# KINETIC / Cloudflare practice backend

This repo retains **Cloudflare Pages**, using its file-based Pages Functions (no separate
Worker project needed). The GitHub Pages preview cannot execute /api routes.
The design homepage is intentionally left untouched.

## On your phone / one-time dashboard steps

1. Sign in at https://dash.cloudflare.com/ and open **Workers & Pages**.
2. If KINETIC Pages does not exist, choose **Create > Pages > Connect to Git**,
   authorize GitHub repository `isaacrobinson087-max/Logistics-`, branch `main`.
3. Set framework **None**, build command `npm run build`, output `dist`,
   repository root as project root. Deploy and open the **actual** assigned .pages.dev URL.
   Do not guess the URL.
4. Open **Storage & databases > D1**, create a database (suggested name
   `kinetic-practice`). In the D1 dashboard, use **Console** to execute the
   complete SQL from `migrations/0001_practice.sql`.
5. Back in **Workers & Pages > your Pages project > Settings > Bindings**,
   add a **D1 database** binding called exactly `DB`, select `kinetic-practice`,
   and redeploy.
6. Open `https://YOUR-ASSIGNED-PAGES-DOMAIN/api/health`.
   It should return `database:"bound"`, `bookingsEnabled:false`.
7. **Existing D1 only:** apply `migrations/0002_practice_rate_limits.sql` in the kinetic-practice D1 Console before activation. No new database or binding is needed. Missing quota storage fails closed. The private API allows globally 5 booking requests/minute and 30 tracking requests/minute, counting authenticated attempts, with fixed UTC-minute windows. Unauthorized attempts are rejected before D1; this is not a general public DDoS or per-customer limiter.
7a. The practice endpoints are now **fail-closed**: in addition to the existing DB binding, both environment settings are required:
   - `DEMO_API_ENABLED=true`
   - a private Cloudflare **Secret** `DEMO_API_KEY` with at least 32 independently generated random characters (never send it in a chat, put it in source code or store it in frontend HTML).
   Deployment must finish before settings apply. Leave these unset for the public prototype until the testing method and access controls are approved.
8. For controlled synthetic-only API testing, requests must send the secret in the `X-Kinetic-Practice-Key` HTTP header; GET tracking uses that same authorization. A normal web browser visit to the tracking URL cannot supply this header. Do **not** put the key into a URL, browser script or public website. Never submit actual customer details.
9. Confirm the new Cloudflare deployment by checking that `GET /api/health` returns `apiRevision: "practice-quota-v1"` and `quotaRequired: true`. `GET /api/health` will report `bookingsEnabled:false` until both settings and DB are present (configuration signal only; it does not verify the quota migration), and will never print the secret value. Tests run automatically in `npm run build` via `npm run test` (Node 22.13+ for SQLite integration tests; repository .node-version pins 22.16.0). Keep production disabled until migration, deployment, and secure testing are confirmed.

## API contract for the next frontend integration step
`POST /api/bookings` with JSON
`{"pickup":"Demo Area A","dropoff":"Demo Area B","parcel":"Test parcel"}`
returns `201` with opaque `ref`, or a descriptive failure.
`GET /api/track/KNT-XXXXXXXXXXXXXXXX` returns the demo booking and timeline.
The API accepts **no names, phone numbers, detailed addresses, or payment data**.
Do not paste real customers' data into the practice endpoints.

The existing HTML form includes sender/phone fields but is still browser-local;
it must not be wired to these endpoints until those fields are redesigned
and authorization, anti-abuse, and privacy protections are implemented.

## Security and production work remaining
- Real authentication/session management and role-based access for admins/riders.
- Server-authorized delivery status transitions and audit logs.
- Public edge rate limiting, Cloudflare Turnstile, abuse monitoring, data retention (private global D1 quota is implemented separately).
- Real bookings require consent, privacy policy, encryption requirements,
  backup/restore, administrative controls and customer notifications.
- Stage frontend integration after Cloudflare Pages + D1 setup is verified.
- Firebase migration is optional; avoid tying the frontend directly to D1.

For local development on a computer, use Wrangler Pages dev with a local D1
binding; on a phone the dashboard and GitHub workflow are sufficient for setup.
