const assert=require('node:assert/strict');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{const browser=await chromium.launch({args:['--no-sandbox']});
for(const [width,height] of [[320,568],[390,700],[1440,1000]])for(const declines of [false,true]){
 const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'}),requests=[];
 await page.route('**/api/skin-profile',r=>{if(r.request().method()==='GET')return r.fulfill({json:{researchV2:true,email:true,analytics:false}});if(r.request().postDataJSON().action==='research-v2')requests.push(r.request().postDataJSON());return r.fulfill({json:{ok:true}})});
 await page.goto('http://localhost:8097/skin-profile');if(await page.locator('#analytics-reject').isVisible())await page.locator('#analytics-reject').click();
 await page.locator('#profile-adult').check();await page.locator('#profile-start button').click();
 for(let i=0;i<10;i++){await page.locator('#question-content [name=answer]').first().check();if(i===0)await page.locator('[name=gender]').first().check();await page.locator('#question-next').click()}
 await page.locator('#result-email').fill('research-fixture@example.com');await page.locator('[name=deliveryConsent]').check();await page.locator('#result-email-form button').click();await page.locator('#result-title').waitFor();
 await page.locator('#product-interest').click();assert(await page.locator('.profile-consumer-label').isVisible());
 for(let i=0;i<3;i++){await page.locator('[name=research-answer]').first().check();await page.locator('#research-next').click()}
 assert((await page.locator('#research-title').textContent()).includes('Γνώριζες'));await page.locator('[name=research-answer][value="3"]').check();await page.locator('#research-next').click();
 await page.locator('[name=research-answer]').first().check();await page.locator('#research-next').click();
 assert((await page.locator('#research-title').textContent()).includes('προβλημάτιζε'));
 await page.locator('#research-next').click();assert((await page.locator('#research-status').textContent()).includes('μία έως τρεις'));
 for(const n of[0,1,2])await page.locator(`[name=research-answer][value="${n}"]`).check();
 await page.locator('[name=research-answer][value="3"]').click();assert.equal(await page.locator('[name=research-answer][value="3"]').isChecked(),false);
 assert.equal(await page.locator('[name=research-answer]:checked').count(),3);
 await page.locator('[name=research-answer][value="8"]').check();assert.equal(await page.locator('[name=research-answer]:checked').count(),1);
 await page.locator('[name=research-answer][value="9"]').check();assert.equal(await page.locator('[name=research-answer][value="8"]').isChecked(),false);
 await page.locator('[name=research-answer][value="0"]').check();await page.locator('[name=research-answer][value="4"]').check();
 await page.reload();await page.locator('#research-title').waitFor();assert.equal(await page.locator('[name=research-answer]:checked').count(),3);
 const box=await page.locator('#research-next').boundingBox();assert(box.y>=0&&box.y+box.height<=height,'navigation remains visible');
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 if(!declines)await page.screenshot({path:`/tmp/consumer-research-${width}.png`});
 await page.locator('#research-next').click();await page.locator(`[name=research-answer][value="${declines?6:0}"]`).check();
 if(declines){await page.locator('#research-next').click();assert((await page.locator('#research-title').textContent()).includes('βασικός λόγος'));await page.locator('[name=research-answer]').first().check()}
 await page.locator('#research-next').click();assert.equal(requests.length,0);await page.locator('[name=consent]').check();await page.locator('#research-next').click();await page.locator('#research-return').waitFor();
 assert.equal(requests.length,1);assert.equal(requests[0].awareness,3);assert.deepEqual([...requests[0].concerns].sort((a,b)=>a-b),[0,4,9]);assert.equal(requests[0].reason,declines?0:null);assert.equal(requests[0].consent,true);
 if(width===390&&!declines){
  await page.locator('#research-return').click();const title=await page.locator('#result-title').textContent();
  await page.evaluate(async()=>{const {questions,researchQuestions}=await import('/skin-profile/questions.mjs');const state=structuredClone(history.state);state.primal.schema=JSON.stringify([questions,researchQuestions.filter(q=>!['awareness','concerns'].includes(q.id))]);delete state.primal.researchSchema;state.primal.researchAnswers=Array(6).fill(null);history.replaceState(state,'',location.href);});
  await page.reload();await page.locator('#result-title').waitFor();assert.equal(await page.locator('#result-title').textContent(),title,'Existing result survives the research schema upgrade');
 }
 await page.close();console.log('PASS consumer research, reload, max/exclusive, consent, branch and payload',width,declines);
}
await browser.close();})().catch(e=>{console.error(e);process.exit(1)});
