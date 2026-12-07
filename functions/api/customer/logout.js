import {readSessionCookie,revokeCustomerSession,clearSessionCookie} from "../_customer-session.js";
import {json,redirect} from "./_google.js";
export async function onRequestPost({request,env}){
 const origin=new URL(request.url).origin;
 if(request.headers.get("Origin")!==origin)return json({error:"Forbidden"},403);
 if(!env.DB)return json({error:"Customer sign-out unavailable"},503);
 try{await revokeCustomerSession(env.DB,readSessionCookie(request));return redirect("/api/customer",[clearSessionCookie()]);}
 catch{return json({error:"Customer sign-out unavailable"},503);}
}
