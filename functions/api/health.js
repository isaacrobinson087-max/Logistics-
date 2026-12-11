// Public readiness probe. No user details or secrets are returned.
export function onRequestGet({env,request}) {
  return Response.json({
    service: "kinetic-practice-api",
    status: "ok",
    mode: "practice",
    apiRevision: "practice-quota-v1",
    quotaRequired: true,
    database: env.DB ? "bound" : "not-configured",
    customerAuth: {
      revision: "google-readiness-v3",
      flagPresent: env.CUSTOMER_AUTH_ENABLED !== undefined,
      flagHasWhitespace: typeof env.CUSTOMER_AUTH_ENABLED === "string" && env.CUSTOMER_AUTH_ENABLED !== env.CUSTOMER_AUTH_ENABLED.trim(),
      enabled: typeof env.CUSTOMER_AUTH_ENABLED === "string" && env.CUSTOMER_AUTH_ENABLED.trim() === "true",
      clientIdConfigured: Boolean(env.GOOGLE_CLIENT_ID),
      clientSecretConfigured: Boolean(env.GOOGLE_CLIENT_SECRET),
      originMatches: Boolean(request && env.CUSTOMER_AUTH_ORIGIN === new URL(request.url).origin),
      databaseBound: Boolean(env.DB)
    },
    emailAuth: {
      revision: "email-readiness-v1",
      flagPresent: env.CUSTOMER_EMAIL_AUTH_ENABLED !== undefined,
      enabled: typeof env.CUSTOMER_EMAIL_AUTH_ENABLED === "string" && env.CUSTOMER_EMAIL_AUTH_ENABLED.trim() === "true",
      brevoKeyConfigured: typeof env.BREVO_API_KEY === "string" && !!env.BREVO_API_KEY.trim(),
      senderConfigured: typeof env.BREVO_SENDER_EMAIL === "string" && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(env.BREVO_SENDER_EMAIL.trim()),
      originMatches: Boolean(request && env.CUSTOMER_AUTH_ORIGIN === new URL(request.url).origin),
      databaseBound: Boolean(env.DB)
    },
    bookingsEnabled: Boolean(env.DB && env.DEMO_API_ENABLED === "true" && typeof env.DEMO_API_KEY === "string" && env.DEMO_API_KEY.length >= 32)
  }, {headers: {"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
}
