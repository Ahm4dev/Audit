/** برنامج المراجعة: إجراءات المكتبة بحالتها ونتيجتها وأدلتها. */
import { app, G, readOnly } from '../core/app.js';
import { L, T, SEP } from '../core/i18n.js';
import { normAr } from '../core/util.js';
import { areaBy, library, procTypesOf } from '../content/index.js';
import { act, badge, bar, btn, card, empty, esc, fold, icon, level, slot } from './dom.js';
import { attachBox, attachments, field, select } from './fields.js';
import { page } from './shell.js';
import { isOn, paperLink } from './model.js';
import { head } from './records.js';

export const STATUS = library.status.map(s => { const [ar, en] = s[1].split(' · '); return [s[0], ar, en]; });
export const doneProc = s => ['CP', 'RV', 'CL', 'NA'].includes(s);
export function procRow(p) {
  const st = G('st.' + p.id, 'NS'), n = attachments('pp!' + p.id).length, tx = T(p.tx.replace(/^\[[^\]]*\]\s*/, ''));
  return `<div class="prow sts-${st}" data-p="${esc(p.id)}"><div><p>${esc(tx)}</p><div class="meta">${p.lv ? level(p.lv) : ''}${badge(procTypesOf(p.t))}${(p.as || []).length ? `<span>${esc([].concat(p.as).map(a => L(library.assertions[a]?.[0] || a, library.assertions[a]?.[1] || a)).join(SEP()))}</span>` : ''}${p.isa?.length ? `<span>ISA ${esc([].concat(p.isa).slice(0, 4).join(SEP()))}</span>` : ''}${String(p.wp || '').split(/[,\s]+/).filter(Boolean).slice(0, 3).map(w => paperLink(w)).join(' ')}</div></div><div>${select('st.' + p.id, STATUS.map(s => [s[0], L(s[1], s[2])]), { dv: 'NS', al: L('الحالة', 'Status') })}</div><div class="mt2">${field('nt.' + p.id, { t: 'area', rows: 1, al: L('النتيجة', 'Result'), ph: L('ما الذي نُفذ ونتيجته ومرجع الدليل', 'What was done, the result, and the evidence reference') })}<div class="meta" style="margin-top:4px"><button type="button" class="lnk" data-act="proc.att" data-id="${esc(p.id)}">${icon('clip')} ${n ? n + ' ' + L('مرفق', 'attachment(s)') : L('مرفقات', 'Attachments')}</button>${readOnly() ? '' : `<button type="button" class="lnk" data-act="f.new" data-proc="${esc(p.id)}" data-ref="${esc(String(p.wp || '').split(/[,\s]/)[0])}">${L('تسجيل ملاحظة', 'Record finding')}</button>`}</div>${openAtt === p.id ? attachBox('pp!' + p.id) : ''}</div></div>`;
}
let openAtt = '';
export const procList = l => l.length ? slot('pl:' + l[0].id + l.length, () => { const d = l.filter(p => doneProc(G('st.' + p.id, 'NS'))).length; return `<p class="hint">${L('مكتمل', 'Completed')} ${d} / ${l.length}</p>`; }) + l.map(procRow).join('') : `<p class="hint">${L('لا إجراءات في المكتبة لهذا البند.', 'No library procedures for this item.')}</p>`;
act({ 'proc.att': el => { openAtt = openAtt === el.dataset.id ? '' : el.dataset.id; app.redraw(); } });

