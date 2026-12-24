/** الملاحظات (f) والتسويات (a) وملاحظات المراجعة (r): الصفوف والنماذج والصفحات. */
import { app, can, G, readOnly } from '../core/app.js';
import { users } from '../core/auth.js';
import { L, T } from '../core/i18n.js';
import { fmt0, fmt2, fmtDT, fmtStore, num, parseNum } from '../core/util.js';
import { entryBalanced, entryLines } from '../engine/ledger.js';
import { entrySize } from '../engine/misstatements.js';
import { $, $$, act, ask, badge, btn, card, confirm, dialog, empty, esc, formHtml, icon, note, PAGE_IC, toast } from './dom.js';
import { page } from './shell.js';
import { accountName, accountsText, entries, href, ledger, mat, mis, paperLink, tbReady } from './model.js';

export const F_TYPES = [['Exception استثناء', 'استثناء', 'Exception'], ['Misstatement تحريف', 'تحريف', 'Misstatement'], ['Control Deficiency قصور رقابي', 'قصور رقابي', 'Control deficiency'], ['Significant Deficiency قصور جوهري', 'قصور رقابي مهم', 'Significant deficiency'], ['Compliance عدم التزام', 'عدم التزام', 'Non-compliance']];
const F_STATUS = [['Open', 'مفتوحة', 'Open', 'warn'], ['Management Responded', 'ردت الإدارة', 'Management responded', 'info'], ['Adjusted', 'سُويت', 'Adjusted', 'ok'], ['Passed', 'لم تُصحح', 'Passed', 'bad'], ['Cleared', 'أُغلقت', 'Cleared', 'ok']];
export const A_STATUS = [['Proposed', 'مقترحة', 'Proposed', 'warn'], ['Adjusted', 'سجلها العميل', 'Booked by client', 'ok'], ['Unadjusted (Passed)', 'غير مصححة', 'Uncorrected', 'bad']];
const A_TYPES = [['Factual', 'فعلي', 'Factual'], ['Judgmental', 'حكمي', 'Judgmental'], ['Projected', 'مُسقَط من عينة', 'Projected']];
const SEV = [['H', 'مرتفعة', 'High'], ['M', 'متوسطة', 'Medium'], ['L', 'منخفضة', 'Low']];
const opts = l => l.map(x => [x[0], L(x[1], x[2])]), tag = (l, v) => { const x = l.find(y => y[0] === v) || l[0]; return badge(L(x[1], x[2]), x[3]); };
const refs = s => String(s || '').split(/[\s,،]+/).filter(Boolean).map(r => paperLink(r)).join(' ');
const tools = (k, id) => readOnly() ? '' : btn('', k + '.edit', { ic: 'edit', title: L('تعديل', 'Edit'), data: { id }, sm: 1 }) + btn('', k + '.del', { ic: 'trash', title: L('حذف', 'Delete'), data: { id }, sm: 1 });

export const findingRow = f => `<li><span class="mut">F-${esc(f.no || '')}</span><span class="g">${esc(f.title || f.desc || '')}<br><small>${esc(T(F_TYPES.find(t => t[0] === f.type)?.[1] || f.type || ''))}${f.amt ? ' · ' + fmt0(num(f.amt)) : ''} ${refs(f.ref)}</small></span>${tag(F_STATUS, f.status || 'Open')}${tools('f', f.id)}</li>`;
export const entryRow = a => `<li><span class="mut">AJE-${esc(a.no || '')}</span><span class="g">${esc(a.desc || '')}<br><small>${esc(accountsText(a))} ${refs(a.ref)}</small></span><b class="num">${fmt0(entrySize(a))}</b>${tag(A_STATUS, a.adj || 'Proposed')}${tools('a', a.id)}</li>`;
export const noteRow = r => `<li><span class="mut">RN-${esc(r.no || '')}</span><span class="g">${esc(r.note || '')}${r.resp ? `<br>${icon('undo')} ${esc(r.resp)}` : ''}<br><small>${esc(users.nameOf(r.by))} → ${esc(r.to ? users.nameOf(r.to) : L('الفريق', 'Team'))} · ${fmtDT(r.t)} ${refs(r.ref)}</small></span>${r.status === 'Cleared' ? badge(L('أُغلقت', 'Cleared'), 'ok') : r.resp ? badge(L('تم الرد', 'Responded'), 'info') : badge(L('مفتوحة', 'Open'), 'warn')}${G('eng.status') === 'archived' ? '' : (r.status !== 'Cleared' && can('edit') ? btn(L('رد', 'Reply'), 'r.reply', { data: { id: r.id }, sm: 1 }) : '') + (can('review') ? r.status === 'Cleared' ? btn(L('إعادة فتح', 'Reopen'), 'r.open', { data: { id: r.id }, sm: 1 }) : btn(L('إغلاق', 'Clear'), 'r.clear', { data: { id: r.id }, sm: 1 }) : '')}</li>`;

