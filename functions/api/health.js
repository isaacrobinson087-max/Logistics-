// Public readiness probe. No user details or secrets are returned.
export function onRequestGet({env}) {
  return Response.json({
    service: "kinetic-practice-api",
    status: "ok",
    mode: "practice",
    database: env.DB ? "bound" : "not-configured",
    bookingsEnabled: Boolean(env.DB && env.DEMO_API_ENABLED === "true")
  }, {headers: {"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
}
