import test, {after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,access,readdir,mkdtemp,rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {aiCrawlers,discoveryPages,homeContent,plainText} from '../scripts/geo.mjs';
import {canonicalPath} from '../site.config.mjs';

// Build once: assertions target deployable output, including source-derived content.
const output=await mkdtemp('/tmp/primal-geo-');
execFileSync(process.execPath,['scripts/build.mjs'],{env:{...process.env,OUTPUT_DIR:output}});
after(()=>rm(output,{recursive:true,force:true}));
const load=file=>readFile(output+'/'+file,'utf8');
const graph=html=>[...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(([,s])=>{const d=JSON.parse(s);return d['@graph']||[d]});

test('AI discovery explicitly permits requested agents and advertises the actual sitemap',async()=>{
 const robots=await load('robots.txt');
 for(const bot of aiCrawlers){const group=robots.split(/\n\s*\n/).find(g=>g.startsWith(`User-agent: ${bot}\n`));assert(group?.includes('Allow: /'),bot)}
 assert(robots.trimEnd().endsWith('Sitemap: https://primalcore.gr/sitemap.xml'));
 const sitemap=await load('sitemap.xml');
 for(const relative of ['index.html','en/index.html','blog/index.html','en/blog/index.html',...discoveryPages]){
  assert(sitemap.includes(`<loc>https://primalcore.gr${canonicalPath(relative)}</loc>`),relative);
  assert.doesNotMatch(await load(relative),/<meta\b(?=[^>]*name="robots")(?=[^>]*content="[^"]*noindex)/);
 }
 for(const relative of ['thanks.html','en/thanks.html','systatika.html','en/ingredients.html']){
  assert(!sitemap.includes(`<loc>https://primalcore.gr${canonicalPath(relative)}</loc>`));
  assert.match(await load(relative),/<meta\b(?=[^>]*name="robots")(?=[^>]*content="[^"]*noindex)/);
 }
});

test('prelaunch homepages retain bilingual FAQ and brand schema without Product snippet markup',async()=>{
 for(const [relative,lang]of [['index.html','el'],['en/index.html','en']]){
  const html=await load(relative),nodes=graph(html),source=await readFile('public/'+relative,'utf8');
  for(const type of ['Organization','Brand','WebSite','WebPage','FAQPage'])assert.equal(nodes.filter(n=>n['@type']===type).length,1,type);
  assert.equal(nodes.find(n=>n['@type']==='WebPage').inLanguage,lang);
  const faq=nodes.find(n=>n['@type']==='FAQPage');assert.equal(faq.inLanguage,lang);
  assert.deepEqual(faq.mainEntity.map(q=>({title:q.name,text:q.acceptedAnswer.text})),homeContent(source).faq);
  assert(!nodes.some(n=>n['@type']==='Product'));
  assert(!JSON.stringify(nodes).includes('/#product'),'No dangling Product references');
  assert.equal(nodes.find(n=>n['@type']==='WebPage').about['@id'],'https://primalcore.gr/#organization');
  assert(!JSON.stringify(nodes).match(/\"(?:offers|price|aggregateRating|review)\"\s*:/),'No fabricated purchasing or review fields');
  await access('public'+new URL(nodes.find(n=>n['@type']==='Organization').logo.url).pathname);
  const body=s=>s.slice(s.indexOf('<body')).replace(/href="[^"]*"/g,'href=""');assert.equal(body(html),body(source),'Only pre-existing clean-route link rebasing may differ in the body');
 }
});

test('LLM Markdown includes every current bilingual benefit, ingredient and FAQ and only real local URLs',async()=>{
 const full=await load('llms-full.txt'),summary=await load('llms.txt');
 assert(summary.startsWith("# PRIMAL CORE — 5-Ingredient Natural Face Balm (Beef Tallow & Chios Mastic)"));
 for(const relative of ['index.html','en/index.html']){
  const content=homeContent(await readFile('public/'+relative,'utf8'));
  for(const item of [...content.benefits,...content.ingredients,...content.faq])assert(full.includes(`### ${item.title}\n\n${item.text}`),item.title);
 }
 for(const [,url]of (summary+full).matchAll(/\]\((https:\/\/primalcore\.gr[^)]*)\)/g)){
  const pathname=new URL(url).pathname;
  await access(output+(pathname==='/'?'/index.html':pathname==='/en'?'/en/index.html':pathname.endsWith('.txt')||pathname.endsWith('.xml')?pathname:['/blog','/en/blog'].includes(pathname)?pathname+'/index.html':pathname+'.html'));
 }
 assert(!summary.includes('/history'));assert(!/<(?:div|svg|script|style)\b/.test(full));
 assert.equal(plainText('<h3>A &amp; B</h3><svg><path/></svg>'),'A & B');
});

