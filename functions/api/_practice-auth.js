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

// Global, persistent fixed-window quotas for this private practice API only.
// D1 serializes the conditional write. Only two rows are ever needed.
export async function enforcePracticeQuota(env,scope){
  const limit=scope==="bookings"?5:scope==="tracking"?30:0;
  if(!limit||!env.DB)return deny("Practice quota unavailable",503);
  try{
    const row=await env.DB.prepare(
      "INSERT INTO practice_rate_limits (scope, window_start, hits) VALUES (?, CAST(unixepoch()/60 AS INTEGER), 1) " +
      "ON CONFLICT(scope) DO UPDATE SET window_start=excluded.window_start, " +
      "hits=CASE WHEN practice_rate_limits.window_start<excluded.window_start THEN 1 ELSE practice_rate_limits.hits+1 END " +
      "WHERE practice_rate_limits.window_start<excluded.window_start OR " +
      "(practice_rate_limits.window_start=excluded.window_start AND practice_rate_limits.hits<?) RETURNING hits"
    ).bind(scope,limit).first();
    if(!row)return Response.json({ok:false,error:"Practice request limit exceeded"},{status:429,headers:{...practiceHeaders,"Retry-After":"60"}});
    return null;
  }catch{return deny("Practice quota unavailable",503);}
}

// Cap actual bytes, including requests without Content-Length.
export async function readPracticeJson(request){
  const type=request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  const encoding=request.headers.get("content-encoding");
  if(type!=="application/json"||(encoding&&encoding.toLowerCase()!=="identity"))
    return {error:deny("Expected uncompressed application/json",415)};
  const declared=request.headers.get("content-length");
  if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>2048))
    return {error:deny("Invalid or excessive request length",413)};
  if(!request.body)return {error:deny("Invalid JSON",400)};
  const reader=request.body.getReader();
  const bytes=new Uint8Array(2048);
  let size=0;
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      if(size+value.byteLength>bytes.length){
        await reader.cancel().catch(()=>{});
        return {error:deny("Request too large",413)};
      }
      bytes.set(value,size);
      size+=value.byteLength;
    }
    if(declared!==null&&Number(declared)!==size)return {error:deny("Invalid request length",400)};
    return {data:JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes.subarray(0,size)))};
  }catch{return {error:deny("Invalid JSON",400)};}
  finally{reader.releaseLock();}
}
