/** التعامل مع العميل: طلبات المستندات (PBC) والاستفسارات. */
import { users } from '../core/auth.js';
import { app, G, readOnly, S } from '../core/app.js';
import { L, T, SEP } from '../core/i18n.js';
import { normAr, today, uid } from '../core/util.js';
import { pbc as P, inquiries as Q } from '../content/index.js';
import { profile, requests, STATUS as PST, summary } from '../engine/pbc.js';
import { forAll, STATUS as IST } from '../engine/inquiries.js';
import { act, ask, badge, bar, btn, card, empty, esc, fold, toast } from './dom.js';
import { attachBox, field, select } from './fields.js';
import { page } from './shell.js';
import { dispOf, isOn, paperLink, titleOf } from './model.js';
import { head } from './records.js';

/* ---------- الطلبات ---------- */
const f = { q: '', st: '' }; let edit = '';
export const pbcData = () => app.eng.cached('pbc', () => requests(G));
const late = x => x.due && x.due < today() && !['rc', 'ok', 'nv', 'na'].includes(x.st);
const setSt = (o, id, st) => { o[`pbx.${id}.st`] = st; if (st === 'rq' && !G(`pbx.${id}.rq`, '')) o[`pbx.${id}.rq`] = today(); if (['rc', 'ok', 'pt'].includes(st) && !G(`pbx.${id}.rcv`, '')) o[`pbx.${id}.rcv`] = today(); };
function reqRow(x) {
  const open = edit === x.id;
  return `<li><input type="checkbox" data-pick="${esc(x.id)}" aria-label="${L('تحديد', 'Select')}"${readOnly() ? ' disabled' : ''}><span class="g"><button type="button" class="lnk" style="color:inherit;text-decoration:none" data-act="pb.edit" data-id="${esc(x.id)}" aria-expanded="${open}">${esc(T(x.t))}</button><br><small>${[x.ow && T(x.ow), x.due && L('مطلوب في ', 'Due ') + x.due, x.rcv && L('استُلم ', 'Received ') + x.rcv, x.ref && T(x.ref)].filter(Boolean).map(esc).join(' · ')}</small></span>${late(x) ? badge(L('متأخر', 'Late'), 'bad') : ''}<select class="w" data-act-ch="pb.st" data-id="${esc(x.id)}" aria-label="${L('الحالة', 'Status')}"${readOnly() ? ' disabled' : ''}>${PST.map(s => `<option value="${s[0]}"${s[0] === x.st ? ' selected' : ''}>${L(s[1], s[2])}</option>`).join('')}</select>${open ? `<div style="flex-basis:100%"><div class="fgrid">${field(`pbx.${x.id}.ow`, { label: L('المسؤول لدى العميل', 'Client contact'), dv: x.ow })}${field(`pbx.${x.id}.due`, { label: L('تاريخ التسليم المطلوب', 'Due date'), t: 'date', dv: x.due })}${select(`pbx.${x.id}.pr`, [['H', L('مرتفعة', 'High')], ['M', L('متوسطة', 'Medium')], ['L', L('منخفضة', 'Low')]], { label: L('الأولوية', 'Priority'), dv: x.pr })}${field(`pbx.${x.id}.rcv`, { label: L('تاريخ الاستلام', 'Received on'), t: 'date', dv: x.rcv })}${field(`pbx.${x.id}.nt`, { label: L('ملاحظات', 'Notes'), t: 'area', rows: 1, dv: x.nt })}</div>${attachBox('pbc!' + x.id)}${readOnly() ? '' : `<div class="row">${btn(L('لا ينطبق على هذا العميل', 'Not needed for this client'), 'pb.off', { data: { id: x.id }, sm: 1 })}</div>`}</div>` : ''}</li>`;
}
export function requestsHtml() {
  const all = pbcData(), s = summary(all, today()), pr = profile(G), hit = x => x.on && (!f.q || normAr(x.t).includes(normAr(f.q))) && (!f.st || (f.st === 'late' ? late(x) : f.st === 'todo' ? ['nr', 'rq', 'pt'].includes(x.st) : x.st === f.st)), any = f.q || f.st;
  const cats = all.map(c => ({ c: c.cat, l: c.list.filter(hit), n: c.list.filter(x => x.on).length, off: c.list.filter(x => !x.on) })).filter(x => x.l.length || (!any && x.n));
  return `<div class="stats"><div><span>${L('مستلَم', 'Received')}</span><b>${s.got} / ${s.total}</b></div><div><span>${L('طُلب ولم يصل', 'Outstanding')}</span><b>${s.requested}</b></div><div><span>${L('متأخر', 'Late')}</span><b>${s.late.length}</b></div></div>${bar(s.pct)}
    <div class="filters" style="margin-top:14px"><input type="search" data-act-ch="pb.f" data-f="q" value="${esc(f.q)}" placeholder="${L('بحث في الطلبات ثم Enter', 'Search requests, then Enter')}" aria-label="${L('بحث', 'Search')}"><select data-act-ch="pb.f" data-f="st" aria-label="${L('الحالة', 'Status')}">${[['', L('كل الحالات', 'Any status')], ['todo', L('لم يكتمل', 'Outstanding')], ['late', L('متأخر', 'Late')], ...PST.map(x => [x[0], L(x[1], x[2])])].map(o => `<option value="${o[0]}"${f.st === o[0] ? ' selected' : ''}>${o[1]}</option>`).join('')}</select>${readOnly() ? '' : btn(L('تحديث المحدد', 'Update selected'), 'pb.bulk') + btn(L('طلب إضافي', 'Add request'), 'pb.new', { ic: 'plus' })}${btn(L('تصدير للعميل', 'Export for client'), 'pb.xlsx', { ic: 'down' })}${btn(L('نص متابعة', 'Reminder text'), 'pb.mail', { ic: 'chat' })}${readOnly() ? '' : btn(L('ملف المنشأة', 'Entity profile'), 'pb.prof', { ic: 'edit' })}</div>
    <p class="hint">${esc(T(P.legal.find(x => x[0] === pr.legal)?.[1] || ''))}${pr.sectors.length ? ' · ' + pr.sectors.map(x => esc(T(P.sectors.find(y => y[0] === x)?.[1] || x))).join(SEP()) : ''}. ${L('القائمة تتغير حسب ملف المنشأة وبيانات الارتباط.', 'The list adapts to the entity profile and engagement setup.')}</p>
    ${cats.map(x => fold('pb:' + x.c.id, esc(L(x.c.ar, T(x.c.ar))), () => `<ul class="list">${x.l.map(reqRow).join('')}</ul>${!any && x.off.length ? fold('pbo:' + x.c.id, `<span class="mut">${L('بنود لا تنطبق', 'Items not applicable')}</span>`, () => `<ul class="list">${x.off.map(o => `<li><span class="g mut">${esc(T(o.t))}</span>${readOnly() ? '' : btn(L('إضافة للقائمة', 'Include'), 'pb.on', { data: { id: o.id }, sm: 1 })}</li>`).join('')}</ul>`, false, badge(x.off.length)) : ''}`, !!any, `${x.l.filter(y => ['rc', 'ok', 'nv'].includes(y.st)).length} / ${x.l.length}`)).join('') || empty(L('لا طلبات مطابقة', 'No matching requests'))}`;
}
page('requests', { needs: 'eng', title: () => L('طلبات المستندات', 'Document requests'), html: () => head(L('طلبات المستندات', 'Document requests'), L('ما نحتاجه من العميل، ومتى طُلب، وما وصل منه.', 'What we need from the client, when it was requested, and what has arrived.')) + card('', requestsHtml()) });
const picked = () => [...document.querySelectorAll('[data-pick]:checked')].map(x => x.dataset.pick);
const log = (type, txt, n) => S('pbx._log', [{ t: Date.now(), d: today(), by: users.nameOf(app.session.id), type, txt, n }, ...(G('pbx._log', []) || [])].slice(0, 300), { noUndo: true });
act({
  'pb.f': el => { f[el.dataset.f] = el.value; app.redraw(); }, 'pb.edit': el => { edit = edit === el.dataset.id ? '' : el.dataset.id; app.redraw(); },
  'pb.st': el => { const o = {}; setSt(o, el.dataset.id, el.value); app.eng.setMany(o); app.redraw(); }, 'pb.off': el => { S(`pbx.${el.dataset.id}.o`, 'n'); app.redraw(); }, 'pb.on': el => { S(`pbx.${el.dataset.id}.o`, 'y'); app.redraw(); },
  'pb.bulk': async () => { const ids = picked(); if (!ids.length) throw new Error(L('حدد طلبًا واحدًا على الأقل.', 'Select at least one request.')); const d = await ask(L(`تحديث ${ids.length} طلب`, `Update ${ids.length} request(s)`), [{ n: 'st', l: L('الحالة', 'Status'), t: 'select', o: [['', L('بلا تغيير', 'No change')], ...PST.map(x => [x[0], L(x[1], x[2])])] }, { n: 'due', l: L('تاريخ التسليم', 'Due date'), t: 'date' }, { n: 'ow', l: L('المسؤول لدى العميل', 'Client contact') }]); if (!d) return; const o = {}; for (const id of ids) { if (d.st) setSt(o, id, d.st); if (d.due) o[`pbx.${id}.due`] = d.due; if (d.ow) o[`pbx.${id}.ow`] = d.ow; } app.eng.setMany(o); log('bulk', L('تحديث جماعي', 'Bulk update'), ids.length); app.redraw(); },
  'pb.new': async () => { const d = await ask(L('طلب إضافي', 'Add request'), [{ n: 't', l: L('المستند المطلوب', 'Document'), t: 'area', req: 1 }, { n: 'cat', l: L('الفئة', 'Category'), t: 'select', o: P.cats.map(c => [c.id, T(c.ar)]) }, { n: 'pr', l: L('الأولوية', 'Priority'), t: 'select', v: 'M', o: [['H', L('مرتفعة', 'High')], ['M', L('متوسطة', 'Medium')], ['L', L('منخفضة', 'Low')]] }]); if (d) { S('pbx._cus', [...(G('pbx._cus', []) || []), { id: uid('u'), ...d, ph: 'P' }]); app.redraw(); } },
  'pb.prof': async () => {
    const p = profile(G), d = await ask(L('ملف المنشأة', 'Entity profile'), [{ n: 'legal', l: L('الشكل القانوني', 'Legal form'), t: 'select', v: p.legal, o: P.legal.map(x => [x[0], T(x[1])]) }, { n: 'due', l: L('الموعد العام لتسليم المستندات', 'General due date'), t: 'date', v: p.due }, ...P.sectors.map(s => ({ n: 's_' + s[0], l: T(s[1]), t: 'check', v: p.sectors.includes(s[0]) })), ...P.flags.map(x => ({ n: 'f_' + x[0], l: T(x[1]), t: 'check', v: p.flags[x[0]] ?? !!x[2] }))], { wide: true }); if (!d) return;
    S('pbx._prof', { ...p, legal: d.legal, due: d.due, sectors: P.sectors.map(s => s[0]).filter(s => d['s_' + s]), flags: { ...p.flags, ...Object.fromEntries(P.flags.map(x => [x[0], !!d['f_' + x[0]]])) } }); app.redraw();
  },
  'pb.xlsx': async () => (await import('./exports.js')).exportRequests(),
  'pb.mail': async () => { const l = pbcData().flatMap(c => c.list).filter(x => x.on && ['rq', 'pt', 'nr'].includes(x.st)).sort((a, b) => (a.due || '9') < (b.due || '9') ? -1 : 1), txt = L(`السادة/ ${app.company.name}\nتحية طيبة وبعد،\nنرجو موافاتنا بالمستندات التالية اللازمة لمراجعة السنة المالية ${G('eng.year', '')}:\n\n`, `Dear ${app.company.name},\n\nPlease provide the following documents for the ${G('eng.year', '')} audit:\n\n`) + l.map((x, i) => `${i + 1}. ${T(x.t)}${x.due ? ` (${L('مطلوب في', 'due')} ${x.due})` : ''}${late(x) ? ' — ' + L('متأخر', 'late') : ''}`).join('\n') + '\n\n' + app.settings.firmName; await navigator.clipboard.writeText(txt); log('mail', L('نص متابعة', 'Reminder'), l.length); toast(L(`نُسخ نص المتابعة (${l.length} بندًا). الصقه في رسالتك.`, `Reminder copied (${l.length} items). Paste it into your message.`), 'ok'); },
});