test('all generated pages have parseable, unique global schema without changing their body',async()=>{
 async function walk(dir){for(const e of await readdir(dir,{withFileTypes:true})){const p=dir+'/'+e.name;if(e.isDirectory())await walk(p);else if(p.endsWith('.html')){
  const html=await readFile(p,'utf8'),nodes=graph(html);assert.equal(nodes.filter(n=>n['@type']==='Organization').length,1,p);assert.equal(new Set(nodes.map(n=>n['@id'])).size,nodes.length,p);
  const relative=p.slice(output.length+1);
  const source=await readFile('public/'+(relative==='admin/campaign.html'?'admin/creators.html':relative),'utf8');
  // Navigation is rebased for clean routes by the pre-existing build; text must remain identical.
  assert.equal(plainText(html.slice(html.indexOf('<body'))),plainText(source.slice(source.indexOf('<body'))),p);
 }}}
 await walk(output);
});

test('all public bilingual blog articles are indexable and included in the sitemap',async()=>{
 const sitemap=await load('sitemap.xml');
 for(const dir of ['blog','en/blog'])for(const name of await readdir('public/'+dir)){
  if(!name.endsWith('.html')||name==='index.html')continue;
  const relative=dir+'/'+name,html=await load(relative);
  assert.doesNotMatch(html,/noindex/i,relative);
  assert(sitemap.includes(`<loc>https://primalcore.gr${canonicalPath(relative)}</loc>`),relative);
 }
});
test('organization identity and default-language alternates use confirmed public values',async()=>{
 for(const relative of ['index.html','en/index.html','about.html','en/about.html']){
  const html=await load(relative),organization=graph(html).find(n=>n['@type']==='Organization');
  assert.equal(organization.legalName,'MMTX E.E');
  assert.deepEqual(organization.sameAs,['https://www.instagram.com/primalcore.gr/','https://www.facebook.com/primalcore.gr/']);
  const greek=html.match(/<link\b(?=[^>]*hreflang="el")(?=[^>]*href="([^"]+)")[^>]*>/)?.[1];
  const fallback=html.match(/<link\b(?=[^>]*hreflang="x-default")(?=[^>]*href="([^"]+)")[^>]*>/)?.[1];
  assert(greek);assert.equal(fallback,greek);
 }
 const story=await load('about.html');
 assert.doesNotMatch(story,/<h[1-6]\b|class="history-navigation"/);
 assert(story.includes('<strong>οι σύγχρονες ρουτίνες skincare έχουν γίνει υπερβολικά πολύπλοκες.</strong><br/>'));
 assert(story.includes('<strong>Να ξέρεις τι βάζεις στο δέρμα σου. Και γιατί.</strong>'));
 assert(!story.includes('μπώ'));
 for(const relative of ['en/about.html','philosophy.html','en/philosophy.html']){
  const html=await load(relative);assert.equal([...html.matchAll(/<h1\b/g)].length,1,relative);assert.match(html,/<h2[^>]*class="chapter-title"/);assert(!html.includes('μπώ'));
 }
});

test('homepage guide discovery, article social artwork and breadcrumbs remain consistent',async()=>{
 for(const prefix of ['', 'en/']){
  const home=await load(prefix+'index.html');
  const section=home.match(/<section class="home-guides wrap"[\s\S]*?<\/section>/)?.[0];assert(section);assert.equal([...section.matchAll(/<a\b/g)].length,3);
  for(const [,href] of section.matchAll(/href="([^"]+)"/g))assert(!href.includes('?')&&!href.includes('#'));
  const listing=await load(prefix+'blog/index.html');
  for(const [,body]of listing.matchAll(/<article>([\s\S]*?)<\/article>/g))assert.match(body,/<img\b[^>]*alt=""/);
 }
 const {articleSocialImages}=await import('../scripts/social-previews.mjs');
 assert.equal(Object.keys(articleSocialImages).length,16);
 for(const [relative,image]of Object.entries(articleSocialImages)){
  const html=await load(relative);assert(html.includes(`property="og:image" content="https://primalcore.gr${image}"`));assert(html.includes('property="og:image:width" content="1200"'));assert(html.includes('property="og:image:height" content="630"'));
  const png=await readFile('public'+image);assert.equal(png.readUInt32BE(16),1200);assert.equal(png.readUInt32BE(20),630);
  const breadcrumbs=graph(html).filter(n=>n['@type']==='BreadcrumbList');assert.equal(breadcrumbs.length,1);assert.deepEqual(breadcrumbs[0].itemListElement.map(n=>n.position),[1,2,3]);assert.equal(breadcrumbs[0].itemListElement[2].item,'https://primalcore.gr'+canonicalPath(relative));
 }
 const guide=await load('odigos/tallow-gia-prosopo.html');assert.equal(graph(guide).find(n=>n['@type']==='BlogPosting').dateModified,'2026-11-30');
 assert.match(await load('blog/index.html'),/tallow-gia-prosopo[\s\S]*?datetime="2026-11-30">30 Νοεμβρίου 2026/);
 assert.equal(graph(guide).find(n=>n['@type']==='BlogPosting').datePublished,undefined,'Do not invent an unknown publication date');
});
