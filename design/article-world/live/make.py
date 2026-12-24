import re
P='abflicks-smart-article/';BASE='https://abflicks.com/wp-content/plugins/abflicks-smart-article/'
h=open('../smart/index.html').read()
css=re.search(r'<style>(.*?)</style>',h,re.S)[1];js=re.search(r'<script>\{(.*)\}</script>',h,re.S)[1]
full=h[h.index('<div class="body">'):h.index('<div class="more">')].strip();ring0=re.search(r'<div class="opt" data-r="0">.*?</div></div>',h)[0]
over=h[h.index('<dialog id="d"'):h.index('<script>{')].strip()
ids=set(re.findall(r'\bid="([\w]+)"',h))|{'lq','lg','ans','aq','ag','note','who'}
def idfix(t):
    t=re.sub(r'\bid="(\w+)"',lambda m:f'id="abw-{m[1]}"' if m[1] in ids else m[0],t);t=re.sub(r'aria-labelledby="(\w+)"',r'aria-labelledby="abw-\1"',t)
    return re.sub(r'#('+'|'.join(sorted(ids,key=len,reverse=True))+r')(?![\w-])',r'#abw-\1',t)
def one(t,a,b,n=1):
    assert t.count(a)==n,(t.count(a),a);return t.replace(a,b)
# styles, limited to our own block
css=re.sub(r'html\{[^}]*\}','',css,count=1);css=css.replace(':root{color-scheme:light;--fs:20px;--lh:1.62}','').replace('var(--fs)','var(--abfs,20px)').replace('var(--lh)','var(--ablh,1.62)');css=css.replace('overflow-x:clip;','')
def scope(c):
    out='';i=0
    while i<len(c):
        j=c.find('{',i)
        if j<0:break
        sel=c[i:j].strip();d=1;k=j+1
        while d:d+={'{':1,'}':-1}.get(c[k],0);k+=1
        inner=c[j+1:k-1];i=k
        if sel.startswith('@media'):out+=sel+'{'+scope(inner)+'}'
        elif sel.startswith('@') or sel.startswith('::'):out+=sel+'{'+inner+'}'
        else:
            q=[]
            for s in sel.split(','):
                s=s.strip()
                if s=='body' :q.append('.abw')
                elif s=='article' or s.startswith('h1') or s in('.label','.dek','.by'):continue
                elif re.match(r'\.(alt|bold|check)\b',s):q.append('.abw'+s)
                elif s=='*':q+=['.abw','.abw *']
                else:q.append('.abw '+s)
            if q:out+=','.join(q)+'{'+inner+'}\n'
    return out
