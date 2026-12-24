/** ورقة العمل: الرأس والتوقيع، المحتوى حسب نوع الورقة، والأقسام المشتركة. */
import { app, can, G, readOnly, S } from '../core/app.js';
import { users } from '../core/auth.js';
import { L, T, SEP } from '../core/i18n.js';
import { daysBetween, fmtDT, fnv, today, uid } from '../core/util.js';
import { areaBy, extras, formsData, items, papers, papersData, procsByPaper, resolveRef, sections, templateBy, order } from '../content/index.js';
import { fillLetter } from '../engine/docs.js';
import { gridKey } from '../engine/grid.js';
import { forPaper } from '../engine/inquiries.js';
import { $, act, ask, badge, btn, card, confirm, empty, esc, fold, icon, note, slot, toast, view, menu, bar } from './dom.js';
import { attachBox, attachments, checklist, field, grid, legacyGrid, userSelect } from './fields.js';
import { page } from './shell.js';
import { applies, customPapers, dispOf, href, isOn, liveRefs, paper, paperLink, paperState, progress, STATE, titleOf, unitOf } from './model.js';
import { special } from './special.js';
import { procList } from './programme.js';
import { inquiryList } from './client.js';
import { entryRow, findingRow, noteRow } from './records.js';
import { paperRequirements } from './coverage.js';

export const isaTags = l => (l || []).slice(0, 5).map(x => `<a class="badge" href="#/library/isa">${/^\d/.test(x) ? 'ISA ' : ''}${esc(x)}</a>`).join(' ');
export const stateBadge = ref => { const s = paperState(ref), x = STATE[s.st]; return badge(L(x[0], x[1]), x[2] || 'quiet') + (s.stale ? ' ' + badge(L('عُدّلت بعد التوقيع', 'Changed after sign-off'), 'bad') : ''); };

/* ---------- محتوى الأوراق ---------- */
function form(ref, key) {
  const f = FORMS[key]; if (!f) return note(esc(key), 'warn');
  return (f.obj && f.obj !== objective(paper(ref) || {}) ? `<p class="hint">${esc(T(f.obj))}</p>` : '') + (f.blocks || [f]).map((b, i) => {
    const id = key.replace(/\W/g, '') + i, kp = `wp.${ref}.${id}`; let h = b.h ? `<h3>${esc(T(b.h))}</h3>` : '';
    if (b.chk) h += checklist(b.chk, q => `${kp}.ck.${fnv(q)}`, q => `${kp}.ckc.${fnv(q)}`);
    if (b.memo) h += b.memo.map(q => field(`${kp}.memo.${fnv(q)}`, { label: T(q), t: 'area' })).join('');
    if (b.grid) h += grid(gridKey(ref, id), { n: 3, ...b.grid });
    if (b.letter) h += field(`${kp}.letter`, { al: L('نص الخطاب', 'Letter text'), t: 'area', rows: 14, dv: fillLetter(b.letter, { company: app.company?.name, year: G('eng.year', ''), firm: app.settings.firmName, date: today() }) });
    return h;
  }).join('');
}
const FORMS = formsData.forms, REQ = formsData.requests;
const attCount = ref => { const n = attachments(ref).length; return n ? badge(n) : ''; };

/** ورقة تفصيلية مدمجة داخل ورقة أخرى أو ورقة مخصصة. */
function detail(w, open) {
  const ref = w.ref, K = papersData.kinds[w.k] || papersData.kinds.tod, k = x => `wp.${ref}.t.${x}`, it = w.it || [];
  const body = () => {
    const main = ['chk', 'icq'].includes(w.k) ? (it.length ? checklist(it, q => `wp.${ref}.ck.${fnv(q)}`, q => `wp.${ref}.ckc.${fnv(q)}`) : '')
      : w.k === 'memo' ? it.map(q => field(`wp.${ref}.memo.${fnv(q)}`, { label: T(q), t: 'area' })).join('') || field(k('memo'), { label: L('نص المذكرة', 'Memo text'), t: 'area', rows: 6 })
        : legacyGrid(ref, 'm', String(w.cols || K[1] || papersData.kinds.tod[1]).split('|'), it.map(x => Array.isArray(x) ? x : [x]));
    const pr = procsByPaper[ref] || [];
    return `${w.ob ? `<p>${esc(T(w.ob))}</p>` : ''}${K[2] ? `<p class="hint">${esc(T(K[2]))}</p>` : ''}${pr.length ? fold('lp:' + ref, L('إجراءات برنامج المراجعة المرتبطة', 'Linked programme procedures'), () => procList(pr), false, badge(pr.length)) : ''}${field(k('proc'), { label: L('ما نُفِّذ فعليًا', 'Work performed'), t: 'area' })}${main}
      ${field(k('ev'), { label: L('الأدلة ومراجعها', 'Evidence and references'), t: 'area' })}
      ${fold('lx:' + ref, L('الاستثناءات', 'Exceptions'), () => legacyGrid(ref, 'x', papersData.exceptionCols, []))}${fold('la:' + ref, L('التحريفات والتسويات المقترحة', 'Misstatements and proposed adjustments'), () => legacyGrid(ref, 'a', papersData.adjustmentCols, []))}
      ${field(k('cc'), { label: L('استنتاج هذا القسم', 'Section conclusion'), t: 'area' })}${w.custom ? '' : fold('lat:' + ref, L('المرفقات', 'Attachments'), () => attachBox(ref), false, attCount(ref))}`;
  };
  return open === 'flat' ? body() : fold('leg:' + ref, `<span class="ref">${esc(ref)}</span> ${esc(L(w.ar, w.en))}`, body, open, hasData(ref) ? badge(L('به بيانات', 'Has data'), 'info') : '');
}
const hasData = ref => { for (const [k, v] of app.eng.entries(`wp.${ref}.`)) if (v !== '' && !/\.(so|as|due|wf|excluded)(\.|$)/.test(k)) return true; return false; };

