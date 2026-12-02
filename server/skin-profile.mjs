import {confirmPaid} from './paid-campaign.mjs';
import {optionalAttribution,leadMetadata,confirmedConversion} from './creators/attribution.mjs';
import {researchSheetsSettings,saveResearchToSheets,saveQuizToSheets,saveSkinProfileDeliveryToSheets} from './skin-research-sheets.mjs';
import nodemailer from 'nodemailer';
import {smtpSettings} from './welcome-email.mjs';
import {validResearchAnswer} from '../public/skin-profile/research.mjs';
import {validResult,validAnswer} from '../public/skin-profile/engine.mjs';
import {skinResultMessage} from './skin-result-template.mjs';
import {createSubmissionLimiter,rejectsBrowserOrigin} from '../netlify/functions/lib/request-guard.mjs';
export const funnelEvents=['lead_magnet_view','quiz_start','quiz_step_complete','quiz_complete','result_view','result_copy','email_delivery_requested','marketing_opt_in','product_concept_view','product_interest_click','research_complete','early_access_signup'];
const emailPattern=/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const keys=(value,allowed)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(k=>allowed.includes(k));
function researchValid(d){return keys(d,['action','interest','spend','decision','consent'])&&d.consent===true&&['interest','spend','decision'].every((k,i)=>d[k]===null||Number.isInteger(d[k])&&d[k]>=0&&d[k]<[4,6,6][i])&&['interest','spend','decision'].some(k=>d[k]!==null);}

