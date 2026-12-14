(() => {
  const el=id=>document.getElementById(id);
  const story=document.querySelector('.story'),stage=story.querySelector('.stage');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let frame=0,previous=-1;
  const paused=()=>document.documentElement.classList.contains('paused');
  const ramp=(p,a,b)=>{let t=Math.max(0,Math.min(1,(p-a)/(b-a)));return t*t*(3-2*t)};
  function update(){
    frame=0;
    const bounds=story.getBoundingClientRect();
    const raw=paused()?0:Math.max(0,Math.min(1,-bounds.top/Math.max(1,bounds.height-stage.offsetHeight-(paused()?0:stage.offsetHeight*.85))));
    const p=raw*1.25;
    const end=ramp(p,1,1.1),draw=ramp(p,1.07,1.24);
    const arrival=el('arrival');
    arrival.style.opacity=end;
    arrival.inert=end<.8;
    arrival.style.setProperty('--draw',draw);
    stage.classList.toggle('arrived',end>.6);
    const trace=el('trace');
    if(trace&&end>0&&previous!==p){
      const pos=trace.getPointAtLength(trace.getTotalLength()*draw);
      el('pin').setAttribute('transform','translate('+pos.x+' '+pos.y+')');
    }
    el('mast').classList.toggle('clear',!el('home').hidden&&bounds.bottom>110&&!el('mast').classList.contains('open')&&p>.32&&end<.5);
    if(el('home').hidden){return} if(previous===p)return;
    previous=p;
    const lift=ramp(p,0,.25),fade=ramp(p,.155,.32),sea=ramp(p,.09,.16);
    stage.style.setProperty('--progress',raw);
    stage.style.setProperty('--slide',lift);
    stage.classList.toggle('dark',p>.25);
    el('opening').style.opacity=1-fade;
    el('opening').inert=fade>.6;
    el('sea').style.opacity=sea;
    el('sea').style.transform='scale('+(1+.06*(1-ramp(p,.25,1)))+')';
    const label=el('journeyText');
    label.textContent='From port to doorstep.';
    label.style.opacity=ramp(p,.32,.49)*(1-end);
    el('sceneName').textContent=p<.25?'Scroll to explore':end>.5?'Last mile':'Ocean freight';
  }
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(update)};
  function motion(stop){
    document.documentElement.classList.toggle('paused',stop);
    previous=-1;schedule();
  }
  motion(reduced.matches);
  reduced.addEventListener('change',()=>motion(reduced.matches));
  let x=.5,y=.38,tx=x,ty=y,moving=false;
  function follow(){
    x+=(tx-x)*.22;y+=(ty-y)*.22;
    document.body.style.setProperty('--px',x*100+'%');
    document.body.style.setProperty('--py',y*100+'%');
    stage.style.setProperty('--tilt',(x-.5)*8+'deg');
    stage.style.setProperty('--drift',(x-.5)*5+'vw');
    stage.style.setProperty('--rise',(y-.5)*4+'vh');
    moving=Math.abs(tx-x)+Math.abs(ty-y)>.001;
    if(moving)requestAnimationFrame(follow)
  }
  addEventListener('pointermove',e=>{if(paused())return;tx=e.clientX/innerWidth;ty=e.clientY/innerHeight;if(!moving)follow()},{passive:true});
  const playback=()=>document.querySelectorAll('video').forEach(v=>{
    if(paused()||!v.offsetWidth||document.hidden||v.getBoundingClientRect().bottom<0||v.getBoundingClientRect().top>innerHeight)v.pause();
    else if(v.paused)v.play().catch(()=>{});
  });
  const observer=new IntersectionObserver(playback);
  document.querySelectorAll('video').forEach(v=>observer.observe(v));
  document.addEventListener('visibilitychange',playback);
  new MutationObserver(playback).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
  function menu(open){el('mast').classList.toggle('open',open);el('menu').setAttribute('aria-expanded',String(open));schedule()}
  el('menu').onclick=()=>menu(!el('mast').classList.contains('open'));
  el('links').onclick=()=>menu(false);
  addEventListener('keydown',e=>{if(e.key==='Escape')menu(false)});
  addEventListener('scroll',schedule,{passive:true});
  addEventListener('resize',()=>{previous=-1;schedule()});
  addEventListener('hashchange',()=>menu(false));
  schedule();
})();
(()=>{
 const q=s=>document.querySelector(s);
 const still=()=>document.documentElement.classList.contains('paused');
 let busy=false;
 const clamp=x=>Math.max(0,Math.min(x,1));
 function draw(){
   busy=false;
   if(q('#home').hidden)return;
   const intro=q('.story').getBoundingClientRect(),t=still()?0:-intro.top/(intro.height-q('.stage').offsetHeight*1.85);
   const reveal=clamp((t-.074)/.052),out=clamp((t-.151)/.062);
   q('#promise').style.clipPath='inset('+out*100+'% 0 '+(1-reveal)*100+'% 0)';
   q('#promise').style.opacity=reveal*(1-out);
 }
 function schedule(){if(!busy){busy=true;requestAnimationFrame(draw)}}
 const shots=[['warehouse','Parcels at the warehouse'],['network','Dispatch routes between trucks'],['ship','Container ship at sea'],['tracking','Delivery tracking illustration']];
 const choices=[...document.querySelectorAll('.choices button')];
 function select(i){
   if(choices[i].getAttribute('aria-expanded')==='true')return;
   choices.forEach((btn,j)=>{btn.setAttribute('aria-expanded',String(i===j));btn.nextElementSibling.hidden=i!==j});
   const img=q('.manifest img');img.src='/media/kinetic-'+shots[i][0]+'.webp';img.alt=shots[i][1];
   if(!still())img.animate([{opacity:.35,transform:'scale(1.06)'},{opacity:1,transform:'none'}],{duration:520});
 }
 choices.forEach((btn,i)=>{btn.onclick=()=>select(i);btn.onfocus=()=>select(i)});
 ['scroll','resize','hashchange','pageshow'].forEach(ev=>addEventListener(ev,schedule,{passive:true}));
 new MutationObserver(schedule).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
 schedule()
})();