function body(it, focus) {
  let h = ''; const legs = [];
  if (it.custom) return detail({ ...it, it: it.items, ref: it.ref, isa: [] }, 'flat');
  for (const t of it.ty) {
    if (t.t === 'L') legs.push(...t.p.split(',').map(x => x.trim()).filter(x => papers[x]));
    else if (t.t === 'F') h += form(it.ref, t.p);
    else if (t.t === 'R') h += grid(gridKey(it.ref, 'req' + t.p.replace(/\W/g, '')), { cols: formsData.requestCols, n: REQ[t.p].length, pre: REQ[t.p].map(i => ({ i })) });
    else if (t.t === 'Q') h += grid(gridKey(it.ref, 'qry' + t.p.replace(/\W/g, '')), { cols: formsData.queryCols, n: 3 });
    else if (t.t === 'TPL') { const d = templateBy[t.p]; if (d) h += `<div class="row">${icon('doc')}<b>${esc(L(d.ar, d.en))}</b><a class="btn sm" href="${href('document', d.id)}">${L('فتح المستند', 'Open document')}</a></div>`; }
    else if (t.t === 'ATT') h += `<p class="hint">${L('أرفق النسخة الموقعة من المستند في قسم المرفقات أدناه.', 'Attach the signed copy in the attachments section below.')}</p>`;
    else if (t.t === 'X') { const [name, ...p] = t.p.split(':'); h += special[name] ? special[name](it, p.join(':'), it.ref) : note(esc(name), 'warn'); }
  }
  const all = [...new Set([...legs, ...(it.legacyExtra || []).filter(x => papers[x])])];
  if (all.length) h += (h ? `<h3>${L('أوراق تفصيلية', 'Detailed schedules')}</h3>` : '') + (all.length > 3 ? `<p class="hint">${L('افتح ما تحتاجه فقط؛ الأوراق التي بها بيانات معلّمة.', 'Open only what you need; schedules with data are marked.')}</p>` : '') + all.map(r => detail(papers[r], r === focus || all.length === 1)).join('');
  return h || `<p class="hint">${L('وثّق العمل في الاستنتاج وأرفق المستندات أدناه.', 'Document the work in the conclusion and attach documents below.')}</p>`;
}