css=scope(idfix(css))+'''.abw{color-scheme:light}.abw figure,.abw h2,.abw h3,.abw p,.abw blockquote{max-width:none;font-family:inherit;color:#000;text-transform:none}.abw blockquote{border:0;padding:0;background:none;font-style:normal}.abw blockquote::before,.abw blockquote::after{content:none}.abw button{font-family:inherit;text-transform:none;letter-spacing:0;border-radius:0;box-shadow:none}
.abwtop{margin:20px 0 0!important}.abwtop .opt{margin:0}.abwx{position:static;height:0}.abw #abw-scene{z-index:2147483000}.abw #abw-toast{z-index:2147483002}.abw #abw-cal{z-index:2147483001}.abw .ring button{padding:0;background:none}
.abw h2{color:#000!important}.abw .body p,.abw .body li,.abw .body h2,.abw .body blockquote{font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text",Inter,system-ui,"Noto Sans Telugu","Noto Sans Devanagari",sans-serif!important;color:#000}.abw .body p,.abw .body li{font-size:var(--abfs,20px)!important;line-height:var(--ablh,1.62)!important}.abw .body blockquote{font-style:normal!important;border:0!important;padding:0!important}.abw #abw-alt small{font-size:15px}
.abw #abw-now{top:var(--abtop,0px)}
html body:not(#a):not(#b):not(#c):not(#d):not(#e):not(#f) .abw h2{color:#000!important;-webkit-text-fill-color:#000!important;opacity:1!important;text-shadow:none!important}html body:not(#a):not(#b):not(#c):not(#d):not(#e):not(#f) .abw .body :is(p,li,h2,blockquote){font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text",Inter,system-ui,"Noto Sans Telugu","Noto Sans Devanagari",sans-serif!important}
.tbx-mast:has(.abwtop) :has(>.tzl-body){display:none!important}
main.tbx-article:is(:not([data-theme]),[data-theme=light]):has(.abw){--bg:#fff}
'''
css=css.replace('.abw{margin:0;','.abw{')
# behaviour
js=idfix(js).replace("getElementById(i)","getElementById('abw-'+i)")
js=one(js,"B=document.body,","B=document.querySelector('.abw .body').parentNode,")
js=one(js,"document.querySelector('.body')","B.querySelector('.body')");js=js.replace("'--fs'","'--abfs'").replace("'--lh'","'--ablh'")
js=one(js,"import('./eyes/vision_bundle.mjs')","import(BASE+'eyes/vision_bundle.js')");js=one(js,"new URL('./eyes/'+n,document.baseURI).href","BASE+'eyes/'+n");js=one(js,"`s/${n}.${x}`","`${BASE}s/${n}.${x}`")
js=one(js,'["Any other language","Type a language and the story changes","!","lang"]','["The names in Telugu","Star, director, rival, composer","=","నందమూరి బాలకృష్ణ, గోపీచంద్ మలినేని, మంచు మనోజ్, తమన్ ఎస్"]')
js=one(js,"This translation should be checked by a native reader before publication.","Translated by AI. A native reader has not checked it yet.")
js=one(js,"let best=['',0];document.querySelectorAll('.s').forEach(s=>{const t=s.textContent.toLowerCase(),n=w.filter(x=>!skip.has(x)&&t.includes(x)).length;if(n>best[1])best=[s.textContent,n]});",
"let best=['',0];const c=[...document.querySelectorAll('.abw .s')].map(s=>[s.textContent,s.textContent]);R.flat().forEach(m=>m[2].forEach(o=>o[2]=='='&&c.push([m[0]+' '+o[0]+' '+o[3],o[3]])));c.forEach(([k,a])=>{const t=k.toLowerCase(),n=w.filter(x=>!skip.has(x)&&t.includes(x.slice(0,5))).length;if(n>best[1])best=[a,n]});")
js=one(js,"const top_=()=>{","const bar=()=>{let m=0;for(const e of document.elementsFromPoint(innerWidth/2,2)){for(let q=e;q&&q!=document.body;q=q.parentElement){if(/fixed|sticky/.test(getComputedStyle(q).position)&&!q.closest('.abw')){const r=q.getBoundingClientRect();if(r.height<200)m=Math.max(m,r.bottom)}}}H.style.setProperty('--abtop',Math.round(m)+'px');return m};let bt;addEventListener('scroll',()=>{clearTimeout(bt);bt=setTimeout(bar,120)},{passive:true});const top_=()=>{setTimeout(bar,60);")
js=one(js,"getBoundingClientRect().top+scrollY-8;","getBoundingClientRect().top+scrollY-8-bar();")
js=one(js,"const w=q.toLowerCase().match(/[a-z]{3,}/g)||[],","const w=q.toLowerCase().replace(/box ?office|collections?|gross|money/g,'earned').replace(/runtime|running time|duration/g,'long is it').replace(/\\bott\\b|netflix|prime video|online/g,'stream').match(/[a-z]{3,}/g)||[],")
js=one(js,"const c=[...document","const c=[],qa=M.qa[2];for(let i=0;i<qa.length;i+=2)c.push([qa[i]+' '+qa[i+1],qa[i+1]]);c.push(...[...document")
js=one(js,"[s.textContent,s.textContent]);R.flat()","[s.textContent,s.textContent]));R.flat()")
js=one(js,"o[2]=='='&&c.push","o[2]=='='&&o[3].length<190&&c.push")
js=one(js,"'From the story: '+best[0]","best[0]")
for a in ("querySelectorAll('.s')","querySelectorAll('.pic')","querySelectorAll('.part')","querySelectorAll('.opt')","querySelectorAll('.on')"):
    js=js.replace(a,a.replace("('.","('.abw ."))
js=js.replace("querySelectorAll('.part p')","querySelectorAll('.abw .part p')").replace("document.querySelector('.pic img')","document.querySelector('.abw .pic img')").replace('document.querySelector(`.pic[','document.querySelector(`.abw .pic[')
boot='''const BASE=location.origin+(location.hostname=='localhost'?'':'/wp-content/plugins')+'/abflicks-smart-article/';
{const X=document.createElement('div');X.className='abw abwx';X.innerHTML='''+repr(idfix(over))+''';document.body.append(X);
const hero=document.querySelector('.tbx-hero'),r0=document.querySelector('.abw .opt[data-r="0"]');if(hero){const t=document.createElement('div');t.className='abw abwtop';const dk=document.querySelector('.tbx-deck');dk?dk.after(t):hero.before(t);t.append(r0);const im=hero.querySelector('img');if(im){const b=document.createElement('button');b.className='pic';b.type='button';b.dataset.n='a';b.setAttribute('aria-label','Step inside the picture');im.before(b);b.append(im,Object.assign(document.createElement('span'),{textContent:'Step inside'}));b.parentNode.classList.add('abw')}}}
'''
open(P+'smart.css','w').write(css);open(P+'smart.js','w').write("(()=>{if(!document.querySelector('.abw .body'))return;\n"+boot+js+"\n})();\n")
body=idfix(full).replace('src="s/','src="'+BASE+'s/').replace('</article>','')
body='<div class="abw">'+ring0+body+'</div>'
assert body.count('<div')==body.count('</div>'),(body.count('<div'),body.count('</div>'))
open('content.html','w').write('<!-- wp:html -->\n'+body+'\n<!-- /wp:html -->')
# rehearsal copy of the real article template
t=open('/tmp/claude-0/s/342884784077/scratchpad/cmp/abflicks.html').read()
i=t.index('<div class="entry-content');i=t.index('>',i)+1;j=t.index('<div class="taxonomy-post_tag tbx-topics')
t=t[:i]+body+'</div>'+t[j:]
t=t.replace('Balakrishna Returned to Dada Weeks After Surgery, Says Malineni',"Balakrishna's Dada Opens in Theatres Today").replace(BASE,'http://localhost:8961/'+P)
t=t.replace('</head>',f'<link rel="stylesheet" href="http://localhost:8961/{P}smart.css"></head>').replace('</body>',f'<script src="http://localhost:8961/{P}smart.js"></script></body>')
open('rehearsal.html','w').write(t)
