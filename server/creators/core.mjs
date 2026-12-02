import {createCipheriv,createDecipheriv,createHash,createHmac,randomBytes,randomUUID} from 'node:crypto';
export const destinations={quiz:'/skin-profile#intro',home:'/#waitlist',tallow:'/odigos/tallow-gia-prosopo',mastic:'/odigos/mastichaiou-stin-peripoihsh'};
export const platforms=['instagram','tiktok','youtube','facebook','other'];
export const statuses=['prospect','contacted','interested','active','inactive'];
export const clientEvents=new Set(['quiz_start','quiz_complete']);
export const codePattern=/^pc\d{3,10}$/;
export const slugPattern=/^[a-z0-9][a-z0-9_-]{0,63}$/;
export const uuidPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export const cookieName='__Host-pc_creator';
export function settings(env=process.env){
 if(env.CREATOR_SYSTEM_ENABLED!=='true')throw Error('disabled');
 const url=new URL(env.SUPABASE_URL||env.SKIN_PROFILE_SUPABASE_URL);
 const key=env.SUPABASE_SECRET_KEY||env.SUPABASE_SERVICE_ROLE_KEY||env.SKIN_PROFILE_SUPABASE_SERVICE_ROLE_KEY;
 if(url.protocol!=='https:'||!url.hostname.endsWith('.supabase.co')||url.pathname!=='/'||url.search||url.hash||url.port||!key||String(env.CREATOR_COOKIE_SECRET||'').length<32||env.CREATOR_HASH_SECRET&&env.CREATOR_HASH_SECRET.length<32)throw Error('configuration');
 const days=Number(env.CREATOR_ATTRIBUTION_DAYS||30);if(!Number.isInteger(days)||days<1||days>90)throw Error('window');
 return {url:url.origin,key,secret:env.CREATOR_COOKIE_SECRET,hashSecret:env.CREATOR_HASH_SECRET||env.CREATOR_COOKIE_SECRET,window:days*86400000};
}
export function cookie(req,name=cookieName){const raw=req.headers?.cookie||'';return raw.split(';').map(s=>s.trim()).find(s=>s.startsWith(name+'='))?.slice(name.length+1)||'';}
export function encrypt(value,secret){const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',createHash('sha256').update(secret).digest(),iv);return Buffer.concat([iv,cipher.update(JSON.stringify(value)),cipher.final(),cipher.getAuthTag()]).toString('base64url');}
export function decryptValue(raw,secret){try{if(!raw||raw.length>6000)return null;const b=Buffer.from(raw,'base64url'),cipher=createDecipheriv('aes-256-gcm',createHash('sha256').update(secret).digest(),b.subarray(0,12));cipher.setAuthTag(b.subarray(-16));const value=JSON.parse(Buffer.concat([cipher.update(b.subarray(12,-16)),cipher.final()]).toString());return value;}catch{return null;}}
export function decrypt(raw,secret){const value=decryptValue(raw,secret);return value?.v===1&&uuidPattern.test(value.visitor)&&uuidPattern.test(value.session)?value:null;}
export const cookieHeader=(value,maxAge)=>`${cookieName}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
export function digest(value,secret){return createHmac('sha256',secret).update(value).digest('hex');}
export function isPreview(headers={}){return /bot|crawler|spider|preview|facebookexternalhit|facebot|twitterbot|slackbot|discordbot|whatsapp|telegrambot|headless/i.test(headers['user-agent']||'')||/prefetch|prerender/i.test((headers.purpose||'')+' '+(headers['sec-purpose']||''));}
export function redirectTarget(link,query={}){
 if(!Object.hasOwn(destinations,link.destination)||!codePattern.test(link.creator_code)||!uuidPattern.test(link.id)||!slugPattern.test(link.campaign)||!slugPattern.test(link.placement)||!platforms.includes(link.platform))throw Error('invalid_link');
 const target=new URL(destinations[link.destination],'https://primalcore.gr');
 // Only non-identifying, explicitly approved input parameters survive; authoritative creator tags win.
 const term=typeof query.utm_term==='string'?query.utm_term:'';if(/^[\p{L}\p{N} _-]{1,64}$/u.test(term))target.searchParams.set('utm_term',term);
 for(const [key,value]of Object.entries({utm_source:link.platform,utm_medium:'creator',utm_campaign:link.campaign,utm_content:link.content||link.creator_code+'_'+link.placement,ref:link.creator_code,pc_link:link.id}))target.searchParams.set(key,value);
 return target.pathname+target.search+target.hash;
}
export function touch(link,now){return {creator_id:link.creator_id,creator_code:link.creator_code,link_id:link.id,campaign:link.campaign,platform:link.platform,placement:link.placement,at:now};}
export function advance(previous,incoming,{now=Date.now(),window=30*86400000}={}){
 const valid=t=>t&&Number.isFinite(t.at)&&t.at<=now&&now-t.at<window;
 const base=previous||{v:1,visitor:randomUUID(),session:randomUUID(),seen:now};
 const next={...base,first:valid(base.first)?base.first:null,last:valid(base.last)?base.last:null};
 if(now-base.seen>1800000){next.session=randomUUID();}next.seen=now;
 if(incoming){if(!next.first)next.first=incoming;next.last=incoming;}
 return next;
}
export function publicContext(state){const t=state?.last;return t?{creator_id:t.creator_code,link_id:t.link_id,campaign:t.campaign,platform:t.platform,placement:t.placement}:null;}
