import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {emailPilotConfigured,hashPassword,passwordMatches,generateCode,codeMac,beginEmailChallenge,finishEmailChallenge} from "../functions/api/customer/_email-auth.js";
import {onRequestGet,onRequestPost} from "../functions/api/customer/email.js";
import {sameOriginForm} from "../functions/api/customer/_form-security.js";
import {resolveCustomerSession,readSessionCookie} from "../functions/api/_customer-session.js";
const origin="https://kinetic.example",email="owner@example.invalid",password="Demo",newPassword="Test";
function setup(){
 const sqlite=new DatabaseSync(":memory:");
 for(const name of ["0003_customer_accounts.sql","0005_customer_email_auth.sql"])sqlite.exec(readFileSync(new URL("../migrations/"+name,import.meta.url),"utf8"));
 const db={prepare(sql){return {bind(...values){return {first:async()=>sqlite.prepare(sql).get(...values)??null,run:async()=>sqlite.prepare(sql).run(...values),execute:()=>sqlite.prepare(sql).run(...values)}}}},async batch(statements){sqlite.exec("BEGIN");try{const result=statements.map(s=>s.execute());sqlite.exec("COMMIT");return result}catch(error){sqlite.exec("ROLLBACK");throw error}}};
 return {sqlite,env:{DB:db,CUSTOMER_EMAIL_AUTH_ENABLED:"true",CUSTOMER_AUTH_ORIGIN:origin,BREVO_API_KEY:"test",BREVO_SENDER_EMAIL:email}};
}
const req=(cookie="")=>new Request(origin+"/api/customer/email",{headers:{Cookie:cookie.split(";")[0]}});
test("pilot is disabled by default, bound to exact origin, and passwords use random salts",async()=>{
 const {env}=setup();
 assert.equal(emailPilotConfigured(req(),env),true);
 assert.equal(emailPilotConfigured(req(),{...env,CUSTOMER_EMAIL_AUTH_ENABLED:"false"}),false);
 assert.equal(emailPilotConfigured(new Request("https://wrong.example"),env),false);
 const a=await hashPassword(password),b=await hashPassword(password);
 assert.notEqual(a,b);assert.equal(await passwordMatches(password,a),true);
 assert.equal(await passwordMatches(newPassword,a),false);
 assert.match(generateCode(),/^\d{6}$/);
 assert.notEqual(await codeMac("a".repeat(64),"123456"),await codeMac("b".repeat(64),"123456"));
});
test("register, login and reset require one-time codes and reset revokes sessions",async()=>{
 const {env,sqlite}=setup();
 let code;const send=async(_env,value)=>{assert.equal(value.email,email);code=value.code};
 const register=await beginEmailChallenge(req(),env,{purpose:"register",email,password},send);
 assert.ok(register.cookie);assert.equal(sqlite.prepare("SELECT count(*) n FROM customer_accounts").get().n,0);
 const first=await finishEmailChallenge(req(register.cookie),env,{code});
 assert.equal(first.cookies.length,2);
 assert.ok(await resolveCustomerSession(env.DB,readSessionCookie(req(first.cookies[1]))));
 assert.ok((await finishEmailChallenge(req(register.cookie),env,{code})).error);
 const login=await beginEmailChallenge(req(),env,{purpose:"login",email,password},send);
 const wrong=code==="000000"?"000001":"000000";
 assert.ok((await finishEmailChallenge(req(login.cookie),env,{code:wrong})).error);
 const second=await finishEmailChallenge(req(login.cookie),env,{code});
 assert.equal(second.cookies.length,2);
 const reset=await beginEmailChallenge(req(),env,{purpose:"reset",email},send);
 assert.equal((await finishEmailChallenge(req(reset.cookie),env,{code,password:newPassword})).reset,true);
 assert.equal(await resolveCustomerSession(env.DB,readSessionCookie(req(first.cookies[1]))),null);
 assert.equal(await resolveCustomerSession(env.DB,readSessionCookie(req(second.cookies[1]))),null);
 assert.ok((await beginEmailChallenge(req(),env,{purpose:"login",email,password},send)).error);
 assert.ok((await beginEmailChallenge(req(),env,{purpose:"login",email,password:newPassword},send)).cookie);
});
test("unapproved recipient, expiration, attempt limit, and cross-origin forms fail",async()=>{
 const {env,sqlite}=setup();let code;const send=async(_env,v)=>{code=v.code};
 assert.ok((await beginEmailChallenge(req(),env,{purpose:"register",email:"other@example.invalid",password},()=>assert.fail("unexpected send"))).error);
 const first=await beginEmailChallenge(req(),env,{purpose:"register",email,password},send);
 sqlite.exec("UPDATE customer_email_challenges SET expires_at=0");
 assert.ok((await finishEmailChallenge(req(first.cookie),env,{code})).error);
 const second=await beginEmailChallenge(req(),env,{purpose:"register",email,password},send);
 const wrong=code==="000000"?"000001":"000000";
 for(let i=0;i<5;i++)assert.ok((await finishEmailChallenge(req(second.cookie),env,{code:wrong})).error);
 assert.ok((await finishEmailChallenge(req(second.cookie),env,{code})).error);
 const denied=await onRequestPost({request:new Request(origin+"/api/customer/email",{method:"POST",headers:{Origin:"https://wrong.example"}}),env});
 assert.equal(denied.status,403);
});

test("browser forms keep same-origin referrer policy and accept legitimate null Origin only with same-origin metadata",async()=>{
 const {env}=setup();
 const page=await onRequestGet({request:req(),env});
 assert.equal(page.headers.get("Referrer-Policy"),"same-origin");
 const post=(headers)=>new Request(origin+"/api/customer/email",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded",...headers},body:"action=register&email=wrong%40example.invalid"});
 for(const headers of [{Origin:origin},{"Origin":"null","Sec-Fetch-Site":"same-origin"},{"Sec-Fetch-Site":"same-origin"}]){
  const request=post(headers);assert.equal(sameOriginForm(request),true);
  const response=await onRequestPost({request,env});
  assert.equal(response.status,200);assert.match(await response.text(),/Use the verified pilot email address/);
 }
 for(const headers of [{},{Origin:"null"},{Origin:"https://evil.invalid","Sec-Fetch-Site":"same-origin"},{Origin:origin,"Sec-Fetch-Site":"cross-site"},{Origin:"null","Sec-Fetch-Site":"same-site"},{Origin:"null","Sec-Fetch-Site":"none"}]){
  const request=post(headers);assert.equal(sameOriginForm(request),false);
  assert.equal((await onRequestPost({request,env})).status,403);
 }
});

test("owner-only demo rejects passwords shorter than four characters",async()=>{
 await assert.rejects(hashPassword("abc"));
 assert.equal(await passwordMatches("1234",await hashPassword("1234")),true);
});
