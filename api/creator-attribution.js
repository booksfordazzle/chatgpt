import {capture,eligible,resolveAttribution} from '../server/creators/attribution.mjs';
import {cookieHeader,clientEvents,digest,uuidPattern,codePattern} from '../server/creators/core.mjs';
import {reply,body,sameOrigin,allowedRequest} from '../server/creators/http.mjs';
export function createAttributionHandler(options={}){return async(req,res)=>{
 if(!sameOrigin(req))return reply(res,403,{ok:false});
 if(req.method==='DELETE')return reply(res,200,{ok:true},{'Set-Cookie':cookieHeader('',0)});
 if(req.method!=='POST')return reply(res,405,{ok:false});
 if(!/application\/json/i.test(req.headers?.['content-type']||'')||!eligible(req))return reply(res,403,{ok:false});
 if(!allowedRequest(req))return reply(res,429,{ok:false});
 try{const data=await body(req);
  if(data.action==='capture'&&Object.keys(data).every(k=>['action','code','link'].includes(k))&&(!data.code&&!data.link||codePattern.test(data.code)&&uuidPattern.test(data.link))){const result=await capture(req,data,options);return reply(res,200,{ok:true,context:result.context,landingNew:result.landingNew===true},{'Set-Cookie':result.clear?cookieHeader('',0):result.cookie});}
  if(data.action==='event'&&Object.keys(data).every(k=>['action','name','attempt'].includes(k))&&clientEvents.has(data.name)&&uuidPattern.test(data.attempt)){
   const context=await resolveAttribution(req,options);if(!context)return reply(res,200,{ok:true,recorded:false});const {db,state}=context;
   await db.rpc('creator_record_event',{p_name:data.name,p_key:digest(data.name+':'+data.attempt+':'+state.visitor,db.config.hashSecret),p_session:state.session,p_first:state.first,p_last:state.last,p_form:'',p_lead:null});return reply(res,200,{ok:true});
  }return reply(res,400,{ok:false});
 }catch{return reply(res,503,{ok:false});}
};}export default createAttributionHandler();
