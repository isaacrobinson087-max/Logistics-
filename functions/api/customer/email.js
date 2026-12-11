import {sameOriginForm} from "./_form-security.js";
import {emailPilotConfigured,beginEmailChallenge,finishEmailChallenge} from "./_email-auth.js";
import {resolveCustomerSession,readSessionCookie} from "../_customer-session.js";
import {secureHeaders,redirect} from "./_google.js";
const path="/api/customer/email";
const headers={...secureHeaders,"Referrer-Policy":"same-origin","Content-Type":"text/html; charset=utf-8","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"};
const page=(content,status=200)=>new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>KINETIC | Account</title><style>body{font:16px system-ui,sans-serif;background:#f5f5f3;color:#181818;margin:0}main{max-width:400px;margin:8vh auto;padding:28px;background:white}h1{letter-spacing:.08em}label{display:block;margin:16px 0}input,button{box-sizing:border-box;display:block;width:100%;padding:12px;margin-top:6px;font:inherit}button{background:#181818;color:white;border:0;cursor:pointer}a{color:#181818}nav a{display:inline-block;margin:12px 12px 0 0}p{line-height:1.5}</style><main><a href="/#/account">← KINETIC website</a><h1>KINETIC.</h1>'+content+'</main></html>',{status,headers});
const links='<nav><a href="'+path+'">Sign in</a><a href="'+path+'?mode=register">Create account</a><a href="'+path+'?mode=reset">Forgot password?</a></nav>';
const emailField='<label>Email<input type="email" name="email" autocomplete="email" required maxlength="254"></label>';
const passwordField=(fresh=false)=>'<label>'+(fresh?'New password':'Password')+'<input type="password" name="password" autocomplete="'+(fresh?'new-password':'current-password')+'" required minlength="15" maxlength="128"></label>';
function startForm(mode,message=""){
 const title=mode==="register"?"Create account":mode==="reset"?"Forgot password?":"Sign in";
 return page('<h2>'+title+'</h2><p>Owner-only authentication test.</p>'+message+'<form method="post" action="'+path+'"><input type="hidden" name="action" value="'+mode+'">'+emailField+(mode==="reset"?"":passwordField(mode==="register"))+'<button>Send verification code</button></form>'+links);
}
function codeForm(purpose,message=""){
 const reset=purpose==="reset";
 return page('<h2>Enter verification code</h2><p>Check your email. The code expires in 10 minutes.</p>'+message+'<form method="post" action="'+path+'"><input type="hidden" name="action" value="verify"><input type="hidden" name="mode" value="'+(reset?'reset':'login')+'"><label>Six-digit code<input name="code" autocomplete="one-time-code" inputmode="numeric" pattern="[0-9]{6}" required maxlength="6"></label>'+(reset?passwordField(true):"")+'<button>Verify and '+(reset?"reset password":"continue")+'</button></form>'+links);
}
const unavailable=()=>page('<h2>Email sign-in unavailable</h2><p>This feature is not enabled yet.</p>',503);
const errorHtml=message=>'<p role="alert">'+message+'</p>'; // all callers supply fixed internal strings only
export async function onRequestGet({request,env}){
 if(!emailPilotConfigured(request,env))return unavailable();
 try{
  const account=await resolveCustomerSession(env.DB,readSessionCookie(request));
  if(account)return redirect("/api/customer");
  const mode=new URL(request.url).searchParams.get("mode");
  return startForm(mode==="register"||mode==="reset"?mode:"login");
 }catch{return unavailable();}
}
export async function onRequestPost({request,env}){
 if(!emailPilotConfigured(request,env))return unavailable();
 if(!sameOriginForm(request))return page('<h2>Form could not be verified</h2><p>Open the account page again and retry.</p>'+links,403);
 if(!(request.headers.get("Content-Type")||"").startsWith("application/x-www-form-urlencoded"))return page("<h2>Invalid request</h2>",400);
 try{
  const reader=request.body?.getReader();if(!reader)return page("<h2>Invalid request</h2>",400);
  const decoder=new TextDecoder();let raw="",size=0;
  for(;;){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>4096){await reader.cancel();return page("<h2>Invalid request</h2>",413);}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();
  const form=new URLSearchParams(raw),action=form.get("action");
  if(action==="verify"){
   const result=await finishEmailChallenge(request,env,{code:form.get("code"),password:form.get("password")});
   if(result.error)return codeForm(form.get("mode")==="reset"?"reset":"login",errorHtml(result.error));
   if(result.reset)return redirect(path,result.cookies);
   return redirect("/api/customer",result.cookies);
  }
  if(!["register","login","reset"].includes(action))return page("<h2>Invalid request</h2>",400);
  const result=await beginEmailChallenge(request,env,{purpose:action,email:form.get("email"),password:form.get("password")});
  if(result.error)return startForm(action,errorHtml(result.error));
  const response=codeForm(action);
  response.headers.append("Set-Cookie",result.cookie);
  return response;
 }catch{return page('<h2>Unable to complete request</h2><p>Start again from the sign-in page.</p>'+links,503);}
}
