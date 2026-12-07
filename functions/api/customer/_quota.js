import {config,json,secureHeaders} from "./_google.js";
// Global fixed-minute ceiling to bound expensive OAuth work; not a per-client abuse defense.
export async function authorizeAuthRequest(request,env,scope){
  if(!config(request,env))return json({error:"Customer sign-in unavailable"},503);
  const limit=scope==="start"?120:scope==="callback"?60:0;
  if(!limit)return json({error:"Customer sign-in unavailable"},503);
  try{
    const row=await env.DB.prepare(
      "INSERT INTO customer_auth_rate_limits (scope,window_start,hits) VALUES (?,CAST(unixepoch()/60 AS INTEGER),1) "+
      "ON CONFLICT(scope) DO UPDATE SET window_start=excluded.window_start, "+
      "hits=CASE WHEN customer_auth_rate_limits.window_start<excluded.window_start THEN 1 ELSE customer_auth_rate_limits.hits+1 END "+
      "WHERE customer_auth_rate_limits.window_start<excluded.window_start OR "+
      "(customer_auth_rate_limits.window_start=excluded.window_start AND customer_auth_rate_limits.hits<?) RETURNING hits"
    ).bind(scope,limit).first();
    if(!row)return Response.json({error:"Too many sign-in attempts. Please try again shortly."},{status:429,headers:{...secureHeaders,"Retry-After":"60"}});
    return null;
  }catch{return json({error:"Customer sign-in unavailable"},503);}
}
