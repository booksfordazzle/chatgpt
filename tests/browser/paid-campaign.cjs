const assert=require('node:assert/strict');
const https=require('node:https'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const {chromium,webkit}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{
 const {createPaidCampaignHandler}=await import('../../api/paid-campaign.js');
 const {createSkinProfileHandler}=await import('../../server/skin-profile.mjs');
 const {createHandler}=await import('../../netlify/functions/waitlist.mjs');
 const campaign={utm_source:'meta',utm_medium:'paid_social',utm_campaign:'skin_profile_test_001',utm_content:'reel_01'};
 const env={PAID_CAMPAIGN_TRACKING_ENABLED:'true',VERCEL_ENV:'production',SUPABASE_URL:'https://test.supabase.co',SUPABASE_SECRET_KEY:'private',CREATOR_COOKIE_SECRET:'a'.repeat(48),CREATOR_HASH_SECRET:'b'.repeat(48),SMTP_HOST:'smtp-gr.securemail.pro',SMTP_PORT:'465',SMTP_USER:'hello@primalcore.gr',SMTP_PASSWORD:'private',SKIN_PROFILE_RESEARCH_SCRIPT_URL:'https://script.google.com/macros/s/test/exec',SKIN_PROFILE_RESEARCH_SECRET:'private',GOOGLE_APPS_SCRIPT_URL:'https://script.google.com/macros/s/test/exec',WAITLIST_SHARED_SECRET:'private',SKIN_PROFILE_RESEARCH_V2_ENABLED:'true'};
 let delayCapture=false,captureRequested=false,captureDelivered=false;
 let counts={},receipts=new Set(),leadReceipts=new Set(),revoked=new Set(),paidBodies=[],newLeads=new Set(),sheetsBodies=[];
 const reset=()=>{counts={};receipts=new Set();leadReceipts=new Set();revoked=new Set();paidBodies=[];newLeads=new Set();sheetsBodies=[];};
 const fetchImpl=async(u,i)=>{
  const b=JSON.parse(i.body||'null');
  if(u.includes('script.google.com')){sheetsBodies.push(b);if(b.action==='skin-profile-delivery-v1')return Response.json({ok:true,spreadsheetId:b.spreadsheetId,sheetName:'Skin Profile Emails',submissionId:b.submissionId});const existing=newLeads.has(b.email.toLowerCase());newLeads.add(b.email.toLowerCase());return Response.json({ok:true,registration:existing?'existing':'new'});}
  if(u.includes('/auth/v1/user'))return Response.json({id:'00000000-0000-4000-8000-000000000001'});
  if(u.includes('creator_admin_role'))return Response.json('owner');
  if(u.includes('paid_campaign_report'))return Response.json(counts);
  if(u.includes('paid_campaign_revoke')){revoked.add(b.p_session_key);return new Response(null,{status:204});}
  if(u.includes('paid_campaign_record')){paidBodies.push(b);const key=b.p_stage+':'+b.p_session_key,lead=b.p_stage+':'+b.p_lead_key;const inserted=!revoked.has(b.p_session_key)&&!receipts.has(key)&&(!b.p_lead_key||!leadReceipts.has(lead));if(inserted){receipts.add(key);if(b.p_lead_key)leadReceipts.add(lead);counts[b.p_stage]=(counts[b.p_stage]||0)+1;}return Response.json({ok:true,inserted});}
  throw Error('Unexpected test backend route');
 };
 const options={env,fetchImpl},paid=createPaidCampaignHandler(options),skin=createSkinProfileHandler({...options,limit:()=>({allowed:true}),createTransport:()=>({sendMail:async m=>({accepted:[m.to]}),close(){}})}),waitlist=createHandler(options);
 const root=path.resolve('public'),mime={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.woff2':'font/woff2','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.mp3':'audio/mpeg'};
 const certDir=await fs.mkdtemp(path.join(os.tmpdir(),'primal-paid-tls-'));execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-keyout',certDir+'/key.pem','-out',certDir+'/cert.pem','-days','1','-subj','/CN=localhost'],{stdio:'ignore'});
 const server=https.createServer({key:await fs.readFile(certDir+'/key.pem'),cert:await fs.readFile(certDir+'/cert.pem')},async(req,res)=>{try{
  // Test-only adapter: actual HTTPS localhost transport, production logical request context.
  req.headers.host='primalcore.gr';if(req.headers.origin)req.headers.origin='https://primalcore.gr';
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(pathname==='/api/paid-campaign'){if(req.method==='POST'){let raw='';for await(const chunk of req)raw+=chunk;req.body=raw;if(delayCapture&&JSON.parse(raw).action==='capture'){captureRequested=true;await new Promise(r=>setTimeout(r,300));}}await paid(req,res);if(delayCapture&&req.method==='POST'&&JSON.parse(req.body).action==='capture')captureDelivered=true;return;}
  if(pathname==='/api/skin-profile')return await skin(req,res);
  if(pathname==='/api/waitlist'){let body='';for await(const chunk of req)body+=chunk;const r=await waitlist({httpMethod:req.method,headers:req.headers,body});res.writeHead(r.statusCode,r.headers);return res.end(r.body);}
  if(pathname==='/analytics-config.js'){res.setHeader('Content-Type','application/javascript');return res.end("window.PrimalAnalyticsConfig={measurementId:'G-TEST12345',creatorEnabled:false,paidCampaignEnabled:true};");}
  const file=path.join(root,pathname==='/'?'index.html':pathname==='/skin-profile'?'skin-profile.html':pathname==='/admin/paid-campaign'?'admin/paid-campaign.html':pathname);if(!file.startsWith(root+path.sep))throw Error('path');res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(await fs.readFile(file));
 }catch{res.statusCode=404;res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='https://localhost:'+server.address().port;
 const browser=await (process.env.BROWSER==='webkit'?webkit:chromium).launch({headless:true});
 async function context(width){const ctx=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width,height:900},reducedMotion:'reduce',userAgent:'Mozilla/5.0 Chrome/131.0 Safari/537.36'});const requests=[],thirdParty=[];
  await ctx.route('**/*',async route=>{const r=route.request(),u=new URL(r.url());if(u.origin!==origin){thirdParty.push(u.origin);return route.fulfill({contentType:'application/javascript',body:''});}requests.push({path:u.pathname,method:r.method(),body:r.postData(),referrer:r.headers().referer});return route.continue();});return {ctx,requests,thirdParty};}
 const cookiePresent=async ctx=>(await ctx.cookies(origin)).some(c=>c.name==='__Host-pc_paid');
 const until=async(fn)=>{for(let n=0;n<100;n++){if(await fn())return;await new Promise(r=>setTimeout(r,25));}throw Error('Timed out waiting for fixture state');};
 try{
 for(const width of [390,1440]){
  reset();const {ctx,requests,thirdParty}=await context(width),p=await ctx.newPage();
  await p.goto(origin+'/skin-profile?'+new URLSearchParams({...campaign,email:'never-forward@example.com'}));await p.locator('#analytics-reject').click();assert(!(await cookiePresent(ctx)));assert.equal(requests.filter(r=>r.path==='/api/paid-campaign'&&r.method==='POST').length,0);
  await p.locator('.analytics-settings').click();await p.locator('#analytics-accept').click();await until(()=>counts.landing_visit===1);assert(await cookiePresent(ctx));assert(!(await p.evaluate(()=>document.cookie)).includes('__Host-pc_paid'));
  await p.locator('#profile-adult').check();await p.locator('#profile-start button').click();assert.equal(counts.quiz_start,undefined);
  const choices=[0,0,3,4,0,0,2,0,0,0];
  await p.locator('#question-content input').nth(choices[0]).check();await p.locator('[name=gender]').first().check();await p.locator('#question-next').click();await until(()=>counts.quiz_start===1);
  await p.goBack();await p.goForward();await p.reload();await p.locator('#question-title').waitFor();assert.equal(counts.landing_visit,1);assert.equal(counts.quiz_start,1);
  for(let i=1;i<choices.length;i++){await p.locator('#question-content input').nth(choices[i]).check();await p.locator('#question-next').click();}
  assert.equal(await p.locator('#result-title').count(),0);assert.equal(counts.quiz_complete,undefined);await p.reload();await p.locator('#result-gate-title').waitFor();
  await p.locator('#result-email').fill('owned@example.com');await p.locator('#result-email-form [name=deliveryConsent]').check();await p.locator('#result-email-form [name=waitlistConsent]').check();await p.locator('#result-email-form button').click();await until(()=>counts.email_registration===1&&counts.early_access_signup===1&&counts.quiz_complete===1);await p.locator('#result-title').waitFor();await p.reload();await p.locator('#result-title').waitFor();assert.equal(counts.quiz_complete,1);
  assert.deepEqual(Object.fromEntries(Object.keys(campaign).map(k=>[k,sheetsBodies.find(b=>b.email==='owned@example.com'&&!b.action).utm[k]])),campaign);
  assert(!JSON.stringify(paidBodies).includes('owned@example.com'));assert(!JSON.stringify(paidBodies).includes('BALANCE'));assert(!JSON.stringify(paidBodies).includes('answers'));assert(requests.filter(r=>r.path==='/api/paid-campaign').every(r=>!r.referrer));
  await p.goto(origin+'/');assert(await cookiePresent(ctx));const form=p.locator('.waitlist-form').first();await form.locator('[name=email]').fill('second@example.com');await form.locator('[name=consent]').check();await form.locator('button[type=submit]').click();await p.waitForURL(/thanks/);assert.equal(counts.early_access_signup,1,'one stage per session');
  const peer=await ctx.newPage();await peer.goto(origin+'/skin-profile?'+new URLSearchParams(campaign));await peer.locator('#profile-landing').waitFor();const before=JSON.stringify(counts);await p.locator('.analytics-settings').click();await p.locator('#analytics-reject').click();await until(async()=>!(await cookiePresent(ctx)));await until(async()=>Object.keys(await peer.evaluate(()=>PrimalPaidCampaign.headers())).length===0);await peer.evaluate(()=>PrimalPaidCampaign.trackOnce('quiz_start'));await peer.close();await p.goto(origin+'/skin-profile?'+new URLSearchParams(campaign)+'#result');await p.locator('#result-title').waitFor();assert.equal(JSON.stringify(counts),before);assert(!(await cookiePresent(ctx)));
  assert(!thirdParty.some(v=>/facebook/.test(v)));const ga=await p.evaluate(()=>dataLayer.filter(v=>v[0]==='event').map(v=>Array.from(v)));assert(!JSON.stringify(ga).includes('skin_profile_test_001'));
  await ctx.addCookies([{name:'__Host-pc_admin',value:'fixture-admin',url:origin,secure:true,httpOnly:true,sameSite:'Strict'}]);await p.goto(origin+'/admin/paid-campaign');await p.locator('#campaign-rows tr').first().waitFor();assert.equal(await p.locator('#campaign-rows tr').count(),5);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert(!(await p.locator('#campaign-rows').textContent()).includes('owned@example.com'));await ctx.close();console.log('PASS paid full funnel, consent, refresh/back, confirmed receipts, UTMs, withdrawal and private report',width);
 }
 reset();const internal=await context(390),p=await internal.ctx.newPage();await p.goto(origin+'/skin-profile?'+new URLSearchParams({...campaign,pc_internal:'1'}));await p.locator('#analytics-accept').click();await p.locator('#profile-adult').check();await p.locator('#profile-start button').click();assert(!(await cookiePresent(internal.ctx)));assert.equal(internal.requests.filter(r=>r.path==='/api/paid-campaign'&&r.method==='POST').length,0);assert.deepEqual(counts,{});await internal.ctx.close();
 console.log('PASS internal test marker creates no paid identifier or events');
 reset();const race=await context(390);delayCapture=true;captureRequested=false;captureDelivered=false;
 const rp=await race.ctx.newPage();await rp.goto(origin+'/skin-profile?'+new URLSearchParams(campaign));await rp.locator('#analytics-accept').click();await until(()=>captureRequested);await rp.locator('.analytics-settings').click();await rp.locator('#analytics-reject').click();await until(()=>captureDelivered&&race.requests.filter(r=>r.path==='/api/paid-campaign'&&r.method==='DELETE').length>=4);await until(async()=>!(await cookiePresent(race.ctx)));assert.deepEqual(counts,{});await race.ctx.close();console.log('PASS consent withdrawal racing a pending capture leaves no cookie or events');

 }finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));await fs.rm(certDir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exit(1)});
