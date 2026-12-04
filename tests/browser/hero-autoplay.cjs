const playwright=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const engine=process.env.BROWSER_ENGINE||'chromium';
const browserType=playwright[engine];
const assert=require('node:assert/strict');
const base=process.env.BASE_URL||'http://localhost:8080';
async function state(page){
 return page.locator('.hero-film').evaluate(scene=>{
  const title=scene.querySelector('#hero-title'),signup=scene.querySelector('.hero-signup');
  const box=element=>{const rectangle=element.getBoundingClientRect();return [rectangle.x,rectangle.y,rectangle.width,rectangle.height];};
  return {title:Number(getComputedStyle(title).opacity),signup:Number(getComputedStyle(signup).opacity),inert:signup.inert,
   titlePosition:box(title),signupPosition:box(signup)};
 });
}
(async()=>{
 const browser=await browserType.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:engine==='chromium'?['--no-sandbox']:[],timeout:20000});
 console.log('Browser:',process.env.BROWSER_NAME||engine,browser.version());
 for(const width of[390,1440])for(const lang of['','/en/']){
  const context=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width,height:844},...(engine!=='firefox'?{isMobile:width<761}:{}),hasTouch:width<761});const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+lang);await page.waitForFunction(()=>{const v=document.querySelector('[data-film]');return v.readyState>=2&&!v.paused&&v.currentTime>.05});await page.evaluate(()=>document.fonts.ready);
  const video=page.locator('[data-film]');const src=await video.getAttribute('src');assert(src.includes(width<761?'hero-loop-mobile.':'hero-loop-desktop.'));
  assert.equal(await video.evaluate(v=>v.loop&&v.muted&&v.playsInline),true);
  const geometry=await page.locator('.hero-film').evaluate(s=>({height:s.offsetHeight,stage:s.querySelector('.hero-sticky').offsetHeight,position:getComputedStyle(s.querySelector('.hero-sticky')).position}));assert.equal(geometry.height,geometry.stage);assert.equal(geometry.position,'relative');
  await video.evaluate(v=>{const descriptor=Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype,'currentTime');v.scrollSeekWrites=0;Object.defineProperty(v,'currentTime',{configurable:true,get(){return descriptor.get.call(this)},set(value){this.scrollSeekWrites++;descriptor.set.call(this,value)}})});await page.evaluate(()=>scrollTo({top:100,behavior:'instant'}));await page.waitForTimeout(120);assert.equal(await video.evaluate(v=>v.scrollSeekWrites),0,'scroll must not seek video');await video.evaluate(v=>delete v.currentTime);await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
  const before=await state(page);
  assert(before.title===1&&before.signup===1&&!before.inert,JSON.stringify(before));
  await page.waitForTimeout(650);
  assert.deepEqual(await state(page),before,'hero content should stay in place during playback');
  await page.locator('.hero-signup [name=email]').fill('hero-test@example.invalid');
  await video.evaluate(async v=>{v.currentTime=v.duration-.1;v.playbackRate=3;await v.play()});await page.waitForFunction(()=>document.querySelector('[data-film]').currentTime<2);const afterLoop=await state(page);assert(afterLoop.title===1&&afterLoop.signup===1&&!afterLoop.inert);assert.equal(await page.locator('.hero-signup [name=email]').inputValue(),'hero-test@example.invalid');
  await page.locator('[data-hero-toggle]').click();assert.equal(await video.evaluate(v=>v.paused),true);await page.locator('[data-hero-toggle]').click();await page.waitForFunction(()=>!document.querySelector('[data-film]').paused);
  if(process.env.SCREENSHOT_DIR)await page.screenshot({path:`${process.env.SCREENSHOT_DIR}/hero-autoplay-signup-${width}-${lang?'en':'el'}.png`});
  if(width===1440&&!lang){
    await page.setViewportSize({width:390,height:844});
    await page.waitForFunction(()=>{const v=document.querySelector('[data-film]');return v.currentSrc.includes('hero-loop-mobile.')&&!v.paused});
    assert.equal(await page.locator('.hero-signup [name=email]').inputValue(),'hero-test@example.invalid');assert((await state(page)).signup>.99);
    await page.setViewportSize({width:1440,height:844});
    await page.waitForFunction(()=>{const v=document.querySelector('[data-film]');return v.currentSrc.includes('hero-loop-desktop.')&&!v.paused});
  }
  await page.locator('.hero-signup [name=consent]').check();let payload;await page.route('**/api/waitlist',async r=>{payload=r.request().postDataJSON();await r.fulfill({status:503,contentType:'application/json',body:'{"ok":false}'})});await page.locator('.hero-signup button[type=submit]').click();await page.locator('.hero-signup .form-status.error').waitFor();assert.equal(payload.source,'primal-core-hero');assert.equal(payload.consent,true);assert.equal(await page.locator('.hero-signup [name=email]').inputValue(),'hero-test@example.invalid');
  assert.deepEqual(errors,[]);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);console.log('PASS autoplay, nonsticky layout, stationary title and signup across loop, pause and mocked form:',width,lang||'el');await context.close();
 }
 // Native autoplay remains authoritative if a competing play() rejects later.
 {
  const context=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:1440,height:844}});const page=await context.newPage();
  await page.addInitScript(()=>{const play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){return this.hasAttribute('data-film')?new Promise((_resolve,reject)=>setTimeout(()=>reject(new DOMException('competing play','AbortError')),500)):play.call(this)}});
  await page.goto(base);await page.waitForFunction(()=>{const v=document.querySelector('[data-film]');return !v.paused&&v.currentTime>.8});
  assert.equal((await state(page)).title,1);console.log('PASS native autoplay survives rejected competing play');await context.close();
 }
 // Blocked autoplay keeps the full content visible through playback recovery.
 for(const preserveInput of [false,true]){
  const context=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:1440,height:844}});const page=await context.newPage();
  await page.addInitScript(()=>{window.allowHeroPlayback=false;const autoplay=Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype,'autoplay');Object.defineProperty(HTMLMediaElement.prototype,'autoplay',{get:autoplay.get,set(value){autoplay.set.call(this,this.hasAttribute('data-film')&&!window.allowHeroPlayback?false:value)}});const play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){return this.hasAttribute('data-film')&&!window.allowHeroPlayback?Promise.reject(new DOMException('blocked','NotAllowedError')):play.call(this)}});
  await page.goto(base);assert.equal((await state(page)).signup,1);
  assert.equal(await page.locator('[data-film]').evaluate(v=>getComputedStyle(v).opacity),'1','The poster-backed video must be visible before playback');
  if(preserveInput){await page.locator('.hero-signup [name=email]').fill('preserve@example.invalid')}
  await page.evaluate(()=>window.allowHeroPlayback=true);await page.locator('[data-hero-toggle]').click();
  await page.waitForFunction(()=>!document.querySelector('[data-film]').paused);
  if(preserveInput){assert((await state(page)).signup>.99);assert.equal(await page.locator('.hero-signup [name=email]').inputValue(),'preserve@example.invalid')}
  else{assert.equal((await state(page)).title,1)}
  console.log('PASS autoplay fallback recovery and dedicated play toggle; preserve input:',preserveInput);await context.close();
 }
 for(const scenario of['failed','blocked','reduced','no-js']){
  const context=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:390,height:700},reducedMotion:scenario==='reduced'?'reduce':'no-preference',javaScriptEnabled:scenario!=='no-js'});const page=await context.newPage();
  if(scenario==='failed')await page.route(/\/hero-loop-mobile\.(mp4|webm)(\?|$)/,r=>r.abort());
  if(scenario==='blocked')await page.addInitScript(()=>{const autoplay=Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype,'autoplay');Object.defineProperty(HTMLMediaElement.prototype,'autoplay',{get:autoplay.get,set(value){autoplay.set.call(this,this.hasAttribute('data-film')?false:value)}});const original=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){return this.hasAttribute('data-film')?Promise.reject(new DOMException('blocked','NotAllowedError')):original.call(this)}});
  await page.goto(base);
  const fallback=await state(page);
  assert(fallback.title===1&&fallback.signup===1);
  assert.equal(await page.locator('.hero-signup').evaluate(f=>f.inert),false);assert(await page.locator('.hero-signup [name=email]').isVisible());console.log('PASS readable poster/form fallback:',scenario);await context.close();
 }
 await browser.close();
})().catch(error=>{console.error(error);process.exit(1)});
