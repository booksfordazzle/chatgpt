'use strict';
(() => {
 const story=document.querySelector('.philosophy-page');if(!story)return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),scenes=[...story.querySelectorAll('.story-scene')],links=[...story.querySelectorAll('.scene-navigation a')],effects=[...story.querySelectorAll('[data-product-effect]')];
 const clamp=n=>Math.max(0,Math.min(1,n));let pending=false,active=-1;
 function render(){
  pending=false;if(document.hidden)return;
  const header=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header'))||88;let next=0;
  scenes.forEach((scene,i)=>{if(scene.getBoundingClientRect().top<=header+innerHeight*.45)next=i;});
  if(next!==active){links.forEach((link,i)=>{if(i===next)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current');});active=next;}
  if(reduced.matches)return;
  for(const scene of effects){const rect=scene.getBoundingClientRect();if(rect.bottom<0||rect.top>innerHeight)continue;const progress=clamp((innerHeight-rect.top)/(innerHeight+rect.height));scene.style.setProperty('--effect-presence',Math.sin(progress*Math.PI).toFixed(3));scene.style.setProperty('--effect-shift',((progress-.5)*80).toFixed(2)+'px');}
 }
 function schedule(){if(!pending&&!document.hidden){pending=true;requestAnimationFrame(render);}}
 function configure(){effects.forEach(scene=>{scene.style.removeProperty('--effect-presence');scene.style.removeProperty('--effect-shift');});schedule();}
 addEventListener('scroll',schedule,{passive:true});addEventListener('resize',schedule,{passive:true});document.addEventListener('visibilitychange',schedule);reduced.addEventListener('change',configure);document.fonts.ready.then(schedule);configure();
})();
