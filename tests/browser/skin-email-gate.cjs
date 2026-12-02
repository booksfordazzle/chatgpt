const assert=require('node:assert/strict');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{const browser=await chromium.launch({args:['--no-sandbox']});try{
 for(const width of [390,1440]){
  const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});let mode='failure',posts=0;const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/analytics-config.js',r=>r.fulfill({contentType:'application/javascript',body:"window.PrimalAnalyticsConfig={measurementId:'G-TEST12345'};"}));
  await page.route('https://www.googletagmanager.com/**',r=>r.fulfill({contentType:'application/javascript',body:''}));
  await page.route('**/api/skin-profile',async r=>{if(r.request().method()==='GET')return r.fulfill({json:{email:true,researchV2:true,analytics:false}});const d=r.request().postDataJSON();if(d.action!=='email')return r.fulfill({json:{ok:true}});posts++;await new Promise(resolve=>setTimeout(resolve,150));return r.fulfill({status:mode==='success'?200:503,json:mode==='success'?{ok:true,status:'accepted_and_saved'}:{ok:false,code:mode==='partial'?'email_accepted_storage_unconfirmed':'send_unconfirmed'}});});
  await page.goto('http://localhost:8097/skin-profile');await page.locator('#analytics-accept').click();await page.locator('#profile-adult').check();await page.locator('#profile-save-consent').check();await page.locator('#profile-start button').click();
  for(let i=0;i<10;i++){await page.locator('#question-content [name=answer]').first().check();if(i===0)await page.locator('[name=gender]').first().check();await page.locator('#question-next').click();}
  const locked=async()=>{assert.equal(await page.locator('#result-title').count(),0);assert(await page.locator('#result-gate-title').isVisible());assert.equal(await page.evaluate(()=>dataLayer.filter(v=>v[0]==='event'&&v[1]==='quiz_complete').length),0);};
  await locked();await page.reload();await locked();await page.goBack();await page.goForward();await locked();await page.goto('http://localhost:8097/skin-profile#result');await locked();
  await page.locator('#result-email').fill('bad');await page.locator('[name=deliveryConsent]').check();await page.locator('#result-email-form button').click();assert.equal(posts,0);await locked();
  await page.locator('#result-email').fill('fixture@example.com');await page.locator('#result-email-form button').click();await page.waitForFunction(()=>document.querySelector('#result-email-status').textContent.includes('Δεν επιβεβαιώθηκε'));await locked();assert.equal(await page.locator('#result-email').inputValue(),'fixture@example.com');
  mode='partial';await page.locator('#result-email-form button').click();await page.waitForFunction(()=>document.querySelector('#result-email-status').textContent.includes('καταχώριση'));await locked();
  mode='success';await page.screenshot({path:`/tmp/skin-email-gate-${width}.png`,fullPage:true});await page.locator('#result-email-form button').click();await locked();await page.locator('#result-title').waitFor();assert.equal(await page.locator('[name=waitlistConsent]').isChecked(),false);assert.equal(await page.evaluate(()=>dataLayer.filter(v=>v[0]==='event'&&v[1]==='quiz_complete').length),1);
  await page.reload();await page.locator('#result-title').waitFor();assert.equal(await page.evaluate(()=>dataLayer.filter(v=>v[0]==='event'&&v[1]==='quiz_complete').length),0);assert.equal(posts,3);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);
  // Removing the delivery unlock (including old restored result snapshots) fails closed.
  await page.evaluate(()=>{for(const key of Object.keys(sessionStorage))if(key.startsWith('primal-result-unlocked:'))sessionStorage.removeItem(key);});await page.reload();await locked();
  await page.close();console.log('PASS email gate: DOM exclusion, invalid/failing/partial requests, refresh/back/hash, confirmed unlock, optional marketing, completion dedupe',width);
 }
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});
