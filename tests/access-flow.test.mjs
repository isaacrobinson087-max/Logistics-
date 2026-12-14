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
