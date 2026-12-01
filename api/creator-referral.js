import {codePattern,slugPattern,isPreview,redirectTarget} from '../server/creators/core.mjs';
import {store} from '../server/creators/store.mjs';
export function createReferralHandler(options={}){return async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Robots-Tag','noindex, nofollow');res.setHeader('Referrer-Policy','no-referrer');
 if(!['GET','HEAD'].includes(req.method)){res.statusCode=405;return res.end();}
 try{const u=new URL(req.url,'https://primalcore.gr'),code=req.query?.code||u.searchParams.get('code'),placement=req.query?.placement||u.searchParams.get('placement')||'default';
  if(!codePattern.test(code)||!slugPattern.test(placement))throw Error('not_found');const db=store(options),link=await db.link(code,placement);if(!link)throw Error('not_found');
  // Aggregate raw HTTP requests only. No cookie, visitor ID, IP or full user-agent is stored.
  try{await db.rpc('creator_record_redirect',{p_link:link.id,p_preview:req.method==='HEAD'||isPreview(req.headers),p_campaign:link.campaign});}catch{}
  res.statusCode=302;res.setHeader('Location',redirectTarget(link,{utm_term:u.searchParams.get('utm_term')}));return res.end();
 }catch{res.statusCode=404;res.setHeader('Content-Type','text/plain; charset=utf-8');return res.end('Referral link unavailable');}
};}export default createReferralHandler();
