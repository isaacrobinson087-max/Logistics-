import {readSessionCookie,resolveCustomerSession} from "../_customer-session.js";
import {config,secureHeaders,json} from "./_google.js";
import {adminOnly,emailPilotConfigured} from "./_email-auth.js";
export async function onRequestGet({request,env}){
 if(adminOnly(env))return new Response(null,{status:303,headers:{...secureHeaders,Location:'/admin'}});
 const google=!!config(request,env),email=emailPilotConfigured(request,env);
 if(!google&&!email)return json({error:"Customer sign-in unavailable"},503);
 try{
 const account=await resolveCustomerSession(env.DB,readSessionCookie(request));
 const params=new URL(request.url).searchParams;
 const messages={
 keys:"Google signing keys could not be loaded. Retry in a minute (K03A).",
 keyImport:"The Google signing key could not be read (K03B).",
 signature:"The Google signature could not be confirmed (K03C).",
 audience:"Google returned a different application ID (K03D).",
 nonce:"This login was replaced or expired. Close other sign-in tabs and try again (K03E).",
 clock:"The Google sign-in has expired. Start again (K03F).",
 credential:"Google did not return a readable credential. Try full-page sign-in (K03G).",
 exchangeNetwork:"Could not reach Google. Try the popup button (K02A).",
 provider:"Google declined or cancelled the request (K01).",exchange:"Google could not exchange the sign-in code (K02). Try the Google popup below.",identity:"Google identity could not be verified (K03).",account:"Account registration could not be completed (K04).",session:"Your sign-in session could not be completed (K05)."};
 const reason=params.get("reason");
 const detail=Object.hasOwn(messages,reason)?messages[reason]:"Sign-in session expired or could not be matched. Open the website in Chrome and try again (K06).";
 let msg=params.get("login")==="failed"?"<p role=alert>Sign-in was unsuccessful. "+detail+"</p>":"";
 if(!account&&params.get('signed')==='1')msg='<p role="alert">Verification completed but your session was not saved. Allow cookies and retry in the same browser.</p>';
 const id=config(request,env)?.id;
 const popup=google&&!account&&/^[a-zA-Z0-9.-]+[.]apps[.]googleusercontent[.]com$/.test(id);
 const nonce=crypto.randomUUID();
 const prior=(request.headers.get('Cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-kinetic_gsi='))?.split('=')[1]||'';
 const pending=prior.split('.').filter(n=>/^[a-f0-9-]{36}$/.test(n)).slice(-2);
 const extra=popup?{'Set-Cookie':'__Host-kinetic_gsi='+[...pending,nonce].join('.')+'; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=600','Cross-Origin-Opener-Policy':'same-origin-allow-popups'}:{};
 const button=popup?'<div id="provider" data-client="'+id+'" data-nonce="'+nonce+'"></div><p id="feedback" role="status"></p><script defer src="/google-access.js"></script>':'';
 const content=account?'<p>You are signed in.</p><form method="post" action="/api/customer/logout"><button>Sign out</button></form>':(email?'<p><a class="cta" href="/api/customer/email">Sign in with email and password</a></p><p><a href="/api/customer/email?mode=register">Create account</a></p><p><a href="/api/customer/email?mode=reset">Forgot password?</a></p>':'')+button+(google?'<p><a class="cta secondary" href="/api/customer/start">' + (popup?'Use full-page Google sign-in':'Continue with Google') + '</a></p>':'');
 return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>KINETIC customer accounts</title><style>body{margin:0;background:linear-gradient(135deg,#fff,#eef2f6 60%,#fff4f4);font:16px/1.55 system-ui;color:#20252e;min-height:100svh;display:grid;place-items:center}main{box-sizing:border-box;width:min(94vw,450px);padding:clamp(20px,5vw,38px);background:white;border-radius:24px;box-shadow:0 16px 60px #26304510}h1{font-size:2rem;line-height:1.1;letter-spacing:-.05em}label{display:block;margin:16px 0}input,button,.cta{box-sizing:border-box;display:block;width:100%;padding:13px;margin-top:6px;font:inherit;border-radius:12px;border:1px solid #99a4b2}button,.cta{text-align:center;background:#b52236;color:white;border:none;text-decoration:none;cursor:pointer}.secondary{background:#eef2f6;color:#20252e}a{color:#9e2032}nav a{display:inline-block;margin:12px 12px 0 0}small{display:block;color:#525c6a;margin:16px 0}[role=alert]{color:#9e2032}</style><main><a href="/">← KINETIC</a><h1>'+(account?'Account':'Sign in')+'</h1>'+msg+content+(account?'<p><a href="/#book">Continue to booking →</a></p>':'<small>Use your browser for Google sign-in. KINETIC stores your verified email and account ID. Email access is for invited pilot addresses. Google and password accounts are separate.</small><a href="/#track">Track without signing in</a>')+'</main></html>',{headers:{...secureHeaders,...extra,"Referrer-Policy":"same-origin","Content-Type":"text/html; charset=utf-8","Content-Security-Policy":"default-src 'none'; script-src 'self' https://accounts.google.com/gsi/client; connect-src https://accounts.google.com/gsi/; frame-src https://accounts.google.com/gsi/; style-src 'unsafe-inline' https://accounts.google.com/gsi/style; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}});
 }catch{return json({error:"Customer sign-in unavailable"},503);}
}