/* ---------- الرأس والتوقيعات ---------- */
const SIGN = [['prep', 'المُعِدّ', 'Prepared by', 'edit'], ['rev', 'المراجع', 'Reviewed by', 'review'], ['part', 'الشريك', 'Partner', 'partner']];
function signBar(ref) {
  const s = paperState(ref), arch = G('eng.status') === 'archived';
  return `<div class="sign">${SIGN.map(([r, ar, en, perm]) => { const x = s[r]; return `<div class="sg${x ? ' on' : ''}">${icon(x ? 'check' : 'edit')}<div>${L(ar, en)}${x ? `<small>${esc(users.nameOf(x.u))} · ${fmtDT(x.t)}</small>` : ''}</div>${arch ? '' : x ? (can(perm) ? btn('', 'sign.off', { ic: 'x', title: L('إلغاء التوقيع', 'Remove sign-off'), data: { ref, r }, sm: 1 }) : '') : can(perm) ? btn(L('توقيع', 'Sign'), 'sign.on', { data: { ref, r }, sm: 1, disabled: r !== 'prep' && !s.prepared }) : ''}</div>`; }).join('')}${can('review') && s.prepared && !arch ? btn(L('إعادة للمُعِدّ', 'Return'), 'sign.back', { ic: 'undo', data: { ref }, sm: 1 }) : ''}</div>`;
}
act({
  'sign.on': async el => {
    const { ref, r } = el.dataset, me = app.session.id, s = paperState(ref);
    if (r === 'rev' && s.prep?.u === me && !await confirm(L('أنت من أعد هذه الورقة', 'You prepared this paper'), L('المراجعة يجب أن يقوم بها شخص آخر. يمكنك المتابعة، وسيُسجَّل ذلك ويظهر عند إقفال الارتباط.', 'A different person should review it. You can continue; this is recorded and shown at completion.'), { ok: L('توقيع رغم ذلك', 'Sign anyway') })) return;
    if (r === 'prep' && ![`wp.${ref}.t.cc`].some(k => G(k, '')) && !await confirm(L('لا يوجد استنتاج', 'No conclusion'), L('لم يُكتب استنتاج لهذه الورقة. هل توقّع عليها دونه؟', 'This paper has no conclusion. Sign it without one?'), { ok: L('توقيع بلا استنتاج', 'Sign without it') })) return;
    app.lock = false; app.eng.setMany({ [`wp.${ref}.so.${r}`]: { u: me, t: Date.now() + 5 }, ...(G(`wp.${ref}.wf`) === 'RN' ? { [`wp.${ref}.wf`]: 'SR' } : {}) }); app.redraw();
  },
  'sign.off': async el => { const { ref, r } = el.dataset; if (!await confirm(L('إلغاء التوقيع', 'Remove sign-off'), L('سيبقى التوقيع وإلغاؤه في سجل النشاط.', 'Both events stay in the activity log.'), { ok: L('إلغاء التوقيع', 'Remove sign-off') })) return; const o = {}; for (const x of SIGN.slice(SIGN.findIndex(y => y[0] === r))) o[`wp.${ref}.so.${x[0]}`] = null; if (['RV', 'CL', 'FN'].includes(G(`wp.${ref}.wf`)) || r === 'prep') o[`wp.${ref}.wf`] = r === 'prep' ? 'IP' : 'SR'; app.eng.setMany(o); app.redraw(); },
  'sign.back': async el => {
    const { ref } = el.dataset, d = await ask(L('إعادة الورقة للمُعِدّ', 'Return paper'), [{ n: 'note', l: L('المطلوب تعديله', 'What needs changing'), t: 'area', req: 1 }]); if (!d) return;
    const s = paperState(ref); app.eng.setMany({ [`wp.${ref}.wf`]: 'RN', [`wp.${ref}.so.prep`]: null, [`wp.${ref}.so.rev`]: null, [`wp.${ref}.so.part`]: null }); app.eng.addRecord('r', { ref, note: d.note, to: s.prep?.u || G(`wp.${ref}.as`, '') }); toast(L('أُعيدت الورقة وسُجلت ملاحظة مراجعة.', 'Paper returned and a review note was added.'), 'ok'); app.redraw();
  },
});

