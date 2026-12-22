// Hold expiry check (about 5.5 minutes): session A holds City of Lanterns E8 and waits; B must then hold it.
// Usage: TBZ_PAGE=https://STAGING/booking-page/ node tests/browser/expiry.cjs  (disposable demo only)
const fs=require('fs');const SHOTS=process.env.TBZ_SHOTS||'tbz-shots';fs.mkdirSync(SHOTS,{recursive:true});
// Hold expiry: A holds a seat and walks away; after 5 minutes B must be able to take it, and A's screen must return to the seat map.
const {chromium}=require('playwright');const URL=process.env.TBZ_PAGE||'http://127.0.0.1:18765/tbz-booking/';
(async()=>{const b=await chromium.launch();const A=await (await b.newContext()).newPage();const B=await (await b.newContext()).newPage();
const t0=Date.now();await A.goto(URL);await A.getByRole('button',{name:/Choose seats for City of Lanterns/}).click();
await A.getByRole('button',{name:'E8, available'}).click();await A.getByRole('button',{name:'Hold selected seats'}).click();
await A.getByText(/Seats held for/).waitFor();console.log('A holding E8 at',new Date().toISOString());
await B.goto(URL);await B.getByRole('button',{name:/Choose seats for City of Lanterns/}).click();
console.log('B sees E8 during hold:',await B.getByRole('button',{name:/^E8,/}).getAttribute('aria-label'));
await A.waitForTimeout(302000);
const msg=await A.locator('.tbz-status').textContent();console.log('A after',Math.round((Date.now()-t0)/1000),'s status:',msg);
await B.reload();await B.getByRole('button',{name:/Choose seats for City of Lanterns/}).click();
console.log('B sees E8 after expiry:',await B.getByRole('button',{name:/^E8,/}).getAttribute('aria-label'));
await B.getByRole('button',{name:'E8, available'}).click();await B.getByRole('button',{name:'Hold selected seats'}).click();await B.getByText(/Seats held for/).waitFor();
console.log('B successfully held E8 after expiry');await b.close()})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