;(()=>{
 const $=id=>document.getElementById(id),form=$('bookForm'),panel=$('parcelPanel');
 const reduced=()=>document.documentElement.classList.contains('paused');
 let edited=false;
 function compose(){
   const notes=$('notes').value.trim();
   $('notes').setCustomValidity($('kind').value==='Other'&&!notes?'Describe the item.':'');
   const value=[$('kind').value+' × '+$('qty').value,$('kg').value&&$('kg').value+' kg',$('care').value,notes].filter(Boolean).join(' · ');
   $('parcelValue').value=value;
   $('parcelPreview').textContent=$('kind').value+' × '+$('qty').value+'  ›';
 }
 panel.addEventListener('toggle',()=>{if(panel.open){edited=true;compose()}});
 panel.addEventListener('input',compose);
 form.addEventListener('invalid',e=>{if(panel.contains(e.target))panel.open=true},true);
 $('done').onclick=()=>{compose();if([...panel.querySelectorAll('input')].every(i=>i.reportValidity()))panel.open=false};
 form.addEventListener('submit',e=>{
   if(!edited){e.preventDefault();e.stopImmediatePropagation();panel.open=true;$('kind').focus();return}
   compose()
 },true);
 form.addEventListener('reset',()=>{edited=false;panel.open=false;$('notes').setCustomValidity('');$('parcelPreview').textContent='Choose details ＋'});
 let last;
 const clear=()=>{last?.classList.remove('near');last=null;document.body.classList.remove('lit')};
 addEventListener('pointermove',e=>{
   if(e.pointerType!=='mouse'||reduced()){clear();return}
   const b=document.body;
   b.classList.add('lit');b.style.setProperty('--lx',e.clientX+'px');b.style.setProperty('--ly',e.clientY+'px');
   const el=e.target.closest('a,button,summary,label,h1>span,h2,p,.service-intro h1,#tools h1,.manifest figure,.pilot,#lift img,.tool-art');
   if(last!==el){last?.classList.remove('near');last=el}
   if(!el)return;
   const r=el.getBoundingClientRect();
   el.style.setProperty('--pull',Math.max(-7,Math.min(7,(e.clientX-r.left-r.width/2)*.045))+'px');
   el.classList.add('near')
 },{passive:true});
 document.addEventListener('pointerleave',clear);addEventListener('blur',clear);
 const rows=[...document.querySelectorAll('.about>div,.manifest>div,.manifest figure,.answers details,.closeout h2,.steps>div')];
 let queued=false;
 function draw(){
   queued=false;
   for(const el of rows){
     if(!el.offsetWidth)continue;
     const t=Math.min(1,Math.max(0,(innerHeight-el.getBoundingClientRect().top)/(innerHeight*.36)));
     el.style.setProperty('--enter',reduced()?0:Math.pow(1-t,2))
   }
 }
 function schedule(){if(!queued){queued=true;requestAnimationFrame(draw)}}
 for(const event of ['resize','scroll','hashchange','pageshow'])addEventListener(event,schedule,{passive:true});
 draw()
})();
