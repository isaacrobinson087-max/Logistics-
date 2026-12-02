// Demo-only public booking API. No real names, phones or street addresses.
// DO NOT enable for real customers: add authentication, Turnstile and rate limits first.
const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
const fail=(message,status)=>Response.json({ok:false,error:message},{status,headers});
const value=(x,max=90)=>typeof x==="string" ? x.trim().slice(0,max) : "";
const safe=x=>/^[\\p{L}\\p{N} .,'()&\\/-]+$/u.test(x);
export async function onRequestPost({request,env}) {
  if(env.DEMO_API_ENABLED!=="true")return fail("Practice API is disabled",503);
  if(!env.DB)return fail("Database binding DB is missing",503);
  const origin=request.headers.get("Origin");
  if(origin&&origin!==new URL(request.url).origin)return fail("Cross-origin requests are disabled",403);
  if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return fail("Expected application/json",415);
  const raw=await request.text();
  if(raw.length>2048)return fail("Request too large",413);
  let input;
  try{input=JSON.parse(raw)}catch{return fail("Invalid JSON",400)}
  if(!input || typeof input!=="object" || Array.isArray(input))return fail("Invalid booking",400);
  const pickup=value(input.pickup),dropoff=value(input.dropoff),parcel=value(input.parcel,120);
  if(!pickup||!dropoff||!parcel||!safe(pickup)||!safe(dropoff)||!safe(parcel))
    return fail("Use short, non-sensitive demo labels for pickup, dropoff and parcel",400);
  const ref="KNT-"+Array.from(crypto.getRandomValues(new Uint8Array(8)),x=>x.toString(16).padStart(2,"0")).join("").toUpperCase();
  const at=new Date().toISOString();
  try{
    await env.DB.batch([
      env.DB.prepare("INSERT INTO bookings (ref,pickup_label,dropoff_label,parcel_label,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?)")
        .bind(ref,pickup,dropoff,parcel,"Request received",at,at),
      env.DB.prepare("INSERT INTO tracking_events (booking_ref,status,created_at) VALUES (?,?,?)")
        .bind(ref,"Request received",at)
    ]);
    return Response.json({ok:true,ref,status:"Request received",practice:true,
      message:"Simulation only. No courier has been dispatched."},{status:201,headers});
  }catch{
    return fail("Database unavailable or migration not yet applied",503);
  }
}
