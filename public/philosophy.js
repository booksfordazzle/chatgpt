'use strict';
(() => {
 const story=document.querySelector('.philosophy-page');if(!story)return;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),scenes=[...story.querySelectorAll('.story-scene')],links=[...story.querySelectorAll('.scene-navigation a')],effects=[...story.querySelectorAll('[data-product-effect]')];
 const clamp=n=>Math.max(0,Math.min(1,n)),poseProperties=['--effect-x','--effect-y','--effect-scale','--effect-opacity','--effect-blur'];let pending=false,active=-1;
 function render(){
  pending=false;if(document.hidden)return;
  const header=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header'))||88;let next=0;
  scenes.forEach((scene,i)=>{if(scene.getBoundingClientRect().top<=header+innerHeight*.45)next=i;});
  if(next!==active){links.forEach((link,i)=>{if(i===next)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current');});active=next;}
  if(reduced.matches)return;
  for(const scene of effects){
   const rect=scene.getBoundingClientRect();if(rect.bottom<0||rect.top>innerHeight)continue;
   const progress=clamp((innerHeight-rect.top)/(innerHeight+rect.height)),withdrawal=clamp((progress-.58)/.32);
   scene.querySelectorAll('.effect-sprite').forEach((sprite,index)=>{
    // Reuse the earlier staggered assembly and outward withdrawal, with no pinned runway.
    const appearance=clamp((progress-.06-index*.018)/.16),pose=getComputedStyle(sprite),x=parseFloat(pose.getPropertyValue('--sprite-x')),y=parseFloat(pose.getPropertyValue('--sprite-y'));
    sprite.style.setProperty('--effect-x',((x-50)*(withdrawal*5-(1-appearance)*1.8)).toFixed(2)+'px');
    sprite.style.setProperty('--effect-y',((y-50)*(withdrawal*4-(1-appearance)*1.4)).toFixed(2)+'px');
    sprite.style.setProperty('--effect-scale',(.6+appearance*.4).toFixed(3));
    sprite.style.setProperty('--effect-opacity',(appearance*(1-withdrawal)*(scene.classList.contains('tin-screen')?.92:.76)).toFixed(3));
    sprite.style.setProperty('--effect-blur',(withdrawal*8).toFixed(2)+'px');
   });
  }
 }
 function schedule(){if(!pending&&!document.hidden){pending=true;requestAnimationFrame(render);}}
 function configure(){effects.forEach(scene=>scene.querySelectorAll('.effect-sprite').forEach(sprite=>poseProperties.forEach(property=>sprite.style.removeProperty(property))));schedule();}
 addEventListener('scroll',schedule,{passive:true});addEventListener('resize',schedule,{passive:true});document.addEventListener('visibilitychange',schedule);reduced.addEventListener('change',configure);document.fonts.ready.then(schedule);configure();
})();