/* ---------- الروابط والتعليقات ---------- */
const autoXref = ref => [...new Set(String(G(`wp.${ref}.h.xref`, '')).split(/[\s,،؛;]+/).map(resolveRef).filter(Boolean))];
export function links(ref) {
  const out = [], own = `wp.${ref}.lk.`; for (const [k, v] of app.eng.entries(own)) if (v?.to) out.push({ id: k.slice(own.length), ref: v.to, type: v.type, note: v.note, dir: 'out' });
  for (const [k, v] of app.eng.entries('wp.')) { const m = /^wp\.([^.]+)\.lk\./.exec(k); if (m && m[1] !== ref && v?.to && unitOf(resolveRef(v.to) || v.to) === ref) out.push({ ref: m[1], type: v.type, note: v.note, dir: 'in' }); }
  return out;
}
const linkBox = ref => { const l = links(ref); return `${l.length ? `<ul class="list">${l.map(x => `<li>${paperLink(x.ref)}<span class="g">${esc(titleOf(resolveRef(x.ref) || x.ref))}<br><small>${x.dir === 'in' ? L('وارد', 'Incoming') + ' · ' : ''}${esc(T(extras.linkTypes.find(t => t[0] === x.type)?.[1] || ''))}${x.note ? ' · ' + esc(x.note) : ''}</small></span>${x.dir === 'out' && !readOnly() ? btn('', 'link.del', { ic: 'x', title: L('حذف الرابط', 'Remove link'), data: { ref, id: x.id }, sm: 1 }) : ''}</li>`).join('')}</ul>` : ''}${autoXref(ref).length ? `<p>${L('مراجع مذكورة في الورقة: ', 'References in the paper: ')}${autoXref(ref).map(r => paperLink(r)).join(SEP())}</p>` : ''}${readOnly() ? '' : btn(L('ربط بورقة', 'Link a paper'), 'link.add', { ic: 'link', data: { ref }, sm: 1 })}`; };
export const paperOptions = () => `<datalist id="dl-papers">${[...order, ...customPapers().map(c => c.ref)].map(r => `<option value="${esc(dispOf(r))}">${esc(titleOf(r))}</option>`).join('')}</datalist>`;
const comments = ref => [...app.eng.entries(`wp.${ref}.cm.`)].map(([k, v]) => ({ id: k.split('.').pop(), ...v })).filter(c => !c.del).sort((a, b) => a.t - b.t);
const commentBox = ref => `<ul class="list">${comments(ref).map(c => `<li><span class="g"><b>${esc(users.nameOf(c.by || c.u))}</b> <small>${fmtDT(c.t)}</small><br>${esc(c.x || c.txt || c.text || '')}</span></li>`).join('')}</ul>${can('comment') ? btn(L('تعليق جديد', 'Add comment'), 'cm.add', { ic: 'chat', data: { ref }, sm: 1 }) : ''}`;
act({
  'link.add': async el => { const d = await ask(L('ربط بورقة عمل', 'Link a working paper'), [{ n: 'to', l: L('رقم الورقة', 'Paper reference'), req: 1, list: 'dl-papers' }, { n: 'type', l: L('نوع الرابط', 'Link type'), t: 'select', o: extras.linkTypes.map(t => [t[0], T(t[1])]) }, { n: 'note', l: L('ملاحظة', 'Note') }]); if (!d) return; const to = resolveRef(d.to) || (paper(d.to) ? d.to : null); if (!to) throw new Error(L('لا توجد ورقة بهذا الرقم.', 'No paper has this reference.')); S(`wp.${el.dataset.ref}.lk.${uid('l')}`, { to, type: d.type, note: d.note, by: app.session.id, t: Date.now() }); app.redraw(); },
  'link.del': el => { S(`wp.${el.dataset.ref}.lk.${el.dataset.id}`, null); app.redraw(); },
  'cm.add': async el => { const d = await ask(L('تعليق', 'Comment'), [{ n: 'x', l: L('النص', 'Text'), t: 'area', req: 1 }]); if (d) { S(`wp.${el.dataset.ref}.cm.${uid('c')}`, { txt: d.x, by: app.session.id, t: Date.now() }); app.redraw(); } },
});

