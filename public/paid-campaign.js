'use strict';
(() => {
 if(window.PrimalAnalyticsConfig?.paidCampaignEnabled!==true)return;
 const campaign={utm_source:'meta',utm_medium:'paid_social',utm_campaign:'skin_profile_test_001',utm_content:'reel_01'},query=new URLSearchParams(location.search),internal=query.get('pc_internal')==='1';
 const provided=Object.keys(campaign).some(k=>query.has(k)),matching=Object.keys(campaign).every(k=>query.get(k)===campaign[k]);
 let active=false,started=false,generation=0,revokedElsewhere=false,pending=Promise.resolve();const sent=new Set();
 const allowed=()=>!revokedElsewhere&&Boolean(window.PrimalAnalytics?.allowed());
 const headers=()=>allowed()?{'x-primal-analytics-consent':'granted',...(internal?{'x-primal-campaign-exclude':'1'}:{})}:{};
 async function clear(){active=false;try{await fetch('/api/paid-campaign',{method:'DELETE',headers:{'Content-Type':'application/json'},credentials:'same-origin',referrerPolicy:'no-referrer',keepalive:true});}catch{}}
 function start(){
  if(internal||provided&&!matching){void clear();return pending;}
  if(!allowed()||started||document.visibilityState==='hidden')return pending;
  started=true;const epoch=generation,landing=document.querySelector('#profile-landing'),landingVisible=Boolean(landing&&!landing.hidden);
  pending=pending.catch(()=>{}).then(async()=>{if(!allowed()||epoch!==generation)return;const response=await fetch('/api/paid-campaign',{method:'POST',headers:{'Content-Type':'application/json',...headers()},credentials:'same-origin',referrerPolicy:'no-referrer',body:JSON.stringify({action:'capture',...(matching?{campaign}:{})}),signal:AbortSignal.timeout(2500)});const result=response.ok?await response.json():null;if(!allowed()||epoch!==generation)return;active=result?.active===true;if(active&&landingVisible)void trackOnce('landing_visit');}).catch(()=>{started=false;}).finally(()=>{if(!allowed()||epoch!==generation)return clear();});return pending;
 }
 async function trackOnce(name){
  if(!allowed()||internal||!['landing_visit','quiz_start','quiz_complete'].includes(name)||sent.has(name))return;
  const epoch=generation;sent.add(name);await start();if(!allowed()||epoch!==generation||!active){sent.delete(name);return;}
  try{const response=await fetch('/api/paid-campaign',{method:'POST',headers:{'Content-Type':'application/json',...headers()},credentials:'same-origin',referrerPolicy:'no-referrer',body:JSON.stringify({action:'event',name}),keepalive:true});if(!response.ok)sent.delete(name);}catch{sent.delete(name);}
 }
 window.PrimalPaidCampaign={headers,trackOnce,utm:()=>allowed()&&active?{...campaign}:{},get ready(){return start();}};
 window.addEventListener('primal:analytics-consent',event=>{if(event.detail.granted){revokedElsewhere=false;started=false;void start();}else{generation++;started=false;active=false;sent.clear();void clear();pending=pending.catch(()=>{}).then(clear);}});
 window.addEventListener('storage',event=>{if(event.key!=='primal-analytics-consent-v1')return;let granted=false;try{granted=JSON.parse(event.newValue)?.value==='granted';}catch{}if(!granted){revokedElsewhere=true;generation++;started=false;active=false;sent.clear();void clear();pending=pending.catch(()=>{}).then(clear);}});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void start();});
 if(document.readyState!=='complete')document.addEventListener('DOMContentLoaded',()=>{if(!allowed())void clear();else void start();},{once:true});else if(!allowed())void clear();else void start();
})();
