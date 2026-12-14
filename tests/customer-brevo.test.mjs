import test from "node:test";
import assert from "node:assert/strict";
import {brevoConfigured,sendCustomerCode} from "../functions/api/customer/_brevo.js";
const env={BREVO_API_KEY:" dummy-key\n",BREVO_SENDER_EMAIL:" sender@example.invalid "};
const request={email:"recipient@example.invalid",code:"012345",purpose:"login"};
test("verification mail is sent only to the specified recipient through the fixed Brevo endpoint",async()=>{
 const result=await sendCustomerCode(env,request,async(url,opts)=>{
  assert.equal(url,"https://api.brevo.com/v3/smtp/email");
  assert.equal(opts.method,"POST");assert.equal(opts.redirect,"manual");
  assert.equal(opts.headers["api-key"],"dummy-key");
  const body=JSON.parse(opts.body);
  assert.deepEqual(body.sender,{name:"KINETIC Logistics",email:"sender@example.invalid"});
  assert.deepEqual(body.to,[{email:request.email}]);
  assert.ok(body.textContent.includes("012345"));assert.ok(body.subject.includes("sign-in"));
  assert.ok(!opts.body.includes("dummy-key"));
  return Response.json({messageId:"test-message"},{status:201});
 });
 assert.deepEqual(result,{messageId:"test-message"});
});
test("missing config and invalid inputs fail before making requests",async()=>{
 assert.equal(brevoConfigured({}),false);
 const noFetch=()=>{assert.fail("unexpected request")};
 for(const input of [{...request,code:"12345"},{...request,purpose:"constructor"},{...request,email:"bad\naddress@example.invalid"}]){
  await assert.rejects(sendCustomerCode(env,input,noFetch),/^Error: Email unavailable$/);
 }
 await assert.rejects(sendCustomerCode({},request,noFetch),/^Error: Email unavailable$/);
});
test("provider failures and network errors never expose provider body or secrets",async()=>{
 for(const status of [400,401,403,429,500]){
  await assert.rejects(sendCustomerCode(env,request,async()=>Response.json({error:"dummy-key"},{status})),/^Error: Email unavailable$/);
 }
 await assert.rejects(sendCustomerCode(env,request,async()=>{throw Error("dummy-key")}),/^Error: Email unavailable$/);
 await assert.rejects(sendCustomerCode(env,request,async()=>Response.json({}, {status:201})),/^Error: Email unavailable$/);
});

