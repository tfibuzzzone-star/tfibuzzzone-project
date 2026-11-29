const {chromium}=require('/opt/node22/lib/node_modules/playwright');const fs=require('fs');
const H=fs.readFileSync('t9/home.html','utf8');
const meter=(s,n)=>`<div class="tfbz-meter-critic"><h2>Critic Meter</h2><p><strong>${s}/10</strong></p><p>${n} verified reviews</p><ul><li><a href="https://x.test/r">Gulte</a> · Critic · 3/5 · 2026-11-28</li></ul></div>`;
const movies=[{slug:'bhogi-2026',content:{rendered:meter('3.3',5)},_embedded:{'wp:term':[[{taxonomy:'tfbz_film_genre',name:'Drama'}],[{taxonomy:'tfbz_film_genre',name:'Action'}]]}},
 {slug:'aadarsha-kutumbam-house-no-47-ak-47-2026',content:{rendered:meter('5.0',5)},_embedded:{'wp:term':[[{taxonomy:'tfbz_film_genre',name:'Comedy'}]]}},
 {slug:'vrushakarma-2026',content:{rendered:''},_embedded:{'wp:term':[[{taxonomy:'tfbz_film_genre',name:'Action'}]]}}];
const rel=[1,2,3,4].map(i=>({id:900+i,slug:'f'+i,link:'https://tfibuzzzone.com/movies/f'+i+'/',title:{rendered:'Related '+i+' (2023)'},date:'2023-0'+i+'-01',film_actors:[i<3?11:99],film_genres:[5],_embedded:{'wp:featuredmedia':[{source_url:'https://tfibuzzzone.com/wp-content/uploads/p'+i+'.jpg'}]}}));
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome'});
for(const [w,h] of [[390,844],[1280,900]]){
 const ctx=await b.newContext({viewport:{width:w,height:h},hasTouch:w<500});
 const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
 await p.route(/^https?:/,r=>{const u=r.request().url();
  if(/\.(jpg|png|webp)/.test(u)||/ytimg/.test(u))return r.fulfill({contentType:'image/png',body:fs.readFileSync(/ytimg/.test(u)?'ph/wide.png':'ph/poster.png')});
  if(u.includes('/wp-json/wp/v2/tfbz-movies/226'))return r.fulfill({contentType:'application/json',body:JSON.stringify({id:226,film_actors:[11,12],film_directors:[7],film_genres:[5],content:{rendered:fs.readFileSync('movie/rest.json','utf8').length?'':''}})});
  if(u.includes('/wp-json/wp/v2/tfbz-movies?film_'))return r.fulfill({contentType:'application/json',body:JSON.stringify(rel)});
  if(u.includes('/wp-json/wp/v2/tfbz-movies?'))return r.fulfill({contentType:'application/json',body:JSON.stringify(movies)});
  if(u.includes('/wp-json/'))return r.fulfill({contentType:'application/json',body:fs.readFileSync('movie/rest.json','utf8')});
  if(u==='https://tfibuzzzone.com/')return r.fulfill({contentType:'text/html',body:H});
  if(u.startsWith('https://tfibuzzzone.com/in-cinemas'))return r.fulfill({contentType:'text/html',body:fs.readFileSync('t9/browse.html','utf8')});
  if(u.startsWith('https://tfibuzzzone.com/movies/rrr'))return r.fulfill({contentType:'text/html',body:fs.readFileSync('t9/film.html','utf8')});
  return r.abort()});
 // HOME
 await p.goto('https://tfibuzzzone.com/');await p.waitForTimeout(1500);
 const hm=await p.evaluate(()=>({burger:!!document.querySelector('.tfbz-burger'),pills:[...document.querySelectorAll('.tfbz-pills a')].map(a=>a.textContent).join('|'),mega:getComputedStyle(document.querySelector('#dh-mega')).display}));
 await p.screenshot({path:`t9/home_${w}.png`});
 await p.evaluate(()=>document.querySelector('#dh-picks')?.scrollIntoView({block:'center'}));await p.waitForTimeout(500);
 const picks=await p.evaluate(()=>[...document.querySelectorAll('#dh-picks .dh-pimg')].slice(0,4).map(e=>e.style.transform.slice(0,90)));
 await p.screenshot({path:`t9/picks_${w}.png`});
 await p.evaluate(()=>scrollTo(0,0));await p.click('.tfbz-burger');await p.waitForTimeout(400);
 await p.click('.tfbz-drawer details:nth-of-type(1) summary');await p.waitForTimeout(200);
 await p.screenshot({path:`t9/drawer_${w}.png`});
 await p.keyboard.press('Escape');await p.waitForTimeout(300);const closed=await p.evaluate(()=>!document.querySelector('.tfbz-drawer').classList.contains('on'));
 console.log(w,'HOME',JSON.stringify(hm),'picks',picks,'drawerClosed',closed);
 // BROWSE
 await p.goto('https://tfibuzzzone.com/in-cinemas/');await p.waitForTimeout(1500);
 const br=async()=>p.evaluate(()=>({h1:document.querySelector('.tb-h1').textContent,n:document.querySelector('.tb-count').textContent,cards:[...document.querySelectorAll('.tb-card')].map(c=>c.querySelector('.tb-t').textContent+' ['+c.querySelector('.tb-sc').textContent+'] '+c.querySelector('.tb-d').textContent).slice(0,12)}));
 console.log(w,'CINEMAS',JSON.stringify(await br()));
 await p.screenshot({path:`t9/br_cin_${w}.png`});
 await p.click('.tb-tabs a[data-k=streaming]');await p.waitForTimeout(300);
 console.log(w,'STREAM',JSON.stringify(await br()),await p.evaluate(()=>[...document.querySelectorAll('.tb-svc button')].map(b=>b.textContent).join('|')));
 await p.screenshot({path:`t9/br_str_${w}.png`});
 await p.click('.tb-bar button');await p.waitForTimeout(400);await p.screenshot({path:`t9/sheet_${w}.png`});
 const opts=await p.evaluate(()=>[...document.querySelectorAll('.tb-sheet fieldset:not([hidden]) label')].map(l=>l.textContent).join('|'));
 const lab=await p.$('.tb-sheet [name=tb-plat]');if(lab){await lab.check();}
 const ap=await p.evaluate(()=>document.querySelector('.sh-apply').textContent);
 await p.click('.sh-apply');await p.waitForTimeout(300);
 console.log(w,'SHEET',opts,'apply:',ap,'after:',await p.evaluate(()=>document.querySelector('.tb-count').textContent+' chips:'+document.querySelector('.tb-chips').textContent));
 await p.click('.tb-tabs a[data-k=upcoming]');await p.waitForTimeout(300);
 console.log(w,'UPC',JSON.stringify(await br()));await p.screenshot({path:`t9/br_upc_${w}.png`});
 await p.click('.tb-card .tb-wl');const wl=await p.evaluate(()=>localStorage.getItem('tfbz-watchlist'));console.log('wl',wl&&wl.slice(0,120));
 await p.click('.tb-card .tb-go');await p.waitForTimeout(300);console.log('modal',await p.evaluate(()=>document.querySelector('.tb-modal.on iframe')?.src));await p.keyboard.press('Escape');
 // FILM
 await p.goto('https://tfibuzzzone.com/movies/rrr-2022/');await p.waitForTimeout(1500);
 const fm=await p.evaluate(()=>({h1:document.querySelector('.dz-title').textContent,more:document.querySelector('#dz-more .dz-h').textContent,items:[...document.querySelectorAll('#dz-more .dz-t b')].map(b=>b.textContent).join('|'),pop:document.querySelectorAll('.tfbz-pop').length,pills:!!document.querySelector('.tfbz-pills'),rail:getComputedStyle(document.querySelector('.tfbz-mobile-rail')).display}));
 console.log(w,'FILM',JSON.stringify(fm));await p.screenshot({path:`t9/film_${w}.png`});
 await p.evaluate(()=>document.querySelector('#dz-more').scrollIntoView({block:'center'}));await p.waitForTimeout(500);await p.screenshot({path:`t9/film_more_${w}.png`});
 console.log(w,'errors',errs);await ctx.close()}
await b.close()})();
