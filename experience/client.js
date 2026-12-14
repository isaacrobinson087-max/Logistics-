(() => {
  const get=id=>document.getElementById(id);
  const track=get('tracking'), book=get('bookForm'), lookup=get('trackForm');
  const labels=['Assign rider','Accept shipment','Confirm collection','Start delivery','Mark delivered'];
  const sample={ref:'KNT-DEMO',pickup:'Ikeja sorting hub',dropoff:'Lekki receiving desk',parcel:'Studio samples',stage:4,status:'In transit',rider:'Amara',events:['Booked','Assigned','Accepted','Collected','In transit'].map((status,i)=>({status,at:'2026-12-11T0'+(4+i)+':15:00Z'}))};
  let activeRef='',requestId='',bookSignature='',lookupVersion=0;
  function node(tag,txt,cls){const e=document.createElement(tag);e.textContent=txt;if(cls)e.className=cls;return e;}
  function action(label,fn){const b=node('button',label,'desk-action');b.type='button';b.addEventListener('click',fn);return b;}
  async function api(path,data){
    const ref=path.slice(1);
    if(/^KNT-[A-F0-9]{7}$/.test(ref)){
      const old=JSON.parse(localStorage.getItem('kinetic_v4_demo_orders')||'[]').find(o=>o.ref===ref);
      if(!old)throw Error('Earlier demo code unavailable in this browser.');
      return {...old,parcel:old.description,stage:Math.max(0,old.events.length-1)};
    }
    const response=await fetch('/api/dispatch',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data?{...data,action:'create'}:{action:'read',ref})});
    const item=await response.json();
    if(!response.ok)throw Error(item.error);
    if(data)try{
     const key='kinetic_pilot_refs',refs=JSON.parse(localStorage.getItem(key)||'[]');
     localStorage.setItem(key,JSON.stringify([item.ref,...refs.filter(r=>r!==item.ref)].slice(0,30)));
    }catch{}
    return item;
  }
  function announce(message){get('status').textContent=message;}
  function share(ref){return location.origin+'/#track/'+encodeURIComponent(ref)}
  let displayed='';
  function receipt(s){
    track.classList.remove('loading');
    const signature=JSON.stringify(s);
    if(displayed===signature && track.childElementCount)return;
    displayed=signature;
    window.showRoute(track,s);
    const copy=get('copy');
    copy.replaceChildren();
    for(const [label,text] of [['Copy code',s.ref],...((s.ref==='KNT-DEMO'||s.ref.length===36)?[['Copy tracking link',share(s.ref)]]:[])]){
      copy.append(action(label,async event=>{
        const btn=event.currentTarget;
        try{await navigator.clipboard.writeText(text);btn.textContent='✓ Copied';setTimeout(()=>btn.textContent=label,2000)}
        catch{const field=node('input','');field.readOnly=true;field.value=text;copy.append(field);field.select();}
      }));
    }
  }
  async function show(ref,quiet=false){
    const version=++lookupVersion;
    activeRef=ref;
    if(!quiet){
      lookup.elements.ref.value=ref;
      track.replaceChildren();track.classList.add('loading');
      get('copy').replaceChildren();get('trackError').textContent='';
    }
    try{
      if(!/^KNT-(DEMO|[0-9A-F]{32}|[0-9A-F]{7})$/.test(ref))throw Error('Check the code. It should begin with KNT-.');
      const record=ref==='KNT-DEMO'?sample:await api('/'+encodeURIComponent(ref));
      if(version===lookupVersion){get('trackError').textContent='';receipt(record)}
    }catch(err){
      if(version!==lookupVersion)return;
      track.classList.remove('loading');
      get('trackError').textContent=quiet?'Update unavailable. Showing the last result.':err.message;
      if(!quiet)activeRef='';
    }
  }
  function jump(ref){
    history.pushState(null,'',share(ref));
    renderPage();
  }
  get('sample').onclick=()=>jump('KNT-DEMO');
  lookup.addEventListener('submit',e=>{e.preventDefault();jump(lookup.elements.ref.value.trim().toUpperCase());});
  book.addEventListener('submit',async e=>{e.preventDefault();const data=Object.fromEntries(new FormData(book)),sig=JSON.stringify(data);if(sig!==bookSignature||!requestId){requestId=crypto.randomUUID();bookSignature=sig;}
    const btn=book.querySelector('[type=submit]');btn.disabled=true;announce('Booking demo shipment…');
    try{const s=await api('',{...data,requestId});requestId='';book.reset();announce('Shipment booked. Your reference is '+s.ref);jump(s.ref);}catch(e){announce(e.message);}finally{btn.disabled=false;}});
  function renderPage(){
    let hash=location.hash.slice(1).replace(/^[/]/,'');
    if(['account','ops','desk','rider'].includes(hash)){location.replace('/admin');return}
    const shared=hash.startsWith('track/')?hash.slice(6):'';
    if(shared)hash='track';
    if(hash==='main')return;
    const page=['services','track','book'].includes(hash)?hash:'home';
    for(const id of ['home','services','book','track'])get(id).hidden=id!==page;
    get('tools').hidden=!['book','track'].includes(page);
    document.querySelectorAll('#mast a,.tabs a').forEach(a=>{
      if(a.hash==='#'+page)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
    });
    document.title='KINETIC Logistics · '+({home:'Precision delivery.',services:'Services',track:'Track a shipment',book:'Book a delivery',})[page];
    if(page==='track'){
      const ref=shared||new URL(location.href).searchParams.get('ref');
      if(ref)show(ref.toUpperCase());else{lookup.reset();activeRef='';lookupVersion++;track.replaceChildren();get('copy').replaceChildren();get('trackError').textContent=''}
    }
    window.scrollTo(0,0);
    window.dispatchEvent(new Event('resize'));
  }
  function sync(){
    if(document.hidden)return;
    if(!get('track').hidden&&activeRef&&activeRef!=='KNT-DEMO')show(activeRef,true);
  }
  window.addEventListener('hashchange',renderPage);
  window.addEventListener('popstate',()=>{if(location.hash==='#track')renderPage()});
  document.addEventListener('visibilitychange',sync);
  setInterval(sync,30000);
  renderPage();
})();

