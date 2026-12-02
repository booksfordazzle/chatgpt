import {advance,cookie,cookieHeader,decrypt,digest,encrypt,isPreview,publicContext,touch,uuidPattern} from './core.mjs';
import {store} from './store.mjs';
export async function resolveAttribution(req,options={}){
 if(req.headers?.['x-primal-analytics-consent']!=='granted')return null;
 const db=store(options),previous=decrypt(cookie(req),db.config.secret);if(!previous)return null;
 const state=advance(previous,null,{window:db.config.window});
 [state.first,state.last]=await Promise.all([db.activeTouch(state.first),db.activeTouch(state.last)]);
 return state.last?{db,state}:null;
}
export function leadMetadata(attribution){if(!attribution)return undefined;const clean=t=>t?{creator_id:t.creator_code,link_id:t.link_id,campaign:t.campaign,platform:t.platform,placement:t.placement,touched_at:new Date(t.at).toISOString()}:null;return {version:1,first:clean(attribution.state.first),last:clean(attribution.state.last)};}
export async function optionalAttribution(req,options){try{return await resolveAttribution(req,options);}catch{return null;}}
export async function confirmedConversion(attribution,{name,email,attempt,form=''},options={}){
 if(!attribution)return;
 try{
  const {db,state}=attribution;
  const key=digest(email?'email:'+email.trim().toLowerCase():'attempt:'+name+':'+String(attempt),db.config.hashSecret);
  await db.rpc('creator_record_event',{p_name:name,p_key:key,p_session:state.session,p_first:state.first,p_last:state.last,p_form:form,p_lead:email?key:null});
 }catch{console.warn('[creators] confirmed_event_unavailable');}
}
export async function capture(req,body,options={}){
 const db=store(options);let previous=decrypt(cookie(req),db.config.secret),link=null;
 if(body.code&&body.link){link=await db.link(body.code,null,body.link);if(!link)throw Error('invalid_link');}
 let incoming=null;
 // A reload of the same referral URL does not refresh its attribution expiry.
 if(link&&!(previous?.last?.link_id===link.id&&Date.now()-previous.last.at<db.config.window))incoming=touch(link,Date.now());
 let state=advance(previous,incoming,{window:db.config.window});
 [state.first,state.last]=await Promise.all([db.activeTouch(state.first),db.activeTouch(state.last)]);
 if(!state.last)return {context:null,clear:true};
 const recorded=await db.rpc('creator_record_event',{p_name:'creator_landing',p_key:digest('landing:'+state.session+':'+state.last.link_id,db.config.hashSecret),p_session:state.session,p_first:state.first,p_last:state.last,p_form:'',p_lead:null});
 if(recorded?.ok!==true)throw Error('unconfirmed');
 return {context:publicContext(state),landingNew:recorded.inserted===true,cookie:cookieHeader(encrypt(state,db.config.secret),Math.max(0,Math.ceil((state.last.at+db.config.window-Date.now())/1000)))};
}
export function eligible(req){return req.headers?.['x-primal-analytics-consent']==='granted'&&!isPreview(req.headers);}
