/** تغطية المعايير والمخاطر: ما تطلبه المعايير، وأي ورقة تنفذه، وحالته الآن. */
import { app, G } from '../core/app.js';
import { L } from '../core/i18n.js';
import { areaProcs, areaRisks, assertions, catalog } from '../content/index.js';
import { coverage as compute, ORDER, requirementsOf, usesRevised } from '../engine/coverage.js';
import { gridKey, gridRows, Sel, T as Tx } from '../engine/grid.js';
import { act, badge, btn, card, esc, fold, LEVEL, note } from './dom.js';
import { check, field, select } from './fields.js';
import { segbar } from './charts.js';
import { page } from './shell.js';
import { flags, href, isOn, liveAreas, paper, paperLink, paperState, riskOf, unitOf } from './model.js';
import { doneProc } from './programme.js';
import { head } from './records.js';

export const CST = { done: ['روجعت', 'Reviewed', 'ok'], prep: ['أُعدت', 'Prepared', 'info'], part: ['قيد العمل', 'In progress', 'warn'], none: ['لم يبدأ', 'Not started', ''], gap: ['تحتاج قرارًا', 'Needs a decision', 'bad'], na: ['لا ينطبق', 'Not applicable', 'quiet'] };
export const cov = () => app.eng.cached('coverage', () => compute({ get: G, flags, isOn, unit: unitOf, state: paperState, areas: liveAreas().map(a => a.main) }));
export const covBar = (n, opt) => segbar(ORDER.map(k => ({ k, n: n[k], l: L(CST[k][0], CST[k][1]) })), opt);
const stdName = id => /^\d/.test(id) ? 'ISA ' + id.replace('R', L(' (المعدل)', ' (Revised)')) : id.replace('ISQM', 'ISQM ');
const refs = r => r.refs.length > 6 ? `${r.refs.slice(0, 4).map(x => paperLink(x)).join(' ')} <small>${L(`و${r.refs.length - 4} أوراق أخرى`, `and ${r.refs.length - 4} more`)}</small>` : (r.refs.length ? r.refs : r.all).map(x => paperLink(x)).join(' ');

