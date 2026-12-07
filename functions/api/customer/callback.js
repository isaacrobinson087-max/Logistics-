import {callback} from "./_google.js";
import {authorizeAuthRequest} from "./_quota.js";
export async function onRequestGet({request,env}){
  const denial=await authorizeAuthRequest(request,env,"callback");
  return denial||callback(request,env);
}