function quizValid(d){return keys(d,['action','submissionId','answers','gender','consent'])&&(d.gender===null||d.gender===undefined||['Άνδρας','Γυναίκα','Άλλο','Προτιμώ να μην απαντήσω'].includes(d.gender))&&d.consent===true&&typeof d.submissionId==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(d.submissionId)&&Array.isArray(d.answers)&&d.answers.length===10&&Array.from(d.answers,(a,i)=>validAnswer(a,i)).every(Boolean);}
const researchV2Fields={problem:8,routine:7,unmet:9,concept:7,price:7,reason:4};
function researchV2Valid(d){return keys(d,['action','consent','submissionId',...Object.keys(researchV2Fields),'awareness','concerns'])&&d.consent===true&&typeof d.submissionId==='string'&&/^[a-f0-9-]{36}$/i.test(d.submissionId)&&Object.entries(researchV2Fields).every(([k,n])=>k==='reason'?(d.price===6?Number.isInteger(d.reason)&&d.reason>=0&&d.reason<n:d.reason===null):Number.isInteger(d[k])&&d[k]>=0&&d[k]<n)&&((d.awareness===undefined&&d.concerns===undefined)||(validResearchAnswer(d.awareness,'awareness')&&validResearchAnswer(d.concerns,'concerns')))&&Object.keys(researchV2Fields).some(k=>d[k]!==null);}
function database(env){
 const u=new URL(env.SKIN_PROFILE_SUPABASE_URL);
 if(u.protocol!=='https:'||!u.hostname.endsWith('.supabase.co')||u.pathname!=='/'||u.search||u.hash||u.username||u.password||u.port||!env.SKIN_PROFILE_SUPABASE_SERVICE_ROLE_KEY)throw Error('not_configured');
 return u.origin+'/rest/v1/rpc/record_skin_profile_counts';
}
export function createSkinProfileHandler({env=process.env,fetchImpl=fetch,createTransport=nodemailer.createTransport,limit=createSubmissionLimiter({emailLimit:3,ipLimit:30})}={}){
 const aggregateLimit=createSubmissionLimiter({emailLimit:1000,ipLimit:120});
 const dbReady=()=>{try{database(env);return true;}catch{return false;}};
 const sheetsReady=()=>{try{researchSheetsSettings(env);return env.SKIN_PROFILE_RESEARCH_V2_ENABLED==='true';}catch{return false;}};
 const mailReady=()=>{try{smtpSettings(env);return env.SKIN_PROFILE_EMAIL_ENABLED!=='false';}catch{return false;}};
 async function count(entries){const response=await fetchImpl(database(env),{method:'POST',redirect:'error',signal:AbortSignal.timeout(6000),headers:{'Content-Type':'application/json',apikey:env.SKIN_PROFILE_SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+env.SKIN_PROFILE_SUPABASE_SERVICE_ROLE_KEY},body:JSON.stringify({entries})});if(!response.ok)throw Error();const saved=await response.json();if(saved!==true)throw Error();}
 return async(req,res)=>{
  const reply=(status,data)=>{res.statusCode=status;res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('X-Content-Type-Options','nosniff');res.end(JSON.stringify(data));};
  if(req.method==='GET')return reply(200,{email:mailReady(),research:dbReady(),researchV2:sheetsReady(),analytics:dbReady()&&env.SKIN_PROFILE_ANALYTICS_ENABLED==='true'});
  if(req.method!=='POST'){res.setHeader('Allow','GET, POST');return reply(405,{ok:false});}
  if(rejectsBrowserOrigin(req.headers)||!req.headers?.origin)return reply(403,{ok:false});
  if(!/application\/json/i.test(req.headers?.['content-type']||''))return reply(415,{ok:false});
  let d;
  try{if(Number(req.headers?.['content-length']||0)>2048)throw Error();let raw='';if(req.body!==undefined)raw=Buffer.isBuffer(req.body)?req.body.toString():typeof req.body==='string'?req.body:JSON.stringify(req.body);else for await(const chunk of req){raw+=chunk.toString();if(Buffer.byteLength(raw)>2048)throw Error();}if(Buffer.byteLength(raw)>2048)throw Error();d=JSON.parse(raw);if(!d||Array.isArray(d)||typeof d!=='object')throw Error();}catch{return reply(400,{ok:false});}
  if(!['email','research','research-v2','quiz-save','event'].includes(d.action))return reply(400,{ok:false});
  if(d.action==='email'){
   if(!keys(d,['action','email','result','deliveryConsent','adult','submissionId'])||d.deliveryConsent!==true||d.adult!==true||typeof d.email!=='string'||d.email.length>254||!emailPattern.test(d.email)||/[\r\n\x00]/.test(d.email)||!validResult(d.result)||(d.submissionId!==undefined&&!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(d.submissionId)))return reply(400,{ok:false});
  }else if(d.action==='quiz-save'&&!quizValid(d))return reply(400,{ok:false});
  else if(d.action==='research-v2'&&!researchV2Valid(d))return reply(400,{ok:false});
  else if(d.action==='research'&&!researchValid(d))return reply(400,{ok:false});
  else if(d.action==='event'&&(!keys(d,['action','name','consent'])||d.consent!==true||!funnelEvents.includes(d.name)))return reply(400,{ok:false});
  const permission=d.action==='email'?limit(d.email,req.headers):aggregateLimit('anonymous-'+d.action,req.headers);
  if(!permission.allowed){res.setHeader('Retry-After',String(permission.retryAfter));return reply(429,{ok:false,code:'rate_limited'});}
  if(d.action==='email'){
   if(!mailReady())return reply(503,{ok:false,code:'unavailable'});
   // Only fixed educational content is mailed; no arbitrary HTML or attachments,
   // raw answers, marketing subscription or database writes on this path.
   const creator=await optionalAttribution(req,{env,fetchImpl});
   const transport=createTransport(smtpSettings(env));
   try{const sent=await transport.sendMail({from:{name:'PRIMAL CORE',address:'hello@primalcore.gr'},replyTo:'hello@primalcore.gr',to:d.email,envelope:{from:'hello@primalcore.gr',to:[d.email]},...skinResultMessage(d.result,env.SITE_URL||undefined)});if(!sent.accepted?.some(a=>String(a).toLowerCase()===d.email.toLowerCase()))throw Error();
      if(d.submissionId){try{await saveSkinProfileDeliveryToSheets({submissionId:d.submissionId,email:d.email,result:d.result.primary,deliveryConsent:true,status:'smtp-accepted',...(creator&&env.CREATOR_SHEETS_METADATA_ENABLED==='true'?{creatorAttribution:leadMetadata(creator)}:{})},{env,fetchImpl});}catch{return reply(503,{ok:false,code:'email_accepted_storage_unconfirmed'});}}
      await confirmedConversion(creator,{name:'generate_lead',email:d.email,form:'result_email'});
      if(d.submissionId)await confirmPaid(req,'email_registration',d.email,{env,fetchImpl});
      return reply(200,{ok:true,status:d.submissionId?'accepted_and_saved':'accepted'});}catch{return reply(502,{ok:false,code:'send_unconfirmed'});}finally{transport.close();}
  }
  if(d.action==='quiz-save'){if(!sheetsReady()){console.error('[skin-profile:quiz-save] configuration_or_feature_flag_unavailable');return reply(503,{ok:false,code:'unavailable'});}try{await saveQuizToSheets({submissionId:d.submissionId,answers:d.answers,gender:d.gender??null,consent:true},{env,fetchImpl});return reply(200,{ok:true});}catch(error){const category=error?.name==='TimeoutError'?'timeout':error?.message==='unconfirmed'?'receiver_unconfirmed':error?.message==='not_configured'?'configuration_invalid':'transport_or_other';console.error('[skin-profile:quiz-save] '+category);return reply(503,{ok:false,code:'unavailable'});}}
  if(d.action==='research-v2'){
   if(!sheetsReady()){console.error('[skin-profile:research-v2] configuration_or_feature_flag_unavailable');return reply(503,{ok:false,code:'unavailable'});}
   try{const {action,...answers}=d;await saveResearchToSheets(answers,{env,fetchImpl});const creator=await optionalAttribution(req,{env,fetchImpl});await confirmedConversion(creator,{name:'survey_complete',attempt:d.submissionId});return reply(200,{ok:true});}catch(error){const category=error?.name==='TimeoutError'?'timeout':error?.message==='unconfirmed'?'receiver_unconfirmed':error?.message==='not_configured'?'configuration_invalid':'transport_or_other';console.error('[skin-profile:research-v2] '+category);return reply(503,{ok:false,code:'unavailable'});}
  }
  if(!dbReady()||d.action==='event'&&env.SKIN_PROFILE_ANALYTICS_ENABLED!=='true')return reply(503,{ok:false,code:'unavailable'});
  const entries=d.action==='event'?[{metric:'event:'+d.name}]:['interest','spend','decision'].filter(k=>d[k]!==null).map(k=>({metric:'research:'+k+':'+d[k]}));
  try{await count(entries);return reply(200,{ok:true});}catch{return reply(503,{ok:false,code:'unavailable'});}
 };
}
