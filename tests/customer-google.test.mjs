import test from "node:test";
import assert from "node:assert/strict";
import {start,callback,verifyGoogleIdToken} from "../functions/api/customer/_google.js";
import {onRequestPost as logout} from "../functions/api/customer/logout.js";
const origin="https://kinetic.example";
const env={DB:{},CUSTOMER_AUTH_ENABLED:"true",GOOGLE_CLIENT_ID:"test-client",GOOGLE_CLIENT_SECRET:"test-secret",CUSTOMER_AUTH_ORIGIN:origin};
test("Google login fails closed unless configured for the exact origin",async()=>{
 assert.equal((await start(new Request(origin+"/api/customer/start"),{})).status,503);
 assert.equal((await start(new Request("https://other.example/api/customer/start"),env)).status,503);
});
test("Google login tolerates surrounding whitespace only and still fails closed",async()=>{
 const request=new Request(origin+"/api/customer/start");
 assert.equal((await start(request,{...env,CUSTOMER_AUTH_ENABLED:" true\n"})).status,303);
 for(const value of [" false\n","",undefined,"TRUE","tr ue",true]){
  assert.equal((await start(request,{...env,CUSTOMER_AUTH_ENABLED:value})).status,503);
 }
});
test("Google authorization uses PKCE and unique state, nonce and secure transient cookie",async()=>{
 const r=await start(new Request(origin+"/api/customer/start"),env);
 assert.equal(r.status,303);const u=new URL(r.headers.get("Location"));
 assert.equal(u.origin,"https://accounts.google.com");assert.equal(u.searchParams.get("code_challenge_method"),"S256");
 assert.equal(u.searchParams.get("redirect_uri"),origin+"/api/customer/callback");
 assert.equal(u.searchParams.get("scope"),"openid email");
 const cookie=r.headers.get("Set-Cookie");
 for(const flag of ["Secure","HttpOnly","SameSite=Lax","Max-Age=600"])assert.ok(cookie.includes(flag));
 const tx=cookie.split(";")[0].split("=")[1].split(".");
 assert.equal(tx[0],u.searchParams.get("state"));assert.equal(tx[1],u.searchParams.get("nonce"));
 assert.notEqual(tx[0],tx[1]);assert.notEqual(tx[2],u.searchParams.get("code_challenge"));
 const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(tx[2])));
 assert.equal(Buffer.from(digest).toString("base64url"),u.searchParams.get("code_challenge"));
 const bad=await callback(new Request(origin+"/api/customer/callback?state=wrong&code=abc",{headers:{Cookie:cookie.split(";")[0]}}),env,()=>{throw Error("unexpected network");});
 assert.equal(bad.headers.get("Location"),"/api/customer?login=failed");
 assert.ok(bad.headers.get("Set-Cookie").includes("Max-Age=0"));
});
test("Google token verification rejects wrong audience, nonce, expiry, email, and signature",async()=>{
 const pair=await crypto.subtle.generateKey({name:"RSASSA-PKCS1-v1_5",modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:"SHA-256"},true,["sign","verify"]);
 const jwk={...await crypto.subtle.exportKey("jwk",pair.publicKey),kid:"test",alg:"RS256",use:"sig"};
 const encode=o=>Buffer.from(JSON.stringify(o)).toString("base64url");
 const good={iss:"https://accounts.google.com",aud:"test-client",nonce:"test-nonce",iat:1000,exp:1500,sub:"subject",email:"test@example.invalid",email_verified:true};
 const signed=async changes=>{const payload=encode({alg:"RS256",kid:"test"})+"."+encode({...good,...changes});return payload+"."+Buffer.from(await crypto.subtle.sign("RSASSA-PKCS1-v1_5",pair.privateKey,new TextEncoder().encode(payload))).toString("base64url");};
 const fetcher=async()=>Response.json({keys:[jwk]});
 assert.deepEqual(await verifyGoogleIdToken(await signed({}),"test-client","test-nonce",fetcher,1100),{subject:"subject",email:"test@example.invalid"});
 for(const change of [{aud:"wrong"},{nonce:"wrong"},{exp:1100},{email_verified:false},{iss:"https://evil.invalid"},{iat:1200}]){
  await assert.rejects(verifyGoogleIdToken(await signed(change),"test-client","test-nonce",fetcher,1100));
 }
 const valid=await signed({});const parts=valid.split(".");parts[2]=Buffer.alloc(256).toString("base64url");
 await assert.rejects(verifyGoogleIdToken(parts.join("."),"test-client","test-nonce",fetcher,1100));
});
test("cross-origin logout is refused without touching database",async()=>{
 const r=await logout({request:new Request(origin+"/api/customer/logout",{method:"POST",headers:{Origin:"https://evil.invalid"}}),env});
 assert.equal(r.status,403);
});

test("Google credential whitespace is removed before authorization and token exchange",async()=>{
 const configured={...env,GOOGLE_CLIENT_ID:" test-client\n",GOOGLE_CLIENT_SECRET:" test-secret\n"};
 const r=await start(new Request(origin+"/api/customer/start"),configured);
 assert.equal(r.status,303);
 const u=new URL(r.headers.get("Location"));
 assert.equal(u.searchParams.get("client_id"),env.GOOGLE_CLIENT_ID);
 const tx=r.headers.get("Set-Cookie").split(";")[0];
 let exchanged=false;
 const failure=await callback(new Request(origin+"/api/customer/callback?state="+u.searchParams.get("state")+"&code=abc",{headers:{Cookie:tx}}),configured,async(url,opts)=>{
  exchanged=true;
  assert.equal(opts.body.get("client_id"),env.GOOGLE_CLIENT_ID);
  assert.equal(opts.body.get("client_secret"),env.GOOGLE_CLIENT_SECRET);
  return Response.json({error:"invalid_client",error_description:"not for public display"},{status:401});
 });
 assert.ok(exchanged);
 assert.equal(failure.headers.get("Location"),"/api/customer?login=failed&reason=exchange");
 assert.equal((await start(new Request(origin+"/api/customer/start"),{...env,GOOGLE_CLIENT_SECRET:" \n"})).status,503);
});
