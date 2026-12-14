import {brevoConfigured,sendCustomerCode} from "./_brevo.js";
import {sessionCookie,readSessionCookie,revokeCustomerSession,SESSION_TTL} from "../_customer-session.js";
const encoder=new TextEncoder();
const hex=bytes=>Array.from(bytes,x=>x.toString(16).padStart(2,"0")).join("");
const bytes=h=>Uint8Array.from(h.match(/../g),x=>parseInt(x,16));
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const digest=async value=>hex(new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(value))));
const COOKIE="__Host-kinetic_email_challenge", TTL=600;
const cookie=(value,age=TTL)=>COOKIE+"="+value+"; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age="+age;
const validToken=t=>typeof t==="string"&&/^[a-f0-9]{64}$/.test(t);
const now=()=>Math.floor(Date.now()/1000);
export const normalizeEmail=s=>typeof s==="string"?s.trim().toLowerCase():"";
export const validPassword=s=>typeof s==="string"&&s.length>=4&&s.length<=128;
export function emailPilotConfigured(request,env){
 return env.CUSTOMER_EMAIL_AUTH_ENABLED?.trim()==="true"&&!!env.DB&&brevoConfigured(env)&&new URL(request.url).protocol==="https:"&&new URL(request.url).origin===env.CUSTOMER_AUTH_ORIGIN;
}
export async function isOwner(address){
 return !!address&&await digest(normalizeEmail(address))==='c69884ee15a05e8eb6900fa2e7cab5e000cda154f52a64f1b00f72fb5546b930';
}
export const adminOnly=env=>env.CUSTOMER_AUTH_ORIGIN==='https://kinetic-logistics.pages.dev';
export async function pilotEmailAllowed(env,email){
 if(adminOnly(env))return isOwner(email);
 return !!email&&normalizeEmail(email)===normalizeEmail(env.BREVO_SENDER_EMAIL);
}
export async function hashPassword(password,salt=hex(crypto.getRandomValues(new Uint8Array(16)))){
 if(!validPassword(password)||!/^[a-f0-9]{32}$/.test(salt))throw Error("Invalid password");
 const key=await crypto.subtle.importKey("raw",encoder.encode(password),"PBKDF2",false,["deriveBits"]);
 const value=await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:bytes(salt),iterations:100000},key,256);
 return "pbkdf2-sha256:100000:"+salt+":"+hex(new Uint8Array(value));
}
export async function passwordMatches(password,stored){
 if(!validPassword(password)||typeof stored!=="string"||!/^pbkdf2-sha256:100000:[a-f0-9]{32}:[a-f0-9]{64}$/.test(stored))return false;
 const actual=await hashPassword(password,stored.split(":")[2]);
 let diff=0;for(let i=0;i<stored.length;i++)diff|=actual.charCodeAt(i)^stored.charCodeAt(i);
 return diff===0;
}
export function generateCode(){
 let n;do{n=crypto.getRandomValues(new Uint32Array(1))[0];}while(n>=4294000000);
 return String(n%1000000).padStart(6,"0");
}
export async function codeMac(token,code){
 const key=await crypto.subtle.importKey("raw",bytes(token),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 return hex(new Uint8Array(await crypto.subtle.sign("HMAC",key,encoder.encode("kinetic-email-code:"+code))));
}
function readChallenge(request){
 const list=(request.headers.get("Cookie")||"").split(";").map(s=>s.trim()).filter(s=>s.startsWith(COOKIE+"="));
 const value=list.length===1?list[0].slice(COOKIE.length+1):null;
 return validToken(value)?value:null;
}
async function quota(db,scope,window,limit,time){
 const slot=Math.floor(time/window)*window;
 return !!await db.prepare("INSERT INTO customer_email_limits(scope,window_start,hits) VALUES (?,?,1) ON CONFLICT(scope) DO UPDATE SET window_start=excluded.window_start,hits=CASE WHEN customer_email_limits.window_start<excluded.window_start THEN 1 ELSE customer_email_limits.hits+1 END WHERE customer_email_limits.window_start<excluded.window_start OR (customer_email_limits.window_start=excluded.window_start AND customer_email_limits.hits<?) RETURNING hits").bind(scope,slot,limit).first();
}
const lookup=(db,email)=>db.prepare("SELECT a.id,a.state,p.password_hash FROM customer_accounts a JOIN customer_passwords p ON p.customer_id=a.id WHERE a.identity_provider='email' AND a.identity_subject=?").bind(email).first();
export async function beginEmailChallenge(request,env,{purpose,email,password},send=sendCustomerCode){
 const db=env.DB,t=now();email=normalizeEmail(email);
 if(!["register","login","reset"].includes(purpose)||!await pilotEmailAllowed(env,email))return {error:adminOnly(env)?"Use the authorized administrator email address.":"Use the verified pilot email address."};
 if(purpose!=="reset"&&!validPassword(password))return {error:"Use a password of 4 to 128 characters."};
 if(adminOnly(env)&&purpose==="register"&&password.length<12)return {error:"Choose a password of at least 12 characters."};
 // Hard daily cap protects Brevo credits; separate cap limits expensive password work.
 if(!await quota(db,"begin-quarter-hour",900,6,t)||!await quota(db,"begin-day",86400,30,t))return {error:"Too many requests. Try again later."};
 const account=await lookup(db,email);
 let stored,customerId=null;
 if(purpose==="register"){
  if(account)return {error:"Unable to register. Try sign-in or password recovery."};
  stored=await hashPassword(password);
 }else{
  if(!account||account.state!=="active")return {error:"Check your email and password. For first access, set up your password first."};
  if(purpose==="login"&&!await passwordMatches(password,account.password_hash))return {error:"Check your email and password. For first access, set up your password first."};
  stored=account.password_hash;customerId=account.id;
 }
 const token=random(),tokenHash=await digest(token),code=generateCode();
 const old=readChallenge(request);
 if(old)await db.prepare("DELETE FROM customer_email_challenges WHERE token_hash=?").bind(await digest(old)).run();
 await db.prepare("DELETE FROM customer_email_challenges WHERE expires_at<=?").bind(t).run();
 await db.prepare("INSERT INTO customer_email_challenges(token_hash,purpose,email,customer_id,password_hash,code_mac,expires_at) VALUES (?,?,?,?,?,?,?)").bind(tokenHash,purpose,email,customerId,stored,await codeMac(token,code),t+TTL).run();
 try{await send(env,{email,code,purpose});}catch{
  await db.prepare("DELETE FROM customer_email_challenges WHERE token_hash=?").bind(tokenHash).run();
  return {error:"Email could not be sent. Try again later."};
 }
 return {cookie:cookie(token),purpose};
}
export async function finishEmailChallenge(request,env,{code,password}){
 const db=env.DB,t=now(),token=readChallenge(request);
 if(!token)return {error:"Verification session missing. Restart in the same browser with cookies enabled."};
 if(typeof code!=="string"||!/^\d{6}$/.test(code))return {error:"Enter the six-digit code."};
 const id=await digest(token);
 const challenge=await db.prepare("UPDATE customer_email_challenges SET attempts=attempts+1 WHERE token_hash=? AND expires_at>? AND attempts<5 RETURNING purpose,email,customer_id,password_hash").bind(id,t).first();
 if(!challenge||!await pilotEmailAllowed(env,challenge.email))return {error:"Code expired or too many attempts. Start again."};
 if(challenge.purpose==="reset"&&!validPassword(password))return {error:"Use a new password of 4 to 128 characters."};
 if(adminOnly(env)&&challenge.purpose==="reset"&&password.length<12)return {error:"Choose a password of at least 12 characters."};
 // DELETE RETURNING is the atomic one-time claim; parallel requests cannot both succeed.
 const consumed=await db.prepare("DELETE FROM customer_email_challenges WHERE token_hash=? AND code_mac=? AND expires_at>? RETURNING token_hash").bind(id,await codeMac(token,code),t).first();
 if(!consumed)return {error:"Incorrect or expired code."};
 let customerId=challenge.customer_id,expected=challenge.password_hash;
 if(challenge.purpose==="register"){
  customerId=crypto.randomUUID();
  await db.batch([
   db.prepare("INSERT INTO customer_accounts(id,identity_provider,identity_subject,email,created_at) VALUES (?,'email',?,?,?)").bind(customerId,challenge.email,challenge.email,t),
   db.prepare("INSERT INTO customer_passwords(customer_id,password_hash) VALUES (?,?)").bind(customerId,expected)
  ]);
 }else if(challenge.purpose==="reset"){
  const next=await hashPassword(password);
  const changed=await db.prepare("UPDATE customer_passwords SET password_hash=? WHERE customer_id=? AND password_hash=? AND EXISTS(SELECT 1 FROM customer_accounts WHERE id=? AND state='active') RETURNING customer_id").bind(next,customerId,expected,customerId).first();
  if(!changed)return {error:"Account changed. Start again."};
  return {reset:true,cookies:[cookie("",0)]};
 }
 // Guard issuance against a concurrent password reset, which also revokes existing sessions.
 const session=random();
 const created=await db.prepare("INSERT INTO customer_sessions(token_hash,customer_id,created_at,expires_at) SELECT ?,a.id,?,? FROM customer_accounts a JOIN customer_passwords p ON p.customer_id=a.id WHERE a.id=? AND a.state='active' AND p.password_hash=? RETURNING customer_id").bind(await digest(session),t,t+SESSION_TTL,customerId,expected).first();
 if(!created)return {error:"Account changed. Sign in again."};
 await revokeCustomerSession(db,readSessionCookie(request));
 return {cookies:[cookie("",0),sessionCookie(session)]};
}


