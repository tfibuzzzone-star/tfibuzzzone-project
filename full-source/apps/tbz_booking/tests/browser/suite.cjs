// Staging rehearsal browser checks: phone and desktop journey, axe-core WCAG 2.1 AA scan, two-session contention, simultaneous hold race and keyboard-only booking.
// Usage: npm i --no-save playwright axe-core && TBZ_PAGE=https://STAGING/booking-page/ node tests/browser/suite.cjs
// Books synthetic seats on The Last Matinee (A1,A2,B4,B5,C3,C4,D1) and one City of Lanterns seat; run against a disposable demo only.
const fs=require('fs');const SHOTS=process.env.TBZ_SHOTS||'tbz-shots';fs.mkdirSync(SHOTS,{recursive:true});
const {chromium,devices}=require('playwright');const URL=process.env.TBZ_PAGE||'http://127.0.0.1:18765/tbz-booking/';
const AXE=fs.readFileSync(require.resolve('axe-core/axe.min.js'),'utf8');const R={};
async function axe(p,label){await p.addScriptTag({content:AXE});const r=await p.evaluate(async()=>{const x=await axe.run(document.querySelector('#tbz-booking'),{runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa']});return x.violations.map(v=>({id:v.id,impact:v.impact,n:v.nodes.length,help:v.help,t:v.nodes[0]&&v.nodes[0].target.join(' ')}))});R['axe '+label]=r;return r}
async function vitals(p){return p.evaluate(()=>new Promise(res=>{let lcp=0,cls=0;new PerformanceObserver(l=>{for(const e of l.getEntries())lcp=e.startTime}).observe({type:'largest-contentful-paint',buffered:true});new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)cls+=e.value}).observe({type:'layout-shift',buffered:true});const n=performance.getEntriesByType('navigation')[0];setTimeout(()=>res({ttfb:Math.round(n.responseStart),dcl:Math.round(n.domContentLoadedEventEnd),lcp:Math.round(lcp),cls:+cls.toFixed(3)}),1500)}))}
(async()=>{const b=await chromium.launch();
// 1. Phone flow (iPhone 13), slow-4G-like throttling via CDP
for(const [name,opt,thr] of [['phone',devices['iPhone 13'],true],['desktop',{viewport:{width:1366,height:900}},false]]){
 const c=await b.newContext(opt);const p=await c.newPage();
 if(thr){const s=await c.newCDPSession(p);await s.send('Network.enable');await s.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:1.6*1024*1024/8,uploadThroughput:750*1024/8});await s.send('Emulation.setCPUThrottlingRate',{rate:4})}
 const t0=Date.now();await p.goto(URL);await p.getByRole('heading',{name:'Choose a show'}).waitFor();const tShows=Date.now()-t0;
 R[name+' vitals']=Object.assign(await vitals(p),{showsVisibleMs:tShows});
 R[name+' overflowX']=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
 await p.screenshot({path:`${SHOTS}/${name}-1-shows.png`,fullPage:true});await axe(p,name+' shows');
 const t1=Date.now();await p.getByRole('button',{name:/Choose seats for The Last Matinee/}).click();await p.getByRole('heading',{name:'Choose your seats'}).waitFor();R[name+' seatMapMs']=Date.now()-t1;
 R[name+' seatSizes']=await p.evaluate(()=>{const s=[...document.querySelectorAll('.tbz-seat')];const r=s[0].getBoundingClientRect();const row=document.querySelector('.tbz-row').getBoundingClientRect();return {seatW:Math.round(r.width),seatH:Math.round(r.height),rowRight:Math.round(row.right),vw:innerWidth}});
 R[name+' overflowX seats']=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
 await p.screenshot({path:`${SHOTS}/${name}-2-seats.png`,fullPage:true});await axe(p,name+' seats');
 const pick=name==='phone'?['A1','A2']:['B4','B5'];for(const id of pick)await p.getByRole('button',{name:id+', available'}).click();
 R[name+' summary']=await p.locator('.tbz-summary').textContent();await p.screenshot({path:`${SHOTS}/${name}-3-selected.png`,fullPage:true});
 const t2=Date.now();await p.getByRole('button',{name:'Hold selected seats'}).click();await p.getByRole('heading',{name:'Review your demo booking'}).waitFor();R[name+' holdMs']=Date.now()-t2;
 await p.screenshot({path:`${SHOTS}/${name}-4-review.png`,fullPage:true});await axe(p,name+' review');
 const t3=Date.now();await p.getByRole('button',{name:'Confirm demo booking'}).click();await p.getByRole('heading',{name:'Demo booking confirmed'}).waitFor();R[name+' confirmMs']=Date.now()-t3;
 R[name+' receipt']=(await p.locator('.tbz-receipt').innerText()).replace(/\n/g,' | ');await p.screenshot({path:`${SHOTS}/${name}-5-confirmed.png`,fullPage:true});await axe(p,name+' confirmed');
 await c.close()}
// 2. Contention: A and B both open the map; A holds C3+C4; B (stale map) tries C4+C5
{const A=await (await b.newContext()).newPage(),B=await (await b.newContext()).newPage();
 for(const p of [A,B]){await p.goto(URL);await p.getByRole('button',{name:/Choose seats for The Last Matinee/}).click();await p.getByRole('heading',{name:'Choose your seats'}).waitFor()}
 await A.getByRole('button',{name:'C3, available'}).click();await A.getByRole('button',{name:'C4, available'}).click();await A.getByRole('button',{name:'Hold selected seats'}).click();await A.getByRole('heading',{name:'Review your demo booking'}).waitFor();
 await B.getByRole('button',{name:'C4, available'}).click();await B.getByRole('button',{name:'C5, available'}).click();await B.getByRole('button',{name:'Hold selected seats'}).click();
 await B.getByRole('heading',{name:'Choose your seats'}).waitFor();await B.waitForTimeout(500);
 R['contention B message']=await B.locator('.tbz-status').textContent();R['contention B C4']=await B.locator('.tbz-seat',{hasText:'4'}).nth(2).getAttribute('aria-label');R['contention B C5 still free']=await B.getByRole('button',{name:'C5, available'}).count();
 await B.screenshot({path:SHOTS+'/contention-B.png',fullPage:true});
 await A.getByRole('button',{name:'Confirm demo booking'}).click();await A.getByRole('heading',{name:'Demo booking confirmed'}).waitFor();
 await B.getByRole('button',{name:'Back to shows'}).first().click();await B.getByRole('button',{name:/Choose seats for The Last Matinee/}).click();await B.getByRole('heading',{name:'Choose your seats'}).waitFor();
 R['after A confirms, B sees C3/C4']=[await B.locator('[aria-label^="C3,"]').getAttribute('aria-label'),await B.locator('[aria-label^="C4,"]').getAttribute('aria-label')];
 // simultaneous race: two fresh sessions hold D1 at the same moment
 const X=await (await b.newContext()).newPage(),Y=await (await b.newContext()).newPage();
 for(const p of [X,Y]){await p.goto(URL);await p.getByRole('button',{name:/Choose seats for The Last Matinee/}).click();await p.getByRole('heading',{name:'Choose your seats'}).waitFor();await p.getByRole('button',{name:'D1, available'}).click()}
 await Promise.all([X.getByRole('button',{name:'Hold selected seats'}).click(),Y.getByRole('button',{name:'Hold selected seats'}).click()]);await X.waitForTimeout(1500);
 const won=[await X.getByRole('heading',{name:'Review your demo booking'}).count(),await Y.getByRole('heading',{name:'Review your demo booking'}).count()];R['simultaneous D1 winners (X,Y)']=won;}
// 3. Keyboard only
{const c=await b.newContext({viewport:{width:1366,height:900}});const p=await c.newPage();await p.goto(URL);await p.getByRole('heading',{name:'Choose a show'}).waitFor();
 const focusInfo=async()=>p.evaluate(()=>{const e=document.activeElement;const s=getComputedStyle(e);return {tag:e.tagName,label:e.getAttribute('aria-label')||e.textContent.trim().slice(0,40),outline:s.outlineStyle+' '+s.outlineWidth+' '+s.outlineColor,shadow:s.boxShadow!=='none'}});
 const log=[];let f;for(let i=0;i<40;i++){await p.keyboard.press('Tab');f=await focusInfo();if(/Choose seats for City of Lanterns/.test(f.label))break}log.push(['reach show button',f]);
 await p.keyboard.press('Enter');await p.getByRole('heading',{name:'Choose your seats'}).waitFor();log.push(['after Enter focus',await focusInfo()]);
 for(let i=0;i<10;i++){await p.keyboard.press('Tab');f=await focusInfo();if(/^A\d, available/.test(f.label))break}log.push(['first free seat',f]);
 await p.keyboard.press('Space');log.push(['pressed',await p.evaluate(()=>document.activeElement.getAttribute('aria-pressed'))]);
 for(let i=0;i<60;i++){await p.keyboard.press('Tab');f=await focusInfo();if(/Hold selected seats/.test(f.label))break}log.push(['hold button',f]);
 await p.keyboard.press('Enter');await p.getByRole('heading',{name:'Review your demo booking'}).waitFor();
 for(let i=0;i<10;i++){await p.keyboard.press('Tab');f=await focusInfo();if(/Confirm demo booking/.test(f.label))break}log.push(['confirm button',f]);
 await p.keyboard.press('Enter');await p.getByRole('heading',{name:'Demo booking confirmed'}).waitFor();log.push(['confirmed, focus on',await focusInfo()]);
 R['keyboard']=log;await c.close()}
// 4. Colour contrast & colour-only signalling check of legend
fs.writeFileSync(SHOTS+'/results.json',JSON.stringify(R,null,1));console.log(JSON.stringify(R,null,1));await b.close()})().catch(e=>{console.error('FAIL',e.stack);fs.writeFileSync(SHOTS+'/results.json',JSON.stringify(R,null,1));process.exit(1)});
