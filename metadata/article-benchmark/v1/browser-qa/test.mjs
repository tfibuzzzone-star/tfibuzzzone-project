import { chromium } from 'playwright';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const dir=dirname(fileURLToPath(import.meta.url));
const out=join(dir,'results');
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true});
const results=[];
const widths=[320,375,390,414,768,1024,1440,1920];
const root='#tfbz-article-excellence';
async function check(label,fn){try{await fn();results.push({label,pass:true})}catch(e){results.push({label,pass:false,error:String(e)})}}
for(const id of [5105,5122,5283]){
 const html=await readFile(join(dir,id+'.html'),'utf8');
 for(const width of widths){
  const context=await browser.newContext({viewport:{width,height:844},reducedMotion:'reduce',deviceScaleFactor:1});
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.route('**/*',async route=>{
    if(route.request().url()==='http://fixture.local/'+id) return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
    // Third-party resources deliberately blocked: not an asset, network or live-site performance test.
    return route.abort();
  });
  await page.goto('http://fixture.local/'+id);
  const prefix=id+' / '+width+'px / ';
  const noOverflow=async()=>{const m=await page.evaluate(()=>({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth}));assert.ok(m.sw<=m.cw+1,JSON.stringify(m))};
  await check(prefix+'initial horizontal overflow',noOverflow);
  await check(prefix+'one H1 and article landmark',async()=>{assert.equal(await page.locator(root+' h1').count(),1);assert.equal(await page.locator(root+' article').count(),1)});
  await check(prefix+'menu opens and Escape restores focus',async()=>{const button=page.locator('.az-open');await button.click();assert.equal(await page.locator('#az-menu').evaluate(e=>e.open),true);await page.keyboard.press('Escape');assert.equal(await page.locator('#az-menu').evaluate(e=>e.open),false);assert.equal(await button.evaluate(e=>e===document.activeElement),true)});
  await check(prefix+'search stays within viewport',async()=>{await page.locator('.az-search summary').click();const box=await page.locator('.az-search form').boundingBox();assert.ok(box&&box.x>=-1&&box.x+box.width<=width+1,JSON.stringify(box));await page.keyboard.press('Escape')});
  await check(prefix+'dark reading mode',async()=>{await page.locator('.az-theme').click();assert.equal(await page.locator(root).getAttribute('data-reading-theme'),'dark');const bg=await page.locator(root).evaluate(e=>getComputedStyle(e).backgroundColor);assert.equal(bg,'rgb(17, 18, 24)');await noOverflow();await page.locator('.az-theme').click()});
  await check(prefix+'200% reading size and horizontal reflow',async()=>{const read=page.locator('.az-reading');const base=await read.evaluate(e=>parseFloat(getComputedStyle(e).fontSize));const plus=page.locator('[data-az-size="1"]');for(let i=0;i<10;i++) await plus.click();const enlarged=await read.evaluate(e=>parseFloat(getComputedStyle(e).fontSize));assert.ok(enlarged>=base*1.95,{base,enlarged});await noOverflow()});
  await check(prefix+'local anchor targets and unique IDs',async()=>{const issues=await page.evaluate(()=>{const r=document.querySelector('#tfbz-article-excellence');const ids=[...r.querySelectorAll('[id]')].map(e=>e.id);return {duplicates:ids.filter((x,i)=>ids.indexOf(x)!==i),missing:[...r.querySelectorAll('a[href^="#"]')].map(a=>a.getAttribute('href').slice(1)).filter(x=>x&&!document.getElementById(x))}});assert.deepEqual(issues,{duplicates:[],missing:[]})});
  await check(prefix+'labelled search and copy fields',async()=>{for(const selector of ['#az-search-input','#az-manual-url']) assert.ok(await page.locator(selector).evaluate(e=>e.labels&&e.labels.length>0))});
  await check(prefix+'focus reading enters and exits',async()=>{const b=page.locator('.az-focus-mode');await b.click();assert.equal(await b.getAttribute('aria-pressed'),'true');assert.equal(await page.locator(root).evaluate(e=>e.hasAttribute('data-focus-reading')),true);assert.equal(await page.locator('.az-header').isVisible(),false);await page.keyboard.press('Escape');assert.equal(await b.getAttribute('aria-pressed'),'false');assert.equal(await page.locator('.az-header').isVisible(),true)});
  await check(prefix+'local save and removal',async()=>{const b=page.locator('.az-save');await b.click();assert.equal(await b.getAttribute('aria-pressed'),'true');assert.equal(await page.locator('.az-resume').isVisible(),true);await b.click();assert.equal(await b.getAttribute('aria-pressed'),'false');assert.equal(await page.locator('.az-resume').isVisible(),false)});
  if(id!==5283)await check(prefix+'TOC targets resolve and focus',async()=>{const toc=page.locator('.az-toc');if(!await toc.evaluate(e=>e.open))await toc.locator('summary').click();const a=toc.locator('a[href^="#"]').first();const target=await a.getAttribute('href');await a.click();assert.equal(await page.evaluate(()=>location.hash),target);assert.equal(await page.locator(target).evaluate(e=>e===document.activeElement),true)});
  await check(prefix+'no third-party video before explicit interaction',async()=>{assert.equal(await page.locator('.az-video-stage iframe').count(),0)});
  await check(prefix+'original share destinations have original URL',async()=>{const original=await page.locator('#az-manual-url').getAttribute('value');assert.ok(original.startsWith('https://tfibuzzzone.com/'));for(const a of await page.locator('.az-share a').all()){const href=await a.getAttribute('href');assert.ok(decodeURIComponent(href).includes(original),href);if(await a.getAttribute('target')==='_blank')assert.ok((await a.getAttribute('rel')).includes('noopener'))}});
  await check(prefix+'article language and accessible title',async()=>{assert.equal(await page.locator(root+' article').getAttribute('lang'),'en');const id=await page.locator(root+' article').getAttribute('aria-labelledby');assert.ok(id&&await page.locator('#'+id).count()===1)});
  if(id===5105)await check(prefix+'video opens only on request and closes',async()=>{const play=page.locator('.az-video-play');await play.click();const iframe=page.locator('.az-video-stage iframe');assert.equal(await iframe.count(),1);assert.ok((await iframe.getAttribute('src')).startsWith('https://www.youtube-nocookie.com/embed/'));await page.locator('.az-video-stop').click();assert.equal(await iframe.count(),0);assert.equal(await play.evaluate(e=>e===document.activeElement),true)});
  if(id===5122)await check(prefix+'trade table has accessible scroll region',async()=>{const t=page.locator('.az-reading .az-trade-table').first();assert.equal(await t.count(),1);assert.equal(await t.getAttribute('role'),'region');assert.ok(await t.getAttribute('aria-label'));assert.equal(await t.getAttribute('tabindex'),'0');assert.equal(await t.locator('table caption').count(),1);assert.ok(await t.locator('th[scope="col"]').count()>0);assert.ok(await t.locator('th[scope="row"]').count()>0);assert.ok(['auto','scroll'].includes(await t.evaluate(e=>getComputedStyle(e).overflowX)))});
  await check(prefix+'A343 A344 long category and byline reflow',async()=>{await page.evaluate(()=>{const r=document.querySelector('#tfbz-article-excellence');r.querySelector('.az-mast > .az-label').textContent='VeryLongEditorialCategory'.repeat(8);r.querySelector('.az-meta strong').textContent='VeryLongAuthorName'.repeat(9)});await noOverflow();for(const selector of ['.az-mast > .az-label','.az-meta strong']){const box=await page.locator(selector).boundingBox();assert.ok(box&&box.x>=-1&&box.x+box.width<=width+1,JSON.stringify(box))}});
  await check(prefix+'A149 fallback navigation without JavaScript',async()=>{const nc=await browser.newContext({viewport:{width,height:844},javaScriptEnabled:false});try{const np=await nc.newPage();await np.route('**/*',r=>r.request().url()==='http://fixture.local/'+id?r.fulfill({contentType:'text/html; charset=utf-8',body:html}):r.abort());await np.goto('http://fixture.local/'+id);const nav=np.locator('.az-menu-fallback');assert.ok(await nav.isVisible());assert.ok(await nav.locator('a[href="/blog/"]').isVisible());assert.ok(await nav.locator('a[href="/movies/"]').isVisible());assert.ok(await np.locator(root+' h1').isVisible())}finally{await nc.close()}});
  if(id===5283)await check(prefix+'news provenance and attributed quotation',async()=>{assert.equal(await page.locator('.az-toc').count(),0);assert.ok(await page.locator('.az-news-quote blockquote').isVisible());assert.match(await page.locator('.az-news-quote figcaption').innerText(),/not independently rechecked/);assert.match(await page.locator('.az-editorial-state').innerText(),/not been independently re-verified/)});
  if(width===390)await check(prefix+'A335 landscape phone menu controls',async()=>{await page.setViewportSize({width:844,height:390});const b=page.locator('.az-open');await b.click();assert.ok(await page.locator('#az-menu').evaluate(e=>e.open));assert.ok(await page.locator('.az-close').isVisible());await page.locator('.az-close').click();assert.equal(await page.locator('#az-menu').evaluate(e=>e.open),false);await noOverflow();await page.setViewportSize({width,height:844})});
  await check(prefix+'no uncaught script errors',async()=>assert.deepEqual(errors,[]));
  await context.close();
 }
}
await browser.close();
await writeFile(join(out,'report.json'),JSON.stringify({scope:'Isolated saved WordPress draft markup; synthetic wrapper; external resources blocked; not live website or independent review',results},null,2));
const failed=results.filter(r=>!r.pass);
console.log(JSON.stringify({total:results.length,passed:results.length-failed.length,failed},null,2));
if(failed.length)process.exitCode=1;
