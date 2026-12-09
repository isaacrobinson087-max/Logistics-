import {readSessionCookie,resolveCustomerSession} from "../_customer-session.js";
import {config,secureHeaders,json} from "./_google.js";
export async function onRequestGet({request,env}){
 if(!config(request,env))return json({error:"Customer sign-in unavailable"},503);
 try{
 const account=await resolveCustomerSession(env.DB,readSessionCookie(request));
 const params=new URL(request.url).searchParams;
 const messages={provider:"Google declined or cancelled the request (K01).",exchange:"Google authorization could not be completed (K02).",identity:"Google identity could not be verified (K03).",account:"Account registration could not be completed (K04).",session:"Your sign-in session could not be completed (K05)."};
 const reason=params.get("reason");
 const detail=Object.hasOwn(messages,reason)?messages[reason]:"Sign-in session expired or could not be matched. Open the website in Chrome and try again (K06).";
 const msg=params.get("login")==="failed"?"<p>Sign-in was unsuccessful. "+detail+"</p>":"";
 const content=account?'<p>You are signed in.</p><form method="post" action="/api/customer/logout"><button>Sign out</button></form>':'<p>Register or sign in using your Google account.</p><a href="/api/customer/start">Continue with Google</a>';
 return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>KINETIC customer accounts</title><main><h1>KINETIC customer accounts</h1>'+msg+content+'</main></html>',{headers:{...secureHeaders,"Content-Type":"text/html; charset=utf-8","Content-Security-Policy":"default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}});
 }catch{return json({error:"Customer sign-in unavailable"},503);}
}