const rec = (k, id) => app.eng.records(k).find(x => x.id === id);
const save = (k, id, data, keep = []) => { const old = rec(k, id), o = {}; for (const f in data) if (!keep.includes(f)) o[`${k}.${id}.${f}`] = data[f] === '' ? (old[f] == null ? null : '') : data[f]; app.eng.setMany(o); };
const amtOk = v => { const n = parseNum(v); if (Number.isNaN(n)) throw new Error(L('المبلغ غير صالح.', 'Invalid amount.')); return n ? fmtStore(n) : ''; };

async function findingDialog(f = {}) {
  const d = await ask(f.id ? L('تعديل الملاحظة', 'Edit finding') : L('ملاحظة جديدة', 'New finding'), [
    { n: 'title', l: L('العنوان', 'Title'), v: f.title, req: 1, wide: 1 }, { n: 'type', l: L('النوع', 'Type'), t: 'select', o: opts(F_TYPES), v: f.type }, { n: 'sev', l: L('الأهمية', 'Severity'), t: 'select', o: opts(SEV), v: f.sev || 'M' }, { n: 'status', l: L('الحالة', 'Status'), t: 'select', o: opts(F_STATUS), v: f.status || 'Open' },
    { n: 'amt', l: L('المبلغ', 'Amount'), t: 'number', v: f.amt }, { n: 'ref', l: L('ورقة العمل', 'Working paper'), v: f.ref, list: 'dl-papers' }, { n: 'due', l: L('التاريخ المستهدف', 'Target date'), t: 'date', v: f.due },
    { n: 'desc', l: L('ما الذي وُجد؟', 'Condition'), t: 'area', v: f.desc, req: 1 }, { n: 'crit', l: L('المعيار', 'Criteria'), t: 'area', v: f.crit }, { n: 'cause', l: L('السبب', 'Cause'), t: 'area', v: f.cause }, { n: 'eff', l: L('الأثر', 'Effect'), t: 'area', v: f.eff }, { n: 'rec', l: L('التوصية', 'Recommendation'), t: 'area', v: f.rec }, { n: 'mr', l: L('رد الإدارة', 'Management response'), t: 'area', v: f.mr }, { n: 'owner', l: L('المسؤول لدى العميل', 'Client owner'), v: f.owner }], { wide: true });
  if (!d) return; d.amt = amtOk(d.amt); if (f.id) save('f', f.id, d); else app.eng.addRecord('f', { ...f, ...d }); app.redraw();
}
async function entryDialog(a = {}) {
  const lines = entryLines(a); while (lines.length < 2) lines.push({ code: '', name: '', amt: 0 });
  const row = l => `<tr><td><input name="code" list="dl-acc" dir="ltr" value="${esc(l.code)}" aria-label="${L('كود الحساب', 'Account code')}"></td><td><input name="name" value="${esc(l.name || accountName(l.code))}" aria-label="${L('اسم الحساب', 'Account name')}"></td><td class="num"><input name="dr" inputmode="decimal" dir="ltr" value="${l.amt > 0 ? fmtStore(l.amt) : ''}" aria-label="${L('مدين', 'Debit')}"></td><td class="num"><input name="cr" inputmode="decimal" dir="ltr" value="${l.amt < 0 ? fmtStore(-l.amt) : ''}" aria-label="${L('دائن', 'Credit')}"></td></tr>`;
  const read = d => $$('tbody tr', d).map(tr => { const v = n => $(`[name=${n}]`, tr).value.trim(); return { code: v('code'), name: v('name'), dr: amtOk(v('dr')), cr: amtOk(v('cr')) }; }).filter(l => l.code || l.name || l.dr || l.cr);
  let result = null;
  await dialog({
    title: a.id ? L('تعديل التسوية', 'Edit adjustment') : L('تسوية جديدة', 'New adjustment'), wide: true, buttons: [['ok', L('حفظ', 'Save'), 'pri']],
    body: formHtml([{ n: 'desc', l: L('البيان', 'Description'), v: a.desc, req: 1, wide: 1 }, { n: 'type', l: L('نوع التحريف', 'Type'), t: 'select', o: opts(A_TYPES), v: a.type }, { n: 'adj', l: L('الموقف', 'Status'), t: 'select', o: opts(A_STATUS), v: a.adj || 'Proposed' }, { n: 'ref', l: L('ورقة العمل', 'Working paper'), v: a.ref, list: 'dl-papers' }]) + `<datalist id="dl-acc">${tbReady() ? ledger().rows.slice(0, 4000).map(x => `<option value="${esc(x.code)}">${esc(x.name)}</option>`).join('') : ''}</datalist><div class="tw"><table class="grid"><thead><tr><th>${L('الكود', 'Code')}</th><th class="txt">${L('الحساب', 'Account')}</th><th class="num">${L('مدين', 'Debit')}</th><th class="num">${L('دائن', 'Credit')}</th></tr></thead><tbody>${lines.map(row).join('')}</tbody></table></div><div class="row"><button type="button" class="btn sm" data-more>${L('سطر آخر', 'Another line')}</button><span id="ebal" class="mut"></span></div><p class="hint">${L('تؤثر التسوية على الأرصدة والقوائم فقط عندما يكون موقفها «سجلها العميل».', 'An entry changes balances and statements only when its status is "Booked by client".')}</p>`,
    onOpen: d => {
      const f = $('form', d), bal = () => { try { const l = read(d), s = l.reduce((t, x) => t + num(x.dr) - num(x.cr), 0); $('#ebal', d).textContent = Math.abs(s) < 0.01 ? L('القيد متوازن', 'Balanced') : L('الفرق: ', 'Difference: ') + fmt2(s); } catch (e) { $('#ebal', d).textContent = e.message; } };
      $('[data-more]', d).onclick = () => $('tbody', d).insertAdjacentHTML('beforeend', row({ code: '', name: '', amt: 0 }));
      d.addEventListener('input', ev => { if (ev.target.name === 'code') { const n = accountName(ev.target.value.trim()); if (n) $('[name=name]', ev.target.closest('tr')).value = n; } bal(); }); bal();
      f.addEventListener('submit', ev => { try { const l = read(d), o = { lines: l }; if (l.length < 2 || !entryBalanced(o) || !entryLines(o).some(x => x.amt)) throw new Error(L('القيد يجب أن يكون متوازنًا وبسطرين على الأقل.', 'The entry must balance and have at least two lines.')); result = l; } catch (e) { ev.preventDefault(); ev.stopImmediatePropagation(); toast(e.message, 'bad'); } }, true);
    },
  }).then(r => { if (!r || !result) return;
    const x = r.data, dr = result.find(l => num(l.dr)), cr = result.find(l => num(l.cr)), simple = result.length === 2 && dr && cr, d = { desc: x.desc, type: x.type, adj: x.adj, ref: x.ref, lines: result, amt: fmtStore(result.reduce((s, l) => s + num(l.dr), 0)), drc: simple ? dr.code : '', dr: simple ? dr.name : '', crc: simple ? cr.code : '', cr: simple ? cr.name : '' };
    if (a.id) save('a', a.id, d); else app.eng.addRecord('a', { ...a, ...d }); app.redraw(); });
}
const del = async (k, id) => { if (!await confirm(L('حذف', 'Delete'), L('يُحذف السجل من القوائم ويبقى أثره في سجل النشاط، ويمكن التراجع عنه الآن.', 'The record is removed from lists, stays in the activity log, and can be undone now.'), { ok: L('حذف', 'Delete'), danger: true })) return; app.eng.set(`${k}.${id}._del`, true); app.redraw(); };
act({
  'f.new': el => findingDialog({ ref: el.dataset.ref || '', desc: el.dataset.desc || '', type: el.dataset.type, proc: el.dataset.proc }), 'f.edit': el => findingDialog(rec('f', el.dataset.id)), 'f.del': el => del('f', el.dataset.id),
  'a.new': el => entryDialog({ ref: el.dataset.ref || '', type: el.dataset.type, finding: el.dataset.finding }), 'a.edit': el => entryDialog(rec('a', el.dataset.id)), 'a.del': el => del('a', el.dataset.id),
  'a.st': el => { app.eng.set(`a.${el.dataset.id}.adj`, el.value); app.redraw(); },
  'r.new': async el => { const d = await ask(L('ملاحظة مراجعة', 'Review note'), [{ n: 'note', l: L('الملاحظة', 'Note'), t: 'area', req: 1 }, { n: 'to', l: L('موجهة إلى', 'Addressed to'), t: 'select', o: [['', L('الفريق', 'Team')], ...users.active().map(u => [u.id, users.nameOf(u.id)])], v: G(`wp.${el.dataset.ref}.so.prep`)?.u || G(`wp.${el.dataset.ref}.as`, '') }, { n: 'ref', l: L('ورقة العمل', 'Working paper'), v: el.dataset.ref || '' }]); if (d) { app.eng.addRecord('r', d); app.redraw(); } },
  'r.reply': async el => { const r = rec('r', el.dataset.id), d = await ask(L('الرد على الملاحظة', 'Reply'), [{ n: 'resp', l: r.note, t: 'area', v: r.resp, req: 1 }]); if (d) { save('r', r.id, { resp: d.resp, respBy: app.session.id }); app.redraw(); } },
  'r.clear': el => { save('r', el.dataset.id, { status: 'Cleared', clearedBy: app.session.id }); app.redraw(); }, 'r.open': el => { save('r', el.dataset.id, { status: 'Open' }); app.redraw(); },
});

