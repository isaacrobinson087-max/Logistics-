// Shared fail-closed practice authorization. Secret is a Cloudflare environment SECRET.
// Set both DEMO_API_ENABLED=true and DEMO_API_KEY (>=32 random ASCII characters)
// only when testing fictional records. Never expose the key in website JS or GitHub.
export const practiceHeaders={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
const deny=(reason,status)=>Response.json({ok:false,error:reason},{status,headers:practiceHeaders});

async function equalSecret(a,b){
  const encoder=new TextEncoder();
  const [ah,bh]=await Promise.all([crypto.subtle.digest("SHA-256",encoder.encode(a)),crypto.subtle.digest("SHA-256",encoder.encode(b))]);
  const A=new Uint8Array(ah),B=new Uint8Array(bh);
  let diff=0;
  for(let i=0;i<A.length;i++)diff|=A[i]^B[i];
  return diff===0;
}

export async function authorizePracticeRequest(request,env){
  if(env.DEMO_API_ENABLED!=="true")return deny("Practice API disabled",503);
  const configured=env.DEMO_API_KEY;
  if(typeof configured!=="string"||configured.length<32)return deny("Private practice key not configured",503);
  const origin=request.headers.get("Origin");
  if(origin&&origin!==new URL(request.url).origin)return deny("Cross-origin request not permitted",403);
  // Do not place the token in URLs, query parameters, cookies, or client HTML.
  const supplied=request.headers.get("X-Kinetic-Practice-Key");
  if(!supplied||supplied.length>512)return deny("Practice authorization required",401);
  if(!await equalSecret(supplied,configured))return deny("Practice authorization required",401);
  return null;
}