let f = '';
const row = r => `<li class="rq"><span class="ref">${esc(r.p)}</span><div class="g"><p>${esc(L(r.ar, r.en))}</p><div class="meta">${refs(r)}</div>${r.auto ? '' : r.st === 'gap' || r.man || r.why ? `<div class="rqn">${check(r.key + '.na', L('لا ينطبق على هذا الارتباط', 'Not applicable to this engagement'), { re: 1 })}${field(r.key + '.nt', { al: L('السبب', 'Reason'), ph: L('السبب مطلوب ليُحتسب المتطلب غير منطبق', 'A reason is required for this to count as not applicable'), re: 1 })}</div>` : ''}</div>${badge(L(CST[r.st][0], CST[r.st][1]), CST[r.st][2])}${!r.auto && !r.man && !r.why && r.st !== 'gap' ? btn('', 'cov.na', { ic: 'x', title: L('تحديده كغير منطبق', 'Mark as not applicable'), data: { k: r.key }, sm: 1 }) : ''}</li>`;
page('coverage', {
  needs: 'eng', title: () => L('تغطية المعايير', 'Standards coverage'),
  html(arg) {
    const c = cov(), hit = r => !f || r.st === f, on = c.list.filter(s => s.rows.some(r => r.st !== 'na')), off = c.list.filter(s => !on.includes(s)), rev = usesRevised(G);
    const std = s => { const l = s.rows.filter(hit); return l.length ? fold('cv:' + s.id, `<span class="cvs"><span class="ref">${esc(stdName(s.id))}</span><span>${esc(L(s.ar, s.en))}</span></span>`, () => `<ul class="list">${l.map(row).join('')}</ul>`, s.id === arg || (!!f && l.length < 8), `${covBar(s.n, { mini: true })}<span class="cvn">${s.n.done + s.n.prep}/${s.rows.length - s.n.na}</span>`) : ''; };
    return head(L('تغطية المعايير', 'Standards coverage'), L('كل فقرات المتطلبات في معايير المراجعة، والورقة التي تنفذ كلًا منها، وحالتها من التوقيعات الفعلية.', 'Every requirement paragraph in the auditing standards, the paper that carries it out, and its status from actual sign-offs.'), btn(L('تنزيل Excel', 'Download Excel'), 'cov.xlsx', { ic: 'down' }))
      + card('', `<div class="cvh"><div class="hero"><b>${c.pct}%</b><span>${L('من المتطلبات المنطبقة أُعدت أوراقها أو روجعت', 'of applicable requirements have papers prepared or reviewed')}</span></div><div class="g">${covBar(c.total)}</div></div>${c.total.gap ? note(L(`${c.total.gap} متطلبًا لا تقابله ورقة منطبقة أو استُبعد بلا سبب. أدرج الورقة أو اكتب السبب.`, `${c.total.gap} requirement(s) have no applicable paper or were excluded without a reason. Include the paper or give the reason.`), 'bad') : ''}<div class="fgrid cvo">${select('eng.isarev', [['', L(`تلقائي حسب الفترة (${rev ? 'المعدل' : 'الحالي'})`, `Automatic by period (${rev ? 'revised' : 'current'})`)], ['n', L('ISA 240 و570 الحاليان', 'Current ISA 240 and 570')], ['y', L('ISA 240 و570 المعدلان', 'Revised ISA 240 and 570')]], { label: L('إصدار معياري الغش والاستمرارية', 'Version of the fraud and going concern standards'), re: 1 })}<p class="hint">${L('الإصداران المعدلان يسريان على الفترات التي تبدأ من 15 ديسمبر 2026. تُفترض بداية الفترة قبل نهايتها باثني عشر شهرًا، فاختر يدويًا إن اختلفت.', 'The revised versions apply to periods beginning on or after 15 December 2026. The period is assumed to be twelve months; choose manually if it differs.')}</p></div>`)
      + `<div class="filters"><div class="seg" role="group" aria-label="${L('الحالة', 'Status')}">${['', 'gap', 'none', 'part', 'prep', 'done', 'na'].map(k => `<button type="button" data-act="cov.f" data-f="${k}" aria-pressed="${f === k}">${k ? L(CST[k][0], CST[k][1]) : L('الكل', 'All')}${k ? ` <small>${c.total[k]}</small>` : ''}</button>`).join('')}</div></div>`
      + card(L('المعايير', 'Standards'), on.map(std).join('') || `<p class="hint">${L('لا متطلبات بهذه الحالة.', 'No requirements with this status.')}</p>`) + (off.length && (!f || f === 'na') ? card('', fold('cv:off', L('معايير لا تنطبق على هذا الارتباط', 'Standards not applicable to this engagement'), () => off.map(std).join(''), off.some(s => s.id === arg) || f === 'na', badge(off.length))) : '');
  },
});
act({
  'cov.f': el => { f = el.dataset.f; app.redraw(); },
  'cov.na': el => { app.eng.setMany({ [el.dataset.k + '.na']: true }); app.redraw(); },
  'cov.xlsx': async () => (await import('./exports.js')).exportCoverage(cov(), stdName, k => L(CST[k][0], CST[k][1])),
});

/** قسم داخل كل ورقة: المتطلبات التي تنفذها. */
export function paperRequirements(ref) {
  const l = requirementsOf(ref, !!paper(ref)?.area); if (!l.length) return '';
  const by = new Map(); for (const x of l) by.set(x.std, [...(by.get(x.std) || []), x.r]);
  return fold('rq:' + ref, L('متطلبات المعايير في هذه الورقة', 'Requirements this paper covers'), () => [...by].map(([s, rs]) => `<h4><a href="${href('coverage', s.id)}">${esc(stdName(s.id))}</a> ${esc(L(s.ar, s.en))}</h4><ul class="list">${rs.map(r => `<li><span class="ref">${esc(r.p)}</span><span class="g">${esc(L(r.ar, r.en))}</span></li>`).join('')}</ul>`).join(''), false, badge(l.length));
}

