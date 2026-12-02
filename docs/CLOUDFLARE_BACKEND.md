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
7. Only when using synthetic test records, add the Pages project's **Environment
   variable** `DEMO_API_ENABLED` with value `true`, for preview/development.
   Redeploy. Recheck /api/health. Do NOT enable the practice API for public
   customer orders on a production client website.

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
- Rate limiting, Cloudflare Turnstile, abuse monitoring, data retention.
- Real bookings require consent, privacy policy, encryption requirements,
  backup/restore, administrative controls and customer notifications.
- Stage frontend integration after Cloudflare Pages + D1 setup is verified.
- Firebase migration is optional; avoid tying the frontend directly to D1.

For local development on a computer, use Wrangler Pages dev with a local D1
binding; on a phone the dashboard and GitHub workflow are sufficient for setup.
