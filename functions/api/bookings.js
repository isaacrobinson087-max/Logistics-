// KINETIC / practice-only booking endpoint.
// Fail closed: neither DEMO_API_ENABLED alone nor a DB binding grants write access.
// Only fictional pickup/dropoff/parcel labels; not customer information.
import { authorizePracticeRequest, practiceHeaders } from "./_practice-auth.js";

const fail=(message,status)=>Response.json({ok:false,error:message},{status,headers:practiceHeaders});
const label=(v,max)=>typeof v==="string" && v===v.trim() && v.length<=max && /^[A-Za-z0-9 .,'()&/-]+$/.test(v) ? v : null;

export async function onRequestPost({request,env}){
  const auth=await authorizePracticeRequest(request,env);
  if(auth)return auth;
  if(!env.DB)return fail("Database binding is unavailable",503);
  if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return fail("Expected application/json",415);
  if(Number(request.headers.get("content-length")||0)>2048)return fail("Request too large",413);
  let data;
  try{
    const raw=await request.text();
    if(raw.length>2048)return fail("Request too large",413);
    data=JSON.parse(raw);
  }catch{return fail("Invalid JSON",400)}
  if(!data||Array.isArray(data)||typeof data!=="object"||
     Object.keys(data).some(k=>!["pickup","dropoff","parcel"].includes(k)))
    return fail("Only fictional pickup, dropoff and parcel labels are allowed",400);
  const pickup=label(data.pickup,90);
  const dropoff=label(data.dropoff,90);
  const parcel=label(data.parcel,120);
  if(!pickup||!dropoff||!parcel)return fail("Use short, non-sensitive fictional labels",400);
  const ref="KNT-"+Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>n.toString(16).padStart(2,"0")).join("").toUpperCase();
  const now=new Date().toISOString();
  try{
    await env.DB.batch([
      env.DB.prepare("INSERT INTO bookings (ref,pickup_label,dropoff_label,parcel_label,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?)")
        .bind(ref,pickup,dropoff,parcel,"Request received",now,now),
      env.DB.prepare("INSERT INTO tracking_events (booking_ref,status,created_at) VALUES (?,?,?)")
        .bind(ref,"Request received",now)
    ]);
    return Response.json({ok:true,ref,status:"Request received",practice:true,
      message:"Simulation only. No courier has been dispatched."},{status:201,headers:practiceHeaders});
  }catch{return fail("Database unavailable or migration not yet applied",503)}
}
