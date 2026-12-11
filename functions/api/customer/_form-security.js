// Browser-controlled Fetch Metadata also covers HTML POSTs whose Origin is suppressed.
export function sameOriginForm(request){
 const origin=request.headers.get("Origin");
 const site=request.headers.get("Sec-Fetch-Site");
 if(site!==null&&site!=="same-origin")return false;
 if(origin===new URL(request.url).origin)return true;
 return (origin===null||origin==="null")&&site==="same-origin";
}
