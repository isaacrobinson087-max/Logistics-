(() => {
  const el=id=>document.getElementById(id);
  const story=document.querySelector('.story'),stage=story.querySelector('.stage'),canvas=el('yard');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let frame=0,previous=-1;
  const paused=()=>document.documentElement.classList.contains('paused');
  const ramp=(p,a,b)=>{let t=Math.max(0,Math.min(1,(p-a)/(b-a)));return t*t*(3-2*t)};
  function update(){
    frame=0;
    const bounds=story.getBoundingClientRect();
    const raw=paused()?0:Math.max(0,Math.min(1,-bounds.top/Math.max(1,bounds.height-stage.offsetHeight)));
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
    if(el('home').hidden){window.drawKineticYard(null);return} if(previous===p)return;
    previous=p;
    const lift=ramp(p,0,.25),fade=ramp(p,.155,.32),sea=ramp(p,.66,.8);
    stage.style.setProperty('--progress',raw);
    stage.style.setProperty('--slide',lift);
    stage.classList.toggle('dark',p>.25);
    el('opening').style.opacity=1-fade;
    el('opening').inert=fade>.6;
    el('sea').style.opacity=sea;
    el('sea').style.transform='scale('+(1.02+.86*(1-ramp(p,.66,1)))+')';
    const label=el('journeyText');
    label.textContent=p<.52?'On the road.':p<.72?'To the port.':'Across the sea.';
    const a=p<.52?ramp(p,.29,.36)*(1-ramp(p,.45,.52)):p<.72?ramp(p,.52,.59)*(1-ramp(p,.65,.72)):ramp(p,.75,.86);
    label.style.opacity=a*(1-end);
    label.style.transform='translateY('+(1-a)*45+'px)';
    el('sceneName').textContent=p<.25?'Scroll to explore':p<.72?'Road freight':end>.5?'Last mile':'Ocean freight';
    if(p>.15&&p<.81){
      const d=Math.min(1.4,devicePixelRatio||1),w=Math.round(stage.clientWidth*d),h=Math.round(stage.clientHeight*d);
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
      window.drawKineticYard(canvas,(p-.19)*1.65);
    }else window.drawKineticYard(null);
  }
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(update)};
  function motion(stop){
    document.documentElement.classList.toggle('paused',stop);
    el('pause').textContent=stop?'▷':'❚❚';
    el('pause').setAttribute('aria-label',stop?'Play motion':'Pause motion');
    el('toggle').textContent=stop?'Play motion':'Pause motion';
    previous=-1;schedule();
  }
  motion(reduced.matches);
  reduced.addEventListener('change',()=>motion(reduced.matches));
  el('pause').onclick=el('toggle').onclick=()=>motion(!paused());
  let x=.5,y=.38,tx=x,ty=y,moving=false;
  function follow(){
    x+=(tx-x)*.075;y+=(ty-y)*.075;
    document.body.style.setProperty('--px',x*100+'%');
    document.body.style.setProperty('--py',y*100+'%');
    stage.style.setProperty('--tilt',(x-.5)*8+'deg');
    stage.style.setProperty('--drift',(x-.5)*5+'vw');
    stage.style.setProperty('--rise',(y-.5)*4+'vh');
    moving=Math.abs(tx-x)+Math.abs(ty-y)>.001;
    if(moving)requestAnimationFrame(follow)
  }
  addEventListener('pointermove',e=>{if(paused())return;tx=e.clientX/innerWidth;ty=e.clientY/innerHeight;if(!moving)follow()},{passive:true});
  const playback=()=>document.querySelectorAll('video:not(#reel)').forEach(v=>{
    if(paused()||!v.offsetWidth||document.hidden||v.getBoundingClientRect().bottom<0||v.getBoundingClientRect().top>innerHeight)v.pause();
    else if(v.paused)v.play().catch(()=>{});
  });
  const observer=new IntersectionObserver(playback);
  document.querySelectorAll('video:not(#reel)').forEach(v=>observer.observe(v));
  document.addEventListener('visibilitychange',playback);
  new MutationObserver(playback).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
  function menu(open){el('mast').classList.toggle('open',open);el('menu').setAttribute('aria-expanded',String(open));schedule()}
  el('menu').onclick=()=>menu(!el('mast').classList.contains('open'));
  el('links').onclick=()=>menu(false);
  addEventListener('keydown',e=>{if(e.key==='Escape')menu(false)});
  addEventListener('scroll',schedule,{passive:true});
  addEventListener('resize',()=>{previous=-1;schedule()});
  addEventListener('hashchange',()=>menu(false));
  const reveal=new IntersectionObserver(items=>items.forEach(item=>{
    if(item.isIntersecting&&!paused())item.target.animate([{opacity:.25,transform:'translateY(30px)'},{opacity:1,transform:'none'}],{duration:650,easing:'ease-out'});
  }),{threshold:.2});
  document.querySelectorAll('.about>div,.fleet a,.handoff>div,.closeout h2').forEach(x=>reveal.observe(x));
  schedule();
})();

