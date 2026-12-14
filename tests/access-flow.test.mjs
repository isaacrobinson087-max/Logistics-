import test from 'node:test';
import assert from 'node:assert/strict';
import {start,callback} from '../functions/api/customer/_google.js';
import {onRequestGet} from '../functions/api/customer/index.js';
const origin='https://kinetic.example';
const env={CUSTOMER_AUTH_ORIGIN:origin,DB:{},CUSTOMER_AUTH_ENABLED:'true',GOOGLE_CLIENT_ID:'id',GOOGLE_CLIENT_SECRET:'secret'};
test('two Google tabs keep independent state and PKCE transactions', async()=>{
 const a=await start(new Request(origin),env),b=await start(new Request(origin),env);
 const cookies=[a,b].map(x=>x.headers.get('set-cookie').split(';')[0]);
 for(const [i,r] of [a,b].entries()){
   const state=new URL(r.headers.get('Location')).searchParams.get('state');
   let reached=false;
   const result=await callback(new Request(origin+'/api/customer/callback?state='+state+'&code=test',{headers:{Cookie:cookies.join('; ')}}),env,async()=>{reached=true;return Response.json({error:'invalid_grant'},{status:400})});
   assert.ok(reached);assert.ok(result.headers.get('set-cookie').startsWith(cookies[i].split('=')[0]+'='));
 }
});
test('email and Google entry points are independently available',async()=>{
 const request=new Request(origin+'/api/customer');
 for(const enabled of ['true','false']){
  const res=await onRequestGet({request,env:{...env,CUSTOMER_AUTH_ENABLED:enabled,CUSTOMER_EMAIL_AUTH_ENABLED:'true',BREVO_API_KEY:'fake',BREVO_SENDER_EMAIL:'sender@example.invalid'}});
  const html=await res.text();assert.ok(html.includes('/api/customer/email'));assert.equal(html.includes('/api/customer/start'),enabled==='true');
 }
});


import {onRequestPost as identityPost} from '../functions/api/customer/identity.js';
import {onRequestPost as emailPost} from '../functions/api/customer/email.js';
test('Google popup verifies a signed identity and issues a session without code exchange',async t=>{
 const id='123-test.apps.googleusercontent.com';
 const configured={...env,GOOGLE_CLIENT_ID:id,DB:{prepare(){return {bind(){return {first:async()=>({id:'example',state:'active',customer_id:'example'})}}}}}};
 const res=await onRequestGet({request:new Request(origin+'/api/customer'),env:configured});
 const cookie=res.headers.get('Set-Cookie').split(';')[0],nonce=cookie.split('=')[1];
 assert.ok((await res.text()).includes('data-nonce="'+nonce+'"'));
 const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 const key={...await crypto.subtle.exportKey('jwk',pair.publicKey),kid:'test',alg:'RS256',use:'sig'};
 t.mock.method(globalThis,'fetch',async url=>{assert.equal(url,'https://www.googleapis.com/oauth2/v3/certs');return Response.json({keys:[key]})});
 const enc=o=>Buffer.from(JSON.stringify(o)).toString('base64url'),now=Math.floor(Date.now()/1000);
 const payload=enc({alg:'RS256',kid:'test'})+'.'+enc({iss:'https://accounts.google.com',aud:id,nonce,iat:now,exp:now+600,sub:'subject',email:'test@example.invalid',email_verified:true});
 const credential=payload+'.'+Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,new TextEncoder().encode(payload))).toString('base64url');
 const post=(Cookie,Origin=origin)=>identityPost({request:new Request(origin+'/api/customer/identity',{method:'POST',headers:{Cookie,Origin},body:new URLSearchParams({credential})}),env:configured});
 assert.equal((await post(cookie,'https://wrong.invalid')).status,403);
 assert.match((await post('__Host-kinetic_gsi='+crypto.randomUUID())).headers.get('location'),/failed/);
 const success=await post(cookie);
 assert.equal(success.headers.get('location'),'/api/customer?signed=1');
 assert.match(success.headers.get('set-cookie'),/__Host-kinetic_session=/);
});
test('email rejection is a dedicated result, not the unchanged form',async()=>{
 const request=new Request(origin+'/api/customer/email',{method:'POST',headers:{Origin:origin},body:new URLSearchParams({action:'login',email:'outside@example.invalid'})});
 const response=await emailPost({request,env:{...env,CUSTOMER_EMAIL_AUTH_ENABLED:'true',BREVO_API_KEY:'test',BREVO_SENDER_EMAIL:'sender@example.invalid'}});
 const html=await response.text();assert.match(html,/Code not sent/);assert.doesNotMatch(html,/<form/);
});
test('second Google page keeps the earlier pending popup transaction',async()=>{
 const configured={...env,GOOGLE_CLIENT_ID:'123-test.apps.googleusercontent.com'};
 const request=new Request(origin+'/api/customer');
 const first=await onRequestGet({request,env:configured});
 const cookie=first.headers.get('set-cookie').split(';')[0];
 const next=await onRequestGet({request:new Request(request,{headers:{Cookie:cookie}}),env:configured});
 assert.ok(next.headers.get('set-cookie').startsWith(cookie+'.'));
});
