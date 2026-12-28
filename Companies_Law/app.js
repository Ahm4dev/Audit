(()=>{'use strict';
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const CL=window.CL,main=$('#reading'),home=$('#home'),side=$('.side'),filter=$('#filter'),bar=$('.bar'),where=$('.where'),back=$('#back'),status=$('#status');
const AR='٠١٢٣٤٥٦٧٨٩',ar=n=>String(n).replace(/\d/g,d=>AR[d]);
const store={get(){try{return JSON.parse(localStorage.getItem('companies-law')||'{}')}catch(e){return{}}},set(o){try{localStorage.setItem('companies-law',JSON.stringify({...this.get(),...o}))}catch(e){}}};
const title=d=>d.dataset.title,docOf=el=>el&&el.closest('.doc'),inView=(v,id)=>id?$('[id="'+CSS.escape(id)+'"]',v):null;
const dec=s=>{try{return decodeURIComponent(s)}catch(e){return s}};
/* ---- الأقسام: كل باب في ملف داخل data ولا يُجلب إلا عند الحاجة، ولا يبقى في الصفحة إلا الباب المفتوح ---- */
const sections=new Map(CL.sections.map(([id,book,name])=>[id,{id,book,name}])),cache=new Map;
function load(id){if(!cache.has(id)){const p=loadData(id).then(html=>{const v=document.createElement('section'),s=sections.get(id);v.className='view doc';v.dataset.section=id;v.dataset.title=sections.get(CL.books[s.book]).name;v.innerHTML=html;delete REFDATA[id];return v});cache.set(id,p);p.catch(()=>cache.delete(id))}return cache.get(id)}
/* وجهة الرابط: #القسم/الموضع */
function parseHash(h){const m=dec(h).match(/^#([\w-]+)(?:\/(.+))?$/);return m&&(m[1]==='home'||sections.has(m[1]))?{page:m[1],id:m[2]||''}:null}
function to(a){const t=parseHash(a.getAttribute('href')||'');if(!t)return null;const p=a.dataset.p||'';if(p&&t.id.endsWith('-'+p))t.id=t.id.slice(0,-p.length-1);t.p=p;return t}
const hashOf=t=>'#'+t.page+(t.id?'/'+t.id+(t.p?'-'+t.p:''):'');
/* ---- التنقل ---- */
let doc=null,run=0,depth=0,key='';const pos=(()=>{try{return JSON.parse(sessionStorage.getItem('cl-pos')||'{}')}catch(e){return{}}})();
try{history.scrollRestoration='manual'}catch(e){}
addEventListener('pagehide',()=>{pos[key]=scrollY;try{sessionStorage.setItem('cl-pos',JSON.stringify(pos))}catch(e){}});
function scrollToEl(el){const y=scrollY+el.getBoundingClientRect().top-bar.offsetHeight-14;scrollTo({top:Math.max(0,y),behavior:'instant'})}
function jump(t,flash=true){const e=t.id&&doc&&(t.p&&inView(doc,t.id+'-'+t.p)||inView(doc,t.id));if(!e){scrollTo({top:0,behavior:'instant'});return}scrollToEl(e);if(flash){e.classList.remove('flash');void e.offsetWidth;e.classList.add('flash');setTimeout(()=>e.classList.remove('flash'),2300)}}
function mount(v,t){clearFind();if(doc!==v){doc?.remove();doc=v;targets=null;if(v)main.append(v)}home.hidden=!!v;status.hidden=true;pager(v?t.page:'');
 if(lastAct&&!v){lastAct.classList.remove('act');lastAct.removeAttribute('aria-current');lastAct=null}
 const s=sections.get(t.page);$('.hm').classList.toggle('on',!v);$$('.nd').forEach(n=>n.classList.toggle('on',!!s&&n.dataset.doc===s.book));if(!v)where.textContent='الرئيسية';
 document.title=(s?s.name+(s.name===title(v)?'':' — '+title(v))+' | ':'')+'مرجع نظام الشركات السعودي'}
/* زرا السابق والتالي في نهاية كل صفحة، ضمن الوثيقة نفسها */
function pager(id){$('.pager')?.remove();const s=sections.get(id);if(!s)return;const list=CL.sections.filter(x=>x[1]===s.book),i=list.findIndex(x=>x[0]===id);if(list.length<2)return;
 const n=document.createElement('nav');n.className='pager';n.setAttribute('aria-label','التنقل بين الأبواب');
 for(const[x,rel,label]of[[list[i-1],'prev','→ السابق'],[list[i+1],'next','التالي ←']]){if(!x)continue;const a=document.createElement('a'),m=document.createElement('small');a.href='#'+x[0];a.rel=rel;m.textContent=label;a.append(m,x[0]===CL.books[s.book]?'فهرس '+x[2]:x[2]);n.append(a)}
 main.append(n)}
async function route(t,{y=null,hit=null}={}){const my=++run;back.hidden=!depth;document.body.classList.remove('open');let v=null;
 if(t.page!=='home'){const slow=setTimeout(()=>{if(my===run)wait(false)},150);
  try{v=await load(t.page)}catch(e){clearTimeout(slow);if(my===run)wait(true,()=>route(t,{y,hit}));return}clearTimeout(slow);if(my!==run)return}
 mount(v,t);const settle=f=>{if(hit)openHit(hit);else if(y!==null)scrollTo({top:y,behavior:'instant'});else jump(t,f)};settle(true);follow();
 /* وصول الخط بعد أول عرض يغيّر ارتفاع الأسطر: يُعاد الموضع ما لم يتحرك القارئ */
 if(document.fonts&&document.fonts.status!=='loaded'){const at=scrollY;document.fonts.ready.then(()=>{if(my===run&&Math.abs(scrollY-at)<3)settle(false)})}}
function wait(failed,again){clearFind();doc?.remove();doc=null;targets=null;pager('');home.hidden=true;status.hidden=false;status.textContent=failed?'تعذّر تحميل الباب. تحقّق من الاتصال. ':'جارٍ تحميل الباب…';if(failed){const b=document.createElement('button');b.textContent='إعادة المحاولة';b.onclick=again;status.append(b)}}
const newKey=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
function setState(m,url){try{history[m]({d:depth,k:key},'',url)}catch(e){}}
function visit(t,hit){hideAll();pos[key]=scrollY;depth++;key=newKey();setState('pushState',hashOf(t));route(t,{hit})}
back.onclick=()=>{hideAll();history.back()};
/* الروابط القديمة (#n12) تُحوَّل إلى قسمها */
function resolve(){const h=location.hash;if(!h||h==='#')return{page:'home',id:''};const t=parseHash(h);if(t)return t;const id=dec(h.slice(1));
 if(id.startsWith('d-')&&CL.books[id.slice(2)])return{page:CL.books[id.slice(2)],id:''};
 for(let k=id;k;k=k.includes('-')?k.slice(0,k.lastIndexOf('-')):'')if(place0().has(k))return{page:place0().get(k),id};return{page:'home',id:''}}
let places=null;function place0(){if(!places){places=new Map([...navLink].map(([i,a])=>[i,to(a).page]));for(const s in CL.more)CL.more[s].split(' ').forEach(i=>places.set(i,s))}return places}
addEventListener('popstate',e=>{if(location.hash==='#reading')return;hideAll();pos[key]=scrollY;const s=e.state,t=resolve();if(s){depth=s.d||0;key=s.k}else{depth++;key=newKey();setState('replaceState',hashOf(t))}route(t,{y:s&&key in pos?pos[key]:null})});
$('#home-b').onclick=()=>visit({page:'home',id:''});
/* ---- القائمة الجانبية تتبع القراءة ---- */
const links=$$('.tree a:not(.idx)'),navLink=new Map(links.map(a=>[to(a).id,a]));
let targets=null,lastAct=null,frame=0;
function follow(){frame=0;if(!doc)return;
 if(!targets)targets=$$('[id]',doc).filter(e=>navLink.has(e.id));if(!targets.length){where.textContent=title(doc);return}
 const edge=bar.offsetHeight+40;let lo=0,hi=targets.length-1;while(lo<hi){const m=(lo+hi+1)>>1;if(targets[m].getBoundingClientRect().top<=edge)lo=m;else hi=m-1}
 const first=targets[lo].getBoundingClientRect().top>edge,a=navLink.get(targets[lo].id);
 where.innerHTML='';const b=document.createElement('b');b.textContent=title(doc);where.append(b);if(!first)where.append(' · '+a.textContent);
 if(a===lastAct||filter.value.trim())return;
 if(lastAct){lastAct.classList.remove('act');lastAct.removeAttribute('aria-current')}lastAct=a;a.classList.add('act');a.setAttribute('aria-current','location');
 const keep=new Set;for(let p=a.parentElement;p&&p!==side;p=p.parentElement)if(p.tagName==='DETAILS'){p.open=true;keep.add(p)}
 $$('.tree details[open]').forEach(d=>{if(!keep.has(d))d.open=false});
 requestAnimationFrame(()=>{const r=a.getBoundingClientRect(),s=side.getBoundingClientRect(),top=s.top+$('.sh').offsetHeight,h=s.bottom-top;if(r.top<top+h*.2||r.bottom>top+h*.75)side.scrollTop+=r.top-top-h*.38});
}
const tick=()=>{if(!frame)frame=requestAnimationFrame(follow)};addEventListener('scroll',tick,{passive:true});addEventListener('resize',tick);
/* ---- التطبيع ---- */
const FOLD={'أ':'ا','إ':'ا','آ':'ا','ٱ':'ا','ة':'ه','ى':'ي','ؤ':'و','ئ':'ي'};for(let i=0;i<10;i++){FOLD[AR[i]]=String(i);FOLD['۰۱۲۳۴۵۶۷۸۹'[i]]=String(i)}
function fold(s,map){let o='',sp=true;for(let i=0;i<s.length;i++){let c=s[i];if(/[\u064b-\u065f\u0670ـ\u200c-\u200f]/.test(c))continue;if(/[\s\u00a0]/.test(c)){if(sp)continue;c=' ';sp=true}else{sp=false;c=FOLD[c]||c.toLowerCase()}o+=c;if(map)map.push(i)}return o}
/* مرشّح الفهرس */
const leaves=links.map(a=>({a,t:fold(a.textContent),n:(to(a).id.match(/^[a-z]+(\d+)$/)||[])[1]}));
let saved=null;
filter.addEventListener('input',()=>{const q=fold(filter.value).trim(),all=$$('.tree details');
 if(!q){$$('.tree [hidden]').forEach(e=>e.hidden=false);$('.nores').hidden=true;if(saved)all.forEach(d=>d.open=saved.has(d));saved=null;lastAct?.classList.remove('act');lastAct=null;follow();return}
 if(!saved)saved=new Set(all.filter(d=>d.open));const w=q.split(' '),num=q.replace(/^(ال)?ماده /,'');let n=0;
 $$('.tree li').forEach(l=>l.hidden=true);all.forEach(d=>{d.hidden=true;d.open=false});
 for(const x of leaves){if(!(x.n===num||w.every(k=>x.t.includes(k))))continue;n++;for(let p=x.a;p&&!p.matches('.tree');p=p.parentElement){if(p.tagName==='LI')p.hidden=false;if(p.tagName==='DETAILS'){p.hidden=false;p.open=true}}const d=x.a.closest('summary')?.parentElement;if(d)$$('li,details',d).forEach(e=>e.hidden=false)}
 $('.nores').hidden=n>0;side.scrollTop=0});
/* ---- البحث: يجلب الأبواب المطلوبة أول مرة ثم يحتفظ بها ---- */
function units(v){const us=[],o=[];(function walk(r){for(const e of r.children){if(e.matches('article,p,li,tr,.hd,header'))us.push(e);else walk(e)}})(v);let part='';for(const e of us){if(e.matches('.hd')){part=e.textContent;o.push([e,part,1])}else o.push([e,part,0])}return o}
function mk(e,v,part,hd,pg,i){let text='';if(e.matches('article'))for(const c of e.children)text+=(c.matches('h5')?[...c.childNodes].filter(n=>!(n.matches&&n.matches('.refs,.src'))).map(n=>n.textContent).join(''):c.textContent)+' ';else text=[...e.querySelectorAll('td,p')].map(c=>c.textContent).join(' ')||e.textContent;text=text.trim();
 const h=e.matches('article')?$('h5',e):null,t=h?[...h.childNodes].filter(n=>!(n.matches&&n.matches('.refs,.src'))).map(n=>n.textContent).join('').trim():hd?text:'';return{e,v,pg,i,part,text,t,f:fold(text),ft:fold(t),n:e.dataset.n,hd,reg:!!e.closest('.reg')}}
function parse(s){const ph=[],f=fold(s).replace(/["«»“”]([^"«»“”]+)["«»“”]/g,(m,a)=>{ph.push(a.trim());return' '}).trim();const w=[...ph,...f.split(' ')].filter(x=>x&&(x.length>1||/\d/.test(x)));return{w,all:f&&!ph.length?f.trim():''}}
let results=[],terms=[],shown=0;
const qi=$('#q'),scope=$('#scope'),out=$('#out'),index=new Map;let sr=0,timer;const hits=new WeakMap;
const indexOf=async pg=>{if(!index.has(pg)){const v=await load(pg);index.set(pg,units(v).map(([e,part,hd],i)=>mk(e,v,part,hd,pg,i)))}return index.get(pg)};
async function search(){const my=++sr,raw=qi.value.trim(),s=scope.value;out.replaceChildren();results=[];shown=0;$('#cards').hidden=!!raw;
 if(!raw)return;
 const c=document.createElement('p');c.className='hint';c.setAttribute('role','status');out.append(c);
 const list=CL.sections.filter(p=>!s||p[1]===s).map(p=>p[0]),todo=list.slice();let done=0,bad=0;
 const prog=()=>{if(my===sr)c.textContent='جارٍ تحميل النصوص للبحث… '+ar(done)+' من '+ar(list.length)};if(list.some(p=>!index.has(p)))prog();
 await Promise.all(Array.from({length:8},async()=>{while(todo.length&&my===sr){try{await indexOf(todo.shift())}catch(e){bad++}done++;prog()}}));if(my!==sr)return;
 const{w,all}=parse(raw),num=(fold(raw).match(/^(?:(?:ال)?ماده )?(\d+)$/)||[])[1];terms=w;
 if(w.length)for(const pg of list)for(const u of index.get(pg)||[]){let r=0;if(num&&u.n===num)r=u.reg?900:1000;else if(num&&/ماده/.test(fold(raw)))continue;else if(w.every(k=>u.f.includes(k))){r=10;if(all&&u.f.includes(all))r+=50;if(w.every(k=>u.ft.includes(k)))r+=100;if(all&&u.ft.includes(all))r+=60}if(r)results.push([r,u])}
 results.sort((a,b)=>b[0]-a[0]);
 const per={};results.forEach(([,u])=>per[title(u.v)]=(per[title(u.v)]||0)+1);
 c.textContent=(results.length?'عدد النتائج: '+ar(results.length)+(s?'':' — '+Object.entries(per).map(([k,n])=>k+' ('+ar(n)+')').join('، ')):'لا توجد نتائج. جرّب كلمات أقل أو اختر «كل الملفات».')+(bad?' تعذّر تحميل '+ar(bad)+' من الصفحات، فالنتائج ناقصة؛ أعد البحث.':'');page()}
function page(){$('.more',out)?.remove();for(const[,u]of results.slice(shown,shown+40)){const d=document.createElement('div');d.className='res';const a=document.createElement('a'),sm=document.createElement('small'),p=document.createElement('p');a.href='#'+u.pg+(u.e.id?'/'+u.e.id:'');hits.set(a,u);a.textContent=u.t||(u.part||'مقدمة');if(u.e.id)a.dataset.to=u.e.id;sm.textContent=title(u.v)+(u.reg?' — لائحة تنفيذية':'')+(u.part&&u.part!==a.textContent?' · '+u.part:'');snippet(p,u);d.append(a,sm,p);out.append(d)}
 shown+=40;if(shown<results.length){const b=document.createElement('button');b.className='more';b.textContent='عرض المزيد ('+ar(results.length-shown)+')';b.onclick=page;out.append(b)}}
qi.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(search,220)});scope.onchange=search;$('.sf').onsubmit=e=>{e.preventDefault();clearTimeout(timer);search()};
function snippet(p,u){const map=[],f=fold(u.text,map),base=u.t?Math.min(f.length,u.ft.length+1):0;let i=-1;for(const k of terms){const j=f.indexOf(k,base);if(j>=0&&(i<0||j<i))i=j}if(i<0)i=base;const a=Math.max(base,i-70),b=Math.min(f.length,a+260),hit=[];for(const k of terms)for(let j=f.indexOf(k,a);j>=0&&j<b;j=f.indexOf(k,j+k.length))hit.push([j,Math.min(b,j+k.length)]);hit.sort((x,y)=>x[0]-y[0]);
 let c=a;const at=x=>x<map.length?map[x]:u.text.length;if(a>base)p.append('… ');for(const[x,y]of hit){if(x<c)continue;p.append(u.text.slice(at(c),at(x)));const m=document.createElement('mark');m.textContent=u.text.slice(at(x),at(y-1)+1);p.append(m);c=y}p.append(u.text.slice(c>a&&c?at(c-1)+1:at(c),at(b)));if(b<f.length)p.append(' …')}
$('#search-b').onclick=()=>{if(doc||!status.hidden)visit({page:'home',id:''});else scrollTo({top:0,behavior:'instant'});qi.focus();qi.select()};
addEventListener('keydown',e=>{if((e.key==='/'&&!/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName))||((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k')){e.preventDefault();$('#search-b').click()}});
/* تمييز الكلمات داخل الصفحة والتنقل بينها */
const find=$('#find');let ranges=[],ri=0;
function clearFind(){find.hidden=true;ranges=[];if(window.CSS&&CSS.highlights){CSS.highlights.delete('hit');CSS.highlights.delete('cur')}}
function openHit(u){const e=u.e;terms=u.q;
 const w=document.createTreeWalker(doc,NodeFilter.SHOW_TEXT);ranges=[];while(w.nextNode()){const n=w.currentNode,map=[],f=fold(n.data,map);for(const k of terms)for(let j=f.indexOf(k);j>=0;j=f.indexOf(k,j+k.length)){const r=document.createRange();r.setStart(n,map[j]);r.setEnd(n,map[j+k.length-1]+1);ranges.push(r)}}
 ranges.sort((a,b)=>a.compareBoundaryPoints(0,b));if(window.CSS&&CSS.highlights&&ranges.length)CSS.highlights.set('hit',new Highlight(...ranges));
 ri=ranges.findIndex(r=>e.contains(r.startContainer));if(ri<0){scrollToEl(e);ri=0}else step(0);if(e.matches('article')&&ranges.length&&ranges[ri].getBoundingClientRect().top-e.getBoundingClientRect().top<innerHeight*.5)scrollToEl(e);find.hidden=!ranges.length;label();follow()}
function label(){$('span',find).textContent='«'+terms.join(' ')+'» '+ar(ri+1)+' من '+ar(ranges.length)}
function step(d){if(!ranges.length)return;ri=(ri+d+ranges.length)%ranges.length;const r=ranges[ri];if(window.CSS&&CSS.highlights)CSS.highlights.set('cur',new Highlight(r));const y=r.getBoundingClientRect().top;if(y<bar.offsetHeight+20||y>innerHeight-90)scrollTo({top:scrollY+y-innerHeight*.35,behavior:'instant'});label()}
$('#fn').onclick=()=>step(1);$('#fp').onclick=()=>step(-1);$('#fx').onclick=clearFind;
/* ---- نوافذ المعاينة ---- */
let panels=[],z=1000,openT,pend=null,drag=null,epoch=0;const fine=()=>matchMedia('(hover:hover)').matches;
const cand=el=>el.closest?.('a.ref,.res a[data-to]');
function kill(p){panels=panels.filter(x=>x!==p);p.box.remove();p.src.removeAttribute('aria-expanded')}
function hideAll(){epoch++;clearTimeout(openT);pend=null;panels.slice().forEach(kill)}
function place(p){const b=p.box,g=12,r=p.src.getClientRects()[0]||p.src.getBoundingClientRect(),w=b.offsetWidth,h=b.offsetHeight;let x=Math.max(g,Math.min(innerWidth-w-g,r.right-w)),y=r.bottom+8;if(y+h>innerHeight-g)y=r.top-h-8>=g?r.top-h-8:Math.max(g,innerHeight-h-g);
 const o=panels.filter(q=>q!==p).map(q=>q.box.getBoundingClientRect()),ok=(x,y)=>x>=g&&x+w<=innerWidth-g&&y>=g&&y+h<=innerHeight-g&&o.every(q=>x+w+6<=q.left||x>=q.right+6||y+h+6<=q.top||y>=q.bottom+6);
 if(o.length&&!ok(x,y)){let f=0;for(const yy of[y,...o.map(q=>q.top)])for(const xx of[g,innerWidth-w-g,...o.flatMap(q=>[q.right+g,q.left-w-g])])if(!f&&ok(xx,yy)){x=xx;y=yy;f=1}if(!f){const q=o[o.length-1];x=q.left-24;y=q.top+34}}
 move(p,x,y)}
function move(p,x,y){const b=p.box;b.style.left=Math.max(8,Math.min(innerWidth-b.offsetWidth-8,x))+'px';b.style.top=Math.max(8,Math.min(innerHeight-b.offsetHeight-8,y))+'px'}
function fill(p,whole){const{el,pid}=p,body=$('.pb',p.box),hd=$('b',p.box),nodes=[];let sub=null;
 if(el.matches('article')){sub=!whole&&pid&&inView(docOf(el),el.id+'-'+pid);if(sub){nodes.push(sub);const l=+sub.dataset.l;for(let n=sub.nextElementSibling;n&&!(n.dataset.l&&+n.dataset.l<=l);n=n.nextElementSibling)nodes.push(n)}else nodes.push(...[...el.children].filter(n=>!n.matches('h5')));
  const h=$('h5',el);hd.textContent=(sub?'الفقرة ('+ar(pid.split('-').join('/'))+') من ':'')+[...h.childNodes].filter(n=>!(n.matches&&n.matches('.refs,.src,sup'))).map(n=>n.textContent).join('').trim().replace(/:$/,'')}
 else if(el.matches('li')){nodes.push(...el.childNodes);hd.textContent='هامش ('+ar([...el.parentElement.children].indexOf(el)+1)+')'}else{nodes.push(el);hd.textContent='معاينة'}
 body.replaceChildren(...nodes.map(n=>n.cloneNode(true)));$$('.back',body).forEach(a=>a.remove());$$('[id]',body).forEach(n=>n.removeAttribute('id'));[...body.children].forEach(n=>n.removeAttribute('id'));$$('[aria-expanded]',body).forEach(n=>n.removeAttribute('aria-expanded'));body.scrollTop=0;
 const t=$('.pf button',p.box);t.hidden=!(sub||(whole&&pid));t.textContent=sub?'عرض المادة كاملة':'عرض الفقرة فقط';t.onclick=()=>{fill(p,!!sub);const r=p.box.getBoundingClientRect();move(p,r.left,r.top)}}
async function open(a,click){const t=to(a),ep=epoch;if(!t)return;let d;try{d=await load(t.page)}catch(e){if(click&&ep===epoch)follow_(a,t);return}
 const el=inView(d,t.id);if(!el||!a.isConnected||ep!==epoch||(!click&&pend!==a)||panels.some(p=>p.src===a))return;if(panels.length>7)kill(panels[0]);
 const b=document.createElement('aside');b.className='pv';b.setAttribute('role','dialog');b.innerHTML='<div class="ph" title="اسحب لنقل النافذة"><div><b></b><small></small></div><button type="button" aria-label="إغلاق المعاينة">×</button></div><div class="pb" tabindex="0"></div><div class="pf"><a href="#">الانتقال إلى الموضع ←</a><button type="button"></button></div>';
 const p={box:b,src:a,el,pid:t.p};b.style.zIndex=++z;document.body.append(b);const v=docOf(el);let part='';for(let n=el.closest('.box')||el;n;n=n.previousElementSibling)if(n.matches('.hd')){part=n.textContent;break}
 $('small',b).textContent=title(v)+(el.closest('.reg')?' — '+$('.bt',el.closest('.reg')).textContent:'')+(part?' · '+part:'');b.setAttribute('aria-label','معاينة');
 fill(p,false);panels.push(p);a.setAttribute('aria-expanded','true');place(p);
 $('.ph button',b).onclick=()=>kill(p);$('.pf a',b).onclick=e=>{e.preventDefault();e.stopPropagation();follow_(a,t)};b.addEventListener('pointerdown',()=>b.style.zIndex=++z);
 const h=$('.ph',b);h.onpointerdown=e=>{if(e.target.closest('button'))return;const r=b.getBoundingClientRect();drag={p,dx:e.clientX-r.left,dy:e.clientY-r.top};h.setPointerCapture(e.pointerId)};h.onpointermove=e=>{if(drag&&drag.p===p)move(p,e.clientX-drag.dx,e.clientY-drag.dy)};h.onpointerup=h.onpointercancel=()=>drag=null}
document.addEventListener('pointerover',e=>{if(e.pointerType==='touch'||drag)return;const a=cand(e.target);if(!a||a===pend)return;clearTimeout(openT);pend=a;openT=setTimeout(()=>{if(pend===a)open(a)},280)});
document.addEventListener('pointerout',e=>{if(pend&&!pend.contains(e.relatedTarget)){clearTimeout(openT);pend=null}});
document.addEventListener('focusin',e=>{const a=cand(e.target);if(a&&a.matches(':focus-visible')){clearTimeout(openT);pend=a;openT=setTimeout(()=>pend===a&&open(a),350)}});
document.addEventListener('click',e=>{const a=e.target.closest('a[href]'),t=a&&to(a);
 if(t){if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();
  if(a.matches('.ref')){if(a.closest('.pv')){open(a,1);return}if(!fine()){if(!panels.some(p=>p.src===a)){hideAll();open(a,1)}return}}
  follow_(a,t);return}
 if(panels.length&&!e.target.closest('.pv'))hideAll()});
addEventListener('keydown',e=>{if(e.key!=='Escape')return;if(panels.length)kill(panels.reduce((a,b)=>+a.box.style.zIndex>+b.box.style.zIndex?a:b));else if(!find.hidden)clearFind();else document.body.classList.remove('open')});
/* ---- التفضيلات ---- */
const pr=store.get();let size=pr.size||18;const setSize=n=>{size=Math.max(14,Math.min(28,n));document.body.style.setProperty('--size',size+'px');store.set({size})};if(pr.size)setSize(size);
$('#up').onclick=()=>setSize(size+1);$('#dn').onclick=()=>setSize(size-1);
$('#dark').onclick=()=>{const d=document.body.classList.toggle('dark');store.set({dark:d})};$('#print').onclick=()=>print();
$('#menu').onclick=()=>{if(innerWidth<=860)document.body.classList.toggle('open');else store.set({nos:document.body.classList.toggle('nos')});lastAct?.classList.remove('act');lastAct=null;follow()};$('.veil').onclick=()=>document.body.classList.remove('open');
/* نتيجة البحث تُفتح مع تمييز كلماتها، وغيرها ينتقل مباشرة */
function follow_(a,t){const u=hits.get(a);visit(t,u?{e:u.e,q:[...terms]}:null)}
/* ---- البداية ---- */
{const s=history.state,t=resolve();if(s&&s.k){depth=s.d||0;key=s.k}else key=newKey();setState('replaceState',location.hash?hashOf(t):location.href);route(t,{y:s&&key in pos?pos[key]:null})}
})();
