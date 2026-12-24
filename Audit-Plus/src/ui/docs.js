/** الخطابات والتقارير: القائمة، المحرر، نقاط خطاب الإدارة، ومتابعة نقاط السنة السابقة. */
import { app, G, readOnly, S } from '../core/app.js';
import { L, T, SEP } from '../core/i18n.js';
import { uid } from '../core/util.js';
import { templateBy, templates } from '../content/index.js';
import { buildDoc, DOC_STATUS, ML_CATS, ML_FIELDS, opinionFor, option, PRIOR_STATUS, priorPoints, sevName } from '../engine/docs.js';
import { buildDocx } from '../io/docx.js';
import { act, ask, badge, btn, card, download, empty, esc, fold, note, printHtml } from './dom.js';
import { field, select } from './fields.js';
import { page } from './shell.js';
import { docCtx, href, mis, paperLink, points } from './model.js';
import { head } from './records.js';

const stat = id => { const s = DOC_STATUS.find(x => x[0] === G(`doc.${id}.st`, 'NS')) || DOC_STATUS[0]; return badge(L(s[1], s[2]), { NS: 'quiet', DR: 'info', RV: 'warn', FN: 'ok' }[s[0]]); };
page('documents', {
  needs: 'eng', title: () => L('الخطابات والتقارير', 'Letters and reports'),
  html(arg) {
    const t = [['', L('المستندات', 'Documents')], ['points', L('نقاط خطاب الإدارة', 'Management letter points')], ['prior', L('نقاط السنة السابقة', 'Prior-year points')]];
    const body = arg === 'points' ? pointsHtml() : arg === 'prior' ? priorHtml() : templates.cats.map(c => card(esc(T(c[1])), `<ul class="list">${templates.items.filter(i => i.cat === c[0]).map(i => `<li><span class="g"><a href="${href('document', i.id)}"><b>${esc(L(i.ar, i.en))}</b></a><br><small>${i.isa ? `ISA ${esc(i.isa)} · ` : ''}${esc(T(i.desc || ''))}</small></span>${stat(i.id)}</li>`).join('')}</ul>`)).join('');
    return head(L('الخطابات والتقارير', 'Letters and reports'), L('تُبنى من بيانات الارتباط. نصوص المستندات بالعربية، وتُصدَّر إلى Word أو تُطبع.', 'Built from engagement data. Document text is in Arabic, with Word export and print.')) + `<nav class="tabs">${t.map(x => `<a href="${href('documents', x[0])}"${x[0] === arg ? ' aria-current="page"' : ''}>${x[1]}</a>`).join('')}</nav>${body}`;
  },
});
const mark = s => esc(s).replace(/\u0001([^\u0002]*)\u0002/g, '<mark>$1</mark>').replace(/\n/g, '<br>');
const blockHtml = b => b.t === 'table' ? `<div class="tw"><table><thead><tr>${b.head.map(h => `<th>${mark(h)}</th>`).join('')}</tr></thead><tbody>${b.rows.map(r => `<tr>${r.map(c => `<td>${mark(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : b.t === 'li' ? `<p class="li">• ${mark(b.x)}</p>` : b.t === 'h' ? `<h3>${mark(b.x)}</h3>` : b.t === 'h4' ? `<h4>${mark(b.x)}</h4>` : `<p>${b.b ? `<b>${mark(b.b)}:</b> ` : ''}${mark(b.x)}</p>`;
let editing = '';
/** عنوان المستند دون الشرح بين القوسين. */
const titleAr = d => d.t.ar.replace(/\s*\([^)]*\)\s*$/, '');
const docHtml = (d, edit) => `<h1>${esc(titleAr(d))}</h1>${d.secs.map(s => `<div class="sec">${edit && !s.auto && !readOnly() ? `<span class="ed">${btn('', 'doc.edit', { ic: 'edit', title: L('تعديل الفقرة', 'Edit section'), data: { id: d.id, s: s.sid }, sm: 1 })}</span>` : ''}${s.head ? `<h3>${mark(s.head)}</h3>` : ''}${edit && editing === d.id + s.sid ? `<textarea id="secedit" rows="10">${esc(s.source)}</textarea><div class="row">${btn(L('حفظ الفقرة', 'Save section'), 'doc.secsave', { kind: 'pri', data: { id: d.id, s: s.sid }, sm: 1 })}${s.edited ? btn(L('استعادة النص الأصلي', 'Restore original'), 'doc.secreset', { data: { id: d.id, s: s.sid }, sm: 1 }) : ''}${btn(L('إلغاء', 'Cancel'), 'doc.edit', { data: { id: '', s: '' }, sm: 1 })}</div>` : s.blocks.map(blockHtml).join('')}</div>`).join('')}`;
page('document', {
  needs: 'eng', title: id => templateBy[id] ? L(templateBy[id].ar, templateBy[id].en) : '',
  before() { editing = ''; },
  html(id) {
    const t = templateBy[id]; if (!t) return empty(L('المستند غير موجود', 'Document not found')); const d = buildDoc(docCtx(), id), fin = G(`doc.${id}.st`) === 'FN', x = mis().status, op = option(G, id, 'op');
    const own = (t.opts || []).map(o => select(`doc.${id}.o.${o[0]}`, o[2].map(v => [v[0], T(v[1])]), { label: T(o[1]), dv: option(G, id, o[0]), re: 1 })).join(''), vars = (t.vars || []).map(v => field(`doc.${id}.v.${v[0]}`, { label: T(v[1]), t: 'area', rows: 1, dv: v[2] })).join('');
    return `<div class="ph"><div><div class="crumb"><a href="${href('documents')}">${L('الخطابات والتقارير', 'Letters and reports')}</a></div><h1>${esc(L(t.ar, t.en))}</h1><p>${t.isa ? `ISA ${esc(t.isa)} · ` : ''}${t.wp ? paperLink(t.wp) : ''}</p></div><div class="row">${btn('Word', 'doc.word', { ic: 'down', data: { id }, kind: 'pri' })}${btn(L('طباعة', 'Print'), 'doc.print', { ic: 'print', data: { id } })}</div></div>
      ${id === 'audrep' && x === 'over' && op === 'U' ? note(L('التحريفات غير المصححة تتجاوز الأهمية الكلية بينما الرأي المختار غير معدل. راجع ISA 705.', 'Uncorrected misstatements exceed overall materiality but the selected opinion is unmodified. See ISA 705.'), 'bad') : ''}${d.missing.length ? note(`${L('بيانات ناقصة', 'Missing data')}: ${d.missing.map(esc).join(SEP())}. <a href="${href('setup')}">${L('بيانات الارتباط', 'Engagement setup')}</a>`, 'warn') : ''}
      <div class="split"><article class="doc" dir="rtl" lang="ar">${docHtml(d, true)}</article><aside>${card(L('الإعداد', 'Options'), `${select(`doc.${id}.st`, DOC_STATUS.map(s => [s[0], L(s[1], s[2])]), { label: L('الحالة', 'Status'), dv: 'NS', re: 1 })}${id === 'audrep' ? btn(L('مساعد اختيار الرأي', 'Opinion helper'), 'doc.opinion', { sm: 1 }) : ''}<div class="fgrid">${own}</div>${vars ? `<h3>${L('نصوص خاصة', 'Specific text')}</h3><div class="fgrid">${vars}</div>${btn(L('تحديث المستند', 'Refresh document'), 'doc.refresh', { sm: 1 })}` : ''}${fin ? note(L('معلَّم كنهائي.', 'Marked final.'), 'ok') : ''}`)}</aside></div>`;
  },
});
const blocksOf = d => [...d.secs.flatMap(s => [...(s.head ? [{ t: 'h', x: s.head }] : []), ...s.blocks])];
export const docFile = async id => { const d = buildDoc(docCtx(), id); return { name: `${titleAr(d)} - ${app.company.name} ${G('eng.year', '')}.docx`, blob: await buildDocx(blocksOf(d), { title: titleAr(d), header: docCtx().firm, rtl: true }) }; };
act({
  'doc.edit': el => { const k = el.dataset.id + el.dataset.s; editing = editing === k ? '' : k; app.redraw(); document.getElementById('secedit')?.focus(); }, 'doc.refresh': () => app.redraw(),
  'doc.secsave': el => { const { id, s } = el.dataset; app.eng.setMany({ [`doc.${id}.s.${s}`]: document.getElementById('secedit').value, ...(G(`doc.${id}.st`, 'NS') === 'NS' ? { [`doc.${id}.st`]: 'DR' } : {}) }); editing = ''; app.redraw(); }, 'doc.secreset': el => { S(`doc.${el.dataset.id}.s.${el.dataset.s}`, null); editing = ''; app.redraw(); },
  'doc.word': async el => { const f = await docFile(el.dataset.id); download(f.blob, f.name); }, 'doc.print': el => { const d = buildDoc(docCtx(), el.dataset.id); printHtml(titleAr(d), `<article class="doc">${docHtml(d, false)}</article>`, 'rtl'); },
  'doc.opinion': async () => { const d = await ask(L('مساعد اختيار الرأي (ISA 705)', 'Opinion helper (ISA 705)'), [{ n: 'n', l: L('ما سبب المشكلة؟', 'What is the issue?'), t: 'select', o: [['', L('لا توجد مشكلة جوهرية', 'No material issue')], ['M', L('تحريف في القوائم المالية', 'Misstatement in the statements')], ['S', L('تعذر الحصول على أدلة كافية', 'Unable to obtain sufficient evidence')]] }, { n: 'e', l: L('ما مدى أثره؟', 'How far-reaching?'), t: 'select', o: [['0', L('غير جوهري', 'Not material')], ['1', L('جوهري وغير منتشر', 'Material, not pervasive')], ['2', L('جوهري ومنتشر', 'Material and pervasive')]] }], { ok: L('تطبيق', 'Apply') }); if (!d) return; app.eng.setMany({ 'doc.audrep.o.op': d.n ? opinionFor(d.n, +d.e) : 'U', ...(d.n ? { 'doc.audrep.o.basis': d.n } : {}) }); app.redraw(); },
});

/* ---------- نقاط خطاب الإدارة ---------- */
const catName = c => T(ML_CATS[c]?.[0] || c);
function pointsHtml() {
  const l = points(), inc = l.filter(p => p.inc).length;
  return card('', `<p>${L('المدرج في الخطاب', 'Included in the letter')}: <b>${inc}</b> / ${l.length}. ${L('تُجمع من الملاحظات واستثناءات البرنامج واستبيانات الرقابة وCOSO.', 'Collected from findings, programme exceptions, control questionnaires and COSO.')}</p><div class="row">${readOnly() ? '' : btn(L('نقطة جديدة', 'New point'), 'f.new', { ic: 'plus', data: { type: 'Control Deficiency قصور رقابي' } })}<a class="btn" href="${href('document', 'mgmtletter')}">${L('فتح خطاب الإدارة', 'Open management letter')}</a></div>`) + (l.length ? card('', l.map(p => fold('ml:' + p.key, `${esc(p.title)}`, () => `${field(`ml.${p.key}.title`, { label: L('العنوان', 'Title'), dv: p.title })}<div class="fgrid">${select(`ml.${p.key}.inc`, [['1', L('مدرجة', 'Included')], ['0', L('مستبعدة', 'Excluded')]], { label: L('في الخطاب', 'In letter'), dv: p.inc ? '1' : '0' })}${select(`ml.${p.key}.cat`, Object.keys(ML_CATS).map(c => [c, catName(c)]), { label: L('الفئة', 'Category'), dv: p.cat })}${select(`ml.${p.key}.sev`, ['H', 'M', 'L'].map(s => [s, sevName(s)]), { label: L('الأهمية', 'Severity'), dv: p.sev })}</div>${ML_FIELDS.map(f => field(`ml.${p.key}.${f[0]}`, { label: T(f[1]), t: f[0] === 'due' ? 'date' : f[0] === 'owner' ? 'text' : 'area', dv: p[f[0]] || '' })).join('')}`, false, badge(p.inc ? L('مدرجة', 'Included') : L('مستبعدة', 'Excluded'), p.inc ? 'ok' : '') + ' ' + badge(sevName(p.sev), p.sev === 'H' ? 'bad' : p.sev === 'M' ? 'warn' : ''))).join('')) : empty(L('لا نقاط بعد', 'No points yet'), L('سجّل ملاحظة لتظهر هنا.', 'Record a finding and it appears here.')));
}
const priorHtml = () => { const l = priorPoints(app.eng); return card('', `<p class="hint">${L('تابع ما أُبلغ به العميل العام الماضي. تُرحَّل النقاط تلقائيًا عند إنشاء ارتباط من السنة السابقة، وتظهر في جدول بخطاب الإدارة.', 'Follow up on last year’s points. They carry forward when an engagement is created from the prior year and appear in the management letter.')}</p>${l.length ? `<div class="tw"><table><thead><tr><th>${L('الملاحظة', 'Point')}</th><th>${L('التوصية', 'Recommendation')}</th><th>${L('الوضع', 'Status')}</th></tr></thead><tbody>${l.map(p => `<tr><td>${esc(p.cond)}</td><td>${esc(p.rec || '')}</td><td>${select(`mlp.${p.id}.st`, PRIOR_STATUS.map(s => [s[0], L(s[1], s[2])]), { dv: 'NI', al: L('الوضع', 'Status'), cls: 'w' })}</td></tr>`).join('')}</tbody></table></div>` : ''}${readOnly() ? '' : btn(L('إضافة نقطة', 'Add point'), 'mlp.new', { ic: 'plus' })}`); };
act({ 'mlp.new': async () => { const d = await ask(L('نقطة من السنة السابقة', 'Prior-year point'), [{ n: 'cond', l: L('الملاحظة', 'Point'), t: 'area', req: 1 }, { n: 'rec', l: L('التوصية', 'Recommendation'), t: 'area' }]); if (d) { S('mlp.' + uid('m'), { ...d, from: 'manual' }); app.redraw(); } } });
