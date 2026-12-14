// Internal adapter only: callers must enforce authorization, rate limits and OTP lifetime.
const endpoint="https://api.brevo.com/v3/smtp/email";
const emailOK=value=>typeof value==="string"&&value.length<=254&&/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value);
const purposes=Object.freeze({register:"Verify your email address",login:"Confirm your sign-in",reset:"Reset your password"});
export function brevoConfigured(env){
 return typeof env.BREVO_API_KEY==="string"&&!!env.BREVO_API_KEY.trim()&&typeof env.BREVO_SENDER_EMAIL==="string"&&emailOK(env.BREVO_SENDER_EMAIL.trim());
}
export async function sendCustomerCode(env,{email,code,purpose},fetcher=fetch){
 if(!brevoConfigured(env)||!emailOK(email)||typeof code!=="string"||!/^\d{6}$/.test(code)||!Object.hasOwn(purposes,purpose))throw Error("Email unavailable");
 const subject="KINETIC — "+purposes[purpose];
 const textContent=purposes[purpose]+". Your KINETIC verification code is "+code+". Do not share this code. If you did not request it, ignore this email.";
 let response;
 try{
  response=await fetcher(endpoint,{method:"POST",redirect:"manual",signal:AbortSignal.timeout(10000),headers:{"api-key":env.BREVO_API_KEY.trim(),"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({sender:{name:"KINETIC Logistics",email:env.BREVO_SENDER_EMAIL.trim()},to:[{email}],subject,textContent})});
 }catch{throw Error("Email unavailable");}
 if(response.status!==201)throw Error("Email unavailable");
 let result;
 try{result=await response.json();}catch{throw Error("Email unavailable");}
 if(typeof result?.messageId!=="string"||!result.messageId)throw Error("Email unavailable");
 return {messageId:result.messageId};
}

