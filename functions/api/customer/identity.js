import {failureReason,config,redirect,verifyGoogleIdToken,issueGoogleSession,json} from './_google.js';
import {authorizeAuthRequest} from './_quota.js';
import {sameOriginForm} from './_form-security.js';
const prefix='__Host-kinetic_gsi=';
export async function onRequestPost({request,env}){
 const c=config(request,env);
 if(!c||!sameOriginForm(request)||request.headers.get('Origin')!==c.origin)return json({error:'Invalid origin'},403);
 const entries=(request.headers.get('Cookie')||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(prefix));
 const pending=entries[0]?.slice(prefix.length).split('.')||[];
 const clear=prefix+'; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax';
 const fail=reason=>redirect('/api/customer?login=failed&reason='+reason,[clear]);
 if(entries.length!==1||pending.length>3||!pending.every(n=>/^[a-f0-9-]{36}$/.test(n)))return fail('expired');
 if(!request.headers.get('Content-Type')?.startsWith('application/x-www-form-urlencoded'))return json({error:'Invalid request'},400);
 const denied=await authorizeAuthRequest(request,env,'callback');if(denied)return denied;
 try{
  const reader=request.body.getReader(),decoder=new TextDecoder();let raw='',size=0;
  while(true){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>20000){await reader.cancel();return fail('identity')}raw+=decoder.decode(value,{stream:true})}
  const form=new URLSearchParams(raw+decoder.decode());
  const credential=form.get('credential'),nonce=form.get('transaction')||pending.at(-1);
  if(!pending.includes(nonce))return fail('nonce');
  const identity=await verifyGoogleIdToken(credential,c.id,nonce);
  return await issueGoogleSession(request,c,identity,clear,fail)
 }catch(error){return fail(failureReason(error))}
}
