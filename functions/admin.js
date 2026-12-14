import {admin} from './api/dispatch.js';
export async function onRequestGet({request,env}){
 const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"};
 if(!await admin(request,env)){
  if(new URL(request.url).searchParams.has('checked'))return new Response('<meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/board.css"><main><h1>Admin access required</h1><p>This account has no dispatch permissions.</p><form method="post" action="/api/customer/logout"><button>Sign out</button></form><a href="/">Return home</a></main>',{status:403,headers});
  return new Response(null,{status:303,headers:{...headers,Location:'/api/customer/email'}})
 }
 return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>KINETIC · Dispatch</title><link rel="stylesheet" href="/board.css"><main data-admin></main><script src="/board.js"></script></html>',{headers})
}
