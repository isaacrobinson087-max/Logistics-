import { authorizePracticeRequest, practiceHeaders, enforcePracticeQuota } from "../_practice-auth.js";
// Private practice tracking: generated opaque ref only; no customer PII.
const headers=practiceHeaders;
export async function onRequestGet({request,params,env}) {
  const denied=await authorizePracticeRequest(request,env);
  if(denied)return denied;
  if(!env.DB)return Response.json({ok:false,error:"Practice tracking is not configured"},{status:503,headers});
  const quota=await enforcePracticeQuota(env,"tracking");
  if(quota)return quota;
  const ref=String(params.ref||"").toUpperCase();
  if(!/^KNT-[A-F0-9]{16}$/.test(ref))
    return Response.json({ok:false,error:"Invalid tracking reference"},{status:400,headers});
  try{
    const booking=await env.DB.prepare("SELECT ref,pickup_label,dropoff_label,status,created_at,updated_at FROM bookings WHERE ref=?").bind(ref).first();
    if(!booking)return Response.json({ok:false,error:"Reference not found"},{status:404,headers});
    const eventRows=await env.DB.prepare("SELECT status,created_at FROM tracking_events WHERE booking_ref=? ORDER BY id ASC LIMIT 30").bind(ref).all();
    return Response.json({ok:true,practice:true,booking,events:eventRows.results??[]},{headers});
  }catch{
    return Response.json({ok:false,error:"Tracking database unavailable"},{status:503,headers});
  }
}