/* ---------- تغطية المخاطر: كل مجال × كل تأكيد ---------- */
const PX = { cols: [Tx('p', ''), Tx('as', ''), Tx('isa', ''), Sel('st', '', [])] }, COL = ['E', 'O', 'C', 'A', 'CO', 'V', 'AL', 'R', 'CL', 'P', 'D'];
export const riskCoverage = () => app.eng.cached('riskcov', () => liveAreas().map(a => {
  const pre = (catalog.areaExtra[a.id]?.pr || []).map(x => ({ p: x[0], as: x[1] })), extra = gridRows(G, gridKey(a.main, 'pxg'), { ...PX, n: pre.length || 2, pre }).filter(r => r.p).map(r => ({ as: String(r.as || '').split(/[,،\s]+/), done: r.st === 'تم' }));
  const pr = [...areaProcs(a).map(p => ({ as: [].concat(p.as || []), done: doneProc(G('st.' + p.id, 'NS')) })), ...extra], rk = areaRisks(a);
  return { a, cells: Object.fromEntries(riskOf(a.id).rows.map(r => { const p = pr.filter(x => x.as.includes(r.as)); return [r.as, { rmm: r.rmm, sg: r.sg || r.fr, risks: rk.filter(x => x.as.includes(r.as)).length, total: p.length, done: p.filter(x => x.done).length }]; })) };
}));
export const highUntested = () => riskCoverage().flatMap(x => Object.values(x.cells)).filter(c => c.rmm === 'H' && !c.done).length;
export function riskCoverageHtml() {
  const d = riskCoverage(), miss = highUntested();
  return `<p class="hint">${L('لكل تأكيد: الإجراءات المكتملة من إجمالي الإجراءات المخططة، ولون الخلية هو مستوى خطر التحريف الجوهري.', 'For each assertion: procedures completed out of those planned. Cell colour is the risk of material misstatement.')}</p><div class="lg">${['H', 'M', 'L'].map(k => `<span><i class="hm ${k}"></i>${L(LEVEL[k][0], LEVEL[k][1])}</span>`).join('')}</div>${miss ? note(L(`${miss} تأكيدًا مرتفع الخطر لم يكتمل له أي إجراء بعد.`, `${miss} high-risk assertion(s) have no completed procedure yet.`), 'warn') : note(L('كل تأكيد مرتفع الخطر له إجراء مكتمل على الأقل.', 'Every high-risk assertion has at least one completed procedure.'), 'ok')}
    <div class="tw"><table class="heat"><thead><tr><th>${L('المجال', 'Area')}</th>${COL.map(k => `<th title="${esc(L(assertions[k][0], assertions[k][1]))}">${esc(L(assertions[k][0], assertions[k][1]))}</th>`).join('')}</tr></thead><tbody>${d.map(x => `<tr><th scope="row">${paperLink(x.a.main)} ${esc(L(x.a.ar, x.a.en))}</th>${COL.map(k => { const c = x.cells[k]; if (!c) return '<td class="no"></td>'; const lv = L(LEVEL[c.rmm][0], LEVEL[c.rmm][1]); return `<td class="hm ${c.rmm}${c.total ? '' : ' miss'}" data-tip="${esc(`${L(assertions[k][0], assertions[k][1])}: ${lv}${c.sg ? L('، خطر مهم', ', significant') : ''} — ${L('مخاطر', 'risks')} ${c.risks}، ${L('إجراءات', 'procedures')} ${c.done}/${c.total}`)}"><bdi>${c.done}/${c.total}</bdi>${c.sg ? '<b aria-hidden="true">!</b>' : ''}<span class="sr">${esc(lv)}</span></td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
}
