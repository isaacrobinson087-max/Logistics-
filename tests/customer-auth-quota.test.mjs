import test from "node:test";
import assert from "node:assert/strict";
import {authorizeAuthRequest} from "../functions/api/customer/_quota.js";
import {onRequestGet as start} from "../functions/api/customer/start.js";
import {onRequestGet as callback} from "../functions/api/customer/callback.js";
const origin="https://kinetic.example";
const request=new Request(origin+"/api/customer/start");
const env={CUSTOMER_AUTH_ENABLED:"true",CUSTOMER_AUTH_ORIGIN:origin,GOOGLE_CLIENT_ID:"test",GOOGLE_CLIENT_SECRET:"test"};
function mock(row,fail=false){
 return {...env,DB:{prepare(sql){assert.match(sql,/customer_auth_rate_limits/);return {bind(scope,limit){assert.equal(limit,scope==="start"?120:60);return {async first(){if(fail)throw Error("unavailable");return row;}};}};}}};
}
test("quota allows a successful conditional increment",async()=>assert.equal(await authorizeAuthRequest(request,mock({hits:1}),"start"),null));
test("quota denies exhausted and unavailable storage",async()=>{
 const exhausted=await start({request,env:mock(null)});
 assert.equal(exhausted.status,429);assert.equal(exhausted.headers.get("Retry-After"),"60");
 assert.equal((await callback({request,env:mock(null,true)})).status,503);
});
test("quota fails closed before DB when auth is disabled",async()=>assert.equal((await authorizeAuthRequest(request,{...mock(null),CUSTOMER_AUTH_ENABLED:"false"},"start")).status,503));
test("allowed start redirects to Google",async()=>assert.equal((await start({request,env:mock({hits:1})})).status,303));