const SRC = [['ph', 'مراحل المراجعة', 'Audit phases'], ['acc', 'الحسابات', 'Accounts'], ['cyc', 'الدورات', 'Cycles'], ['itc', 'الرقابة العامة لتقنية المعلومات', 'IT general controls'], ['cx', 'موضوعات معقدة', 'Complex topics'], ['grp', 'المجموعات', 'Groups'], ['ind', 'القطاعات', 'Industries']];
const srcOf = {}; for (const p of library.procedures) { const g = srcOf[p.src] ||= new Map(); if (!g.has(p.sid)) g.set(p.sid, { id: p.src + '~' + p.sid, n: p.sn, list: [] }); g.get(p.sid).list.push(p); }
const accArea = {}; for (const a of Object.values(areaBy)) for (const l of a.lines) (accArea[l] ||= []).push(a);
const relevant = (src, sid) => src === 'acc' ? !accArea[sid] || accArea[sid].some(a => isOn(a.main)) : src === 'ind' ? sid === G('eng.ind', '') : true;
const fl = { q: '', st: '', t: '', all: false };
page('programme', {
  needs: 'eng', title: () => L('برنامج المراجعة', 'Audit programme'),
  html(arg) {
    const hit = p => (!fl.st || (fl.st === 'open' ? !doneProc(G('st.' + p.id, 'NS')) : G('st.' + p.id, 'NS') === fl.st)) && (!fl.t || p.t === fl.t) && (!fl.q || normAr(p.tx + ' ' + p.sn).includes(normAr(fl.q))), any = fl.q || fl.st || fl.t;
    const secs = Object.entries(srcOf).sort((a, b) => SRC.findIndex(s => s[0] === a[0]) - SRC.findIndex(s => s[0] === b[0])); let tot = 0, dn = 0, shown = 0;
    const html = secs.map(([src, m]) => {
      const gs = [...m.entries()].filter(([sid, g]) => fl.all || relevant(src, sid) || arg === g.id).map(([, g]) => g); const inner = gs.map(g => { const d = g.list.filter(p => doneProc(G('st.' + p.id, 'NS'))).length; tot += g.list.length; dn += d; const l = g.list.filter(hit); if (any && !l.length) return ''; shown += l.length; return fold('pg:' + g.id, esc(T(g.n)), () => procList(l), g.id === arg || (any && l.length < 12), `${d} / ${g.list.length}`); }).join('');
      const s = SRC.find(x => x[0] === src) || [src, src, src]; return inner ? card(L(s[1], s[2]), inner) : '';
    }).join('');
    return head(L('برنامج المراجعة', 'Audit programme'), L('إجراءات البنود التي لها رصيد في الميزان، ومراحل المراجعة ودوراتها. الحالة هنا هي نفسها داخل ورقة العمل.', 'Procedures for items with balances, plus phases and cycles. Status here is the same as in the working paper.'))
      + `<p>${L('مكتمل', 'Completed')} ${dn} / ${tot}</p>${bar(tot ? dn / tot * 100 : 0)}<div class="filters" style="margin-top:12px"><input type="search" data-act-ch="pg.f" data-f="q" value="${esc(fl.q)}" placeholder="${L('بحث في الإجراءات ثم Enter', 'Search procedures, then Enter')}" aria-label="${L('بحث', 'Search')}"><select data-act-ch="pg.f" data-f="st" aria-label="${L('الحالة', 'Status')}"><option value="">${L('كل الحالات', 'Any status')}</option><option value="open"${fl.st === 'open' ? ' selected' : ''}>${L('غير مكتملة', 'Not completed')}</option>${STATUS.map(s => `<option value="${s[0]}"${fl.st === s[0] ? ' selected' : ''}>${esc(L(s[1], s[2]))}</option>`).join('')}</select><select data-act-ch="pg.f" data-f="t" aria-label="${L('النوع', 'Type')}"><option value="">${L('كل الأنواع', 'Any type')}</option>${Object.keys(library.procTypes).map(t => `<option value="${t}"${fl.t === t ? ' selected' : ''}>${esc(procTypesOf(t))}</option>`).join('')}</select>${btn(fl.all ? L('المنطبق فقط', 'Applicable only') : L('عرض كل المكتبة', 'Show whole library'), 'pg.all', { sm: 1 })}</div>${html || empty(L('لا إجراءات مطابقة', 'No matching procedures'))}`;
  },
});
act({ 'pg.f': el => { fl[el.dataset.f] = el.value; app.redraw(); }, 'pg.all': () => { fl.all = !fl.all; app.redraw(); } });
