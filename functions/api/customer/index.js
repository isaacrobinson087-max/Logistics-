import {readSessionCookie,resolveCustomerSession} from "../_customer-session.js";
import {config,secureHeaders,json} from "./_google.js";
export async function onRequestGet({request,env}){
 if(!config(request,env))return json({error:"Customer sign-in unavailable"},503);
 try{
 const account=await resolveCustomerSession(env.DB,readSessionCookie(request));
 const msg=new URL(request.url).searchParams.get("login")==="failed"?"<p>Sign-in was unsuccessful. Please try again.</p>":"";
 const content=account?'<p>You are signed in.</p><form method="post" action="/api/customer/logout"><button>Sign out</button></form>':'<p>Register or sign in using your Google account.</p><a href="/api/customer/start">Continue with Google</a>';
 return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>KINETIC customer accounts</title><main><h1>KINETIC customer accounts</h1>'+msg+content+'</main></html>',{headers:{...secureHeaders,"Content-Type":"text/html; charset=utf-8","Content-Security-Policy":"default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}});
 }catch{return json({error:"Customer sign-in unavailable"},503);}
}