/* ---------- الصفحات ---------- */
const head = (t, d, a = '') => { const ic = PAGE_IC[app.route.page]; return `<div class="ph">${ic ? `<span class="pi">${icon(ic)}</span>` : ''}<div><h1>${t}</h1><p>${d}</p></div>${a}</div>`; };
export { head };
let ff = 'open';
page('findings', {
  needs: 'eng', title: () => L('الملاحظات', 'Findings'),
  html() {
    const all = app.eng.records('f'), isOpen = f => ['Open', 'Management Responded'].includes(f.status || 'Open'), list = ff === 'open' ? all.filter(isOpen) : all;
    return head(L('الملاحظات', 'Findings'), L('استثناءات وتحريفات وأوجه قصور. تُبنى منها نقاط خطاب الإدارة تلقائيًا.', 'Exceptions, misstatements and deficiencies. Management letter points are built from these.'), readOnly() ? '' : btn(L('ملاحظة جديدة', 'New finding'), 'f.new', { ic: 'plus', kind: 'pri' }))
      + `<div class="filters"><div class="seg">${[['open', L('المفتوحة', 'Open')], ['all', L('الكل', 'All')]].map(x => `<button data-act="f.flt" data-v="${x[0]}" aria-pressed="${ff === x[0]}">${x[1]} (${x[0] === 'open' ? all.filter(isOpen).length : all.length})</button>`).join('')}</div></div>` + (list.length ? card('', `<ul class="list">${list.map(findingRow).join('')}</ul>`) : empty(L('لا ملاحظات هنا', 'No findings here'), L('سجّل ملاحظة من ورقة العمل أو من إجراء في البرنامج أو من الزر أعلاه.', 'Record one from a paper, a programme procedure, or the button above.')));
  },
});
act({ 'f.flt': el => { ff = el.dataset.v; app.redraw(); } });
export const misSummary = () => {
  const x = mis(), m = mat(), row = (n, k) => `<tr><td>${n}</td><td class="num">${fmt0(x.booked[k])}</td><td class="num">${fmt0(x.net[k])}</td></tr>`;
  const st = { none: [L('لا توجد تحريفات غير مصححة.', 'There are no uncorrected misstatements.'), 'ok'], ok: [L('التحريفات غير المصححة دون أهمية الأداء، منفردة ومجتمعة.', 'Uncorrected misstatements are below performance materiality, individually and in aggregate.'), 'ok'], near: [L('التحريفات غير المصححة تتجاوز أهمية الأداء ولا تتجاوز الأهمية الكلية. قيّم خطر التحريفات غير المكتشفة وأبلغ الشريك.', 'Uncorrected misstatements exceed performance materiality but not overall materiality. Consider undetected misstatements and inform the partner.'), 'warn'], over: [L('الأثر الصافي للتحريفات غير المصححة يتجاوز الأهمية الكلية. يلزم التصحيح أو تعديل الرأي (ISA 705).', 'The net effect of uncorrected misstatements exceeds overall materiality. Correction or a modified opinion is required (ISA 705).'), 'bad'] }[x.status];
  return (m.om ? note(st[0], st[1]) : note(`${L('حدد الأهمية النسبية أولًا ليُقيَّم أثر التحريفات.', 'Set materiality first to evaluate misstatements.')} <a href="${href('materiality')}">${L('الأهمية النسبية', 'Materiality')}</a>`, 'warn'))
    + `<div class="tw"><table><thead><tr><th>${L('الأثر على', 'Effect on')}</th><th class="num">${L('سجلها العميل', 'Booked')}</th><th class="num">${L('غير مصححة ومقترحة (صافي)', 'Uncorrected and proposed (net)')}</th></tr></thead><tbody>${row(L('الربح', 'Profit'), 'profit')}${row(L('الإيرادات', 'Revenue'), 'revenue')}${row(L('الأصول', 'Assets'), 'assets')}${row(L('الالتزامات', 'Liabilities'), 'liabilities')}${row(L('حقوق الملكية', 'Equity'), 'equity')}</tbody></table></div>
    <p class="hint">${L('الأهمية الكلية', 'Overall materiality')} ${fmt0(m.om)} · ${L('أهمية الأداء', 'Performance')} ${fmt0(m.pm)} · ${L('حد التافه', 'Clearly trivial')} ${fmt0(m.ct)}${x.trivial ? ` · ${x.trivial} ${L('بند دون حد التافه', 'item(s) below trivial')}` : ''}${x.net.unknown ? ` · ${L('حسابات غير معروفة التبويب', 'Unclassified accounts')}: ${fmt0(x.net.unknown)}` : ''}</p>${x.loose.length ? note(L(`${x.loose.length} ملاحظة تحريف بمبلغ ${fmt0(x.looseTotal)} لم تتحول إلى قيد، فأُضيفت بقيمتها المطلقة.`, `${x.loose.length} misstatement finding(s) totalling ${fmt0(x.looseTotal)} have no entry, so they are added at absolute value.`), 'warn') : ''}`;
};
page('adjustments', {
  needs: 'eng', title: () => L('التسويات', 'Adjustments'),
  html() {
    const l = entries();
    return head(L('التسويات والتحريفات', 'Adjustments and misstatements'), L('التسوية التي يسجلها العميل تعدّل الأرصدة والقوائم وأوراق العمل فورًا.', 'Entries booked by the client update balances, statements and papers immediately.'), `<div class="row">${readOnly() ? '' : btn(L('تسوية جديدة', 'New adjustment'), 'a.new', { ic: 'plus', kind: 'pri' })}</div>`)
      + card(L('تقييم الأثر (ISA 450)', 'Evaluation (ISA 450)'), misSummary()) + (l.length ? card('', `<div class="tw"><table><thead><tr><th>#</th><th>${L('البيان والحسابات', 'Description and accounts')}</th><th class="num">${L('المبلغ', 'Amount')}</th><th>${L('النوع', 'Type')}</th><th>${L('الموقف', 'Status')}</th><th></th></tr></thead><tbody>${l.map(a => `<tr><td>${esc(a.no)}</td><td>${esc(a.desc || '')}<br>${entryLines(a).map(x => `<small>${x.amt < 0 ? L('دائن', 'Cr') : L('مدين', 'Dr')} ${esc([x.code, x.name || accountName(x.code)].filter(Boolean).join(' '))} <bdi>${fmt2(Math.abs(x.amt))}</bdi></small>`).join('<br>')} ${refs(a.ref)}${entryBalanced(a) ? '' : badge(L('غير متوازن', 'Unbalanced'), 'bad')}</td><td class="num">${fmt0(entrySize(a))}</td><td>${esc(L(...((A_TYPES.find(t => t[0] === a.type) || A_TYPES[0]).slice(1))))}</td><td><select data-act-ch="a.st" data-id="${a.id}"${readOnly() ? ' disabled' : ''} aria-label="${L('الموقف', 'Status')}">${opts(A_STATUS).map(o => `<option value="${o[0]}"${(a.adj || 'Proposed') === o[0] ? ' selected' : ''}>${o[1]}</option>`).join('')}</select></td><td>${tools('a', a.id)}</td></tr>`).join('')}</tbody></table></div>`) : empty(L('لا تسويات بعد', 'No adjustments yet'), L('سجّل القيد المقترح بسطرين أو أكثر، ثم حدد موقف العميل منه.', 'Record the proposed entry with two or more lines, then set the client response.')));
  },
});
