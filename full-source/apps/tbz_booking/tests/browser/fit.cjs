// Seat-map fit check on four device sizes: reports seat size and whether the map or page scrolls sideways.
// Usage: TBZ_PAGE=https://STAGING/booking-page/ node tests/browser/fit.cjs
const fs=require('fs');const SHOTS=process.env.TBZ_SHOTS||'tbz-shots';fs.mkdirSync(SHOTS,{recursive:true});
const {chromium,devices}=require('playwright');(async()=>{const b=await chromium.launch();
for(const [n,o] of [['iPhone SE (320)',{viewport:{width:320,height:640},deviceScaleFactor:2,isMobile:true,hasTouch:true}],['iPhone 13 (390)',devices['iPhone 13']],['Pixel 7 (412)',devices['Pixel 7']],['iPad Mini',devices['iPad Mini']]]){
const c=await b.newContext(o);const p=await c.newPage();await p.goto((process.env.TBZ_PAGE||'http://127.0.0.1:18765/tbz-booking/'));await p.getByRole('button',{name:/Choose seats for The Last Matinee/}).click();await p.getByRole('heading',{name:'Choose your seats'}).waitFor();
const r=await p.evaluate(()=>{const m=document.querySelector('.tbz-map');const s=document.querySelector('.tbz-seat').getBoundingClientRect();return {seat:Math.round(s.width)+'x'+Math.round(s.height),mapScrolls:m.scrollWidth>m.clientWidth+1,pageScrolls:document.documentElement.scrollWidth>innerWidth}});
console.log(n,JSON.stringify(r));if(n.startsWith('iPhone 13'))await p.screenshot({path:SHOTS+'/fit-390.png'});if(n.startsWith('iPhone SE'))await p.screenshot({path:SHOTS+'/fit-320.png'});await c.close()}await b.close()})();
