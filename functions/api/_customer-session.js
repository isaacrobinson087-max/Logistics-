// Internal customer-session primitives. No public login issuer exists yet.
// Call createCustomerSession only AFTER verified identity authentication.
const encoder = new TextEncoder();
export const SESSION_TTL = 8 * 60 * 60;
const cookieName = "__Host-kinetic_session";
const hex = b => Array.from(b, n=>n.toString(16).padStart(2,"0")).join("");
const validToken = token => typeof token === "string" && /^[a-f0-9]{64}$/.test(token);
async function tokenHash(token) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(token))));
}
export function sessionCookie(token) {
  if(!validToken(token))throw new Error("Invalid session token");
  return cookieName+"="+token+"; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age="+SESSION_TTL;
}
export function clearSessionCookie() {
  return cookieName+"=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0";
}
export function readSessionCookie(request) {
  const matches=(request.headers.get("Cookie")||"").split(";").map(s=>s.trim()).filter(s=>s.startsWith(cookieName+"="));
  if(matches.length!==1)return null;
  const token=matches[0].slice(cookieName.length+1);
  return validToken(token)?token:null;
}
export async function createCustomerSession(db,customerId,now=Math.floor(Date.now()/1000)) {
  if(!db||typeof customerId!=="string"||!customerId)throw new Error("Account unavailable");
  const token=hex(crypto.getRandomValues(new Uint8Array(32)));
  const hash=await tokenHash(token);
  const row=await db.prepare("INSERT INTO customer_sessions (token_hash,customer_id,created_at,expires_at) SELECT ?,id,?,? FROM customer_accounts WHERE id=? AND state='active' RETURNING customer_id").bind(hash,now,now+SESSION_TTL,customerId).first();
  if(!row)throw new Error("Account unavailable");
  return {token,expiresAt:now+SESSION_TTL,cookie:sessionCookie(token)};
}
export async function resolveCustomerSession(db,token,now=Math.floor(Date.now()/1000)) {
  if(!db||!validToken(token))return null;
  return (await db.prepare("SELECT a.id,a.email,s.expires_at FROM customer_sessions s JOIN customer_accounts a ON a.id=s.customer_id WHERE s.token_hash=? AND s.expires_at>? AND a.state='active'").bind(await tokenHash(token),now).first())??null;
}
export async function revokeCustomerSession(db,token) {
  if(!db||!validToken(token))return;
  await db.prepare("DELETE FROM customer_sessions WHERE token_hash=?").bind(await tokenHash(token)).run();
}
export async function purgeExpiredSessions(db,now=Math.floor(Date.now()/1000)) {
  await db.prepare("DELETE FROM customer_sessions WHERE expires_at<=?").bind(now).run();
}
