const assert=require('node:assert/strict');
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{const browser=await chromium.launch({args:['--no-sandbox']});try{
 for(const language of['','en/'])for(const [width,height,motion]of[[320,700,'reduce'],[390,844,'reduce'],[768,900,'reduce'],[1440,900,'reduce'],[2560,1080,'reduce'],[390,700,'no-preference'],[1440,900,'no-preference'],[1440,600,'no-preference']]){
  const page=await browser.newPage({viewport:{width,height},reducedMotion:motion});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://localhost:8097/'+language+'philosophy.html');await page.locator('#analytics-reject').click();
  for(const id of['origin','manifesto']){const section=page.locator('#'+id);await section.scrollIntoViewIfNeeded();const image=section.locator('.chapter-image');await image.evaluate(async n=>{await n.decode();});const content=await section.locator('.chapter-content').boundingBox(),photo=await image.boundingBox();assert(photo.width>200&&photo.height>150);assert(content.width>=Math.min(240,width-40));
   if(width>900){assert(id==='origin'?content.x+content.width+40<=photo.x:photo.x+photo.width+40<=content.x,'Desktop alternates image and text with a clear gap');}
   else{assert(id==='origin'?content.y+content.height+39<=photo.y:photo.y+photo.height+39<=content.y,'Mobile uses non-overlapping rows in authored reading order');}
  }
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No horizontal overflow');assert(await page.locator('#manifesto .button').isVisible());assert.equal(await page.locator('main h1').count(),1);assert.deepEqual(errors,[]);const margin=await page.locator('#complexity').evaluate(n=>parseFloat(getComputedStyle(n).marginTop));assert(margin>=96);
  if(motion==='reduce'&&[390,1440].includes(width)){await page.locator('#origin').scrollIntoViewIfNeeded();await page.screenshot({path:`/tmp/philosophy-rhythm-${language?'en':'el'}-${width}.png`,fullPage:true});}
  await page.close();console.log('PASS philosophy alternation, spacing, images, CTA, reading order, motion, overflow',language||'el',width,height,motion);
 }
 const nojs=await browser.newPage({javaScriptEnabled:false,viewport:{width:390,height:844}});await nojs.goto('http://localhost:8097/philosophy.html');assert(await nojs.locator('#manifesto .button').isVisible());assert.equal(await nojs.locator('main h1').count(),1);await nojs.close();console.log('PASS no-JavaScript reading and CTA');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});