/* ---------- الأقسام المشتركة ---------- */
const HEAD = [['asr', 'التأكيدات المعنية', 'Assertions'], ['risk', 'المخاطر المعنية', 'Risks'], ['pop', 'المجتمع', 'Population'], ['smeth', 'طريقة العينة', 'Sampling method'], ['ssize', 'حجم العينة', 'Sample size'], ['src', 'المستندات المصدرية', 'Source documents'], ['xref', 'المراجع التبادلية', 'Cross-references']];
export function recordsOf(ref) {
  const u = unitOf(ref), a = items[u]?.area && areaBy[items[u].area], hit = x => String(x || '').split(/[\s,،]+/).filter(Boolean).some(r => unitOf(resolveRef(r) || r) === u);
  return { f: app.eng.records('f').filter(x => hit(x.ref) || (a && x.acc && a.lines.includes(x.acc))), a: app.eng.records('a').filter(x => hit(x.ref) || (a && x.acc && a.lines.includes(x.acc))), r: app.eng.records('r').filter(x => hit(x.ref)) };
}
function shared(it) {
  const ref = it.ref, R = recordsOf(ref), open = R.f.filter(x => ['Open', 'Management Responded'].includes(x.status || 'Open')).length, qs = forPaper(G, ref).filter(q => !q.hidden), n = R.f.length + R.a.length;
  return card(L('الاستنتاج', 'Conclusion'), field(`wp.${ref}.t.cc`, { al: L('الاستنتاج', 'Conclusion'), t: 'area', rows: 3, ph: L('بناءً على العمل المنفذ والأدلة الموثقة، ما استنتاجك؟', 'Based on the work done and evidence documented, what do you conclude?') }), { id: 'conclusion' })
    + card('', fold('rec:' + ref, L('الملاحظات والتسويات', 'Findings and adjustments'), () => `${n ? `<ul class="list">${R.f.map(findingRow).join('')}${R.a.map(entryRow).join('')}</ul>` : `<p class="hint">${L('لا يوجد ما هو مسجل على هذه الورقة.', 'Nothing recorded on this paper.')}</p>`}${readOnly() ? '' : `<div class="row">${btn(L('تسجيل ملاحظة', 'Record finding'), 'f.new', { ic: 'flag', data: { ref }, sm: 1 })}${btn(L('تسجيل تسوية', 'Record adjustment'), 'a.new', { ic: 'edit', data: { ref }, sm: 1 })}</div>`}`, open > 0, n ? badge(n, open ? 'warn' : '') : '')
      + fold('rn:' + ref, L('ملاحظات المراجعة', 'Review notes'), () => `<ul class="list">${R.r.map(noteRow).join('')}</ul>${can('review') ? btn(L('ملاحظة مراجعة', 'Add review note'), 'r.new', { ic: 'eye', data: { ref }, sm: 1 }) : ''}`, R.r.some(x => x.status !== 'Cleared'), R.r.length ? badge(R.r.length, R.r.some(x => x.status !== 'Cleared') ? 'warn' : 'ok') : '')
      + (qs.length ? fold('iq:' + ref, L('الاستفسارات', 'Inquiries'), () => inquiryList(qs, ref), false, `${qs.filter(q => ['an', 'ok', 'na'].includes(q.st)).length}/${qs.length}`) : '')
      + fold('at:' + ref, L('المرفقات', 'Attachments'), () => attachBox(ref), attachments(ref).length > 0 || it.ty?.some(t => t.t === 'ATT'), attCount(ref))
      + fold('lk:' + ref, L('الروابط مع أوراق أخرى', 'Links to other papers'), () => linkBox(ref), false, links(ref).length ? badge(links(ref).length) : '')
      + fold('cm:' + ref, L('التعليقات', 'Comments'), () => commentBox(ref), comments(ref).length > 0, comments(ref).length ? badge(comments(ref).length) : '')
      + paperRequirements(ref) + fold('hd:' + ref, L('بيانات الورقة', 'Paper details'), () => `<div class="fgrid">${HEAD.map(h => field(`wp.${ref}.h.${h[0]}`, { label: L(h[1], h[2]), t: 'area', rows: 1 })).join('')}</div>${field(`wp.${ref}.t.rn`, { label: L('ملاحظات المراجِع العامة', 'Reviewer notes'), t: 'area' })}`));
}
const objective = it => { const p = it.ty?.find(t => t.t === 'L')?.p.split(',').map(r => papers[r.trim()]?.ob).find(Boolean); return it.ob || p || FORMS[it.ty?.find(t => t.t === 'F')?.p]?.obj || (it.area ? `الحصول على أدلة كافية ومناسبة بشأن «${areaBy[it.area].ar}» وفق المخاطر المقيّمة.` : ''); };
const KIND = { main: ['المخاطر والإجراءات', 'Risks and procedures'], est: ['التقديرات', 'Estimates'], query: ['الاستفسارات', 'Inquiries'], an: ['الإجراءات التحليلية', 'Analytical procedures'], tod: ['العينات واختبار التفاصيل', 'Sampling and details'] };

/** الورقة كاملة بكل أقسامها مفتوحة، للطباعة والتصدير. */
export function paperFull(ref) {
  const it = paper(ref), a = it.area && areaBy[it.area], s = paperState(ref), who = SIGN.filter(x => s[x[0]]).map(x => `${L(x[1], x[2])}: ${users.nameOf(s[x[0]].u)} ${fmtDT(s[x[0]].t)}`).join(' · ');
  view.full = true; app.lock = true;
  try {
    const parts = a ? a.items.filter(r => r === ref || isOn(r)).map(r => `<h2>${esc(L(...(KIND[items[r].kind] || [items[r].ar, items[r].en])))}</h2>${body(items[r], '')}`).join('') : body(it, '');
    return `<article class="full"><h1>${esc(it.disp)} ${esc(titleOf(ref))}</h1><p>${esc(app.company.name)} · ${esc(G('eng.year', ''))}${who ? ' · ' + esc(who) : ''}</p><p>${esc(G(`wp.${ref}.h.obj`, '') || T(objective(it)))}</p>${parts}${shared(it)}</article>`;
  } finally { view.full = false; app.lock = false; }
}

