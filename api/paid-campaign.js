import {body,reply,sameOrigin,allowedRequest} from '../server/creators/http.mjs';
import {cookie,uuidPattern} from '../server/creators/core.mjs';
import {resolveAdminSession} from '../server/creators/admin-session.mjs';
import {campaign,paidCookie,capturePaid,eligiblePaid,resolvePaid,recordPaid,paidStore,clientStages,reportMetrics,revokePaid} from '../server/paid-campaign.mjs';
export function createPaidCampaignHandler(options={}){return async(req,res)=>{
 res.setHeader('X-Robots-Tag','noindex, nofollow');
 if(req.method==='GET'){
  try{if(!cookie(req,'__Host-pc_admin')&&!cookie(req,'__Host-pc_admin_refresh'))return reply(res,401,{ok:false});const db=paidStore(options,true),session=await resolveAdminSession(req,db);if(!session)return reply(res,401,{ok:false});const {user}=session;if(!uuidPattern.test(user?.id)||!['owner','manager','viewer'].includes(await db.rpc('creator_admin_role',{p_user:user.id})))return reply(res,403,{ok:false});
   if(session.cookies)res.setHeader('Set-Cookie',session.cookies);
   const q=new URL(req.url,'https://primalcore.gr').searchParams,from=q.get('from')||new Date(Date.now()-29*86400000).toISOString().slice(0,10),to=q.get('to')||new Date().toISOString().slice(0,10),date=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
   if(!date(from)||!date(to)||Date.parse(to)<Date.parse(from)||Date.parse(to)-Date.parse(from)>89*86400000)return reply(res,400,{ok:false});
   const counts=await db.rpc('paid_campaign_report',{p_from:from,p_to:to});return reply(res,200,{ok:true,campaign,from,to,timezone:'UTC',scope:'consented_campaign_sessions_only',metrics:reportMetrics(counts)});
  }catch{return reply(res,503,{ok:false});}
 }
 if(!sameOrigin(req))return reply(res,403,{ok:false});
 if(req.method==='DELETE'){if(cookie(req,'__Host-pc_paid'))await revokePaid(req,options);return reply(res,200,{ok:true},{'Set-Cookie':paidCookie('',0)});}
 if(req.method!=='POST')return reply(res,405,{ok:false});
 if(!/application\/json/i.test(req.headers?.['content-type']||''))return reply(res,415,{ok:false});
 const env=options.env||process.env;
 if(!eligiblePaid(req,env))return reply(res,200,{ok:true,active:false},{'Set-Cookie':paidCookie('',0)});
 if(!allowedRequest(req))return reply(res,429,{ok:false});
 try{const d=await body(req,1024);
  if(d.action==='capture'&&Object.keys(d).every(k=>['action','campaign'].includes(k))&&(!d.campaign||typeof d.campaign==='object'&&!Array.isArray(d.campaign)&&Object.keys(d.campaign).length===4)){
   const result=await capturePaid(req,d,options);return reply(res,200,{ok:true,active:result.active},{'Set-Cookie':result.clear?paidCookie('',0):result.cookie});
  }
  if(d.action==='event'&&Object.keys(d).every(k=>['action','name'].includes(k))&&clientStages.has(d.name)){const context=await resolvePaid(req,options);if(!context)return reply(res,200,{ok:true,active:false});await recordPaid(context,d.name);return reply(res,200,{ok:true,active:true});}
  return reply(res,400,{ok:false});
 }catch{return reply(res,503,{ok:false});}
};}export default createPaidCampaignHandler();
