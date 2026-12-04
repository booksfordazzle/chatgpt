import nodemailer from 'nodemailer';
import {smtpSettings} from '../server/welcome-email.mjs';
import {store} from '../server/creators/store.mjs';
import {destinations,platforms,statuses,slugPattern,uuidPattern} from '../server/creators/core.mjs';
import {createSubmissionLimiter} from '../netlify/functions/lib/request-guard.mjs';
import {body,reply,sameOrigin,allowedRequest} from '../server/creators/http.mjs';
import {adminCookies,clearAdminSession,resolveAdminSession} from '../server/creators/admin-session.mjs';
import {creatorAlerts,previousPeriod} from '../server/creators/report.mjs';
import {creatorAvatar} from '../server/creators/avatar.mjs';
const pick=(data,keys)=>Object.fromEntries(keys.filter(k=>data[k]!==undefined).map(k=>[k,data[k]]));
function validateCreator(d){if(!Object.keys(d).every(k=>['name','instagram','email','platform','city','status','notes','commission_bps','discount_code','discount_percent','cost'].includes(k)))throw Error('invalid');for(const[k,max]of Object.entries({name:120,instagram:80,email:254,city:100,notes:4000,discount_code:40}))if(d[k]!==undefined&&(typeof d[k]!=='string'||d[k].length>max||(k==='notes'?/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/:/[\x00-\x1f\x7f]/).test(d[k])||k==='name'&&!d[k].trim()))throw Error('invalid');if(d.email&&!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(d.email))throw Error('invalid');if(d.status&&!statuses.includes(d.status)||d.platform&&!platforms.includes(d.platform))throw Error('invalid');for(const[k,max]of Object.entries({commission_bps:10000,discount_percent:100}))if(d[k]!==undefined&&d[k]!==null&&(!Number.isInteger(d[k])||d[k]<0||d[k]>max))throw Error('invalid');if(d.cost!=null&&(typeof d.cost!=='number'||!Number.isFinite(d.cost)||d.cost<0||d.cost>1000000))throw Error('invalid');return d;}
function validateLink(d){if(!Object.keys(d).every(k=>['creator_id','placement','campaign','platform','content','destination','enabled'].includes(k))||!uuidPattern.test(d.creator_id)||!slugPattern.test(d.placement)||!slugPattern.test(d.campaign)||!platforms.includes(d.platform)||!Object.hasOwn(destinations,d.destination)||typeof d.enabled!=='boolean'||!/^[a-z0-9][a-z0-9_-]{0,95}$/.test(d.content))throw Error('invalid');return d;}
export function createAdminHandler(options={}){const loginLimit=createSubmissionLimiter({emailLimit:5,ipLimit:20}),resetLimit=createSubmissionLimiter({emailLimit:3,ipLimit:10}),verifyLimit=createSubmissionLimiter({emailLimit:5,ipLimit:15});return async(req,res)=>{
 res.setHeader('X-Robots-Tag','noindex, nofollow');
 if(!['GET','POST','PATCH','DELETE'].includes(req.method))return reply(res,405,{ok:false});
 if(req.method!=='GET'&&(!sameOrigin(req)||!/application\/json/i.test(req.headers?.['content-type']||'')))return reply(res,403,{ok:false});
 try{
  if(req.method==='POST'){req.creatorBody=await body(req,16384);if(req.creatorBody.action==='logout'){
   try{const db=store(options),session=await resolveAdminSession(req,db);if(session)await db.request('/auth/v1/logout?scope=local',{method:'POST',token:session.token});}catch{}
   return reply(res,200,{ok:true},{'Set-Cookie':clearAdminSession()});
  }}
  const db=store(options),u=new URL(req.url,'https://primalcore.gr');
  if(req.method==='POST'){
   if(!allowedRequest(req))return reply(res,429,{ok:false});
   const d=req.creatorBody;
   if(d.action==='request_reset'||d.action==='finish_reset'){
    const finish=d.action==='finish_reset',allowed=finish?['action','email','code','password']:['action','email'];
    if(Object.keys(d).some(k=>!allowed.includes(k))||typeof d.email!=='string'||d.email.length>254||!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(d.email))return reply(res,400,{ok:false});
    const email=d.email.trim().toLowerCase(),limit=(finish?verifyLimit:resetLimit)(email,req.headers);
    if(!limit.allowed)return reply(res,429,{ok:false},{'Retry-After':String(limit.retryAfter)});
    if(!finish){
     let generated;try{generated=await db.request('/auth/v1/admin/generate_link',{method:'POST',body:{type:'recovery',email}});}catch{return reply(res,200,{ok:true});}
     const id=generated.id||generated.user?.id;
     if(!uuidPattern.test(id)||!['owner','manager','viewer'].includes(await db.rpc('creator_admin_role',{p_user:id})))return reply(res,200,{ok:true});
     if(!/^\d{6,10}$/.test(generated.email_otp))throw Error('recovery_unavailable');
     const transport=(options.createTransport||nodemailer.createTransport)(smtpSettings(options.env||process.env));
     try{const sent=await transport.sendMail({from:{name:'PRIMAL CORE',address:'hello@primalcore.gr'},to:email,subject:'PRIMAL CORE — Επαναφορά κωδικού Creators',text:'Ο κωδικός επαναφοράς σου είναι: '+generated.email_otp+'\n\nΆνοιξε https://primalcore.gr/admin/creators και επίλεξε «Ξέχασες τον κωδικό;» για να ορίσεις νέο κωδικό. Ο κωδικός είναι μίας χρήσης και λήγει σύμφωνα με τις ρυθμίσεις Supabase Auth. Μην τον μοιραστείς. Αν δεν ζήτησες επαναφορά, αγνόησε αυτό το email.'});if(!sent.accepted?.some(a=>String(a).toLowerCase()===email))throw Error('recovery_not_accepted');}finally{transport.close?.();}
     return reply(res,200,{ok:true});
    }
    if(typeof d.code!=='string'||!/^\d{6,10}$/.test(d.code)||typeof d.password!=='string'||d.password.length<12||d.password.length>256)return reply(res,400,{ok:false});
    let session;try{session=await db.request('/auth/v1/verify',{method:'POST',body:{type:'recovery',email,token:d.code}});}catch{return reply(res,401,{ok:false});}
    if(!session.access_token||!uuidPattern.test(session.user?.id)||!['owner','manager','viewer'].includes(await db.rpc('creator_admin_role',{p_user:session.user.id})))return reply(res,403,{ok:false});
    await db.request('/auth/v1/user',{method:'PUT',token:session.access_token,body:{password:d.password}});
    await db.request('/auth/v1/logout?scope=global',{method:'POST',token:session.access_token});
    return reply(res,200,{ok:true},{'Set-Cookie':clearAdminSession()});
   }
   if(d.action==='login'){
    if(Object.keys(d).some(k=>!['action','email','password','remember'].includes(k))||typeof d.email!=='string'||typeof d.password!=='string'||d.email.length>254||d.password.length>256||(d.remember!==undefined&&typeof d.remember!=='boolean'))return reply(res,400,{ok:false});
    const loginCheck=loginLimit(d.email.trim(),req.headers);if(!loginCheck.allowed)return reply(res,429,{ok:false},{'Retry-After':String(loginCheck.retryAfter)});
    let session;try{session=await db.request('/auth/v1/token?grant_type=password',{method:'POST',body:{email:d.email,password:d.password}});}catch{return reply(res,401,{ok:false});}
    if(!session.access_token||!uuidPattern.test(session.user?.id)||!['owner','manager','viewer'].includes(await db.rpc('creator_admin_role',{p_user:session.user.id})))return reply(res,403,{ok:false});
    return reply(res,200,{ok:true},{'Set-Cookie':adminCookies(session,d.remember===true)});
   }
  }
  const session=await resolveAdminSession(req,db);
  if(!session||!uuidPattern.test(session.user?.id))return reply(res,401,{ok:false});
  const {token,user}=session;
  const role=await db.rpc('creator_admin_role',{p_user:user.id});
  if(!['owner','manager','viewer'].includes(role))return reply(res,403,{ok:false});
  if(session.cookies)res.setHeader('Set-Cookie',session.cookies);
  if(req.method==='GET'){
   const avatarId=u.searchParams.get('avatar');
   if(avatarId!==null){
    if(!uuidPattern.test(avatarId))return reply(res,400,{ok:false});
    const rows=await db.request('/rest/v1/creators?select=avatar_url&id=eq.'+avatarId+'&deleted_at=is.null&limit=1',{token});
    if(!rows[0]?.avatar_url)return reply(res,404,{ok:false});
    const image=await db.avatar(avatarId);
    res.statusCode=200;
    res.setHeader('Content-Type','image/webp');
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    return res.end(image);
   }
   const from=u.searchParams.get('from')||new Date(Date.now()-29*86400000).toISOString().slice(0,10),to=u.searchParams.get('to')||new Date().toISOString().slice(0,10),campaign=u.searchParams.get('campaign')||null,model=u.searchParams.get('model')||'last';
   if(!/^\d{4}-\d{2}-\d{2}$/.test(from)||!/^\d{4}-\d{2}-\d{2}$/.test(to)||!Number.isFinite(Date.parse(from))||!Number.isFinite(Date.parse(to))||Date.parse(to)<Date.parse(from)||Date.parse(to)-Date.parse(from)>366*86400000||campaign&&!slugPattern.test(campaign)||!['first','last'].includes(model))return reply(res,400,{ok:false});
   const report={p_from:from+'T00:00:00Z',p_to:new Date(Date.parse(to)+86400000).toISOString(),p_campaign:campaign,p_model:model};
   const [creators,links,metrics,landingSeries,previousMetrics,activity]=await Promise.all([
    db.listAll('creators',token),db.listAll('creator_links',token),
    db.rpc('creator_performance',report),
    db.rpc('creator_landing_series',report).catch(()=>null),
    db.rpc('creator_performance',previousPeriod(report)),
    db.rpc('creator_last_activity',{p_to:report.p_to,p_campaign:campaign,p_model:model}).catch(()=>null)
   ]);
   const visible=creators.filter(creator=>!creator.deleted_at),ids=new Set(visible.map(creator=>creator.id));
   return reply(res,200,{ok:true,role,creators:visible,links:links.filter(link=>ids.has(link.creator_id)),metrics,landingSeries,previousMetrics,alerts:creatorAlerts(visible,metrics,activity,report),destinations,platforms,statuses});
  }
  if(!['owner','manager'].includes(role))return reply(res,403,{ok:false});
  const d=req.creatorBody||await body(req,90000);
  if(req.method==='PATCH'&&d.entity==='outreach'){
   const allowed=['Not contacted','Contacted','Follow-up','Replied','Agreed','Declined','Archived'];
   if(!uuidPattern.test(d.id)||Object.keys(d).some(k=>!['entity','id','field','value'].includes(k))||typeof d.value!=='string')return reply(res,400,{ok:false});
   if(d.field==='status'? !allowed.includes(d.value):
      d.field==='followup'? d.value!==''&&(!/^\d{4}-\d{2}-\d{2}$/.test(d.value)||!Number.isFinite(Date.parse(d.value))||new Date(d.value).toISOString().slice(0,10)!==d.value):
      d.field!=='notes')return reply(res,400,{ok:false});
   if(d.field==='notes')try{validateCreator({notes:d.value});}catch{return reply(res,400,{ok:false});}
   const path='/rest/v1/creators?id=eq.'+d.id+'&deleted_at=is.null';
   const [creator]=await db.request(path+'&select=partner_record,updated_at',{token});
   if(!creator)return reply(res,404,{ok:false});
   const payload=d.field==='notes'?{notes:d.value}:{partner_record:{...(creator.partner_record||{}),[d.field]:d.value}};
   const [record]=await db.request(path+'&updated_at=eq.'+encodeURIComponent(creator.updated_at),{method:'PATCH',token,body:payload});
   if(!record)return reply(res,409,{ok:false});
   await db.request('/rest/v1/creator_admin_audit',{method:'POST',body:{actor:user.id,action:'patch:outreach',target:d.id}});
   return reply(res,200,{ok:true,record});
  }
  if(req.method==='PATCH'&&d.entity==='avatar'){
   if(!uuidPattern.test(d.id)||Object.keys(d).some(k=>!['entity','id','image'].includes(k))||!allowedRequest(req))return reply(res,400,{ok:false});
   const image=creatorAvatar(d.image);
   if(!image)return reply(res,400,{ok:false});
   const path='/rest/v1/creators?id=eq.'+d.id+'&deleted_at=is.null';
   const existing=await db.request(path+'&select=id',{token});
   if(!existing[0])return reply(res,404,{ok:false});
   await db.avatar(d.id,image);
   const [record]=await db.request(path,{method:'PATCH',token,body:{avatar_url:'/api/creator-admin?avatar='+d.id}});
   return record?reply(res,200,{ok:true,record}):reply(res,404,{ok:false});
  }
  if(req.method==='DELETE'){
   if(d.entity!=='creator'||!uuidPattern.test(d.id)||Object.keys(d).some(k=>!['entity','id'].includes(k)))return reply(res,400,{ok:false});
   const rows=await db.request('/rest/v1/creators?id=eq.'+d.id+'&deleted_at=is.null',{method:'PATCH',token,body:{deleted_at:new Date().toISOString(),status:'inactive'}});
   if(rows?.length)await db.request('/rest/v1/creator_admin_audit',{method:'POST',body:{actor:user.id,action:'delete:creator',target:d.id}});
   return reply(res,200,{ok:true});
  }
  if(!['creator','link'].includes(d.entity)||!['POST','PATCH'].includes(req.method)||Object.keys(d).some(k=>!['entity','id','values'].includes(k))||!d.values||typeof d.values!=='object'||Array.isArray(d.values))return reply(res,400,{ok:false});
  if(req.method==='PATCH'&&!uuidPattern.test(d.id))return reply(res,400,{ok:false});
  let values;try{values=d.entity==='creator'?validateCreator(d.values):validateLink(d.values);if(req.method==='POST'&&d.entity==='creator'&&!values.name)throw Error();}catch{return reply(res,400,{ok:false});}
  // Link ownership and immutable identity are enforced by DB constraints; an edit cannot reassign a link.
  if(req.method==='PATCH'&&d.entity==='link'){const existing=await db.request('/rest/v1/creator_links?id=eq.'+d.id+'&limit=1',{token});if(existing[0]?.creator_id!==values.creator_id||existing[0]?.placement!==values.placement)return reply(res,400,{ok:false});}
  const rows=await db.request('/rest/v1/'+(d.entity==='creator'?'creators':'creator_links')+(req.method==='PATCH'?'?id=eq.'+d.id+(d.entity==='creator'?'&deleted_at=is.null':''):''),{method:req.method,body:values,token});if(!rows?.length)return reply(res,404,{ok:false});
  await db.request('/rest/v1/creator_admin_audit',{method:'POST',body:{actor:user.id,action:req.method.toLowerCase()+':'+d.entity,target:rows[0].id}});
  return reply(res,200,{ok:true,record:rows[0]});
 }catch{return reply(res,503,{ok:false,error:'Creator service unavailable or request not accepted'});}
};}export default createAdminHandler();