page('paper', {
  needs: 'eng', title: ref => dispOf(resolveRef(ref) || ref),
  html(arg) {
    const ref = resolveRef(arg) || arg, it0 = paper(ref); if (!it0) return empty(L('الورقة غير موجودة', 'Paper not found'), '', `<a class="btn" href="${href('papers')}">${L('أوراق العمل', 'Working papers')}</a>`);
    const u = unitOf(ref), it = paper(u), a = it.area && areaBy[it.area], act0 = it0, ap = applies(u), s = paperState(u), sec = sections.find(x => x.id === it.sec), live = liveRefs(), i = live.indexOf(u);
    app.lock = !!s.part; const k = 'wp.' + u;
    const over = s.due && !s.reviewed && daysBetween(today(), s.due) < 0;
    const step = (r, back) => r ? `<a class="btn icon sm" title="${back ? L('السابقة', 'Previous') : L('التالية', 'Next')}: ${esc(titleOf(r))}" aria-label="${back ? L('الورقة السابقة', 'Previous paper') : L('الورقة التالية', 'Next paper')}" href="${href('paper', r)}">${icon('chev', back ? 'bk' : 'fw')}</a>` : '';
    const more = btn(L('طباعة', 'Print'), 'paper.print', { ic: 'print', data: { ref: u } }) + btn(L('تنزيل Excel', 'Download Excel'), 'paper.xlsx', { ic: 'down', data: { ref: u } }) + (readOnly() && !s.part ? '' : btn(ap.on ? L('استبعاد من الارتباط', 'Exclude from engagement') : L('إدراج في الارتباط', 'Include in engagement'), 'paper.toggle', { ic: ap.on ? 'x' : 'plus', data: { ref: u } }));
    const h = `<div class="wph"><div class="t"><div><div class="crumb"><a href="${href('papers', it.sec)}">${esc(L(sec?.ar || 'أوراق مخصصة', sec?.en || 'Custom papers'))}</a> ${slot('st:' + u, () => stateBadge(u), 'span')}${over ? ' ' + badge(L('متأخرة', 'Overdue'), 'bad') : ''}</div><h1><span class="ref">${esc(it.disp)}</span> ${esc(titleOf(u))}</h1></div><div class="tools">${step(i > 0 && live[i - 1], 1)}${step(i >= 0 && live[i + 1])}${menu(more, L('إجراءات', 'Actions'))}</div></div>
      ${ap.on ? '' : note(ap.why === 'manual' ? L('هذه الورقة مستبعدة من الارتباط ولا تدخل في التقدم.', 'This paper is excluded from the engagement and not counted in progress.') : ap.why === 'tb' ? L('لا يوجد رصيد لهذا المجال في الميزان، لذلك لا تُحتسب الورقة في التقدم. اضغط «إدراج» إن كانت لازمة.', 'This area has no trial balance amount, so the paper is not counted. Choose "Include" if you need it.') : L('أُجيب في بيانات المنشأة بأن هذا البند لا ينطبق.', 'Marked not applicable in the entity profile.'), 'warn')}
      ${s.part ? note(L('الورقة مقفلة بتوقيع الشريك. لتعديلها يُلغى توقيع الشريك أولًا.', 'Locked by partner sign-off. Remove the partner sign-off to edit.'), 'ok') : ''}${s.stale ? note(L('عُدّل المحتوى بعد آخر توقيع. راجع التعديل وأعد التوقيع.', 'Content changed after the last sign-off. Review the change and sign again.'), 'warn') : ''}
      <div class="obj">${field(k + '.h.obj', { ph: L('هدف الورقة', 'Objective'), al: L('الهدف', 'Objective'), t: 'area', rows: 1, dv: T(objective(it)) })}</div>
      <div class="wpm"><label><span>${L('المكلَّف', 'Assigned to')}</span>${userSelect(k + '.as', { al: L('المكلَّف', 'Assigned to'), cls: 'w' })}</label><label><span>${L('الاستحقاق', 'Due')}</span>${field(k + '.due', { t: 'date', al: L('الاستحقاق', 'Due') })}</label><div class="isa">${isaTags(it.isa)}</div>${signBar(u)}</div></div>`;
    const tabs = a ? `<nav class="tabs">${a.items.filter(r => r === u || isOn(r) || r === ref).map(r => `<a href="${href('paper', r)}"${r === ref ? ' aria-current="page"' : ''}>${esc(L(...(KIND[items[r].kind] || [items[r].ar, items[r].en])))}</a>`).join('')}</nav>` : '';
    const out = h + tabs + card('', body(act0, papers[arg] ? arg : '')) + shared(it) + paperOptions(); app.lock = false; return out;
  },
  after(arg) { if (papers[arg] && resolveRef(arg) !== arg) $(`[data-d="leg:${CSS.escape(arg)}"]`)?.scrollIntoView(); },
});
act({
  'paper.toggle': async el => {
    const ref = el.dataset.ref, on = isOn(ref), a = items[ref]?.area && areaBy[items[ref].area], refs = a ? a.items : [ref];
    if (on && !await confirm(L('استبعاد الورقة', 'Exclude paper'), L('لن تظهر في التقدم والقوائم. بياناتها محفوظة ويمكن إدراجها في أي وقت.', 'It is removed from lists and progress. Its data is kept and you can include it at any time.'), { ok: L('استبعاد', 'Exclude') })) return;
    app.eng.setMany(Object.fromEntries(refs.map(r => [`wp.${r}.excluded`, on]))); app.redraw();
  },
  'paper.print': async el => (await import('./exports.js')).printPapers([el.dataset.ref]),
  'paper.xlsx': async el => { const m = await import('./exports.js'); await m.exportPaper(el.dataset.ref); },
});

