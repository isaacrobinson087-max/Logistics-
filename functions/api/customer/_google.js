import {createCustomerSession,readSessionCookie,revokeCustomerSession} from "../_customer-session.js";
const enc=new TextEncoder(), dec=new TextDecoder();
const AUTH="https://accounts.google.com/o/oauth2/v2/auth", TOKEN="https://oauth2.googleapis.com/token", KEYS="https://www.googleapis.com/oauth2/v3/certs";
const COOKIE="__Host-kinetic_oauth", TTL=600;
const b64=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const unb64=s=>{if(!/^[A-Za-z0-9_-]+$/.test(s))throw Error("invalid token");return Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(s.length/4)*4,"=")),c=>c.charCodeAt(0));};
const random=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
const secureHeaders={"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff"};
const cookie=(v,age,name=COOKIE)=>name+"="+v+"; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age="+age;
const clear=name=>cookie("",0,name);
const names=request=>(request.headers.get("Cookie")||"").split(";").map(s=>s.trim().split("=")[0]).filter(n=>/^__Host-kinetic_oauth_[a-zA-Z0-9_-]{43}$/.test(n));
const json=(data,status=200)=>Response.json(data,{status,headers:secureHeaders});
function redirect(location,cookies=[]){const headers=new Headers({...secureHeaders,Location:location});for(const c of cookies)headers.append("Set-Cookie",c);return new Response(null,{status:303,headers});}
function config(request,env){
 if(env.CUSTOMER_AUTH_ORIGIN==="https://kinetic-logistics.pages.dev")return null;
 if((typeof env.CUSTOMER_AUTH_ENABLED!=="string"||env.CUSTOMER_AUTH_ENABLED.trim()!=="true")||!env.DB||!env.GOOGLE_CLIENT_ID||!env.GOOGLE_CLIENT_SECRET||!env.CUSTOMER_AUTH_ORIGIN)return null;
 const id=typeof env.GOOGLE_CLIENT_ID==="string"?env.GOOGLE_CLIENT_ID.trim():"";
 const secret=typeof env.GOOGLE_CLIENT_SECRET==="string"?env.GOOGLE_CLIENT_SECRET.trim():"";
 if(!id||!secret)return null;
 const origin=env.CUSTOMER_AUTH_ORIGIN;
 try{const u=new URL(origin);if(u.protocol!=="https:"||u.origin!==origin||new URL(request.url).origin!==origin)return null;}catch{return null;}
 return {origin,id,secret,db:env.DB,redirectUri:origin+"/api/customer/callback"};
}
export async function start(request,env){
 const c=config(request,env);if(!c)return json({error:"Customer sign-in unavailable"},503);
 const state=random(),nonce=random(),verifier=random();
 const challenge=b64(new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(verifier))));
 const url=new URL(AUTH);url.search=new URLSearchParams({client_id:c.id,redirect_uri:c.redirectUri,response_type:"code",scope:"openid email",state,nonce,code_challenge:challenge,code_challenge_method:"S256",prompt:"select_account"});
 const issued=Math.floor(Date.now()/1000);
 // Keep up to three simultaneous browser transactions. Each callback clears its own cookie.
 const expired=names(request).slice(0,-2).map(clear);
 return redirect(url.toString(),[...expired,cookie([state,nonce,verifier,issued].join("."),TTL,COOKIE+"_"+state)]);
}
function transaction(request,name){
 const matches=(request.headers.get("Cookie")||"").split(";").map(s=>s.trim()).filter(s=>s.startsWith(name+"="));
 if(matches.length!==1)return null;
 const parts=matches[0].slice(name.length+1).split(".");
 if(parts.length!==4||!parts.slice(0,3).every(x=>/^[A-Za-z0-9_-]{43}$/.test(x))||!/^\d{1,12}$/.test(parts[3]))return null;
 const [state,nonce,verifier,issued]=parts;const now=Math.floor(Date.now()/1000);
 if(Number(issued)>now||now-Number(issued)>TTL)return null;
 return {state,nonce,verifier};
}
export async function verifyGoogleIdToken(jwt,clientId,nonce,fetcher=fetch,now=Math.floor(Date.now()/1000)){
 if(typeof jwt!=="string"||jwt.length>16000)throw Error("invalid token");
 const parts=jwt.split(".");if(parts.length!==3)throw Error("invalid token");
 const [h,p,s]=parts;const header=JSON.parse(dec.decode(unb64(h)));const claims=JSON.parse(dec.decode(unb64(p)));
 if(header.alg!=="RS256"||typeof header.kid!=="string"||header.kid.length>256||header.crit!==undefined)throw Error("invalid token");
 let key;
 for(let attempt=0;attempt<2&&!key;attempt++){
  try{
   const response=await fetcher(KEYS,{redirect:"manual",signal:AbortSignal.timeout(8000),headers:attempt?{"Cache-Control":"no-cache"}:{}});
   if(!response.ok)continue;
   const data=await response.json();
   const keys=Array.isArray(data.keys)?data.keys.filter(k=>k.kid===header.kid&&k.kty==="RSA"&&(!k.alg||k.alg==="RS256")&&(!k.use||k.use==="sig")):[];
   if(keys.length!==1)continue;
   const {n,e}=keys[0];
   try{key=await crypto.subtle.importKey("jwk",{kty:"RSA",n,e,alg:"RS256",ext:true},{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"])}
   catch{throw Error("keyImport")}
  }catch(error){if(error.message==="keyImport")throw error}
 }
 if(!key)throw Error("keys");
 if(!await crypto.subtle.verify("RSASSA-PKCS1-v1_5",key,unb64(s),enc.encode(h+"."+p)))throw Error("signature");
 if(claims.aud!==clientId||(claims.azp!==undefined&&claims.azp!==clientId))throw Error("audience");
 if(!nonce||claims.nonce!==nonce)throw Error("nonce");
 if(!Number.isInteger(claims.exp)||claims.exp<=now||!Number.isInteger(claims.iat)||claims.iat>now+60||claims.iat<now-900)throw Error("clock");
 if(!["https://accounts.google.com","accounts.google.com"].includes(claims.iss)||typeof claims.sub!=="string"||!claims.sub||claims.sub.length>255||claims.email_verified!==true||typeof claims.email!=="string"||claims.email.length>320||!claims.email.includes("@"))throw Error("invalid identity");
 return {subject:claims.sub,email:claims.email};
}
export async function callback(request,env,fetcher=fetch){
 const c=config(request,env);if(!c)return json({error:"Customer sign-in unavailable"},503);
 const q=new URL(request.url).searchParams;
 const candidate=COOKIE+"_"+q.get("state");
 const name=names(request).includes(candidate)?candidate:COOKIE;
 const fail=(reason="")=>redirect("/api/customer?login=failed"+(reason?"&reason="+reason:""),[clear(name)]);
 const tx=transaction(request,name);
 if(q.has("error"))return fail("provider");
 if(!tx||q.getAll("state").length!==1||q.get("state")!==tx.state||q.getAll("code").length!==1||!q.get("code")||q.get("code").length>4096)return fail();
 let stage="exchange";
 try{
 const response=await fetcher(TOKEN,{method:"POST",redirect:"manual",signal:AbortSignal.timeout(8000),headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:c.id,client_secret:c.secret,code:q.get("code"),code_verifier:tx.verifier,redirect_uri:c.redirectUri,grant_type:"authorization_code"})});
 if(!response.ok){
  let providerCode="other";
  try{const error=(await response.json()).error;if(["invalid_client","invalid_grant","invalid_request","unauthorized_client","redirect_uri_mismatch","temporarily_unavailable","server_error"].includes(error))providerCode=error;}catch{}
  console.warn("KINETIC OAuth token exchange rejected",{status:response.status,providerCode});
  return fail("exchange");
 }
 const data=await response.json();
 stage="identity";
 const identity=await verifyGoogleIdToken(data.id_token,c.id,tx.nonce,fetcher);
 stage="account";
 return await issueGoogleSession(request,c,identity,clear(name),fail);
 }catch(error){return fail(stage==="identity"?failureReason(error):stage==="exchange"?"exchangeNetwork":stage);}
}
export {secureHeaders,json,redirect,config};



export async function issueGoogleSession(request,c,identity,clearCookie,fail){
 try{

 const now=Math.floor(Date.now()/1000);
 const account=await c.db.prepare("INSERT INTO customer_accounts (id,identity_provider,identity_subject,email,created_at) VALUES (?,'google',?,?,?) ON CONFLICT(identity_provider,identity_subject) DO UPDATE SET email=excluded.email WHERE customer_accounts.state='active' RETURNING id,state").bind(crypto.randomUUID(),identity.subject,identity.email,now).first();
 if(!account||account.state!=="active")return fail("account");

 try{const session=await createCustomerSession(c.db,account.id,now);
 await revokeCustomerSession(c.db,readSessionCookie(request));
 return redirect("/api/customer?signed=1",[clearCookie,session.cookie]);

 }catch{return fail("session")}
 }catch{return fail("account")}
}

export function failureReason(error){
 const kind=error?.message;
 return ["keys","keyImport","signature","nonce","audience","clock"].includes(kind)?kind:kind==="invalid identity"?"identity":"credential";
}
