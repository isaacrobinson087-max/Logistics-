import test from "node:test";
import assert from "node:assert/strict";
import {authorizePracticeRequest} from "../functions/api/_practice-auth.js";
import {onRequestPost} from "../functions/api/bookings.js";
import {onRequestGet} from "../functions/api/track/[ref].js";
import {onRequestGet as health} from "../functions/api/health.js";

const url="https://kinetic-logistics.pages.dev/api/bookings";
const key="temporary-fictional-test-key-0123456789";
const env={DEMO_API_ENABLED:"true",DEMO_API_KEY:key};
const quotaDB={prepare(){return {bind(){return {async first(){return {hits:1}}}}}}};
const req=(keyValue=key,body={pickup:"Test Zone A",dropoff:"Test Zone B",parcel:"Sample Parcel"})=>
  new Request(url,{method:"POST",headers:{"content-type":"application/json","X-Kinetic-Practice-Key":keyValue},body:JSON.stringify(body)});

test("practice API disabled unless explicitly enabled",async()=>{
  const result=await authorizePracticeRequest(req(),{DEMO_API_ENABLED:"false",DEMO_API_KEY:key});
  assert.equal(result.status,503);
});
test("enabled without strong key fails closed",async()=>{
  const result=await authorizePracticeRequest(req(),{DEMO_API_ENABLED:"true"});
  assert.equal(result.status,503);
});
test("unauthorized and wrong-key booking requests rejected",async()=>{
  const a=await onRequestPost({request:req("wrong"),env:{...env,DB:{}}});
  assert.equal(a.status,401);
  const b=await onRequestPost({request:req(""),env:{...env,DB:{}}});
  assert.equal(b.status,401);
});
test("PII-like unexpected fields rejected",async()=>{
  const r=await onRequestPost({request:req(key,{pickup:"Test Zone",dropoff:"Test City",parcel:"Mock",phone:"123"}),env:{...env,DB:quotaDB}});
  assert.equal(r.status,400);
});
test("healthy endpoint is false without key, true when fully configured",()=>{
  assert.equal(health({env:{DB:{},DEMO_API_ENABLED:"true"}}).status,200);
  return Promise.all([health({env:{DB:{},DEMO_API_ENABLED:"true"}}).json(),health({env:{...env,DB:{}}}).json()])
    .then(([a,b])=>{assert.equal(a.bookingsEnabled,false);assert.equal(b.bookingsEnabled,true)});
});
test("authorized test booking writes both rows and yields opaque reference",async()=>{
  const statements=[];
  const db={prepare(sql){return {bind(...args){return {sql,args,async first(){return {hits:1}}}}}},async batch(rows){statements.push(...rows)}};
  const result=await onRequestPost({request:req(),env:{...env,DB:db}});
  assert.equal(result.status,201);
  const body=await result.json();
  assert.match(body.ref,/^KNT-[A-F0-9]{16}$/);
  assert.equal(statements.length,2);
});
test("tracking requires same private key",async()=>{
  const request=new Request("https://kinetic-logistics.pages.dev/api/track/KNT-1234567890ABCDEF",{
    headers:{"X-Kinetic-Practice-Key":"incorrect"}
  });
  const result=await onRequestGet({request,params:{ref:"KNT-1234567890ABCDEF"},env:{...env,DB:{}}});
  assert.equal(result.status,401);
});
test("cross-origin submissions rejected",async()=>{
  const request=new Request(url,{method:"POST",headers:{"content-type":"application/json","origin":"https://malicious.invalid","X-Kinetic-Practice-Key":key},body:"{}"});
  const result=await onRequestPost({request,env:{...env,DB:{}}});
  assert.equal(result.status,403);
});
