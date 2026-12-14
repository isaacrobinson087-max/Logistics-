// Camera follows the truck. Axles turn in their projected ellipses.
(()=>{
 const port=new Image();port.src='/media/port.webp';
 const wheels=[[259,329,8,19],[280,330,10,20],[303,330,11,21],[447,334,13,23],[481,335,14,24],[614,337,21,31]];
 let active=null,raf=0,phase=0,then=0;
 const stopped=()=>document.documentElement.classList.contains('paused');
 function paint(now){
   raf=0;
   if(document.hidden||!active||stopped())return;
   if(now-then<32){raf=requestAnimationFrame(paint);return}
   phase+=Math.min(60,now-then)*.002;then=now;
   const [c,p]=active;
   if(!port.naturalWidth){raf=requestAnimationFrame(paint);return}
   const w=c.width,h=c.height,g=c.getContext('2d');
   const size=Math.max(w/836,Math.min(h/470,w/580))*(1+.19*Math.sin(p*Math.PI));
   const x=(w-836*size)*(.12+.87*(1-Math.pow(p,2))),y=h*.49-235*size;
   g.setTransform(1,0,0,1,0,0);
   g.fillStyle='#150b11';g.fillRect(0,0,w,h);
   g.save();g.translate(x,y);g.scale(size,size);
   g.drawImage(port,0,0,836,471);
   for(const [cx,cy,a,b] of wheels){
     g.save();g.translate(cx,cy);g.scale(a,b);g.beginPath();g.arc(0,0,1,0,7);g.clip();
     g.rotate(phase*2+p*22);g.drawImage(port,(cx-a*1.1)*2,(cy-b*1.1)*2,a*4.4,b*4.4,-1.1,-1.1,2.2,2.2);g.restore();
   }
   g.globalCompositeOperation='screen';
   for(const [cx,cy] of [[690,311],[784,313]]){
     const light=g.createRadialGradient(cx,cy,0,cx,cy,52);light.addColorStop(0,'rgba(255,189,96,'+(.42+.12*Math.sin(phase*2))+')');light.addColorStop(1,'#ef802000');g.fillStyle=light;g.fillRect(cx-52,cy-52,104,104);
   }
   for(let i=0;i<14;i++){
     const z=(i*149+phase*175+p*1800)%1040,top=376+i*7;
     g.fillStyle=i%3?'#ffb56224':'#ffede54a';g.fillRect(836-z,top,80+i*9,1.3);
   }
   g.restore();
   let edge=g.createLinearGradient(0,y,0,y+471*size);
   for(const [at,col] of [[0,'#170b12'],[.23,'#170b1200'],[.74,'#170b1200'],[1,'#170b12']])edge.addColorStop(at,col);
   g.fillStyle=edge;g.fillRect(0,0,w,h);
   raf=requestAnimationFrame(paint)
 }
 window.drawKineticYard=(c,p)=>{active=c?[c,Math.min(1,Math.max(0,p))]:null;if(active&&!raf)raf=requestAnimationFrame(paint)};
 document.addEventListener('visibilitychange',()=>{if(active&&!raf)raf=requestAnimationFrame(paint)});
})();