/* ---------- الاستفسارات ---------- */
const TO = Object.fromEntries(Array.isArray(Q.to) ? Q.to.map(x => [x[0], x[1]]) : Object.entries(Q.to).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v]));
function iqRow(q) {
  const k = `iq.${q.host}~${q.id}.`;
  return `<div class="prow"><div><p>${esc(T(q.t))}</p><div class="meta">${select(k + 'to', Object.entries(TO).map(([v, n]) => [v, T(n)]), { dv: q.to, al: L('موجه إلى', 'Addressed to'), cls: 'mini' })} ${field(k + 'due', { t: 'date', al: L('مطلوب الرد في', 'Reply due') })}${q.isa ? ` ${esc(T(q.isa))}` : ''} ${(q.lk || []).map(r => paperLink(r)).join(' ')}</div></div><div>${select(k + 'st', IST.map(s => [s[0], L(s[1], s[2])]), { dv: q.st, al: L('الحالة', 'Status') })}</div><div class="mt2">${field(k + 'a', { t: 'area', rows: 1, al: L('الرد', 'Answer'), ph: L('الرد، ومن قدمه، وتاريخه، والدليل', 'The answer, who gave it, when, and the evidence') })}</div></div>`;
}
export const inquiryList = (qs, ref) => qs.map(iqRow).join('') + (readOnly() ? '' : `<div class="row">${btn(L('استفسار إضافي', 'Add inquiry'), 'iq.new', { ic: 'plus', data: { ref }, sm: 1 })}</div>`);
act({ 'iq.new': async el => { const d = await ask(L('استفسار جديد', 'New inquiry'), [{ n: 't', l: L('السؤال', 'Question'), t: 'area', req: 1 }, { n: 'to', l: L('موجه إلى', 'Addressed to'), t: 'select', o: Object.entries(TO).map(([k, v]) => [k, T(v)]) }]); if (!d) return; const k = `iq.${el.dataset.ref}._cus`; S(k, [...(G(k, []) || []), { id: uid('u'), t: d.t, to: d.to }]); app.redraw(); }, 'iq.f': el => { iqf = el.dataset.v; app.redraw(); } });
let iqf = '';
page('inquiries', {
  needs: 'eng', title: () => L('الاستفسارات', 'Inquiries'),
  html() {
    const all = forAll(G, isOn), F = { act: q => ['rq', 'fu'].includes(q.st), nr: q => q.st === 'nr', done: q => ['an', 'ok'].includes(q.st), all: () => true }, cur = iqf || (all.some(F.act) ? 'act' : 'nr'), l = all.filter(F[cur]), by = new Map(); for (const q of l) { if (!by.has(q.host)) by.set(q.host, []); by.get(q.host).push(q); }
    return head(L('الاستفسارات', 'Inquiries'), L('أسئلة جاهزة لكل ورقة عمل. حالة السؤال ورده تظهر أيضًا داخل ورقته.', 'Prepared questions for each paper. Status and answers also appear inside the paper.')) + `<div class="filters"><div class="seg">${[['act', L('تنتظر ردًا أو متابعة', 'Awaiting reply or follow-up')], ['nr', L('لم تُوجَّه', 'Not asked')], ['done', L('مكتملة', 'Completed')], ['all', L('الكل', 'All')]].map(x => `<button data-act="iq.f" data-v="${x[0]}" aria-pressed="${cur === x[0]}">${x[1]} (${all.filter(F[x[0]]).length})</button>`).join('')}</div></div>` + (by.size ? card('', [...by].map(([r, qs]) => fold('ih:' + r, `<span class="ref">${esc(dispOf(r))}</span> ${esc(titleOf(r))}`, () => inquiryList(qs, r), by.size < 4, badge(qs.length))).join('')) : empty(L('لا استفسارات هنا', 'No inquiries here'), cur === 'act' ? L('وجّه سؤالًا من «لم تُوجَّه» ليظهر هنا حتى يصل رده.', 'Mark a question as asked and it stays here until answered.') : ''));
  },
});
