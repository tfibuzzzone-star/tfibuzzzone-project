(()=>{const V=[innerWidth,innerHeight];const all=[...document.querySelectorAll('body *')];const vis=e=>{const r=e.getBoundingClientRect();if(r.width<2||r.height<2)return false;const s=getComputedStyle(e);return s.visibility!=='hidden'&&s.display!=='none'&&+s.opacity>0.05};
const med=a=>{a=a.filter(x=>x!=null&&!isNaN(x)).sort((x,y)=>x-y);return a.length?Math.round(a[Math.floor(a.length/2)]*10)/10:null};const top=(arr,n=4)=>{const c={};arr.forEach(x=>c[x]=(c[x]||0)+1);return Object.entries(c).sort((a,b)=>b[1]-a[1]).slice(0,n).map(([k,v])=>k+'×'+v)};
const rgb2hex=c=>{const m=(c||'').match(/[\d.]+/g);if(!m)return c;if(m.length>3&&+m[3]===0)return 'transparent';return '#'+m.slice(0,3).map(x=>(+x|0).toString(16).padStart(2,'0')).join('')};
const lum=h=>{if(!h||h[0]!=='#')return null;const v=[1,3,5].map(i=>parseInt(h.substr(i,2),16)/255).map(x=>x<=.03928?x/12.92:Math.pow((x+.055)/1.055,2.4));return .2126*v[0]+.7152*v[1]+.0722*v[2]};
const bgOf=e=>{while(e&&e!==document.documentElement){const b=rgb2hex(getComputedStyle(e).backgroundColor);if(b&&b!=='transparent')return b;e=e.parentElement}return rgb2hex(getComputedStyle(document.body).backgroundColor)};
const S=e=>getComputedStyle(e);const fs=e=>parseFloat(S(e).fontSize);
const textEls=all.filter(e=>e.childNodes.length&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim().length>1)&&vis(e)).slice(0,1500);
const fams=top(textEls.map(e=>S(e).fontFamily.split(',')[0].replace(/["']/g,'').trim()),3);
const sizes=textEls.map(fs);const distinctSizes=[...new Set(sizes.map(Math.round))].sort((a,b)=>a-b);
const bodyT=textEls.filter(e=>/^(P|SPAN|A|LI|DIV)$/.test(e.tagName)).map(fs);
const hd=t=>{const h=[...document.querySelectorAll(t)].filter(vis);return h.length?{n:h.length,size:med(h.map(fs)),weight:med(h.map(e=>+S(e).fontWeight)),lh:med(h.map(e=>parseFloat(S(e).lineHeight)/fs(e))),ls:S(h[0]).letterSpacing,transform:S(h[0]).textTransform,color:rgb2hex(S(h[0]).color),sample:h.slice(0,4).map(e=>e.textContent.trim().slice(0,28))}:null};
const imgs=[...document.querySelectorAll('img,picture img')].filter(vis).map(i=>{const r=i.getBoundingClientRect();const p=i.closest('a,div,figure,li')||i;return {w:r.width,h:r.height,ar:r.width/r.height,rad:parseFloat(S(i).borderRadius)||parseFloat(S(p).borderRadius)||0,shadow:S(p).boxShadow!=='none'||S(i).boxShadow!=='none',top:r.top+scrollY}});
const posters=imgs.filter(i=>i.ar>0.58&&i.ar<0.75&&i.w>50),land=imgs.filter(i=>i.ar>1.5&&i.ar<1.95&&i.w>80);
const hero=imgs.slice().sort((a,b)=>b.w*b.h-a.w*a.h)[0];
const clickables=[...document.querySelectorAll('a,button,[role=button],summary,select')].filter(vis);
const btns=clickables.filter(e=>{const b=rgb2hex(S(e).backgroundColor);return (b!=='transparent'||S(e).borderStyle!=='none'&&parseFloat(S(e).borderWidth)>0)&&e.getBoundingClientRect().height<80&&e.textContent.trim().length<30});
const bstat=a=>a.length?{n:a.length,h:med(a.map(e=>e.getBoundingClientRect().height)),rad:med(a.map(e=>parseFloat(S(e).borderRadius)||0)),fs:med(a.map(fs)),fw:med(a.map(e=>+S(e).fontWeight)),bg:top(a.map(e=>rgb2hex(S(e).backgroundColor)),3),fg:top(a.map(e=>rgb2hex(S(e).color)),2),tt:S(a[0]).textTransform,sample:a.slice(0,3).map(e=>(e.textContent.trim()||e.getAttribute('aria-label')||'').slice(0,20))}:null;
const trailer=clickables.filter(e=>/trailer|play|watch now|glimpse|teaser/i.test(e.textContent+' '+(e.getAttribute('aria-label')||'')));
const watch=clickables.filter(e=>/watchlist|add to list|my list|want to watch|track/i.test(e.textContent+' '+(e.getAttribute('aria-label')||'')+' '+(e.className||'')));
const whereW=clickables.filter(e=>/where to watch|stream|netflix|prime|hotstar|aha|tickets|showtimes/i.test(e.textContent+' '+(e.getAttribute('aria-label')||'')));
const scoreRe=/^(★\s*)?\d{1,2}(\.\d{1,2})?\s*(\/\s*10|\/\s*5)?$|^\d{1,3}%$/;
const scores=textEls.filter(e=>scoreRe.test(e.textContent.trim())&&e.textContent.trim().length<10&&!/^(19|20)\d\d$/.test(e.textContent.trim())&&!/^\d$/.test(e.textContent.trim()));
const sc=scores.length?{n:scores.length,fs:med(scores.map(fs)),fw:med(scores.map(e=>+S(e).fontWeight)),color:top(scores.map(e=>rgb2hex(S(e).color)),3),withIcon:scores.filter(e=>{const p=e.parentElement;return p&&p.querySelector('svg,img,[class*=icon],[class*=star]')}).length,sample:scores.slice(0,6).map(e=>e.textContent.trim())}:null;
const rows=all.filter(e=>{const s=S(e);return /(auto|scroll)/.test(s.overflowX)&&e.scrollWidth>e.clientWidth+20&&e.clientHeight>60&&vis(e)});
const rowInfo=rows.slice(0,12).map(r=>{const k=[...r.children].filter(vis);const w=k.length?med(k.map(c=>c.getBoundingClientRect().width)):0;return {items:k.length,itemW:w,visible:w?Math.round(r.clientWidth/w*10)/10:0,gap:k.length>1?Math.round(k[1].getBoundingClientRect().left-k[0].getBoundingClientRect().right):null}});
const h2s=[...document.querySelectorAll('h2,h3')].filter(e=>vis(e)&&fs(e)>=16);const tops=h2s.map(e=>e.getBoundingClientRect().top+scrollY).sort((a,b)=>a-b);const gaps=[];for(let i=1;i<tops.length;i++)gaps.push(tops[i]-tops[i-1]);
const sidePad=h2s.length?med(h2s.map(e=>e.getBoundingClientRect().left)):null;
const header=document.querySelector('header')||document.querySelector('[class*=header]');const hr=header&&vis(header)?header.getBoundingClientRect():null;
const navLinks=[...document.querySelectorAll('header a, nav a')].filter(vis).length;
const small=clickables.filter(e=>{const r=e.getBoundingClientRect();return r.width<44&&r.height<44&&r.width>0}).length;
let lowC=0;textEls.slice(0,600).forEach(e=>{const c=lum(rgb2hex(S(e).color)),b=lum(bgOf(e));if(c==null||b==null)return;const cr=(Math.max(c,b)+.05)/(Math.min(c,b)+.05);if(cr<4.5&&fs(e)<18)lowC++});
const pageBg=bgOf(document.querySelector('main')||document.body);
const accents=top(clickables.map(e=>rgb2hex(S(e).color)).filter(c=>c!=='transparent'),5);
const res=performance.getEntriesByType('resource');
return JSON.stringify({url:location.hostname+location.pathname,vp:V,docH:document.documentElement.scrollHeight,screens:Math.round(document.documentElement.scrollHeight/innerHeight*10)/10,nodes:all.length,
theme:{pageBg,dark:lum(pageBg)<0.2,text:rgb2hex(S(document.body).color),accents},
type:{families:fams,bodySize:med(bodyT),bodyLH:med(textEls.filter(e=>e.tagName==='P').map(e=>parseFloat(S(e).lineHeight)/fs(e))),distinctSizes,minSize:Math.min(...sizes),h1:hd('h1'),h2:hd('h2'),h3:hd('h3')},
layout:{sidePad,sectionGapMed:med(gaps),sections:h2s.length,headerH:hr?Math.round(hr.height):null,headerSticky:header?/(sticky|fixed)/.test(S(header).position):null,navLinks,rows:rows.length,rowInfo},
media:{imgs:imgs.length,posters:{n:posters.length,w:med(posters.map(i=>i.w)),rad:med(posters.map(i=>i.rad)),shadow:posters.filter(i=>i.shadow).length},land:{n:land.length,w:med(land.map(i=>i.w)),rad:med(land.map(i=>i.rad))},hero:hero?{w:Math.round(hero.w),h:Math.round(hero.h),ar:Math.round(hero.ar*100)/100,pctVH:Math.round(hero.h/innerHeight*100),top:Math.round(hero.top)}:null},
buttons:bstat(btns),trailer:bstat(trailer),watchlist:bstat(watch),whereToWatch:bstat(whereW),scores:sc,
ux:{tabs:document.querySelectorAll('[role=tablist]').length,selects:document.querySelectorAll('select').length,search:!!document.querySelector('input[type=search],input[name*=q],input[placeholder*=earch],[aria-label*=earch]'),carousels:document.querySelectorAll('[aria-roledescription=carousel],[class*=carousel],[class*=Carousel],[class*=slider]').length,videoEmbeds:document.querySelectorAll('video,iframe[src*=youtube]').length},
a11y:{smallTargets:small,lowContrastText:lowC,imgsNoAlt:[...document.querySelectorAll('img')].filter(i=>!i.hasAttribute('alt')).length,h1s:document.querySelectorAll('h1').length},
perf:{requests:res.length,imgReq:res.filter(r=>r.initiatorType==='img').length,scripts:document.scripts.length}})})()