/* KINETIC About chapters: calm editorial entrance, reversible on scroll. */
(()=>{
  'use strict';
  const parts=[...document.querySelectorAll('#page-about [data-about-reveal]')];
  if(!parts.length)return;
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)){
    parts.forEach(el=>el.classList.add('about-visible'));return;
  }
  const about=document.getElementById('page-about');
  document.documentElement.classList.add('about-story-motion');
  let observer;
  const clarity=about.querySelector('.about-chapter-clarity');
  let clarityObserver;
  function updateClarity(){
    if(!clarity||about.hidden)return;
    const rect=clarity.getBoundingClientRect();
    // Brief staggered drops as this chapter enters, reversed when it leaves.
    clarity.classList.toggle('about-lines-visible',rect.top<innerHeight*.82&&rect.bottom>innerHeight*.12);
  }
  function initialize(){
    observer?.disconnect();
    observer=new IntersectionObserver(entries=>{
      for(const entry of entries){
        if(about.hidden)return;
        entry.target.classList.toggle('about-visible',entry.isIntersecting);
      }
    },{rootMargin:'0px 0px -25px 0px',threshold:.09});
    parts.forEach(el=>observer.observe(el));
    clarityObserver?.disconnect();
    if(clarity){
      clarityObserver=new IntersectionObserver(()=>updateClarity(),{threshold:[0,.08,.25,.5],rootMargin:'0px 0px -8% 0px'});
      clarityObserver.observe(clarity);
    }
  }
  function refresh(){
    if(about.hidden)return;
    // On a page switch, recompute all reveals and show the opening copy cleanly.
    requestAnimationFrame(()=>{
      for(const el of parts){
        const rect=el.getBoundingClientRect();
        el.classList.toggle('about-visible',rect.top<innerHeight-30 && rect.bottom>25);
      }
      updateClarity();
    });
  }
  initialize();
  window.addEventListener('hashchange',refresh);
  window.addEventListener('resize',refresh,{passive:true});
  window.addEventListener('pageshow',refresh);
  window.addEventListener('scroll',updateClarity,{passive:true});
})();