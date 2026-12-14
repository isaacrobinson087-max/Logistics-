(() => {
  const get=id=>document.getElementById(id);
  const desk=get('dashboard'), track=get('tracking'), book=get('bookForm'), lookup=get('trackForm');
  const labels=['Assign rider','Accept shipment','Confirm collection','Start delivery','Mark delivered'];
  const sample={ref:'KNT-DEMO',pickup:'Ikeja sorting hub',dropoff:'Lekki receiving desk',parcel:'Studio samples',stage:4,status:'In transit',rider:'Amara',events:['Booked','Assigned','Accepted','Collected','In transit'].map((status,i)=>({status,at:'2026-12-11T0'+(4+i)+':15:00Z'}))};
  let role='Dispatch',rows=[],activeRef='',requestId='',bookSignature='',lookupVersion=0;
  function node(tag,txt,cls){const e=document.createElement(tag);e.textContent=txt;if(cls)e.className=cls;return e;}
  function action(label,fn){const b=node('button',label,'desk-action');b.type='button';b.addEventListener('click',fn);return b;}
  async function api(path,data){
    const key='kinetic_v4_demo_orders',states=['Request received','Assigned','Accepted','Collected','In transit','Delivered'];
    const orders=JSON.parse(localStorage.getItem(key)??'[]');
    if(!Array.isArray(orders))throw Error('Could not read saved orders.');
    const adapt=o=>({...o,parcel:o.description,stage:Math.max(0,states.indexOf(o.status))});
    if(!path&&!data)return orders.map(adapt);
    let o=orders.find(v=>'/'+v.ref===path);
    if(path&&!o)throw Error('No booking found in this browser. Check your code.');
    if(!data)return adapt(o);
    const at=new Date().toISOString();
    if(!path){
      let ref;
      do{ref='KNT-'+crypto.randomUUID().slice(0,7).toUpperCase()}while(orders.some(v=>v.ref===ref));
      o={ref,pickup:data.pickup,dropoff:data.dropoff,description:data.parcel,created:at,status:states[0],rider:null,events:[]};
      orders.unshift(o);
    }else{
      if(states.indexOf(o.status)!==data.stage||data.stage>=5)throw Error('Refresh the desk to see the latest status.');
      if(!data.stage)o.rider=data.rider||'Amara';
      o.status=states[data.stage+1];
    }
    o.events??=[];o.events.push({status:o.status,at});
    localStorage.setItem(key,JSON.stringify(orders));return adapt(o);
  }
  function announce(message){get(get('desk').hidden?'status':'result').textContent=message;}
  function share(ref){const u=new URL(location.href);u.searchParams.set('ref',ref);u.hash='track';return u.toString();}
  let displayed='';
  function receipt(s){
    track.classList.remove('loading');
    const signature=JSON.stringify(s);
    if(displayed===signature && track.childElementCount)return;
    displayed=signature;
    window.showRoute(track,s);
    const copy=get('copy');
    copy.replaceChildren();
    for(const [label,text] of [['Copy code',s.ref],...(s.ref==='KNT-DEMO'?[['Copy sample link',share(s.ref)]]:[])]){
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
      if(!/^KNT-(DEMO|[0-9A-F]{7})$/.test(ref))throw Error('Check the code. It should begin with KNT-.');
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
    const btn=book.querySelector('[type=submit],button');btn.disabled=true;announce('Booking demo shipment…');
    try{const s=await api('',{...data,requestId});requestId='';book.reset();announce('Shipment booked. Your reference is '+s.ref);jump(s.ref);await refresh();}catch(e){announce(e.message);}finally{btn.disabled=false;}});
  async function advance(s,rider,b){const target=b.currentTarget;target.disabled=true;try{await api('/'+s.ref,{stage:s.stage,rider});announce('Shipment updated.');if(activeRef===s.ref)await show(s.ref,true);}catch(err){announce(err.message)}finally{await refresh();target.disabled=false;}}
  function renderDesk(){desk.replaceChildren();const nav=node('div','','desk-tabs');
    for(const name of ['Dispatch','Rider','Delivered']){const btn=action(name,()=>{role=name;renderDesk()});btn.setAttribute('aria-pressed',String(role===name));nav.append(btn);}nav.append(action('Refresh',refresh));desk.append(nav);
    const view=rows.filter(s=>role==='Delivered'?s.stage===5:role==='Rider'?s.stage>0&&s.stage<5:s.stage<5);
    if(!view.length)desk.append(node('p',role==='Dispatch'?'Your dispatch queue is clear. Use Book to create a demo shipment.':role==='Rider'?'Assigned jobs will appear here after dispatch selects a rider.':'Completed shipments will appear here.','desk-empty'));
    for(const s of view){const card=node('article','','shipment');card.append(node('strong',s.ref),node('h3',s.pickup+' → '+s.dropoff),node('p',s.status+' · '+s.parcel+(s.rider?' · '+s.rider:'')));if(role==='Dispatch'&&s.stage===0){const sel=node('select','');sel.setAttribute('aria-label','Demo rider');for(const r of ['Amara','Tunde'])sel.append(new Option(r,r));card.append(sel,action(labels[0],e=>advance(s,sel.value,e)));}if(role==='Rider')card.append(action(labels[s.stage],e=>advance(s,'',e)));card.append(action('Track',()=>jump(s.ref)));desk.append(card);}}
  let checking=false;async function refresh(){if(checking)return;checking=true;try{rows=await api('');renderDesk();}catch(err){desk.replaceChildren(node('p',err.message),action('Retry',refresh))}finally{checking=false;}}
  function renderPage(){
    const hash=location.hash.slice(1).replace(/^[/]/,'');
    if(hash==='account'){location.replace('/api/customer');return}if(['about','contact','ops','rider'].includes(hash)){location.replace('/portal.html'+location.search+'#/'+hash);return}
    if(hash==='main')return;
    const page=['services','track','book','desk'].includes(hash)?hash:'home';
    for(const id of ['home','services','book','track','desk'])get(id).hidden=id!==page;
    get('tools').hidden=!['book','track'].includes(page);
    document.querySelectorAll('#mast a,.tabs a').forEach(a=>{
      if(a.hash==='#'+page)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
    });
    document.title='KINETIC Logistics · '+({home:'Precision delivery.',services:'Services',track:'Track a shipment',book:'Book a delivery',desk:'Staff demo'})[page];
    if(page==='track'){
      const ref=new URL(location.href).searchParams.get('ref');
      if(ref)show(ref.toUpperCase());
    }
    if(page==='desk')refresh();
    window.scrollTo(0,0);
    window.dispatchEvent(new Event('resize'));
  }
  function sync(){
    if(document.hidden)return;
    if(!get('desk').hidden&&!desk.contains(document.activeElement))refresh();
    if(!get('track').hidden&&activeRef&&activeRef!=='KNT-DEMO')show(activeRef,true);
  }
  window.addEventListener('hashchange',renderPage);
  window.addEventListener('popstate',()=>{if(location.hash==='#track')renderPage()});
  document.addEventListener('visibilitychange',sync);
  setInterval(sync,30000);
  renderPage();
})();