/* ---------- قائمة الأوراق ---------- */
const flt = { q: '', st: '', who: '', sec: '' };
const matchPaper = r => { const s = paperState(r); return (!flt.st || (flt.st === 'stale' ? s.stale : flt.st === 'late' ? s.due && !s.reviewed && s.due < today() : s.st === flt.st)) && (!flt.who || s.as === flt.who); };
export const paperRow = r => { const s = paperState(r), on = isOn(r); return `<li class="p-${on ? s.st : 'off'}" data-q="${esc((dispOf(r) + ' ' + titleOf(r)).toLowerCase())}"><a class="ref" href="${href('paper', r)}">${esc(dispOf(r))}</a><a class="n${on ? '' : ' off'}" href="${href('paper', r)}">${esc(titleOf(r))}</a><div class="m">${s.as ? `<small>${esc(users.nameOf(s.as))}</small>` : ''}${s.due && !s.reviewed ? `<small class="${s.due < today() ? 'badge bad' : ''}">${esc(s.due)}</small>` : ''}${on ? stateBadge(r) : badge(L('لا تنطبق', 'Not applicable')) + (readOnly() ? '' : btn(L('إدراج', 'Include'), 'paper.toggle', { data: { ref: r }, sm: 1 }))}</div></li>`; };
const groupsOf = s => {
  const cus = customPapers().filter(c => (c.sec2 || c.sec) === s.id), gs = s.groups.map(g => ({ ...g, refs: [...g.items, ...areasIn(s, g)] }));
  return [...gs, { id: 'cus', ar: 'أوراق مخصصة', en: 'Custom papers', refs: cus.map(c => c.ref) }].map(g => ({ ...g, refs: g.refs.filter(r => unitOf(r) === r) })).filter(g => g.refs.length);
};
const areasIn = (s, g) => s.id === 'PP' ? Object.values(areaBy).filter(a => 'PP-' + a.sup === g.id).map(a => a.main) : [];
page('papers', {
  needs: 'eng', title: () => L('أوراق العمل', 'Working papers'),
  html(arg) {
    const secRefs = s => groupsOf(s).flatMap(g => g.refs).filter(isOn), any = flt.st || flt.who;
    if (arg === 'all' || sections.some(s => s.id === arg)) flt.sec = arg; const id = flt.sec || sections.find(s => { const p = progress(secRefs(s)); return p.prepared < p.total; })?.id || 'all';
    const nav = `<nav>${[...sections, { id: 'all', ar: 'كل الأقسام', en: 'All sections' }].map(s => { const p = progress(s.id === 'all' ? undefined : secRefs(s)); return `<a href="${href('papers', s.id)}"${s.id === id ? ' aria-current="page"' : ''}><span>${esc(L(s.ar, s.en))}</span><small>${p.prepared}/${p.total}</small>${bar(p.pct)}</a>`; }).join('')}</nav>`;
    const part = s => { const gs = groupsOf(s).map(g => { const all = g.refs.filter(matchPaper), on = all.filter(isOn), off = any ? [] : all.filter(r => !isOn(r)); return on.length + off.length ? `<h3>${esc(L(g.ar, g.en))}</h3><ul class="wl">${on.map(paperRow).join('')}</ul>${off.length ? fold('off:' + g.id, `<span class="mut">${L('لا تنطبق على هذا الارتباط', 'Not applicable to this engagement')}</span>`, `<ul class="wl">${off.map(paperRow).join('')}</ul>`, false, badge(off.length)) : ''}` : ''; }).join(''); return gs ? `<div data-sec="${s.id}"${id === 'all' || id === s.id ? '' : ' data-off'}>${card(esc(L(s.ar, s.en)), gs)}</div>` : ''; };
    return `<div class="ph"><span class="pi">${icon('file')}</span><div><h1>${L('أوراق العمل', 'Working papers')}</h1><p>${L('تظهر الأوراق التي تنطبق حسب الميزان وبيانات المنشأة.', 'Papers shown apply based on the trial balance and entity profile.')}</p></div>${readOnly() ? '' : btn(L('ورقة مخصصة', 'Custom paper'), 'paper.new', { ic: 'plus', data: { sec: id === 'all' ? '' : id } })}</div>
      <div class="filters"><input type="search" data-act-in="papers.q" value="${esc(flt.q)}" placeholder="${L('بحث في كل الأقسام بالرقم أو الاسم', 'Search all sections by reference or title')}" aria-label="${L('بحث', 'Search')}"><select data-act-ch="papers.f" data-f="st" aria-label="${L('الحالة', 'Status')}">${[['', L('كل الحالات', 'Any status')], ...Object.entries(STATE).map(([k, v]) => [k, L(v[0], v[1])]), ['stale', L('عُدّلت بعد التوقيع', 'Changed after sign-off')], ['late', L('متأخرة', 'Overdue')]].map(o => `<option value="${o[0]}"${flt.st === o[0] ? ' selected' : ''}>${o[1]}</option>`).join('')}</select><select data-act-ch="papers.f" data-f="who" aria-label="${L('المكلَّف', 'Assignee')}"><option value="">${L('كل الفريق', 'Everyone')}</option>${users.active().map(x => `<option value="${x.id}"${flt.who === x.id ? ' selected' : ''}>${esc(users.nameOf(x.id))}</option>`).join('')}</select></div>
      <div class="tree">${nav}<div id="plist">${sections.map(part).join('')}<div id="pnone" hidden>${empty(L('لا أوراق مطابقة', 'No matching papers'))}</div></div></div>`;
  },
  after() { filterPapers(); },
});
/** البحث والتصفية يشملان كل الأقسام؛ بدونهما يظهر القسم المختار فقط. */
function filterPapers() {
  const ws = flt.q.trim().toLowerCase().split(/\s+/).filter(Boolean), wide = ws.length || flt.st || flt.who, box = document.querySelector('#plist'); if (!box) return;
  for (const li of box.querySelectorAll('li[data-q]')) li.hidden = !ws.every(w => li.dataset.q.includes(w));
  for (const h of box.querySelectorAll('h3')) if (h.nextElementSibling?.matches('.wl')) h.hidden = h.nextElementSibling.hidden = !h.nextElementSibling.querySelector('li:not([hidden])');
  for (const d of box.querySelectorAll('details')) { const hit = !!d.querySelector('li:not([hidden])'); d.hidden = !hit; if (ws.length && hit) d.open = true; }
  let n = 0; for (const s of box.querySelectorAll('[data-sec]')) { s.hidden = (!wide && 'off' in s.dataset) || (ws.length > 0 && !s.querySelector('li[data-q]:not([hidden])')); if (!s.hidden) n++; }
  document.querySelector('#pnone').hidden = n > 0;
}
act({
  'papers.q': el => { flt.q = el.value; filterPapers(); },
  'papers.f': el => { flt[el.dataset.f] = el.value; app.redraw(); },
  'paper.new': async el => {
    const d = await ask(L('ورقة عمل مخصصة', 'Custom working paper'), [{ n: 'ar', l: L('العنوان', 'Title'), req: 1 }, { n: 'sec', l: L('القسم', 'Section'), t: 'select', v: el.dataset.sec || 'PF', o: sections.map(s => [s.id, L(s.ar, s.en)]) }, { n: 'k', l: L('النوع', 'Type'), t: 'select', v: 'tod', o: [['tod', L('جدول اختبار', 'Test schedule')], ['chk', L('قائمة فحص', 'Checklist')], ['memo', L('مذكرة', 'Memo')]] }, { n: 'ob', l: L('الهدف', 'Objective'), t: 'area' }, { n: 'items', l: L('البنود (سطر لكل بند)', 'Items (one per line)'), t: 'area', hint: L('لقائمة الفحص والمذكرة', 'For checklists and memos') }], { ok: L('إنشاء', 'Create') }); if (!d) return;
    let i = 1; while (G('cwp.CW-' + i, null) || G('rb.CW-' + i, null)) i++; const ref = 'CW-' + i;
    S('cwp.' + ref, { ref, ar: d.ar, en: d.ar, k: d.k, sec2: d.sec, grp: 'CG-' + d.sec, grpName: 'أوراق مخصصة', isa: '', ob: d.ob, items: d.items.split('\n').map(x => x.trim()).filter(Boolean), by: app.session.id, t: Date.now() }); location.hash = href('paper', ref).slice(1);
  },
});
