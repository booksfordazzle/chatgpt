import test from 'node:test';
import assert from 'node:assert/strict';
import {createPaidCampaignHandler} from '../api/paid-campaign.js';
import {campaign,campaignCookie,campaignWindow,paidCookie,resolvePaid,eligiblePaid,exactCampaign,recordPaid,reportMetrics} from '../server/paid-campaign.mjs';
import {encrypt,decryptValue} from '../server/creators/core.mjs';
const env={PAID_CAMPAIGN_TRACKING_ENABLED:'true',VERCEL_ENV:'production',SUPABASE_URL:'https://test.supabase.co',SUPABASE_SECRET_KEY:'private-key',CREATOR_COOKIE_SECRET:'a'.repeat(48),CREATOR_HASH_SECRET:'b'.repeat(48)};
const id='00000000-0000-4000-8000-000000000001';
const state=(extra={})=>({v:1,kind:'paid_campaign',session:id,campaign:campaign.utm_campaign,content:campaign.utm_content,at:Date.now(),...extra});
const headers=(extra={})=>({host:'primalcore.gr',origin:'https://primalcore.gr','content-type':'application/json','user-agent':'Chrome','x-primal-analytics-consent':'granted',...extra});
const sessionCookie=(s=state())=>campaignCookie+'='+encrypt(s,env.CREATOR_COOKIE_SECRET);
async function call(handler,{method='POST',data,url='/',head={}}={}){const res={headers:{},setHeader(k,v){this.headers[k]=v},end(raw){this.raw=raw;try{this.data=JSON.parse(raw)}catch{}}};await handler({method,url,body:data,headers:headers(head)},res);return res;}
function fixture(extra={}){const calls=[];return {env,calls,fetchImpl:async(u,i)=>{calls.push({u,i,body:JSON.parse(i.body||'null')});if(u.includes('/auth/v1/user'))return Response.json({id});if(u.includes('creator_admin_role'))return Response.json(extra.role===undefined?'owner':extra.role);if(u.includes('paid_campaign_report'))return Response.json({landing_visit:100,quiz_start:60,quiz_complete:40,email_registration:10,early_access_signup:5});return Response.json({ok:true,inserted:true});}};}
test('paid capture accepts only exact campaign, encrypts one short session and never returns its identifier',async()=>{
 const f=fixture(),h=createPaidCampaignHandler(f);const r=await call(h,{data:{action:'capture',campaign}});assert.equal(r.statusCode,200);assert.equal(r.data.active,true);assert.match(r.headers['Set-Cookie'],/Max-Age=1800; HttpOnly; Secure; SameSite=Lax/);assert.equal(f.calls.length,0);assert(!r.raw.includes('session'));assert(!r.raw.includes('visitor'));assert(exactCampaign(campaign));
 const value=r.headers['Set-Cookie'].split(';')[0].split('=')[1],decoded=decryptValue(value,env.CREATOR_COOKIE_SECRET);assert.equal(decoded.kind,'paid_campaign');assert(!('visitor' in decoded));
 for(const c of [{...campaign,utm_content:'email@example.com'},{...campaign,utm_campaign:'other'}]){const bad=await call(h,{data:{action:'capture',campaign:c}});assert.equal(bad.data.active,false);assert.match(bad.headers['Set-Cookie'],/Max-Age=0/);}
 assert.equal((await call(h,{data:{action:'capture',campaign:{...campaign,email:'private'}}})).statusCode,400);
});
test('consent denial, previews, bots, internal/admin traffic and cross-site calls cannot create identifiers or count',async()=>{
 const f=fixture(),h=createPaidCampaignHandler(f);
 for(const head of [{'x-primal-analytics-consent':''},{'user-agent':'facebookexternalhit'},{'sec-purpose':'prefetch'},{'x-primal-campaign-exclude':'1'},{cookie:'__Host-pc_admin=staff'},{host:'preview.vercel.app',origin:'https://preview.vercel.app'}]){const r=await call(h,{head,data:{action:'capture',campaign}});assert.equal(r.statusCode,200);assert.equal(r.data.active,false);assert.match(r.headers['Set-Cookie'],/Max-Age=0/);}
 assert.equal((await call(h,{head:{origin:'https://attacker.test'},data:{action:'capture',campaign}})).statusCode,403);assert.equal(f.calls.length,0);
 const disabled=await call(createPaidCampaignHandler({...f,env:{...env,PAID_CAMPAIGN_TRACKING_ENABLED:'false'}}),{data:{action:'capture',campaign}});assert.equal(disabled.data.active,false);assert.equal(f.calls.length,0);
 const preview=createPaidCampaignHandler({...f,env:{...env,VERCEL_ENV:'preview'}});assert.equal((await call(preview,{data:{action:'capture',campaign}})).data.active,false);
});
test('direct visits retain the fixed session; expiry, tampering and creator cookies cannot become paid attribution',async()=>{
 const f=fixture(),old=state({at:Date.now()-60000}),cookie=sessionCookie(old);const r=await call(createPaidCampaignHandler(f),{data:{action:'capture'},head:{cookie}});assert(r.data.active);assert.match(r.headers['Set-Cookie'],/Max-Age=1740/);
 for(const cookie of [sessionCookie(state({at:Date.now()-campaignWindow-1})),sessionCookie(state({at:Date.now()+10000})),sessionCookie(state({kind:'creator'})),sessionCookie()+'tampered'])assert.equal(await resolvePaid({headers:headers({cookie})},f),null);
 const gone=await call(createPaidCampaignHandler({env:{}}),{method:'DELETE',head:{'x-primal-analytics-consent':''}});assert.equal(gone.statusCode,200);assert.match(gone.headers['Set-Cookie'],/Max-Age=0/);
});
test('public client stages are bounded and cannot forge conversions, answers or private metadata',async()=>{
 const f=fixture(),h=createPaidCampaignHandler(f),head={cookie:sessionCookie()};
 for(const name of ['landing_visit','quiz_start','quiz_complete'])assert.equal((await call(h,{head,data:{action:'event',name}})).statusCode,200);
 for(const data of [{action:'event',name:'email_registration'},{action:'event',name:'early_access_signup'},{action:'event',name:'quiz_complete',answers:[1],email:'private@example.com'}])assert.equal((await call(h,{head,data})).statusCode,400);
 assert.equal(f.calls.length,3);for(const {body}of f.calls){assert(/^[a-f0-9]{64}$/.test(body.p_session_key));assert.equal(body.p_lead_key,null);assert(!JSON.stringify(body).includes(id));}
});
test('private report requires provider authentication AND an enabled admin role; contains only aggregates',async()=>{
 const f=fixture(),h=createPaidCampaignHandler(f);assert.equal((await call(h,{method:'GET'})).statusCode,401);
 const head={cookie:'__Host-pc_admin=token'},r=await call(h,{method:'GET',head,url:'/?from=2026-12-01&to=2026-12-02'});assert.equal(r.statusCode,200);assert.equal(r.data.metrics[1].previous_stage_percent,60);assert.equal(r.data.metrics[2].previous_stage_percent,66.67);assert.equal(r.data.metrics[4].previous_stage,null);assert(!r.raw.includes('session_key'));assert(!r.raw.includes('email@example'));
 assert.equal((await call(createPaidCampaignHandler(fixture({role:null})),{method:'GET',head})).statusCode,403);
 for(const url of ['/?from=2026-02-31&to=2026-03-01','/?from=2026-01-01&to=2026-12-01'])assert.equal((await call(h,{method:'GET',head,url})).statusCode,400);
 assert.equal((await call(createPaidCampaignHandler({...f,env:{...env,PAID_CAMPAIGN_TRACKING_ENABLED:'false'}}),{method:'GET',head})).statusCode,200,'private historical report remains readable when recording is off');
 assert(reportMetrics({}).every(m=>m.from_landing_percent===null));
});
test('confirmed result-email receipt is required before paid conversion; failed receipt and withdrawn consent never count',async()=>{
 const {createSkinProfileHandler}=await import('../server/skin-profile.mjs'),{evaluate}=await import('../public/skin-profile/engine.mjs');const f=fixture(),calls=[];let receipt=true;
 const config={...f,env:{...env,SMTP_HOST:'smtp-gr.securemail.pro',SMTP_PORT:'465',SMTP_USER:'hello@primalcore.gr',SMTP_PASSWORD:'private',SKIN_PROFILE_RESEARCH_SCRIPT_URL:'https://script.google.com/macros/s/test/exec',SKIN_PROFILE_RESEARCH_SECRET:'private'},createTransport:()=>({sendMail:async()=>({accepted:['owned@example.com']}),close(){}}),limit:()=>({allowed:true}),fetchImpl:async(u,i)=>{calls.push({u,body:JSON.parse(i.body)});if(u.includes('script.google.com'))return Response.json({ok:receipt,sheetName:'Skin Profile Emails',spreadsheetId:'1ptOmDxONI9KD_rLRZp0xGsjJezsOyIP0H3gd5HgleRg',submissionId:id});return f.fetchImpl(u,i);}};
 const payload={action:'email',email:'owned@example.com',adult:true,deliveryConsent:true,submissionId:id,result:evaluate([0,0,3,0,0,0,2,0,0,0])},head={cookie:sessionCookie()};
 assert.equal((await call(createSkinProfileHandler(config),{head,data:payload})).statusCode,200);const event=calls.find(c=>c.u.includes('paid_campaign_record'));assert.equal(event.body.p_stage,'email_registration');assert(/^[a-f0-9]{64}$/.test(event.body.p_lead_key));assert(!JSON.stringify(event.body).includes('owned@example.com'));assert(!JSON.stringify(event.body).includes('BALANCE'));
 const offline={...config,fetchImpl:async(u,i)=>u.includes('paid_campaign_record')?new Response('{}',{status:503}):config.fetchImpl(u,i)};assert.equal((await call(createSkinProfileHandler(offline),{head,data:payload})).statusCode,200);
 calls.length=0;receipt=false;assert.equal((await call(createSkinProfileHandler(config),{head,data:payload})).statusCode,503);assert(!calls.some(c=>c.u.includes('paid_campaign_record')));
 calls.length=0;receipt=true;assert.equal((await call(createSkinProfileHandler(config),{head:{...head,'x-primal-analytics-consent':''},data:payload})).statusCode,200);assert(!calls.some(c=>c.u.includes('paid_campaign_record')));
});
test('Early Access counts only a confirmed NEW signup and enriches existing UTM fields without changing creator data',async()=>{
 const {createHandler}=await import('../netlify/functions/waitlist.mjs');let registration='new',confirmed=true;const f=fixture(),calls=[];
 const options={...f,env:{...env,GOOGLE_APPS_SCRIPT_URL:'https://script.google.com/macros/s/test/exec',WAITLIST_SHARED_SECRET:'private'},fetchImpl:async(u,i)=>{const body=JSON.parse(i.body);calls.push({u,body});if(u.includes('script.google.com'))return new Response(JSON.stringify({ok:confirmed,registration}));return f.fetchImpl(u,i);}};
 const event={httpMethod:'POST',headers:headers({accept:'application/json',cookie:sessionCookie()}),body:JSON.stringify({email:'controlled@example.com',consent:true,source:'primal-core-skin-profile'})};
 assert.equal((await createHandler(options)(event)).statusCode,200);assert.deepEqual(calls.find(c=>c.u.includes('script.google.com')).body.utm,{...campaign,utm_term:''});assert.equal(calls.find(c=>c.u.includes('paid_campaign_record')).body.p_stage,'early_access_signup');
 for(const existing of [true,false]){calls.length=0;registration=existing?'existing':'new';confirmed=existing;await createHandler(options)(event);assert(!calls.some(c=>c.u.includes('paid_campaign_record')));}
 calls.length=0;confirmed=true;registration='new';await createHandler(options)({...event,body:JSON.stringify({email:'controlled@example.com',consent:true,utm_source:'instagram',utm_medium:'creator',utm_campaign:'prelaunch',utm_content:'pc001_story'})});assert(!calls.some(c=>c.u.includes('paid_campaign_record')));
});

test('withdrawal clears cookies and writes only a short-lived revocation digest, not a marketing event',async()=>{const f=fixture(),h=createPaidCampaignHandler(f);const r=await call(h,{method:'DELETE',head:{cookie:sessionCookie(),'x-primal-analytics-consent':''}});assert.equal(r.statusCode,200);assert.match(r.headers['Set-Cookie'],/Max-Age=0/);assert.equal(f.calls.length,1);assert(f.calls[0].u.includes('paid_campaign_revoke'));assert.deepEqual(Object.keys(f.calls[0].body),['p_session_key']);assert(!JSON.stringify(f.calls[0].body).includes(id));});
