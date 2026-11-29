/* Score scale (owner decision 29 Nov 16:56): show every critic score out of 5. One place to change: TFBZ_SCALE. */
(function(){
var S=window.TFBZ_SCALE=5;if(S!==5)return;
function f(v10){var v=Math.round(v10/2*100)/100;return String(v)}
function conv(root){
 root.querySelectorAll('.tfbz-meter-critic > p strong:not([data-s5])').forEach(function(st){var m=st.textContent.trim().match(/^(\d+(?:\.\d+)?)\s*\/\s*10$/);st.dataset.s5='1';if(m)st.textContent=f(+m[1])+' / 5'});
 root.querySelectorAll('.tfbz-meter-critic > p:not([data-s5])').forEach(function(p){p.dataset.s5='1';if(/ten-point scale/.test(p.textContent))p.textContent=p.textContent.replace('ten-point scale','five-point scale')});
 root.querySelectorAll('.mv-sc b:not([data-s5]),.tb-sc:not([data-s5]),.dh-pscore:not([data-s5])').forEach(function(b){var sm=b.querySelector('small');if(!sm||!/^\s*\/\s*10\s*$/.test(sm.textContent))return;var t=b.firstChild;var m=t&&t.nodeType===3&&t.textContent.match(/^(\D*?)(\d+(?:\.\d+)?)(\s*)$/);if(!m)return;b.dataset.s5='1';t.textContent=m[1]+f(+m[2])+m[3];sm.textContent='/5';var al=b.getAttribute('aria-label');if(al)b.setAttribute('aria-label',al.replace(/(\d+(?:\.\d+)?) out of 10/,function(_,x){return f(+x)+' out of 5'}))});
 root.querySelectorAll('.tb-sheet label,.tb-chips button').forEach(function(l){[].forEach.call(l.childNodes,function(n){if(n.nodeType===3&&/7 and above/.test(n.textContent))n.textContent=n.textContent.replace('7 and above','3.5 and above')})});
 root.querySelectorAll('.dh-psub:not([data-s5])').forEach(function(p){p.dataset.s5='1';p.textContent=p.textContent.replace('out of 10','out of 5')});
 root.querySelectorAll('.dh-pick:not([data-s5])').forEach(function(a){var al=a.getAttribute('aria-label')||'';var m=al.match(/(\d+(?:\.\d+)?) out of 10/);a.dataset.s5='1';if(m)a.setAttribute('aria-label',al.replace(m[0],f(+m[1])+' out of 5'))});
 root.querySelectorAll('.dh-score:not([data-s5])').forEach(function(b){var ti=b.getAttribute('title')||'';var m=ti.match(/(\d+(?:\.\d+)?)\/10/);if(!m)return;b.dataset.s5='1';var v=f(+m[1]);b.setAttribute('title',ti.replace(m[0],v+'/5'));var t=b.firstChild;if(t&&t.nodeType===3)t.textContent=t.textContent.replace(/\d+(?:\.\d+)?/,v)});
}
function run(){conv(document)}
var q=false;var mo=new MutationObserver(function(){if(q)return;q=true;requestAnimationFrame(function(){q=false;run()})});
function boot(){run();mo.observe(document.body,{childList:true,subtree:true})}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
