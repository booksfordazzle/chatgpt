import {randomUUID} from 'node:crypto';
import {encrypt,decryptValue,digest,cookie,isPreview,uuidPattern} from './creators/core.mjs';
import {store} from './creators/store.mjs';
export const campaign={utm_source:'meta',utm_medium:'paid_social',utm_campaign:'skin_profile_test_001',utm_content:'reel_01'};
export const campaignCookie='__Host-pc_paid';
export const campaignWindow=30*60*1000;
export const clientStages=new Set(['landing_visit','quiz_start','quiz_complete']);
const stages=['landing_visit','quiz_start','quiz_complete','email_registration','early_access_signup'];
export const paidCookie=(value,seconds)=>`${campaignCookie}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Lax`;
export function paidSettings(env,requireEnabled=true){
 if(requireEnabled&&env.PAID_CAMPAIGN_TRACKING_ENABLED!=='true')throw Error('disabled');
 const url=new URL(env.SUPABASE_URL||env.SKIN_PROFILE_SUPABASE_URL),key=env.SUPABASE_SECRET_KEY||env.SUPABASE_SERVICE_ROLE_KEY||env.SKIN_PROFILE_SUPABASE_SERVICE_ROLE_KEY,secret=env.CREATOR_COOKIE_SECRET,hashSecret=env.CREATOR_HASH_SECRET;
 if(url.protocol!=='https:'||!url.hostname.endsWith('.supabase.co')||url.pathname!=='/'||url.search||url.hash||url.port||url.username||url.password||!key||String(secret||'').length<32||String(hashSecret||'').length<32)throw Error('configuration');
 return {url:url.origin,key,secret,hashSecret};
}
export function paidStore(options={},readOnly=false){return store({...options,config:paidSettings(options.env||process.env,!readOnly)});}
export function eligiblePaid(req,env){
 const host=String(req.headers?.host||'').toLowerCase();
 return env.PAID_CAMPAIGN_TRACKING_ENABLED==='true'&&(env.VERCEL_ENV==='production'||env.CONTEXT==='production')&&['primalcore.gr','www.primalcore.gr'].includes(host)&&req.headers?.['x-primal-analytics-consent']==='granted'&&req.headers?.['x-primal-campaign-exclude']!=='1'&&!cookie(req,'__Host-pc_admin')&&!isPreview(req.headers);
}
export function exactCampaign(value){return value&&Object.keys(campaign).every(k=>value[k]===campaign[k]);}
export async function resolvePaid(req,options={}){
 const env=options.env||process.env;if(!eligiblePaid(req,env))return null;
 const db=paidStore(options),state=decryptValue(cookie(req,campaignCookie),db.config.secret),now=Date.now();
 if(state?.kind!=='paid_campaign'||state.v!==1||!uuidPattern.test(state.session)||state.campaign!==campaign.utm_campaign||state.content!==campaign.utm_content||!Number.isFinite(state.at)||state.at>now||now-state.at>=campaignWindow)return null;
 return {db,state};
}
export async function revokePaid(req,options={}){
 try{const db=paidStore(options,true),state=decryptValue(cookie(req,campaignCookie),db.config.secret);if(state?.kind==='paid_campaign'&&uuidPattern.test(state.session)&&state.campaign===campaign.utm_campaign)await db.rpc('paid_campaign_revoke',{p_session_key:digest('paid:session:'+campaign.utm_campaign+':'+state.session,db.config.hashSecret)});}catch{console.warn('[paid-campaign] revocation_unavailable');}
}
export async function optionalPaid(req,options){try{return await resolvePaid(req,options);}catch{return null;}}
export async function recordPaid(context,name,{email}={}){
 if(!context||!stages.includes(name))return false;
 const {db,state}=context;
 // A stage is counted once per campaign session; conversions are also unique by email.
 // Receipts retain only keyed digests, never email, raw session IDs or quiz attempt IDs.
 const saved=await db.rpc('paid_campaign_record',{p_stage:name,p_session_key:digest('paid:session:'+campaign.utm_campaign+':'+state.session,db.config.hashSecret),p_lead_key:email?digest('paid:email:'+campaign.utm_campaign+':'+email.trim().toLowerCase(),db.config.hashSecret):null});
 return saved?.inserted===true;
}
export async function confirmPaid(req,name,email,options={}){
 try{const context=await optionalPaid(req,options);if(context)await recordPaid(context,name,{email});}catch{console.warn('[paid-campaign] conversion_unavailable');}
}
export async function capturePaid(req,data,options={}){
 const env=options.env||process.env;if(!eligiblePaid(req,env))return {active:false,clear:true};
 if(data.campaign&&!exactCampaign(data.campaign))return {active:false,clear:true};
 let context=await resolvePaid(req,options);
 if(!context&&data.campaign){const db=paidStore(options);context={db,state:{v:1,kind:'paid_campaign',session:randomUUID(),campaign:campaign.utm_campaign,content:campaign.utm_content,at:Date.now()}};}
 if(!context)return {active:false,clear:true};
 return {active:true,context,cookie:paidCookie(encrypt(context.state,context.db.config.secret),Math.max(1,Math.ceil((context.state.at+campaignWindow-Date.now())/1000)))};
}
export function reportMetrics(counts){
 const safe=Object.fromEntries(stages.map(k=>[k,Math.max(0,Number(counts?.[k])||0)])),ratio=(n,d)=>d?Math.round(n/d*10000)/100:null;
 return stages.map(stage=>({stage,count:safe[stage],from_landing_percent:ratio(safe[stage],safe.landing_visit),previous_stage:stage==='quiz_start'?'landing_visit':stage==='quiz_complete'?'quiz_start':null,previous_stage_percent:stage==='quiz_start'?ratio(safe.quiz_start,safe.landing_visit):stage==='quiz_complete'?ratio(safe.quiz_complete,safe.quiz_start):null}));
}
