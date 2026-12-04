import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,encrypt,decrypt,redirectTarget,settings,isPreview,cookieHeader} from '../server/creators/core.mjs';
import {createReferralHandler} from '../api/creator-referral.js';
import {createAttributionHandler} from '../api/creator-attribution.js';
import {createAdminHandler} from '../api/creator-admin.js';
const env={CREATOR_SYSTEM_ENABLED:'true',SUPABASE_URL:'https://test.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'server-key',CREATOR_COOKIE_SECRET:'a'.repeat(48)};
const link={id:'20000000-0000-4000-8000-000000000001',creator_id:'10000000-0000-4000-8000-000000000001',creator_code:'pc001',placement:'story',campaign:'prelaunch',platform:'instagram',content:'pc001_story01',destination:'quiz'};
const touch=(l=link,at=Date.now())=>({creator_id:l.creator_id,creator_code:l.creator_code,link_id:l.id,campaign:l.campaign,platform:l.platform,placement:l.placement,at});
async function call(handler,{method='POST',data,url='/',headers={}}={}){const result={headers:{},setHeader(k,v){this.headers[k]=v},end(raw){this.raw=raw;try{this.data=JSON.parse(raw)}catch{}}};await handler({method,url,body:data,headers:{host:'primal.test',origin:'https://primal.test','content-type':'application/json','user-agent':'Chrome',...headers}},result);return result;}
const fixture=(extra={})=>({env,fetchImpl:async(url,init)=>{
 if(url.includes('creator_links_public'))return Response.json(extra.disabled?[]:[link]);
 if(url.includes('/auth/v1/user'))return Response.json({id:'00000000-0000-4000-8000-000000000001'});
 if(url.includes('/auth/v1/token'))return Response.json({user:{id:'00000000-0000-4000-8000-000000000001'},access_token:'provider-token',expires_in:3600});
 if(url.includes('creator_admin_role'))return Response.json(extra.role===undefined?'manager':extra.role);
 if(url.includes('creator_record_event'))return Response.json({ok:true,inserted:true});
 if(url.includes('creator_record_redirect'))return Response.json(true);
 if(url.includes('creator_performance'))return Response.json([]);
 if(url.includes('/rest/v1/creators')||url.includes('/rest/v1/creator_links'))return Response.json(init.method==='GET'?[]:[{id:link.creator_id}]);
 return Response.json([]);
}});
test('safe referral destinations override authoritative tags and reject arbitrary destinations',()=>{
 const target=new URL(redirectTarget(link,{utm_term:'face care',next:'https://attacker.test'}),'https://primalcore.gr');
 assert.equal(target.pathname,'/skin-profile');assert.equal(target.hash,'#intro');assert.equal(target.searchParams.get('ref'),'pc001');assert.equal(target.searchParams.get('utm_medium'),'creator');assert.equal(target.searchParams.get('utm_content'),'pc001_story01');assert.equal(target.searchParams.get('utm_term'),'face care');assert(!target.searchParams.has('next'));
 for(const destination of ['https://attacker.test','//attacker.test','/admin/creators','javascript:alert(1)','__proto__','toString'])assert.throws(()=>redirectTarget({...link,destination}));
});
test('first touch survives creator changes and direct visits; each touch expires independently',()=>{
 const at=10000000000,first=touch(link,at),second=touch({...link,creator_code:'pc002',id:'20000000-0000-4000-8000-000000000002'},at+1000);
 const a=advance(null,first,{now:at}),b=advance(a,second,{now:at+1000}),direct=advance(b,null,{now:at+2000});assert.deepEqual(direct.first,first);assert.deepEqual(direct.last,second);
 const expired=advance(b,null,{now:at+30*86400000+2000});assert.equal(expired.first,null);assert.equal(expired.last,null);assert.notEqual(expired.session,b.session);
});
test('attribution cookie is encrypted, authenticated and bounded; no fingerprinting data is stored',()=>{
 const state=advance(null,touch());const value=encrypt(state,env.CREATOR_COOKIE_SECRET);assert(!value.includes('pc001'));assert.deepEqual(decrypt(value,env.CREATOR_COOKIE_SECRET),state);assert.equal(decrypt(value+'bad',env.CREATOR_COOKIE_SECRET),null);assert.equal(decrypt(value,'other'),null);assert.match(cookieHeader(value,2592000),/HttpOnly; Secure; SameSite=Lax/);assert(!JSON.stringify(state).match(/email|user.agent|ip_address|answers/));assert.throws(()=>settings({...env,CREATOR_ATTRIBUTION_DAYS:'0'}));
});
test('raw referral requests set no cookie and previews do not become landing events',async()=>{
 let calls=[];const config=fixture();const fetchImpl=async(u,i)=>{calls.push(u);return config.fetchImpl(u,i)};
 const r=await call(createReferralHandler({...config,fetchImpl}),{method:'GET',url:'/api/creator-referral?code=pc001&placement=story',headers:{'user-agent':'facebookexternalhit'}});
 assert.equal(r.statusCode,302);assert(!r.headers['Set-Cookie']);assert(r.headers.Location.startsWith('/skin-profile?'));assert(calls.some(u=>u.includes('creator_record_redirect')));assert(!calls.some(u=>u.includes('creator_record_event')));assert(isPreview({'sec-purpose':'prefetch'}));
 for(const code of ['bad','pc001']){const result=await call(createReferralHandler(fixture({disabled:true})),{method:'GET',url:'/api/creator-referral?code='+code});assert.equal(result.statusCode,404);}
});
test('consent denial/cross-site requests cannot capture; withdrawal clears the cookie even when unconfigured',async()=>{
 const h=createAttributionHandler(fixture());assert.equal((await call(h,{data:{action:'capture'}})).statusCode,403);
 assert.equal((await call(h,{data:{action:'capture'},headers:{origin:'https://attacker.test','x-primal-analytics-consent':'granted'}})).statusCode,403);
 const withdrawn=await call(createAttributionHandler({env:{}}),{method:'DELETE'});assert.equal(withdrawn.statusCode,200);assert.match(withdrawn.headers['Set-Cookie'],/Max-Age=0/);
});
test('capture validates active ownership and event endpoint allows only quiz events without answers or lead forgery',async()=>{
 const h=createAttributionHandler(fixture()),headers={'x-primal-analytics-consent':'granted'};
 const captured=await call(h,{data:{action:'capture',code:'pc001',link:link.id},headers});assert.equal(captured.statusCode,200);assert.equal(captured.data.context.creator_id,'pc001');assert(!JSON.stringify(captured.data).includes('visitor'));const cookie=captured.headers['Set-Cookie'].split(';')[0];
 const event=await call(h,{data:{action:'event',name:'quiz_start',attempt:'30000000-0000-4000-8000-000000000001'},headers:{...headers,cookie}});assert.equal(event.statusCode,200);
 for(const name of ['generate_lead','early_access_signup','purchase'])assert.equal((await call(h,{data:{action:'event',name,attempt:link.id},headers:{...headers,cookie}})).statusCode,400);
 assert.equal((await call(h,{data:{action:'event',name:'quiz_complete',attempt:link.id,answers:[0]},headers:{...headers,cookie}})).statusCode,400);
 const disabled=await call(createAttributionHandler(fixture({disabled:true})),{data:{action:'capture'},headers:{...headers,cookie}});assert.equal(disabled.data.context,null);assert.match(disabled.headers['Set-Cookie'],/Max-Age=0/);
});
test('admin data requires provider authentication AND an enabled admin role; viewer cannot mutate',async()=>{
 assert.equal((await call(createAdminHandler(fixture()),{method:'GET'})).statusCode,401);
 assert.equal((await call(createAdminHandler(fixture({role:null})),{method:'GET',headers:{cookie:'__Host-pc_admin=token'}})).statusCode,403);
 assert.equal((await call(createAdminHandler(fixture({role:'viewer'})),{method:'PATCH',data:{entity:'creator',id:link.creator_id,values:{status:'inactive'}},headers:{cookie:'__Host-pc_admin=token'}})).statusCode,403);
 const login=await call(createAdminHandler(fixture()),{data:{action:'login',email:'admin@example.com',password:'private'}});assert.equal(login.statusCode,200);assert.match(login.headers['Set-Cookie'][0],/HttpOnly; Secure; SameSite=Strict/);assert(!login.raw.includes('provider-token'));
 const listing=await call(createAdminHandler(fixture()),{method:'GET',headers:{cookie:'__Host-pc_admin=token'}});assert.equal(listing.statusCode,200);assert.equal(listing.data.role,'manager');
 const attack=await call(createAdminHandler(fixture()),{method:'PATCH',headers:{cookie:'__Host-pc_admin=token'},data:{entity:'creator',id:link.creator_id,values:{code:'pc999',affiliate_enabled:true}}});assert.equal(attack.statusCode,400);
});

test('confirmed result email records one non-personal conversion after SMTP; invalid or nonconsenting requests do not',async()=>{
 const {createSkinProfileHandler}=await import('../server/skin-profile.mjs');
 const {evaluate}=await import('../public/skin-profile/engine.mjs');
 const state=advance(null,touch()),cookie='__Host-pc_creator='+encrypt(state,env.CREATOR_COOKIE_SECRET),calls=[];
 const fake=fixture();
 const options={...fake,env:{...env,SMTP_HOST:'smtp-gr.securemail.pro',SMTP_PORT:'465',SMTP_USER:'hello@primalcore.gr',SMTP_PASSWORD:'private'},fetchImpl:async(u,i)=>{calls.push({u,body:JSON.parse(i.body||'null')});return fake.fetchImpl(u,i);},limit:()=>({allowed:true}),createTransport:()=>({sendMail:async()=>({accepted:['owned@example.com']}),close(){}})};
 const payload={action:'email',email:'owned@example.com',adult:true,deliveryConsent:true,result:evaluate([0,0,3,0,0,0,2,0,0,0])};
 const r=await call(createSkinProfileHandler(options),{data:payload,headers:{cookie,'x-primal-analytics-consent':'granted'}});assert.equal(r.statusCode,200);
 const events=calls.filter(c=>c.u.includes('creator_record_event'));assert.equal(events.length,1);assert.equal(events[0].body.p_name,'generate_lead');assert(!JSON.stringify(events).includes('owned@example.com'));assert(!JSON.stringify(events).includes('primary'));
 calls.length=0;assert.equal((await call(createSkinProfileHandler(options),{data:payload,headers:{cookie}})).statusCode,200);assert.equal(calls.length,0);
 calls.length=0;assert.equal((await call(createSkinProfileHandler(options),{data:{...payload,deliveryConsent:false},headers:{cookie,'x-primal-analytics-consent':'granted'}})).statusCode,400);assert.equal(calls.length,0);
});
test('creator storage outage does not block existing result delivery',async()=>{
 const {createSkinProfileHandler}=await import('../server/skin-profile.mjs');const {evaluate}=await import('../public/skin-profile/engine.mjs');
 const h=createSkinProfileHandler({env:{...env,SMTP_HOST:'smtp-gr.securemail.pro',SMTP_PORT:'465',SMTP_USER:'hello@primalcore.gr',SMTP_PASSWORD:'private'},fetchImpl:async()=>{throw Error('offline');},limit:()=>({allowed:true}),createTransport:()=>({sendMail:async()=>({accepted:['owned@example.com']}),close(){}})});
 const r=await call(h,{data:{action:'email',email:'owned@example.com',adult:true,deliveryConsent:true,result:evaluate([0,0,3,0,0,0,2,0,0,0])},headers:{'x-primal-analytics-consent':'granted',cookie:'__Host-pc_creator='+encrypt(advance(null,touch()),env.CREATOR_COOKIE_SECRET)}});assert.equal(r.statusCode,200);
});

test('waitlist attribution is server-derived and only a confirmed new signup records lead and Early Access',async()=>{
 const {createHandler}=await import('../netlify/functions/waitlist.mjs');const f=fixture(),calls=[];let registration='new';
 const config={...env,GOOGLE_APPS_SCRIPT_URL:'https://script.google.com/macros/s/test/exec',WAITLIST_SHARED_SECRET:'private',CREATOR_SHEETS_METADATA_ENABLED:'true'};
 const h=createHandler({env:config,fetchImpl:async(u,i)=>{calls.push({u,body:JSON.parse(i.body||'null')});if(u.startsWith('https://script.google.com'))return Response.json({ok:true,registration});return f.fetchImpl(u,i);}});
 const headers={host:'primal.test',origin:'https://primal.test',accept:'application/json','content-type':'application/json','x-primal-analytics-consent':'granted',cookie:'__Host-pc_creator='+encrypt(advance(null,touch()),env.CREATOR_COOKIE_SECRET)};
 const event={httpMethod:'POST',headers,body:JSON.stringify({email:'controlled@example.com',consent:true,source:'primal-core-hero',creatorAttribution:{last:{creator_id:'pc999'}}})};
 let r=await h(event);assert.equal(r.statusCode,200);assert.equal(JSON.parse(r.body).registration,'new');const payload=calls.find(c=>c.u.startsWith('https://script.google.com')).body;assert.equal(payload.creatorAttribution.last.creator_id,'pc001');assert(!JSON.stringify(payload.creatorAttribution).includes('controlled@example.com'));assert.equal(calls.filter(c=>c.u.includes('creator_record_event')).length,2);
 calls.length=0;registration='existing';r=await h(event);assert.equal(r.statusCode,200);assert.equal(calls.filter(c=>c.u.includes('creator_record_event')).length,0);
});

test('admin CRUD forwards the verified provider token so database RLS is not bypassed',async()=>{
 const f=fixture(),calls=[];const handler=createAdminHandler({...f,fetchImpl:async(u,i)=>{calls.push({u,i});return f.fetchImpl(u,i);}});
 const headers={cookie:'__Host-pc_admin=user-provider-token'};
 const list=await call(handler,{method:'GET',headers});assert.equal(list.statusCode,200);assert(calls.filter(c=>/rest\/v1\/(?:creators|creator_links)\?/.test(c.u)).every(c=>c.i.headers.Authorization==='Bearer user-provider-token'));
 calls.length=0;const created=await call(handler,{headers,data:{entity:'creator',values:{name:'Example',status:'prospect',notes:'Line one\nLine two'}}});assert.equal(created.statusCode,200);
 const mutation=calls.find(c=>c.u.endsWith('/rest/v1/creators'));assert.equal(mutation.i.headers.Authorization,'Bearer user-provider-token');
 const audit=calls.find(c=>c.u.endsWith('/rest/v1/creator_admin_audit'));assert.equal(JSON.parse(audit.i.body).actor,'00000000-0000-4000-8000-000000000001');assert(!audit.i.body.includes('Line one'));
 const logout=await call(createAdminHandler({env:{}}),{data:{action:'logout'}});assert.equal(logout.statusCode,200);assert(logout.headers['Set-Cookie'].every(value=>value.includes('Max-Age=0')));
});

test('administrator recovery emails a provider OTP only to an enabled administrator',async()=>{
 let message,closed=false;const base=fixture({role:'owner'});
 const fetchImpl=async(u,i)=>u.includes('/admin/generate_link')?Response.json({id:'00000000-0000-4000-8000-000000000001',email_otp:'123456',hashed_token:'private-hash'}):base.fetchImpl(u,i);
 const h=createAdminHandler({...base,env:{...env,SMTP_HOST:'smtp-gr.securemail.pro',SMTP_PORT:'465',SMTP_USER:'hello@primalcore.gr',SMTP_PASSWORD:'private'},fetchImpl,createTransport:()=>({sendMail:async m=>{message=m;return {accepted:[m.to]}},close(){closed=true}})});
 const r=await call(h,{data:{action:'request_reset',email:'owner@example.com'}});
 assert.equal(r.statusCode,200);assert.equal(message.to,'owner@example.com');assert.match(message.text,/123456/);assert(!r.raw.includes('123456'));assert(!r.raw.includes('private-hash'));assert(closed);assert(!r.headers['Set-Cookie']);
 const denied=createAdminHandler({...base,fetchImpl:async(u,i)=>u.includes('creator_admin_role')?Response.json(null):fetchImpl(u,i),createTransport:()=>{throw Error('must not send')}});
 assert.equal((await call(denied,{data:{action:'request_reset',email:'owner@example.com'}})).statusCode,200);
});
test('recovery requires valid one-time proof and role before password update; tokens never reach browser',async()=>{
 const calls=[];const base=fixture({role:'owner'});const h=createAdminHandler({...base,fetchImpl:async(u,i)=>{
 calls.push({u,i});if(u.endsWith('/auth/v1/verify')){const b=JSON.parse(i.body);assert.deepEqual(b,{type:'recovery',email:'owner@example.com',token:'123456'});return Response.json({user:{id:'00000000-0000-4000-8000-000000000001'},access_token:'recovery-secret'});}
 if(u.endsWith('/auth/v1/user')&&i.method==='PUT'){assert.equal(i.headers.Authorization,'Bearer recovery-secret');assert.deepEqual(JSON.parse(i.body),{password:'new-private-password'});return Response.json({id:'00000000-0000-4000-8000-000000000001'});}
 if(u.includes('/logout?scope=global'))return new Response(null,{status:204});return base.fetchImpl(u,i);
 }});
 assert.equal((await call(h,{data:{action:'finish_reset',email:'owner@example.com',code:'123456',password:'short'}})).statusCode,400);assert.equal(calls.length,0);
 const r=await call(h,{data:{action:'finish_reset',email:'owner@example.com',code:'123456',password:'new-private-password'}});assert.equal(r.statusCode,200);assert(r.headers['Set-Cookie'].every(value=>value.includes('Max-Age=0')));assert(!r.raw.includes('recovery-secret'));assert(calls.some(c=>c.u.includes('scope=global')));
 const bad=createAdminHandler({...base,fetchImpl:async()=>new Response('{}',{status:403})});assert.equal((await call(bad,{data:{action:'finish_reset',email:'owner@example.com',code:'000000',password:'new-private-password'}})).statusCode,401);
});
test('recovery requests are same-origin and throttled with Retry-After',async()=>{
 const h=createAdminHandler({...fixture(),fetchImpl:async()=>new Response('{}',{status:400})});
 assert.equal((await call(h,{data:{action:'request_reset',email:'owner@example.com'},headers:{origin:'https://evil.test'}})).statusCode,403);
 for(let n=0;n<3;n++)assert.equal((await call(h,{data:{action:'request_reset',email:'owner@example.com'}})).statusCode,200);
 const r=await call(h,{data:{action:'request_reset',email:'owner@example.com'}});assert.equal(r.statusCode,429);assert(Number(r.headers['Retry-After'])>0);
});

test('remembered admin login rotates the refresh cookie after the access cookie expires',async()=>{
 const base=fixture({role:'owner'}),uid='00000000-0000-4000-8000-000000000001';
 const h=createAdminHandler({...base,fetchImpl:async(u,i)=>{
  if(u.includes('grant_type=password'))return Response.json({user:{id:uid},access_token:'access-one',refresh_token:'refresh-one'});
  if(u.includes('grant_type=refresh_token')){
   assert.deepEqual(JSON.parse(i.body),{refresh_token:'refresh-one'});
   return Response.json({user:{id:uid},access_token:'access-two',refresh_token:'refresh-two'});
  }
  return base.fetchImpl(u,i);
 }});
 const result=await call(h,{data:{action:'login',email:'owner@example.com',password:'example-password',remember:true}});
 assert.equal(result.statusCode,200);
 assert.match(result.headers['Set-Cookie'][1],/^__Host-pc_admin_refresh=refresh-one;.*HttpOnly; Secure; SameSite=Strict$/);
 assert(!result.raw.includes('refresh-one'));
 const restored=await call(h,{method:'GET',headers:{cookie:'__Host-pc_admin_refresh=refresh-one'}});
 assert.equal(restored.statusCode,200);
 assert.match(restored.headers['Set-Cookie'][0],/^__Host-pc_admin=access-two;/);
 assert.match(restored.headers['Set-Cookie'][1],/^__Host-pc_admin_refresh=refresh-two;/);
});

test('dashboard compares the immediately prior range and produces the three alerts in priority order',async()=>{
 const {creatorAlerts,previousPeriod}=await import('../server/creators/report.mjs');
 const report={p_from:'2026-11-05T00:00:00Z',p_to:'2026-12-05T00:00:00Z',p_model:'last',p_campaign:null};
 assert.deepEqual(previousPeriod(report),{...report,p_from:'2026-10-06T00:00:00.000Z',p_to:report.p_from});
 const creators=[
  {id:'a',code:'pc001',name:'A',status:'active',created_at:'2026-11-01'},
  {id:'b',code:'pc002',name:'B',status:'active',created_at:'2026-11-01'},
  {id:'c',code:'pc003',name:'C',status:'active',created_at:'2026-11-01'},
  {id:'d',code:'pc004',name:'D',status:'active',created_at:'2026-11-01'}
 ];
 const metrics=[{creator_id:'a',redirects:6,landings:0},{creator_id:'c',landings:50,leads:15},{creator_id:'d',landings:100,leads:5}];
 const activity=[{creator_id:'a',last_at:'2026-12-02'},{creator_id:'b',last_at:'2026-11-25'},{creator_id:'c',last_at:'2026-12-02'},{creator_id:'d',last_at:'2026-12-02'}];
 const alerts=creatorAlerts(creators,metrics,activity,report,Date.parse('2026-12-04'));
 assert.deepEqual(alerts.map(({kind,code})=>[kind,code]),[['clicks','pc001'],['inactive','pc002'],['conversion','pc003']]);
 assert.equal(alerts[1].count,9);
 assert(!creatorAlerts(creators,metrics,null,report,Date.parse('2026-12-04')).some(alert=>alert.kind==='inactive'));
});

test('directory edits preserve campaign status and reject a stale outreach edit',async()=>{
 const base=fixture(),id=link.creator_id,updated='2026-12-04T08:20:00+00:00';
 let conflict=false,patch;
 const h=createAdminHandler({...base,fetchImpl:async(url,init)=>{
  if(url.includes('/creators?id=')){
   if(init.method==='GET')return Response.json([{partner_record:{niche:'Skin',status:'Not contacted'},updated_at:updated}]);
   assert.equal(new URL(url).searchParams.get('updated_at'),'eq.'+updated);
   assert.equal(init.headers.Authorization,'Bearer provider-token');
   patch=JSON.parse(init.body);
   return Response.json(conflict?[]:[{id,status:'active',...patch}]);
  }
  return base.fetchImpl(url,init);
 }});
 const headers={cookie:'__Host-pc_admin=provider-token'};
 const data={entity:'outreach',id,field:'status',value:'Follow-up'};
 const result=await call(h,{method:'PATCH',data,headers});
 assert.equal(result.statusCode,200);
 assert.equal(result.data.record.status,'active');
 assert.deepEqual(patch,{partner_record:{niche:'Skin',status:'Follow-up'}});
 conflict=true;
 assert.equal((await call(h,{method:'PATCH',data,headers})).statusCode,409);
 assert.equal((await call(h,{method:'PATCH',data:{...data,field:'followup',value:'2026-02-31'},headers})).statusCode,400);
});
