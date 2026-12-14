import {readSessionCookie,resolveCustomerSession} from "../_customer-session.js";
import {config,secureHeaders,json} from "./_google.js";
import {emailPilotConfigured} from "./_email-auth.js";
export async function onRequestGet({request,env}){
 const google=!!config(request,env),email=emailPilotConfigured(request,env);
 if(!google&&!email)return json({error:"Customer sign-in unavailable"},503);
 try{
 const account=await resolveCustomerSession(env.DB,readSessionCookie(request));
 const params=new URL(request.url).searchParams;
 const messages={provider:"Google declined or cancelled the request (K01).",exchange:"Google authorization could not be completed (K02).",identity:"Google identity could not be verified (K03).",account:"Account registration could not be completed (K04).",session:"Your sign-in session could not be completed (K05)."};
 const reason=params.get("reason");
 const detail=Object.hasOwn(messages,reason)?messages[reason]:"Sign-in session expired or could not be matched. Open the website in Chrome and try again (K06).";
 const msg=params.get("login")==="failed"?"<p>Sign-in was unsuccessful. "+detail+"</p>":"";
 const content=account?'<p>You are signed in.</p><form method="post" action="/api/customer/logout"><button>Sign out</button></form>':(email?'<p><a class="cta" href="/api/customer/email">Sign in with email and password</a></p><p><a href="/api/customer/email?mode=register">Create account</a></p><p><a href="/api/customer/email?mode=reset">Forgot password?</a></p>':'')+(google?'<p><a class="cta secondary" href="/api/customer/start">Continue with Google</a></p>':'');
 return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>KINETIC customer accounts</title><style>body{margin:0;background:linear-gradient(135deg,#fff,#eef2f6 60%,#fff4f4);font:16px/1.55 system-ui;color:#20252e;min-height:100svh;display:grid;place-items:center}main{box-sizing:border-box;width:min(94vw,450px);padding:clamp(20px,5vw,38px);background:white;border-radius:24px;box-shadow:0 16px 60px #26304510}h1{font-size:2rem;line-height:1.1;letter-spacing:-.05em}label{display:block;margin:16px 0}input,button,.cta{box-sizing:border-box;display:block;width:100%;padding:13px;margin-top:6px;font:inherit;border-radius:12px;border:1px solid #99a4b2}button,.cta{text-align:center;background:#b52236;color:white;border:none;text-decoration:none;cursor:pointer}.secondary{background:#eef2f6;color:#20252e}a{color:#9e2032}nav a{display:inline-block;margin:12px 12px 0 0}small{display:block;color:#525c6a;margin:16px 0}[role=alert]{color:#9e2032}</style><main><a href="/">← KINETIC</a><h1>'+(account?'Account':'Sign in')+'</h1>'+msg+content+(account?'<p><a href="/#book">Continue to booking →</a></p>':'<small>Use your browser for Google sign-in. KINETIC stores your verified email and account ID. Email and password access is currently for the verified pilot mailbox only. Google and password accounts are separate.</small><a href="/#track">Track without signing in</a>')+'</main></html>',{headers:{...secureHeaders,"Referrer-Policy":"same-origin","Content-Type":"text/html; charset=utf-8","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}});
 }catch{return json({error:"Customer sign-in unavailable"},503);}
}

