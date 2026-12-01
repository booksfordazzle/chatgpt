'use strict';
(() => {
 if(window.PrimalAnalyticsConfig?.creatorEnabled!==true){window.addEventListener('primal:analytics-consent',event=>{if(!event.detail.granted)void fetch('/api/creator-attribution',{method:'DELETE',headers:{'Content-Type':'application/json'},credentials:'same-origin',keepalive:true}).catch(()=>{});});return;}
 let context=null,pending=Promise.resolve(),started=false,generation=0;
 const seen=new Set(),allowed=()=>Boolean(window.PrimalAnalytics?.allowed());
 const headers=()=>allowed()?{'x-primal-analytics-consent':'granted'}:{};
 async function clear(){context=null;try{await fetch('/api/creator-attribution',{method:'DELETE',headers:{'Content-Type':'application/json'},credentials:'same-origin',keepalive:true});}catch{}}
 function start(){
  if(!allowed()||started||document.visibilityState==='hidden')return pending;
  started=true;const epoch=generation,q=new URLSearchParams(location.search),code=q.get('ref'),link=q.get('pc_link');
  const data={action:'capture',...(/^pc\d{3,10}$/.test(code||'')&&/^[a-f0-9-]{36}$/i.test(link||'')?{code,link}:{})};
  const previous=pending;
  pending=previous.catch(()=>{}).then(()=>{if(!allowed()||epoch!==generation)return null;return fetch('/api/creator-attribution',{method:'POST',headers:{'Content-Type':'application/json',...headers()},body:JSON.stringify(data),credentials:'same-origin',signal:AbortSignal.timeout(2000)}).then(r=>r.ok?r.json():null);}).then(result=>{
   if(!allowed()||epoch!==generation)return;
   if(result?.ok&&result.context){context=result.context;if(result.landingNew)window.PrimalAnalytics?.track('creator_landing',context);}
  }).catch(()=>{started=false;}).finally(()=>{if(!allowed()||epoch!==generation)return clear();});
  return pending;
 }
 async function trackOnce(name,attempt){
  if(!allowed()||!['quiz_start','quiz_complete'].includes(name)||!/^[a-f0-9-]{36}$/i.test(attempt||''))return;
  const key=name+':'+attempt;if(seen.has(key))return;seen.add(key);
  await start();if(!allowed()||!context)return;
  try{const response=await fetch('/api/creator-attribution',{method:'POST',headers:{'Content-Type':'application/json',...headers()},credentials:'same-origin',body:JSON.stringify({action:'event',name,attempt}),keepalive:true});if(!response.ok)seen.delete(key);}catch{seen.delete(key);}
 }
 window.PrimalCreator={headers,trackOnce,context:()=>allowed()?context:null,get ready(){return start();}};
 window.addEventListener('primal:analytics-consent',event=>{if(event.detail.granted){started=false;void start();}else{generation++;started=false;seen.clear();void clear();pending=pending.catch(()=>{}).then(clear);}});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void start();});
 if(document.readyState!=='complete')document.addEventListener('DOMContentLoaded',start,{once:true});else void start();
})();
