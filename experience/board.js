(()=>{
const main=document.querySelector('main'),staff=main.hasAttribute('data-admin');
main.innerHTML='<header><a href="/" class="brand">KINETIC<span>.</span></a>'+(staff?'<form action="/api/customer/logout" method="post"><button>Sign out</button></form>':'<a href="/#track">Track by code →</a>')+'</header><small>DELIVERY PILOT &nbsp; / &nbsp; '+(staff?'OPERATIONS':'THIS BROWSER')+'</small><section><h1>'+(staff?'Dispatch desk':'My deliveries')+'<span>.</span></h1><a class="red" href="/#book">Book a delivery ↗</a></section><p>'+(staff?'Assign riders and update demo deliveries. Use fictional details only.':'Saved on this browser for up to 30 days. Anyone using this browser can see your last 30 bookings.')+'</p><nav></nav><section><input type="search" placeholder="Search code, route or rider" aria-label="Search deliveries"><button id="refresh">Refresh</button></section><p role="status"></p><div id="list"></div>';
const status=main.querySelector('[role=status]'),list=document.getElementById('list'),search=main.querySelector('input'),nav=main.querySelector('nav');
if(!staff){
 main.classList.add('client');
 const hero=document.createElement('div');hero.className='hero';
 const title=main.querySelector('section');
 title.before(hero);hero.append(main.querySelector('small'),title,main.querySelector('p'));
 hero.insertAdjacentHTML('beforeend','<div class="freight" aria-hidden="true"><img src="/media/cargo.webp" alt=""></div>');
}
const labels=['Assign rider','Accept job','Confirm pickup','Start trip','Mark delivered'];
let rows=[],filter=0,loading=false;
const add=(parent,tag,value)=>{const n=document.createElement(tag);n.textContent=value;parent.append(n);return n};
async function api(data){
 const res=await fetch('/api/dispatch',data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{cache:'no-store'});
 if(res.status===403&&staff){location.replace('/admin');throw Error('Sign in again.')}
 const body=await res.json();if(!res.ok)throw Error(body.error);return body;
}
function draw(){
 nav.replaceChildren();list.replaceChildren();
 const groups=[rows,rows.filter(x=>!x.stage),rows.filter(x=>x.stage>0&&x.stage<5),rows.filter(x=>x.stage===5)];
 ['All','Waiting','Active','Delivered'].forEach((s,i)=>{
  const b=add(nav,'button',s+'  '+groups[i].length);b.setAttribute('aria-pressed',filter===i);b.onclick=()=>{filter=i;draw()}
 });
 const matches=groups[filter].filter(x=>[x.ref,x.pickup,x.dropoff,x.rider,x.parcel].join(' ').toLowerCase().includes(search.value.trim().toLowerCase()));
 if(!rows.length&&!staff){
  const empty=add(list,'div','');empty.className='empty';
  add(empty,'small','FIRST DELIVERY');
  add(empty,'h2','Have a tracking code?');
  const form=add(empty,'form',''),code=add(form,'input','');
  code.placeholder='KNT-…';code.setAttribute('aria-label','Tracking code');code.required=true;
  add(form,'button','Track parcel →').className='red';
  form.onsubmit=e=>{e.preventDefault();location.href='/#track/'+encodeURIComponent(code.value.trim().toUpperCase())};
  const sample=add(empty,'a','Explore a sample delivery ↗');sample.href='/#track/KNT-DEMO';
  return;
 }
 if(!matches.length)add(list,'p',rows.length?'No deliveries match this view.':staff?'New pilot bookings will appear here.':'Your next booking will appear here. You can also track a delivery by code.');
 for(const x of matches){
  const card=add(list,'article',''),left=add(card,'div',''),right=add(card,'div','');
  add(left,'small',x.status+'  ·  '+new Date(x.created).toLocaleDateString('en-GB'));
  add(left,'h2',x.pickup+' → '+x.dropoff);
  add(left,'p',x.parcel+(x.rider?'  ·  Rider '+x.rider:''));
  add(left,'code',x.ref);
  const link=add(right,'a','Track →');link.href='/#track/'+encodeURIComponent(x.ref);
  if(!staff){
   const meter=add(left,'div','');meter.className='meter';meter.setAttribute('aria-label','Stage '+(x.stage+1)+' of 6');
   for(let i=0;i<6;i++)add(meter,'i','').className=i<=x.stage?'lit':'';
   const copy=add(right,'button','Copy link');
   copy.onclick=async()=>{try{await navigator.clipboard.writeText(link.href);copy.textContent='Copied ✓';setTimeout(()=>copy.textContent='Copy link',1800)}catch{const field=add(right,'input','');field.value=link.href;field.readOnly=true;field.select()}};
   const history=add(card,'details','');add(history,'summary','Delivery history');
   for(const event of [...x.events].reverse())add(history,'p',event.status+' · '+new Date(event.at).toLocaleString('en-GB'));
  }
  if(staff&&x.stage<5){
   const form=add(right,'form','');let name;
   if(!x.stage){name=add(form,'input','');name.placeholder='Rider name';name.required=true;name.minLength=2;name.maxLength=80;name.setAttribute('aria-label','Rider name')}
   const submit=add(form,'button',labels[x.stage]);submit.className='red';
   form.onsubmit=async e=>{e.preventDefault();submit.disabled=true;try{await api({action:'advance',ref:x.ref,stage:x.stage,rider:name?.value});await load()}catch(err){status.textContent=err.message;submit.disabled=false}}
  }
 }
}
async function load(){
 if(loading)return;loading=true;status.textContent='Updating…';
 try{
  if(staff)rows=await api();
  else{
   const saved=JSON.parse(localStorage.getItem('kinetic_pilot_refs')||'[]').slice(0,30);
   rows=[];for(let i=0;i<saved.length;i+=5){
    const batch=await Promise.allSettled(saved.slice(i,i+5).map(ref=>api({action:'read',ref})));
    rows.push(...batch.filter(x=>x.status==='fulfilled').map(x=>x.value))
   }
   if(rows.length<saved.length)status.textContent='Some deliveries have expired or could not be loaded.';
  }
  if(status.textContent==='Updating…')status.textContent='Updated '+new Date().toLocaleTimeString();draw()
 }catch(err){status.textContent=err.message}finally{loading=false}
}
search.oninput=draw;document.getElementById('refresh').onclick=load;
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
if(!staff) setInterval(()=>{if(!document.hidden&&!main.querySelector('details[open]')&&!main.contains(document.activeElement)&&rows.some(x=>x.stage<5))load()},60000);
if(staff)window.addEventListener('pagehide',()=>{main.replaceChildren()});
load()
})();
