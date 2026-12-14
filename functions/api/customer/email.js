import {sameOriginForm} from "./_form-security.js";
import {emailPilotConfigured,beginEmailChallenge,finishEmailChallenge} from "./_email-auth.js";
import {admin} from "../dispatch.js";
import {secureHeaders,redirect} from "./_google.js";
const path="/api/customer/email";
const headers={...secureHeaders,"Referrer-Policy":"same-origin","Content-Type":"text/html; charset=utf-8","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"};
const page=(content,status=200)=>new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>KINETIC | Admin access</title><style>body{margin:0;background:linear-gradient(135deg,#fff,#eef2f6 60%,#fff4f4);font:16px/1.55 system-ui;color:#20252e;min-height:100svh;display:grid;place-items:center}main{box-sizing:border-box;width:min(94vw,450px);padding:clamp(20px,5vw,38px);background:white;border-radius:24px;box-shadow:0 16px 60px #26304510}h1{font-size:2rem;line-height:1.1;letter-spacing:-.05em}label{display:block;margin:16px 0}input,button,.cta{box-sizing:border-box;display:block;width:100%;padding:13px;margin-top:6px;font:inherit;border-radius:12px;border:1px solid #99a4b2}button,.cta{text-align:center;background:#b52236;color:white;border:none;text-decoration:none;cursor:pointer}.secondary{background:#eef2f6;color:#20252e}a{color:#9e2032}nav a{display:inline-block;margin:12px 12px 0 0}small{display:block;color:#525c6a;margin:16px 0}[role=alert]{color:#86152a;background:#fff0ef;padding:14px;border-left:4px solid #b52236}</style><main><a href="/">← Home</a><h1>KINETIC.</h1>'+content+'</main></html>',{status,headers});
const links='<nav><a href="'+path+'">Sign in</a><a href="'+path+'?mode=register">Set up admin access</a><a href="'+path+'?mode=reset">Forgot password?</a></nav>';
const emailField='<label>Email<input type="email" name="email" autocomplete="email" required maxlength="254"></label>';
const passwordField=(fresh=false)=>'<label>'+(fresh?'New password':'Password')+'<input type="password" name="password" autocomplete="'+(fresh?'new-password':'current-password')+'" required minlength="4" maxlength="128"></label>';
function startForm(mode,message=""){
 const title=mode==="register"?"Set up admin access":mode==="reset"?"Forgot password?":"Admin sign-in";
 return page(message+'<h2>'+title+'</h2><p>Authorized administrator only. First visit? Set up a password of at least 12 characters and verify your inbox.</p>'+'<form method="post" action="'+path+'"><input type="hidden" name="action" value="'+mode+'">'+emailField+(mode==="reset"?"":passwordField(mode==="register"))+'<button>Send verification code</button></form>'+links);
}
function codeForm(purpose,message=""){
 const reset=purpose==="reset";
 return page('<h2>Enter verification code</h2><p>Open the newest code in your inbox or spam folder. Return to this tab within 10 minutes.</p>'+message+'<form method="post" action="'+path+'"><input type="hidden" name="action" value="verify"><input type="hidden" name="mode" value="'+(reset?'reset':'login')+'"><label>Six-digit code<input name="code" autocomplete="one-time-code" inputmode="numeric" pattern="[0-9]{6}" required maxlength="6" autofocus></label>'+(reset?passwordField(true):"")+'<button>Verify and '+(reset?"reset password":"continue")+'</button></form>'+links);
}
const unavailable=()=>page('<h2>Email sign-in unavailable</h2><p>This feature is not enabled yet.</p>',503);
const errorHtml=message=>'<p role="alert" tabindex="-1" autofocus><strong>Could not continue</strong><br>'+message+'</p>'; // all callers supply fixed internal strings only
export async function onRequestGet({request,env}){
 if(!emailPilotConfigured(request,env))return unavailable();
 try{
  if(await admin(request,env))return redirect("/admin");
  const mode=new URL(request.url).searchParams.get("mode");
  return startForm(mode==="register"||mode==="reset"?mode:"login",new URL(request.url).searchParams.has("retry")?'<p role="alert">Your admin session was not saved. Open this page in Chrome with cookies enabled and sign in again.</p>':new URL(request.url).searchParams.get("changed")==="1"?"<p>Password updated. Sign in with your new password.</p>":"");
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
   const result=await finishEmailChallenge(request,env,{code:form.get("code")?.trim(),password:form.get("password")});
   if(result.error)return codeForm(form.get("mode")==="reset"?"reset":"login",errorHtml(result.error));
   if(result.reset)return redirect(path+"?changed=1",result.cookies);
   return redirect("/admin?checked=1",result.cookies);
  }
  if(!["register","login","reset"].includes(action))return page("<h2>Invalid request</h2>",400);
  const result=await beginEmailChallenge(request,env,{purpose:action,email:form.get("email"),password:form.get("password")});
  if(result.error)return page('<h2>Code not sent</h2>'+errorHtml(result.error)+'<a href="'+path+'?mode='+action+'">Try again</a>'+links);
  const response=codeForm(action);
  response.headers.append("Set-Cookie",result.cookie);
  return response;
 }catch{return page('<h2>Unable to complete request</h2><p>Start again from the sign-in page.</p>'+links,503);}
}


