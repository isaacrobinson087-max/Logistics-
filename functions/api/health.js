// Public readiness probe. No user details or secrets are returned.
export function onRequestGet({env}) {
  return Response.json({
    service: "kinetic-practice-api",
    status: "ok",
    mode: "practice",
    apiRevision: "practice-quota-v1",
    quotaRequired: true,
    database: env.DB ? "bound" : "not-configured",
    bookingsEnabled: Boolean(env.DB && env.DEMO_API_ENABLED === "true" && typeof env.DEMO_API_KEY === "string" && env.DEMO_API_KEY.length >= 32)
  }, {headers: {"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
}
