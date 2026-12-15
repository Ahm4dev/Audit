/* Audit-Plus · v12 · «مسار العمل» — a guided, end-to-end path on the engagement overview.
   Eight steps that follow the audit from acceptance to the report; each step reads its status from the
   data the program already keeps (sections' progress, trial balance, classification, materiality, adjustments)
   and links straight to the screen where the work is done. The first step that is not finished is the «next step». */
'use strict';
const WF_STEPS=()=>{
 const sec=id=>{try{const s=ctTree().find(x=>x.id===id);if(!s)return null;const refs=[];for(const g of s.groups){refs.push(...(g.items||[]));for(const a of (g.areas||[]))refs.push(a.main)}return catProg(refs)}catch(e){return null}};
 const pc=p=>p&&p.t?p.p:0;
 const tbOk=typeof TBSTORE!=='undefined'&&TBSTORE.ready();
 let fsP=0,fsUn=0;if(tbOk&&typeof fsPrepStatus==='function'){try{const s=fsPrepStatus();fsP=s.pct;fsUn=s.un.length}catch(e){}}
 const M=typeof matState==='function'?matState():{set:false};
 let openA=0,openF=0;try{const o=openRecsAll();openA=o.a.length;openF=o.f.length}catch(e){}
 const pl=sec('PL'),ra=sec('RA'),rr=sec('RR'),pp=sec('PP'),co=sec('CO');
 const resp=(rr&&pp&&(rr.t+pp.t))?Math.round(((rr.d+pp.d)/(rr.t+pp.t))*100):Math.round((pc(rr)+pc(pp))/2);
 return [
  {ico:'🤝',t:'القبول والتخطيط',d:'قبول العميل، خطاب الارتباط، فهم المنشأة',p:pc(pl),href:L('map')+'#sec-PL'},
  {ico:'📒',t:'ميزان المراجعة',d:tbOk?`${TBSTORE.rows.length.toLocaleString('en-US')} حساب مرفوع`:'ارفع ميزان العميل (Excel / CSV)',p:tbOk?100:0,href:L(tbOk?'tb':'tb/upload')},
  {ico:'🏷',t:'التبويب والقوائم',d:!tbOk?'بعد رفع الميزان':fsUn?`${fsUn.toLocaleString('en-US')} حساب بلا تبويب`:'القوائم جاهزة من الميزان',p:tbOk?fsP:0,href:L(tbOk&&fsUn?'tb/cls':'tb/fs')},
  {ico:'⚖️',t:'الأهمية النسبية',d:M.set?`OM ${fmtN(M.om)}`:'اختر المعيار والنسبة (A500)',p:M.set?100:0,href:L('wp/A500')},
  {ico:'🎯',t:'تقييم المخاطر',d:'المخاطر الجوهرية، الاحتيال، الرقابة',p:pc(ra),href:L('map')+'#sec-RA'},
  {ico:'🛠',t:'الاستجابة والإجراءات',d:'اختبارات الرقابة والإجراءات الجوهرية',p:resp,href:L('map')+'#sec-RR'},
  {ico:'⚠️',t:'التسويات والملاحظات',d:openA||openF?`${openA} تسوية · ${openF} استثناء مفتوح`:'لا بنود مفتوحة',p:null,open:openA+openF,href:L('logs/a')},
  {ico:'🏁',t:'الإقفال والتقرير',d:'الأحداث اللاحقة، الإقرارات، الرأي',p:pc(co),href:L('map')+'#sec-CO'}]};
function wfHTML(){let S;try{S=WF_STEPS()}catch(e){logErr&&logErr('workflow',e);return ''}
 /* «التسويات» has no progress of its own: finished only when nothing is open AND the response work is done */
 const done=s=>s.p==null?(!s.open&&S[5].p>=100):s.p>=100;
 const next=S.findIndex(s=>!done(s));
 const n=next<0?null:S[next];
 return `<section class="wf card" aria-label="مسار العمل"><div class="wf-h"><h3>مسار العمل</h3>${n?`<a class="btn sm" href="${n.href}">الخطوة التالية: ${esc(n.t)} ←</a>`:'<span class="b ok">اكتملت كل المراحل ✓</span>'}</div>
 <ol class="wf-s">${S.map((s,i)=>{const st=done(s)?'done':i===next?'cur':((s.p>0||s.open)?'part':'');return `<li class="${st}"><a href="${s.href}"><span class="wf-n" aria-hidden="true">${st==='done'?'✓':i+1}</span><span class="wf-t"><b><span aria-hidden="true">${s.ico}</span> ${esc(s.t)}</b><small>${esc(s.d)}</small>${s.p!=null?`<i class="wf-b" style="--p:${Math.max(0,Math.min(100,s.p))}%"></i>`:''}</span></a></li>`}).join('')}</ol></section>`}
(function(){if(typeof V==='undefined'||!V.dash)return;const o=V.dash;V.dash=function(){const h=o.apply(this,arguments);const w=wfHTML();if(!w)return h;
 const i=h.indexOf('<div class="dcards">');return i<0?w+h:h.slice(0,i)+w+h.slice(i)}})();

/* New engagement: the «period end» follows the fiscal year typed in the dialog (was always the current calendar year) */
document.addEventListener('input',e=>{const y=e.target;if(!y||y.name!=='year'||!y.closest||!y.closest('#dlg'))return;const f=y.closest('form')||y.closest('#dlg');const p=f&&f.querySelector('input[name=period]');
 if(!p||!/^\d{4}$/.test(y.value.trim()))return;const cur=p.value||'';p.value=y.value.trim()+(/^\d{4}(-\d\d-\d\d)$/.test(cur)?cur.slice(4):'-12-31')});

/* English phrases for the runtime translation layer (js/v10/70-i18n-engine.js); numbers are written as # */
if(typeof I18N_EN!=='undefined')Object.assign(I18N_EN,{
"مسار العمل":"Engagement path","الخطوة التالية:":"Next step:","اكتملت كل المراحل ✓":"All stages complete ✓",
"القبول والتخطيط":"Acceptance & planning","قبول العميل، خطاب الارتباط، فهم المنشأة":"Client acceptance, engagement letter, understanding the entity",
"ميزان المراجعة":"Trial balance","# حساب مرفوع":"# accounts uploaded","ارفع ميزان العميل (Excel / CSV)":"Upload the client's trial balance (Excel / CSV)",
"التبويب والقوائم":"Classification & statements","بعد رفع الميزان":"After uploading the trial balance","# حساب بلا تبويب":"# accounts unclassified","القوائم جاهزة من الميزان":"Statements ready from the trial balance",
"الأهمية النسبية":"Materiality","اختر المعيار والنسبة (A#)":"Choose the benchmark and rate (A#)",
"تقييم المخاطر":"Risk assessment","المخاطر الجوهرية، الاحتيال، الرقابة":"Significant risks, fraud, controls",
"الاستجابة والإجراءات":"Response & procedures","اختبارات الرقابة والإجراءات الجوهرية":"Tests of controls and substantive procedures",
"التسويات والملاحظات":"Adjustments & findings","لا بنود مفتوحة":"No open items","# تسوية · # استثناء مفتوح":"# adjustments · # open exceptions",
"الإقفال والتقرير":"Completion & report","الأحداث اللاحقة، الإقرارات، الرأي":"Subsequent events, representations, opinion"});
