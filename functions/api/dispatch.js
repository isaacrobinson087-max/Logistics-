import {readSessionCookie,resolveCustomerSession} from './_customer-session.js';
import {isOwner} from './customer/_email-auth.js';
import {sameOriginForm} from './customer/_form-security.js';
const stages=['Request received','Assigned','Accepted','Collected','In transit','Delivered'];
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
export async function admin(request,env){
 if(!env.DB||new URL(request.url).origin!==env.CUSTOMER_AUTH_ORIGIN||env.CUSTOMER_EMAIL_AUTH_ENABLED?.trim()!=='true')return null;
 const account=await resolveCustomerSession(env.DB,readSessionCookie(request));
 if(!account)return null;
 if(env.KINETIC_ADMIN_DISABLED==='true'||!await isOwner(account.email))return null;
 return await env.DB.prepare("SELECT id FROM customer_accounts WHERE id=? AND identity_provider='email' AND identity_subject=? AND state='active'").bind(account.id,account.email).first();
}
const reply=(o,status=200)=>Response.json(o,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const fail=(error,status=400)=>reply({error},status);
const view=({ref,pickup,dropoff,parcel,stage,rider,created,history})=>({ref,pickup,dropoff,parcel,stage,rider,created,status:stages[stage],events:JSON.parse(history).map(({status,at})=>({status,at}))});
async function init(db){
 await db.prepare('CREATE TABLE IF NOT EXISTS pilot_dispatch_v1(ref TEXT PRIMARY KEY, retry TEXT UNIQUE, pickup TEXT, dropoff TEXT, parcel TEXT, stage INTEGER, rider TEXT, created TEXT, history TEXT, source TEXT)').run();
}
const valid=s=>typeof s==='string'&&s.trim().length>=2&&s.length<=80;
async function handle({request,env}){
 const db=env.DB;
 if(!db||new URL(request.url).origin!==env.CUSTOMER_AUTH_ORIGIN)return fail('Pilot unavailable',503);
 if(request.method==='GET'){
  if(!await admin(request,env))return fail('Admin sign-in required',403);
  await init(db);
  const {results}=await db.prepare("SELECT * FROM pilot_dispatch_v1 WHERE created>=? ORDER BY created DESC LIMIT 500").bind(new Date(Date.now()-30*86400000).toISOString()).all();
  return reply(results.map(view));
 }
 if(request.method!=='POST'||!sameOriginForm(request)||request.headers.get('Content-Type')!=='application/json')return fail('Invalid request',403);
 const size=Number(request.headers.get('content-length'));
 if(size>4096)return fail('Invalid request size',413);
 let b;
 try{
  const reader=request.body.getReader(),decoder=new TextDecoder();
  let raw='',bytes=0;
  while(true){
   const {done,value}=await reader.read();if(done)break;
   bytes+=value.length;
   if(bytes>4096){await reader.cancel();return fail('Invalid request size',413)}
   raw+=decoder.decode(value,{stream:true});
  }
  b=JSON.parse(raw+decoder.decode());
 }catch{return fail('Invalid JSON')}
 if(!b||typeof b!=='object')return fail('Invalid request');
 const at=new Date().toISOString();
 if(b.action==='create'){
  if(![b.pickup,b.dropoff,b.parcel].every(valid)||!/^[-a-f0-9]{36}$/i.test(b.requestId))return fail('Check your booking details.');
  await init(db);
  const retry=await hash(b.requestId),source=await hash(at.slice(0,10)+(request.headers.get('CF-Connecting-IP')||'local'));
  const ref='KNT-'+crypto.randomUUID().replaceAll('-','').toUpperCase();
  await db.prepare("DELETE FROM pilot_dispatch_v1 WHERE created < ?").bind(new Date(Date.now()-30*86400000).toISOString()).run();
  await db.prepare("INSERT OR IGNORE INTO pilot_dispatch_v1 SELECT ?,?,?,?,?,0,NULL,?,?,? WHERE (SELECT count(*) FROM pilot_dispatch_v1 WHERE source=?)<20 AND (SELECT count(*) FROM pilot_dispatch_v1)<500").bind(ref,retry,b.pickup.trim(),b.dropoff.trim(),b.parcel.trim(),at,JSON.stringify([{status:stages[0],at}]),source,source).run();
  const row=await db.prepare('SELECT * FROM pilot_dispatch_v1 WHERE retry=?').bind(retry).first();
  return row?reply(view(row)):fail('Pilot booking limit reached. Try again later.',429)
 }
 if(!/^KNT-[A-F0-9]{32}$/.test(b.ref))return fail('Invalid code.');
 if(b.action==='read'){
  await init(db);
  const row=await db.prepare("SELECT * FROM pilot_dispatch_v1 WHERE ref=? AND created>=?").bind(b.ref,new Date(Date.now()-30*86400000).toISOString()).first();
  return row?reply(view(row)):fail('Tracking code not found or expired.',404)
 }
 if(b.action!=='advance')return fail('Unknown operation');
 const staff=await admin(request,env);
 if(!staff)return fail('Admin sign-in required',403);
 if(!Number.isInteger(b.stage)||b.stage<0||b.stage>=5||(!b.stage&&!valid(b.rider)))return fail('Check the rider or refresh the queue.');
 const event={at,status:stages[b.stage+1],actor:staff.id};
 const row=await db.prepare("UPDATE pilot_dispatch_v1 SET stage=stage+1,rider=coalesce(rider,?),history=json_insert(history,'$[#]',json(?)) WHERE ref=? AND stage=? RETURNING *").bind(b.stage?null:b.rider.trim(),JSON.stringify(event),b.ref,b.stage).first();
 return row?reply(view(row)):fail('This delivery has changed. Refresh the queue.',409)
}
export async function onRequest(ctx){try{return await handle(ctx)}catch{return fail('Dispatch service temporarily unavailable.',503)}}
