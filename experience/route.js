(() => {
  'use strict';
  const views = new WeakMap();
  const prior = new Map();
  let seq = 0;
  const red = '#982c39';
  const route = 'M92 251 L139 230 Q145 227 146 221 L149 187 Q150 180 157 177 L221 149 Q226 147 231 150 L273 174 Q279 177 285 174 L339 150 Q346 147 347 141 L351 123 Q352 117 360 114 L448 77 Q454 75 461 78 L514 105 Q519 108 526 106 L551 95';
  function atlas(){
    const buildings=[];
    // Perimeter blocks on a rotated street grid, with passageways and inner courts.
    for(let row=-7;row<14;row++){
      for(let col=-9;col<15;col++){
        const x=col*55+(row%2)*8,y=row*36;
        const variations=Math.abs(row*19+col*11)%6;
        const fill=['#deddd6','#dfded7','#d9d9d2','#e2e0da','#deded7','#d6d7d0'][variations];
        buildings.push('<g fill="'+fill+'" stroke="#cbccc5" stroke-width=".65"><path d="M'+(x+3)+' '+(y+3)+'h'+(44-variations)+'v10h-11v-3h-13v5h-20z"/><path d="M'+(x+4)+' '+(y+20)+'h18v8H'+(x+4)+'z M'+(x+26)+' '+(y+16)+'h17v12h-17z"/></g>');
      }
    }
    const avenues=['M-30 271Q84 205 158 213T302 188T456 161T679 115','M36 -38Q108 34 146 91T284 234T407 400','M339 -40Q307 42 322 87T382 188T493 379','M-5 128Q116 122 221 75T433 -14','M-14 368Q135 299 198 293T353 259T552 179T684 133'];
    const wide=avenues.map(d=>'<path d="'+d+'"/>').join('');
    return '<svg class="kr-atlas" viewBox="0 0 640 335" aria-hidden="true" focusable="false"><rect width="640" height="335" fill="#edece6"/><g transform="translate(60 24) rotate(-23)">'+buildings.join('')+'</g><path d="M-10 40Q91 65 152 46T300 32Q360 39 402 3L414 -15H-10z" fill="#c6cbc4" stroke="#acb3ab"/><path d="M-8 33Q94 58 151 39T302 25Q346 30 390 3" fill="none" stroke="#dfe2db" stroke-width="2"/><g fill="none" stroke-linecap="round" stroke="#c9c9c1" stroke-width="11">'+wide+'</g><g fill="none" stroke="#f9f8f3" stroke-width="8">'+wide+'</g><path d="M441 332Q490 258 544 230T654 174" fill="none" stroke="#bdbfb7" stroke-width="3"/><path d="M441 332Q490 258 544 230T654 174" fill="none" stroke="#f1f0e8" stroke-width="2" stroke-dasharray="6 5"/><g class="kr-maplabel" fill="#747970"><text x="42" y="87">NORTH BANK</text><text x="418" y="242">MARKET DISTRICT</text><text x="228" y="279" transform="rotate(-16 228 279)">RING ROAD</text><text x="296" y="73" transform="rotate(-23 296 73)">LINK ROAD</text></g><g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="'+route+'" stroke="#f7f4ee" stroke-width="12"/><path class="kr-line" d="'+route+'" stroke="'+red+'" stroke-width="5.5"/></g><g transform="translate(92 251)"><circle r="10" fill="#f7f4ee" stroke="'+red+'" stroke-width="3"/><circle r="3.5" fill="'+red+'"/></g><g transform="translate(551 95)"><path d="M0 0s-12-13-12-21a12 12 0 0 1 24 0c0 8-12 21-12 21Z" fill="#222620" stroke="#f7f4ee" stroke-width="2.5"/><circle cy="-21" r="4" fill="#f7f4ee"/></g><g class="kr-rider"><circle r="15" fill="#982c39" stroke="#f7f4ee" stroke-width="3"/><path d="m-6 5 5-12 6 12-6-3z" fill="#fff"/></g></svg>';
  }
  const mapArt=atlas();
  document.getElementById('arrival').insertAdjacentHTML('afterbegin',mapArt.replace('class="kr-atlas"','class="trip"').replace('</svg>',`<path id="trace" d="${route}" pathLength="1" stroke="#ce321d" fill="none" stroke-width="4"/><circle id="pin" r="8" fill="#ce321d" stroke="white" stroke-width="2"/></svg>`));
  function box(tag,cls,label){const n=document.createElement(tag);if(cls)n.className=cls;if(label!==undefined)n.textContent=label;return n;}
  function stateKey(ref){return 'kr-'+ref;}
  function make(container,s){
    const key=stateKey(s.ref),saved=prior.get(key)||{};
    const root=box('article','kr-route');root.setAttribute('aria-label','Shipment route');
    root.innerHTML='<div class="kr-head"><div><span class="kr-caption">SHIPMENT</span><strong class="kr-ref"></strong></div><span class="kr-status"></span></div><div class="kr-map"><div class="kr-simulation">Simulated route</div><button type="button" class="kr-expand" aria-expanded="false"><span aria-hidden="true">⛶</span> <span class="kr-expandtext">Expand</span></button>'+mapArt+'</div><div class="kr-info"><div class="kr-metric"><span>Demo ETA</span><strong class="kr-eta"></strong></div><div class="kr-metric"><span>Distance remaining</span><strong class="kr-distance"></strong></div></div><div class="kr-stops"><div><i></i><span>Pickup<strong class="kr-from"></strong></span></div><div><i></i><span>Destination<strong class="kr-to"></strong></span></div></div><div class="kr-sheet"><button class="kr-handle" type="button" aria-expanded="false"><span class="kr-grip" aria-hidden="true"></span><span>Shipment history</span><span class="kr-count"></span></button><div class="kr-history" hidden><p class="kr-parcel"></p><ol></ol></div></div>';
    container.replaceChildren(root);
    const find=cls=>root.querySelector('.kr-'+cls);
    const view={root,key,find,ref:s.ref,stage:null,expanded:!!saved.expanded,open:!!saved.open,signature:''};
    const handle=find('handle'),expand=find('expand'),history=find('history'),map=find('map');
    const id='kr-view-'+(++seq);map.id=id+'-map';history.id=id+'-history';expand.setAttribute('aria-controls',map.id);handle.setAttribute('aria-controls',history.id);
    function apply(){
      root.classList.toggle('kr-large',view.expanded);expand.setAttribute('aria-expanded',String(view.expanded));
      find('expandtext').textContent=view.expanded?'Reduce':'Expand';
      expand.setAttribute('aria-label',view.expanded?'Reduce shipment map':'Expand shipment map');
      root.querySelector('.kr-atlas').setAttribute('viewBox',view.expanded?'55 -14 536 344':'0 0 640 335');
      history.hidden=!view.open;handle.setAttribute('aria-expanded',String(view.open));
      prior.set(key,{expanded:view.expanded,open:view.open});
    }
    handle.addEventListener('click',()=>{if(!handle.dragged){view.open=!view.open;apply()}handle.dragged=false;});
    let start=null;
    handle.addEventListener('pointerdown',e=>{if(e.button!==0)return;handle.dragged=false;start=e.clientY;handle.setPointerCapture(e.pointerId);});
    handle.addEventListener('pointerup',e=>{if(start===null)return;const d=e.clientY-start;start=null;if(Math.abs(d)<18)return;handle.dragged=true;view.open=d<0;apply()});
    handle.addEventListener('pointercancel',()=>{start=null});
    handle.addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','Escape'].includes(e.key)){e.preventDefault();view.open=e.key==='ArrowUp';handle.dragged=false;apply()}});
    expand.addEventListener('click',()=>{view.expanded=!view.expanded;apply()});
    root.addEventListener('keydown',e=>{if(e.key==='Escape'&&view.expanded){view.expanded=false;apply();expand.focus()}});
    apply();return view;
  }
  function moveRider(view,stage){
    const path=view.find('line'),marker=view.find('rider'),length=path.getTotalLength();
    const p=[0,0,0,.025,.50,1][stage];
    const place=value=>{const point=path.getPointAtLength(value*length);marker.setAttribute('transform','translate('+point.x+' '+point.y+')');};
    place(p);
    const started=performance.now();const reduce=matchMedia('(prefers-reduced-motion: reduce)');
    const moving=stage===4; const token={};view.token=token;
    function tick(time){if(view.token!==token||!view.root.isConnected)return;
      if(moving&&!reduce.matches&&!document.documentElement.classList.contains('paused')&&!document.hidden){
        view.elapsed=Math.min(85000,(view.elapsed||0)+Math.min(time-(view.last||started),85));
        place(p+.29*view.elapsed/85000);
      }
      view.last=time;if(moving&&view.elapsed<85000)requestAnimationFrame(tick);
    }
    view.elapsed=0;view.last=started;if(moving)requestAnimationFrame(tick);
  }
  window.showRoute=function(container,s){
    if(!container||!s)return;let v=views.get(container);
    if(!v||v.ref!==s.ref||!container.contains(v.root)){v=make(container,s);views.set(container,v);}
    const stage=Math.max(0,Math.min(5,Math.trunc(Number(s.stage)||0))),f=v.find;
    const signature=JSON.stringify([stage,s.status,s.rider,s.pickup,s.dropoff,s.parcel,s.events]);
    if(v.signature===signature)return;v.signature=signature;
    f('ref').textContent=s.ref;f('status').textContent=s.status;f('from').textContent=s.pickup;f('to').textContent=s.dropoff;
    f('eta').textContent=['Awaiting dispatch','Awaiting rider','Awaiting pickup','Ready to leave','12 min','Arrived'][stage];
    f('distance').textContent=['—','—','—','8.4 km','3.8 km','0 km'][stage];f('parcel').textContent=[s.parcel,s.rider?'Rider: '+s.rider:''].filter(Boolean).join(' · ');
    const events=Array.isArray(s.events)?s.events:[];
    f('count').textContent=events.length===1?'1 event':events.length+' events';
    const list=f('history').querySelector('ol');list.replaceChildren();
    for(const event of events){const li=box('li'),stamp=box('time'),date=new Date(event.at);if(Number.isFinite(date.getTime())){stamp.dateTime=date.toISOString();stamp.textContent=date.toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});}li.append(box('strong','',event.status),stamp);list.append(li);}
    if(v.stage!==stage){v.stage=stage;moveRider(v,stage);}
  };
})();