(()=>{
 const q=s=>document.querySelector(s),film=q('#reel'),stage=q('.crossing'),buttons=[...document.querySelectorAll('.cuts button')];
 const captions=[
 ['Out of the depot.','A truck takes the first load from the warehouse to the terminal.'],
 ['Above the clouds.','Time-sensitive cargo takes the air route between cities.'],
 ['Across the water.','Containers carry larger loads from port to port.'],
 ['Down your street.','The rider takes the final stretch. Follow the journey with your code.']
 ];
 const still=()=>document.documentElement.classList.contains('paused');
 let target=0,current=-1,busy=false,manual=0;
 const seek=()=>{if(film.readyState>=1&&!film.seeking&&Math.abs(film.currentTime-target)>.028)film.currentTime=target};
 film.onloadedmetadata=film.onseeked=seek;
 const clamp=x=>Math.max(0,Math.min(x,1));
 function draw(){
   busy=false;
   if(!q('#services').hidden){
     const b=q('.carriage').getBoundingClientRect();
     q('.carriage').style.setProperty('--run',still()?.5:clamp((innerHeight-b.top)/(innerHeight+b.height)));
   }
   if(q('#home').hidden)return;
   const b=stage.getBoundingClientRect(),p=still()?manual:clamp(-b.top/Math.max(1,b.height-q('.cinema').offsetHeight));
   const idx=p<.194?0:p<.409?1:p<.692?2:3;
   if(b.top<innerHeight*1.3&&b.bottom>0){target=p*4.95;seek()}
   if(idx!==current){
     current=idx;
     q('#cutTitle').textContent=captions[idx][0];q('#cutText').textContent=captions[idx][1];
     buttons.forEach((btn,i)=>btn.setAttribute('aria-pressed',String(i===idx)));
     if(!still())q('.cinema-copy').animate([{opacity:.2,transform:'translateY(14px)'},{opacity:1,transform:'none'}],{duration:400})
   }
   const intro=q('.story').getBoundingClientRect(),t=still()?0:-intro.top/(intro.height-q('.stage').offsetHeight);
   const reveal=clamp((t-.074)/.052),out=clamp((t-.151)/.062);
   q('#promise').style.clipPath='inset('+out*100+'% 0 '+(1-reveal)*100+'% 0)';
   q('#promise').style.opacity=reveal*(1-out);
 }
 function schedule(){if(!busy){busy=true;requestAnimationFrame(draw)}}
 buttons.forEach((btn,i)=>btn.onclick=()=>{
   manual=[.08,.29,.55,.88][i];
   if(!still())window.scrollTo({top:scrollY+stage.getBoundingClientRect().top+manual*(stage.offsetHeight-q('.cinema').offsetHeight),behavior:'smooth'});
   schedule()
 });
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
 const ring=document.createElement('div');
 ring.className='trace';ring.hidden=true;document.body.append(ring);
 const off=()=>document.documentElement.classList.contains('paused')||matchMedia('(prefers-reduced-motion: reduce)').matches;
 let x,y,a,b,frame;
 function follow(){
   frame=0;if(off()||ring.hidden)return;
   x+=(a-x)*.19;y+=(b-y)*.19;
   ring.style.transform='translate('+x+'px,'+y+'px)';
   if(Math.abs(a-x)+Math.abs(b-y)>.3)frame=requestAnimationFrame(follow);
 }
 addEventListener('pointermove',e=>{
   if(e.pointerType!=='mouse'||off()){ring.hidden=true;return}
   a=e.clientX;b=e.clientY;
   if(ring.hidden){x=a;y=b;ring.hidden=false}
   ring.classList.toggle('hot',!!e.target.closest('a,button,summary,input,select'));
   if(!frame)follow()
 },{passive:true});
 document.addEventListener('pointerleave',()=>ring.hidden=true);
 addEventListener('blur',()=>ring.hidden=true);
 addEventListener('pointerdown',e=>{
   if(off()||!e.target.closest('a,button,summary'))return;
   const t=document.createElement('div');t.className='tap';
   t.style.left=e.clientX+'px';t.style.top=e.clientY+'px';document.body.append(t);
   t.animate([{transform:'scale(.35)'},{transform:'scale(3)',opacity:0}],{duration:470,easing:'ease-out'}).onfinish=()=>t.remove();
 },{passive:true})
})();
