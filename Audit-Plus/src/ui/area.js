/** أوراق المجال: الأرصدة، المخاطر، الإجراءات، التقديرات، التحليلية، والعينات. */
import { app, G, readOnly, S } from '../core/app.js';
import { L, T, SEP } from '../core/i18n.js';
import { codeKey, fmt0, fmt2, fmtDT, fnv, num, parseNum, uid } from '../core/util.js';
import { readJSON, writeJSON } from '../core/data.js';
import { paperDir } from '../core/snapshot.js';
import { areaBy, areaControls, areaProcs, areaRisks, assertions, catalog, extras, items, lineName, lineNameEn } from '../content/index.js';
import { areaSign } from '../engine/ledger.js';
import { gridKey, gridRows, N, R, Sel, T as Tx } from '../engine/grid.js';
import { areaTolerable } from '../engine/materiality.js';
import { inherentLevel } from '../engine/risk.js';
import { ratios } from '../engine/statements.js';
import { evaluateSample, METHODS, RMM_DEFAULTS, sampleSize, selectSample } from '../engine/sampling.js';
import { familyOf, worksheetStarted } from '../engine/worksheets.js';
import { act, ask, badge, btn, confirm, esc, fold, level, LEVEL, note, pickFile, slot, toast } from './dom.js';
import { check, checklist, field, grid, legacyGrid, select } from './fields.js';
import { papersData } from '../content/index.js';
import { fs, href, ledger, mat, priorLabel, riskOf, tbReady, wsResults, nameL } from './model.js';
import { procList } from './programme.js';
import { readFile } from './jobs.js';
import { columns } from './charts.js';

const LV = () => Object.entries(LEVEL).map(([k, v]) => [k, L(v[0], v[1])]), LVA = ['منخفض', 'متوسط', 'مرتفع'], YN = ['نعم', 'لا'], REF = R('w', 'المرجع / التعليق');
export const needTb = () => note(`${L('لم يُرفع ميزان المراجعة بعد، فلا تظهر الأرصدة.', 'No trial balance yet, so balances are not shown.')} <a href="${href('tb', 'import')}">${L('رفع الميزان', 'Import trial balance')}</a>`, 'warn');
const data = a => ledger()?.areas.get(a.id), pc = (d, p) => p ? (d / Math.abs(p) * 100).toFixed(0) + '%' : '—', nf = v => v == null ? '—' : fmt0(v);

/* ---------- الجدول الرئيسي ---------- */
export function lead(a) {
  if (!tbReady()) return needTb();
  const d = data(a), sg = areaSign(a), m = mat(), rows = d.rows.slice().sort((x, y) => (x.related || 0) - (y.related || 0) || Math.abs(y.cy) - Math.abs(x.cy)), py = d.py != null || d.plPy != null, bud = rows.some(x => x.bud), ob = ledger().hasOpening && a.sup !== 'PL';
  if (!rows.length) return note(`${L('لا حسابات مبوبة على هذا المجال. البنود المرتبطة: ', 'No accounts are mapped to this area. Related lines: ')}${a.lines.map(l => esc(L(lineName(l), lineNameEn(l)))).join(SEP())}. <a href="${href('tb', 'classify')}">${L('تبويب الحسابات', 'Map accounts')}</a>`, 'warn');
  const cells = (x, s) => { const diff = x.py == null ? null : x.cy - x.py, hot = m.pm && diff != null && Math.abs(diff) > m.pm; return `${ob ? `<td class="num">${nf(x.ob == null ? null : x.ob * s)}</td>` : ''}<td class="num">${nf(x.cyu * s)}</td><td class="num">${x.cy !== x.cyu ? nf((x.cy - x.cyu) * s) : '—'}</td><td class="num"><b>${nf(x.cy * s)}</b></td>${py ? `<td class="num">${nf(x.py == null ? null : x.py * s)}</td><td class="num">${nf(diff == null ? null : diff * s)}</td><td class="num">${diff == null ? '—' : hot ? badge(pc(diff, x.py), 'warn') : pc(diff, x.py)}</td>` : ''}${bud ? `<td class="num">${nf(x.bud == null ? null : x.bud * s)}</td>` : ''}`; };
  const head = `<thead><tr><th>${L('الكود', 'Code')}</th><th>${L('الحساب', 'Account')}</th>${ob ? `<th class="num">${L('أول المدة', 'Opening')}</th>` : ''}<th class="num">${L('قبل التسويات', 'Unadjusted')}</th><th class="num">${L('التسويات', 'Adjustments')}</th><th class="num">${L('بعد التسويات', 'Final')}</th>${py ? `<th class="num">${L('السابق', 'Prior')}</th><th class="num">${L('التغير', 'Change')}</th><th class="num">%</th>` : ''}${bud ? `<th class="num">${L('الموازنة', 'Budget')}</th>` : ''}</tr></thead>`;
  const row = x => `<tr><td><a class="ref" href="${href('tb', 'accounts')}/${encodeURIComponent(x.code)}">${esc(x.code)}</a></td><td>${esc(nameL(x))}${x.related ? ` ${badge(L('مصروف مرتبط', 'Related P&L'))}` : ''}</td>${cells(x, x.related ? 1 : sg)}</tr>`;
  const tot = (n, x, s) => `<tr class="tot"><td></td><td>${n}</td>${cells(x, s)}</tr>`, main = rows.filter(x => !x.related), rel = rows.filter(x => x.related), top = main.slice(0, 20);
  return `<div class="tw"><table>${head}<tbody>${top.map(row).join('')}${main.length > 20 ? `<tr><td></td><td colspan="9">${L(`و${main.length - 20} حسابًا آخر ضمن الإجمالي`, `and ${main.length - 20} more accounts in the total`)} — <a href="${href('tb', 'accounts')}">${L('عرض الكل', 'View all')}</a></td></tr>` : ''}${tot(L('الإجمالي', 'Total'), d, sg)}${rel.map(row).join('')}</tbody></table></div><p class="hint">${py ? L('المقارنة من: ', 'Comparatives from: ') + esc(priorLabel()) + '. ' : ''}${m.pm ? L(`التغير الأكبر من أهمية الأداء (${fmt0(m.pm)}) مميز.`, `Changes above performance materiality (${fmt0(m.pm)}) are highlighted.`) : ''}</p>`;
}

/* ---------- نموذج العمل الآلي ---------- */
const RT = { ok: ['مطابق', 'Agrees', 'ok'], warn: ['فرق', 'Difference', 'warn'], bad: ['فرق يتجاوز أهمية الأداء', 'Exceeds performance materiality', 'bad'], none: ['لا مقارنة', 'Nothing to compare', ''] };
function results(ref) {
  const f = r => r.v == null ? '—' : r.fmt === 'pct' ? num(r.v).toFixed(1) + '%' : r.fmt === 'days' ? Math.round(r.v) : typeof r.v === 'number' ? fmt0(r.v) : esc(T(r.v)), n = r => r.note ? `<br><small>${esc(T(r.note))}</small>` : '';
  return `<div class="tw"><table><thead><tr><th>${L('الفحص', 'Check')}</th><th class="num">${L('المحتسب', 'Computed')}</th><th class="num">${L('المقابل', 'Compared to')}</th><th class="num">${L('الفرق', 'Difference')}</th><th></th></tr></thead><tbody>${wsResults(ref).map(r => r.t === 'hd' ? `<tr class="grp"><td colspan="5">${esc(T(r.label))}</td></tr>` : r.t === 'tie' ? `<tr><td>${esc(T(r.label))}${n(r)}</td><td class="num">${nf(r.a)}</td><td class="num">${nf(r.b)}</td><td class="num">${nf(r.diff)}</td><td>${badge(L(...RT[r.status]), RT[r.status][2])}</td></tr>` : r.t === 'chk' ? `<tr><td>${esc(T(r.label))}${n(r)}</td><td colspan="3"></td><td>${badge(r.ok == null ? '—' : r.ok ? L('سليم', 'OK') : L('يحتاج فحصًا', 'Needs attention'), r.ok == null ? '' : r.ok ? 'ok' : 'warn')}</td></tr>` : `<tr><td>${esc(T(r.label))}${n(r)}</td><td class="num">${f(r)}</td><td colspan="3"></td></tr>`).join('')}</tbody></table></div>`;
}
export function worksheet(a, ref) {
  const w = familyOf(a.id); if (!w) return '';
  return `<p class="hint">${esc(T(w.intro))}</p>${w.inputs(a).length ? `<div class="fgrid">${w.inputs(a).map(i => field(`wt.${ref}.${i.k}`, { label: T(i.l), t: 'n', dv: i.d, ph: T(i.ph || ''), hint: i.u ? T(i.u) : '' })).join('')}</div>` : ''}${w.grids(a).map(g => grid(gridKey(ref, g.id), g.spec, { title: g.t, hint: g.h })).join('')}
    <h3>${L('المطابقة والنتائج', 'Tie-out and results')}</h3>${slot('ws:' + ref, () => worksheetStarted(app.eng, ref, a.id) ? results(ref) : `<p class="hint">${L('أدخل أول رقم لتظهر المطابقة مع الميزان.', 'Enter a first figure to see the tie-out to the trial balance.')}</p>`)}${w.tips?.length ? `<ul class="hint">${w.tips.map(t => `<li>${esc(T(t))}</li>`).join('')}</ul>` : ''}${field(`wp.${ref}.wt.concl`, { label: L('خلاصة النموذج', 'Worksheet conclusion'), t: 'area' })}`;
}

/* ---------- المخاطر ---------- */
export function riskMatrix(a) {
  return `<div class="tw"><table class="grid"><thead><tr><th>${L('التأكيد', 'Assertion')}</th><th>${L('الخطر الملازم', 'Inherent risk')}</th><th>${L('خطر الرقابة', 'Control risk')}</th><th>${L('خطر التحريف الجوهري', 'RMM')}</th><th>${L('خطر مهم', 'Significant')}</th><th>${L('خطر غش', 'Fraud')}</th><th class="txt">${L('أساس التقييم', 'Basis')}</th></tr></thead><tbody>${riskOf(a.id).rows.map(r => { const k = `rmm.${a.id}.${r.as}.`, n = assertions[r.as], lab = L(n[0], n[1]); return `<tr><td style="padding:7px 9px" title="${esc(T(n[2]))}">${esc(lab)}</td><td>${select(k + 'ir', LV(), { dv: r.ir, al: lab })}</td><td>${select(k + 'cr', LV(), { dv: r.cr, al: lab })}</td><td style="padding:7px 9px">${slot('rm:' + a.id + r.as, () => level(riskOf(a.id).rows.find(x => x.as === r.as).rmm), 'span')}</td><td style="padding:7px 9px">${check(k + 'sg', '')}</td><td style="padding:7px 9px">${check(k + 'fr', '')}</td><td>${field(k + 'nt', { t: 'area', rows: 1, al: L('الأساس', 'Basis'), ph: L('لماذا هذا المستوى؟', 'Why this level?') })}</td></tr>`; }).join('')}</tbody></table></div>`;
}
const riskList = l => `<ul class="list">${l.map(r => `<li>${level(r.lv)}<span class="g">${esc(T(r.d))}</span>${r.sig ? badge(L('مهم', 'Significant'), 'bad') : ''}${r.fr ? badge(L('غش', 'Fraud'), 'bad') : ''}</li>`).join('')}</ul>`;
export const APPROACH = ['اختبارات جوهرية فقط', 'اختبارات رقابة + جوهرية (اعتماد على الضوابط)', 'اختبارات جوهرية موسعة (خطر جوهري)'];
export const CRK = { cols: [Tx('d', 'الخطر المحدد (إضافي)'), Sel('lv', 'المستوى', LVA), Tx('as', 'التأكيدات'), Sel('sg', 'جوهري؟', YN), Tx('rs', 'الاستجابة المخططة'), REF], n: 2 };
const extra = a => catalog.areaExtra[a.id] || {};

export function a101(it, p, ref) {
  const a = areaBy[it.area], X = extra(a), risks = areaRisks(a), ctl = [...areaControls(a), ...(X.ctl || []).map((d, i) => ({ id: `${a.id}-X${i + 1}`, d }))], pr = areaProcs(a), w = familyOf(a.id), dis = X.dis || extras.areaDisclosures[a.sup] || [];
  return `<h2>${L('الأرصدة من الميزان', 'Trial balance amounts')}</h2>${lead(a)}
    ${w ? fold('ws:' + ref, esc(T(w.name)), () => worksheet(a, ref), worksheetStarted(app.eng, ref, a.id), worksheetStarted(app.eng, ref, a.id) ? badge(L('قيد العمل', 'In use'), 'info') : '') : ''}
    <h2 style="margin-top:1.4em">${L('تقييم المخاطر', 'Risk assessment')} ${slot('rl:' + a.id, () => level(riskOf(a.id).level), 'span')}</h2>
    ${inherentLevel(G, a.id) ? `<p class="hint">${L('المستوى المبدئي للخطر الملازم مأخوذ من عوامل A415.', 'The starting inherent risk comes from the factors in A415.')}</p>` : ''}${riskMatrix(a)}
    ${fold('rk:' + ref, L('مخاطر شائعة لهذا المجال من المكتبة', 'Common risks for this area'), () => riskList(risks), false, badge(risks.length))}
    <h3>${L('مخاطر أضافها الفريق', 'Risks added by the team')}</h3>${grid(gridKey(ref, 'crk'), CRK)}
    ${ctl.length ? fold('ct:' + ref, L('ضوابط متوقعة', 'Expected controls'), () => `<ul class="list">${ctl.map(c => `<li><span class="mut">${esc(c.id)}</span><span class="g">${esc(T(c.d))}</span></li>`).join('')}</ul>`, false, badge(ctl.length)) : ''}
    <h2 style="margin-top:1.4em">${L('الاستجابة المخططة', 'Planned response')}</h2><div class="fgrid">${select(`wp.${ref}.appr`, [['', '—'], ...APPROACH.map(x => [x, T(x)])], { label: L('منهج المراجعة', 'Audit approach') })}</div>${slot('ap:' + ref, () => { const r = riskOf(a.id), v = G(`wp.${ref}.appr`, ''); return v === APPROACH[1] && !r.relies ? note(L('المنهج يعتمد على الضوابط بينما خطر الرقابة مرتفع لكل التأكيدات.', 'The approach relies on controls, but control risk is high for every assertion.'), 'warn') : r.significant && v === APPROACH[0] ? note(L('يوجد خطر مهم: يلزم إجراء جوهري موجه له تحديدًا (ISA 330.21).', 'A significant risk exists: a substantive procedure specific to it is required (ISA 330.21).'), 'warn') : ''; })}
    ${field(`wp.${ref}.t.apprwhy`, { label: L('المبررات: طبيعة الاختبارات وتوقيتها ومداها', 'Rationale: nature, timing and extent'), t: 'area' })}
    <h2 style="margin-top:1.4em">${L('إجراءات المراجعة', 'Audit procedures')}</h2>${procList(pr)}
    <h3>${L('إجراءات إضافية للمجال', 'Additional procedures')}</h3>${grid(gridKey(ref, 'pxg'), { cols: [Tx('p', 'إجراء المراجعة الإضافي'), Tx('as', 'التأكيدات'), Tx('isa', 'المرجع'), Sel('st', 'الحالة', ['لم يبدأ', 'قيد التنفيذ', 'تم', 'استثناء']), REF], n: X.pr?.length || 2, pre: (X.pr || []).map(x => ({ p: x[0], as: x[1], isa: x[2] })) })}
    ${dis.length ? fold('ds:' + ref, L('الإفصاحات المطلوبة', 'Required disclosures'), () => checklist(dis, q => `wp.${ref}.dis.${fnv(q)}`, q => `wp.${ref}.disc.${fnv(q)}`), false, `${dis.filter(q => G(`wp.${ref}.dis.${fnv(q)}`, '')).length} / ${dis.length}`) : ''}`;
}
export function a101e(it, p, ref, form) {
  const est = extra(areaBy[it.area]).est || [];
  return `<p class="hint">${est.length ? L('التقديرات المعتادة لهذا المجال مكتوبة مسبقًا؛ عدّلها لتطابق العميل.', 'Typical estimates for this area are pre-filled; edit them to fit the client.') : L('إن لم توجد تقديرات مهمة فاكتب ذلك في الاستنتاج.', 'If there are no significant estimates, state so in the conclusion.')}</p>${grid(gridKey(ref, 'est'), { cols: [Tx('e', 'التقدير المحاسبي'), Tx('m', 'طريقة الإدارة'), Tx('a', 'الافتراضات والبيانات الجوهرية'), Sel('u', 'عدم التأكد / التعقيد', LVA), Sel('x', 'خبير؟', ['لا', 'إدارة', 'مراجع']), Tx('r', 'استجابة المراجع (ISA 540.18)'), REF], n: Math.max(2, est.length), pre: est.map(x => ({ e: x[0], m: x[1], a: x[2] })) })}${form(ref, 'est_generic')}${field(`wp.${ref}.t.bias`, { label: L('مؤشرات تحيز الإدارة', 'Indicators of management bias'), t: 'area' })}`;
}

/* ---------- الإجراءات التحليلية ---------- */
export function a120(it, p, ref) {
  const a = areaBy[it.area], k = `wp.${ref}.an.`;
  const body = () => {
    if (!tbReady()) return needTb();
    const d = data(a), sg = areaSign(a), m = mat(), basis = G(k + 'basis', 'py'), gr = num(G(k + 'gr', 0)), own = G(k + 'thr', ''), thr = own !== '' ? num(own) : m.pm;
    const rows = d.rows.map(x => { const s = x.related ? 1 : sg, e = basis === 'bud' ? x.bud : x.py == null ? null : x.py * (1 + gr / 100), diff = e == null ? null : x.cy - e; return { x, s, e, diff, hot: thr > 0 && diff != null && Math.abs(diff) > thr }; }).sort((q, r) => Math.abs(r.diff ?? r.x.cy) - Math.abs(q.diff ?? q.x.cy)), hot = rows.filter(r => r.hot), open = hot.filter(r => !G(k + 'x.' + codeKey(r.x.code), ''));
    if (!rows.length) return lead(a); if (!rows.some(r => r.e != null)) return note(L('لا توجد أرقام للمقارنة. ارفع ميزان السنة السابقة أو عمود الموازنة.', 'No comparison figures. Import a prior-year trial balance or a budget column.'), 'warn');
    const c = rows.filter(r => r.e != null).slice(0, 8);
    return `<p>${L('الفرق المقبول', 'Acceptable difference')}: <b>${fmt0(thr)}</b> · ${L('يتجاوزه', 'Exceeding')}: <b>${hot.length}</b>${hot.length ? ` · ${L('بلا تفسير', 'Unexplained')}: <b>${open.length}</b>` : ''}</p>${c.length > 1 ? columns(c.map(r => ({ label: nameL(r.x).slice(0, 14), a: r.x.cy * r.s, b: r.e * r.s })), { nameA: L('الفعلي', 'Actual'), nameB: L('المتوقع', 'Expected') }) : ''}
      <div class="tw"><table class="grid"><thead><tr><th>${L('الحساب', 'Account')}</th><th class="num">${L('الفعلي', 'Actual')}</th><th class="num">${L('المتوقع', 'Expected')}</th><th class="num">${L('الفرق', 'Difference')}</th><th class="txt">${L('التفسير والدليل المؤيد', 'Explanation and evidence')}</th></tr></thead><tbody>${rows.slice(0, 80).map(r => `<tr${r.hot ? ' class="b-warn"' : ''}><td style="padding:7px 9px"><span class="ref">${esc(r.x.code)}</span> ${esc(nameL(r.x))}</td><td class="num" style="padding:7px 9px">${nf(r.x.cy * r.s)}</td><td class="num" style="padding:7px 9px">${nf(r.e == null ? null : r.e * r.s)}</td><td class="num" style="padding:7px 9px">${nf(r.diff == null ? null : r.diff * r.s)}</td><td>${r.hot || G(k + 'x.' + codeKey(r.x.code), '') ? field(k + 'x.' + codeKey(r.x.code), { t: 'area', rows: 1, al: L('تفسير ', 'Explanation ') + r.x.code }) : `<span class="mut" style="padding:7px 9px;display:block">${L('ضمن الحد', 'Within threshold')}</span>`}</td></tr>`).join('')}</tbody></table></div>`;
  };
  const rt = tbReady() ? ratios(fs()).filter(r => r.areas.includes(a.id) && r.cy != null) : [];
  return `<p class="hint">${L('ضع توقعًا مستقلًا، ثم قارنه بالفعلي وفسّر ما يتجاوز الحد بدليل (ISA 520).', 'Set an independent expectation, compare it to actual, and explain what exceeds the threshold with evidence (ISA 520).')}</p><div class="fgrid">${select(k + 'basis', [['py', L('السنة السابقة مع نسبة نمو', 'Prior year plus growth')], ['bud', L('الموازنة', 'Budget')]], { label: L('أساس التوقع', 'Expectation basis'), dv: 'py', re: 1 })}${field(k + 'gr', { label: L('النمو المتوقع %', 'Expected growth %'), t: 'n', ph: '0' })}${field(k + 'thr', { label: L('الفرق المقبول', 'Acceptable difference'), t: 'n', ph: mat().pm ? fmt0(mat().pm) : '', hint: L('فارغ = أهمية الأداء', 'Blank = performance materiality') })}</div>${slot('an:' + ref, body)}
    ${rt.length ? `<h3>${L('نسب مرتبطة', 'Related ratios')}</h3><div class="stats">${rt.map(r => `<div><span>${esc(L(r.ar, r.en))}</span><b>${ratioText(r, r.cy)}</b><small>${r.py == null ? '' : L('السابق ', 'Prior ') + ratioText(r, r.py)}</small></div>`).join('')}</div>` : ''}${field(`wp.${ref}.t.anbasis`, { label: L('مصدر التوقع ودقته وموثوقية بياناته', 'Source, precision and reliability of the expectation'), t: 'area' })}`;
}
export const ratioText = (r, v) => v == null ? '—' : r.unit === '%' ? v.toFixed(1) + '%' : r.unit === 'd' ? Math.round(v) + ' ' + L('يوم', 'days') : v.toFixed(2) + '×';

/* ---------- العينات ---------- */
export function sampleVars(ref) {
  const it = items[ref], a = it.area && areaBy[it.area], k = `wp.${ref}.sm.`, rm = a ? riskOf(a.id).level : 'M', d = RMM_DEFAULTS[rm], m = mat(), auto = a && tbReady() ? Math.abs(data(a).cy) : 0, g = (f, v) => { const x = G(k + f, null); return x == null || x === '' ? v : x; }, conf0 = num(G('art.conf.' + rm, '')) / 100 || d.conf;
  return { method: g('method', a ? G('art.meth.' + a.id, 'mus') : 'attr'), pop: num(g('pop', auto)), tm: num(g('tm', areaTolerable(m, a) || 0)), emp: num(g('emp', 0)) / 100, conf: num(g('conf', conf0 * 100)) / 100, tdr: num(g('tdr', 5)) / 100, edr: num(g('edr', 0)) / 100, sd: num(g('sd', 0)), N: num(g('N', 0)), af: num(g('af', G('art.af.' + rm, '') || d.af)), minn: num(g('minn', 10)), rm, auto, pm: m.pm, om: m.om, d, conf0 };
}
const SERR = { pop: ['أدخل قيمة المجتمع.', 'Enter the population value.'], tm: ['أدخل التحريف المقبول.', 'Enter tolerable misstatement.'], em: ['التحريف المتوقع أكبر من أن تكفي معه عينة. قلل النسبة أو افحص الكل.', 'Expected misstatement is too high for sampling. Lower it or examine all items.'], tdr: ['معدل الانحراف المقبول يجب أن يزيد على المتوقع.', 'Tolerable deviation rate must exceed the expected rate.'], N: ['أدخل عدد بنود المجتمع.', 'Enter the number of items.'], sd: ['أدخل الانحراف المعياري.', 'Enter the standard deviation.'], conf: ['مستوى الثقة بين 1 و99.', 'Confidence must be between 1 and 99.'] };
export const methodName = m => { const x = METHODS.find(y => y[0] === m); return x ? L(x[1], x[2]) : m; };
export const sampleStale = ref => { const r = G(`wp.${ref}.sm.res`, null); if (!r) return ''; const v = sampleVars(ref); return r.pm !== v.pm ? L('تغيرت أهمية الأداء بعد اعتماد العينة.', 'Performance materiality changed after the sample was approved.') : r.rm !== v.rm ? L('تغير تقييم الخطر بعد اعتماد العينة.', 'The risk assessment changed after the sample was approved.') : ''; };
const popFile = ref => paperDir(app.eng, ref) + '/population.json', MAN = { cols: [Tx('id', 'رقم/مرجع البند'), Tx('d', 'البيان'), N('a', 'المبلغ الدفتري', 1), Sel('r', 'نتيجة الفحص', ['سليم', 'استثناء']), N('e', 'مبلغ الخطأ (+ تضخيم / − تخفيض)', 1), REF], n: 5 };

export function sampleEval(ref) {
  const k = `wp.${ref}.sm.`, sel = G(k + 'sel', null), v = sampleVars(ref); let list, errors, dev, done;
  if (sel?.items) { list = sel.items; errors = list.map((_, i) => num(G(`${k}t.${i}.e`, 0))); dev = list.map((_, i) => G(`${k}t.${i}.r`, '') === 'ex'); done = list.filter((_, i) => G(`${k}t.${i}.r`, '')).length; } else {
    const r = gridRows(G, gridKey(ref, 'smman'), MAN).filter(x => x.id || x.a || x.r); if (!r.length) return null; list = r.map(x => ({ id: x.id, amt: x.a })); errors = r.map(x => x.e); dev = r.map(x => x.r === 'استثناء'); done = r.filter(x => x.r).length;
  }
  const method = sel?.method || v.method, res = evaluateSample({ method, interval: sel?.interval || G(k + 'res', null)?.interval || 0, conf: sel?.conf || v.conf, tm: v.tm, tdr: v.tdr, N: v.N || G(k + 'popsum', null)?.count, items: list, errors, deviated: dev });
  return { ...res, method, done, total: list.length, v };
}
function evalHtml(ref) {
  const e = sampleEval(ref); if (!e || !e.done) return ''; const p = x => (x * 100).toFixed(1) + '%';
  const s = e.method === 'attr' ? [[L('الانحرافات', 'Deviations'), e.count], [L('معدل العينة', 'Sample rate'), p(e.rate)], [L('الحد الأعلى للمعدل', 'Upper deviation rate'), p(e.upper)], [L('المقبول', 'Tolerable'), p(e.v.tdr)]] : [[L('استثناءات', 'Exceptions'), e.count], [L('التحريف المُسقَط', 'Projected misstatement'), fmt0(e.projected)], [L('الحد الأعلى', 'Upper limit'), fmt0(e.upper)], [L('المقبول', 'Tolerable'), fmt0(e.v.tm)]];
  return `<h3>${L('النتيجة', 'Result')}</h3><div class="stats">${s.map(x => `<div><span>${x[0]}</span><b>${x[1]}</b></div>`).join('')}</div>${e.done < e.total ? note(L(`فُحص ${e.done} من ${e.total}؛ النتيجة مبدئية.`, `${e.done} of ${e.total} tested; the result is provisional.`), 'warn') : note(e.ok ? L('النتيجة ضمن الحد المقبول: المجتمع يمكن قبوله على أساس هذه العينة.', 'The result is within the tolerable limit: the population can be accepted on this sample.') : L('الحد الأعلى يتجاوز المقبول: وسّع الاختبار أو اطلب من الإدارة فحص المجتمع وتصحيحه.', 'The upper limit exceeds the tolerable amount: extend testing or ask management to investigate and correct.'), e.ok ? 'ok' : 'bad')}${!readOnly() && e.method !== 'attr' && Math.abs(e.projected) > 0.5 ? btn(L('تسجيل التحريف كتسوية مقترحة', 'Record as proposed adjustment'), 'a.new', { ic: 'edit', data: { ref, type: 'Projected' }, sm: 1 }) : ''}`;
}
export function sampler(ref) {
  const k = `wp.${ref}.sm.`, v = sampleVars(ref), m = v.method, it = items[ref], sel = G(k + 'sel', null), ps = G(k + 'popsum', null), has = (...x) => x.includes(m);
  const f = (id, l, ph, hint) => field(k + id, { label: l, t: 'n', ph: String(ph ?? ''), hint });
  const size = () => { const r = sampleSize(sampleVars(ref)), saved = G(k + 'res', null), st = sampleStale(ref); return (r.error ? note(L(...SERR[r.error]), 'warn') : `<div class="stats"><div><span>${L('حجم العينة', 'Sample size')}</span><b>${r.n}</b></div>${r.interval ? `<div><span>${L('فترة الاختيار', 'Sampling interval')}</span><b>${fmt0(r.interval)}</b></div>` : ''}${m === 'attr' ? `<div><span>${L('انحرافات مسموحة', 'Allowed deviations')}</span><b>${r.k}</b></div>` : ''}<div><span>${L('الخطر', 'Risk')}</span>${level(v.rm)}</div></div>`) + (st ? note(st + ' ' + L('أعد الاحتساب واعتمده.', 'Recalculate and approve again.'), 'bad') : '') + (r.error || readOnly() ? '' : `<div class="row">${btn(L('اعتماد الحجم', 'Approve size'), 'sm.save', { ic: 'check', data: { ref }, sm: 1 })}${saved ? `<small>${L('معتمد', 'Approved')}: ${saved.n} · ${fmtDT(saved.t)}</small>` : ''}</div>`); };

  return `<div class="fgrid">${select(k + 'method', METHODS.map(x => [x[0], L(x[1], x[2])]), { label: L('الطريقة', 'Method'), dv: m, re: 1 })}${has('attr') ? f('tdr', L('الانحراف المقبول %', 'Tolerable deviation %'), 5) + f('edr', L('الانحراف المتوقع %', 'Expected deviation %'), 0) : has('full') ? '' : f('pop', L('قيمة المجتمع', 'Population value'), v.auto ? fmt0(v.auto) : '', v.auto ? L('فارغ = رصيد المجال', 'Blank = area balance') : '') + f('tm', L('التحريف المقبول', 'Tolerable misstatement'), v.tm ? fmt0(v.tm) : '', L('فارغ = أهمية الأداء', 'Blank = performance materiality')) + (has('judg') ? '' : f('emp', L('التحريف المتوقع % من المقبول', 'Expected % of tolerable'), 0))}${has('full', 'judg') ? '' : f('conf', L('مستوى الثقة %', 'Confidence %'), Math.round(v.conf0 * 100), L('حسب مستوى الخطر', 'From the risk level'))}${has('attr', 'classic', 'full') ? f('N', L('عدد بنود المجتمع', 'Items in population'), '') : ''}${has('classic') ? f('sd', L('الانحراف المعياري', 'Standard deviation'), '') : ''}${has('judg') ? f('af', L('عامل الاطمئنان', 'Assurance factor'), v.d.af) + f('minn', L('حد أدنى للبنود', 'Minimum items'), 10) : ''}</div>${slot('sz:' + ref, size)}
    <h3>${L('المجتمع واختيار البنود', 'Population and selection')}</h3><div class="row">${readOnly() ? '' : btn(ps ? L('استبدال ملف المجتمع', 'Replace population file') : L('رفع ملف المجتمع (Excel أو CSV)', 'Upload population (Excel or CSV)'), 'sm.pop', { ic: 'up', data: { ref } })}${ps ? `<label class="row"><span class="mut">${L('البذرة', 'Seed')}</span><span style="width:130px">${field(k + 'seed', { al: L('البذرة', 'Seed'), ph: L('تلقائية', 'Automatic') })}</span></label>${readOnly() ? '' : btn(sel ? L('إعادة الاختيار', 'Select again') : L('اختيار العينة', 'Select sample'), 'sm.pick', { kind: sel ? '' : 'pri', data: { ref } })}` : ''}</div>
    ${ps ? note(`${esc(ps.file)} — ${ps.count.toLocaleString('en-US')} ${L('بند، الإجمالي', 'items, total')} ${fmt0(ps.sum)}${it.area && v.auto ? ` · ${L('الفرق عن الميزان', 'Difference to trial balance')} ${fmt0(Math.abs(ps.sum) - v.auto)}` : ''}`, it.area && v.auto && Math.abs(Math.abs(ps.sum) - v.auto) > Math.max(1, v.pm || 0) ? 'warn' : 'ok') : `<p class="hint">${L('أو أدخل البنود المفحوصة يدويًا في الجدول التالي.', 'Or enter tested items by hand below.')}</p>`}
    ${sel?.items ? `<h3>${L('البنود المختارة', 'Selected items')} ${badge(sel.items.length)}</h3><p class="hint">${methodName(sel.method)} · ${L('البذرة', 'Seed')} <bdi>${esc(sel.seed)}</bdi> · ${fmtDT(sel.t)}</p><div class="tw"><table class="grid"><thead><tr><th>#</th><th>${L('البند', 'Item')}</th><th class="txt">${L('البيان', 'Description')}</th><th class="num">${L('المبلغ', 'Amount')}</th><th>${L('النتيجة', 'Result')}</th><th class="num">${L('مبلغ الخطأ', 'Error amount')}</th><th class="txt">${L('الدليل', 'Evidence')}</th></tr></thead><tbody>${sel.items.map((x, i) => `<tr><td style="padding:7px 9px">${i + 1}</td><td style="padding:7px 9px"><bdi>${esc(x.id)}</bdi>${x.key ? ' ' + badge(L('رئيسي', 'Key'), 'info') : ''}</td><td style="padding:7px 9px">${esc(x.desc || '')}</td><td class="num" style="padding:7px 9px">${fmt2(x.amt)}</td><td>${select(`${k}t.${i}.r`, [['', ''], ['ok', L('سليم', 'OK')], ['ex', L('استثناء', 'Exception')]], { al: L('النتيجة', 'Result') + ' ' + (i + 1) })}</td><td class="num">${field(`${k}t.${i}.e`, { t: 'n', al: L('الخطأ', 'Error') + ' ' + (i + 1) })}</td><td>${field(`${k}t.${i}.n`, { al: L('الدليل', 'Evidence') + ' ' + (i + 1) })}</td></tr>`).join('')}</tbody></table></div>` : grid(gridKey(ref, 'smman'), MAN)}
    ${slot('ev:' + ref, () => evalHtml(ref))}`;
}
const guess = (h, res) => h.findIndex(x => res.test(String(x || '').toLowerCase()));
act({
  'sm.save': el => { const ref = el.dataset.ref, v = sampleVars(ref), r = sampleSize(v); if (r.error) throw new Error(L(...SERR[r.error])); S(`wp.${ref}.sm.res`, { n: r.n, interval: r.interval || 0, method: v.method, conf: v.conf, tm: v.tm, pm: v.pm, om: v.om, rm: v.rm, pop: v.pop, by: app.session.id, t: Date.now() }); toast(L('اعتُمد حجم العينة.', 'Sample size approved.'), 'ok'); app.redraw(); },
  'sm.pop': async el => {
    const ref = el.dataset.ref, f = await pickFile('.xlsx,.xlsm,.csv,.tsv,.txt'); if (!f) return;
    const t = await readFile(f); let hr = t.rows.findIndex(r => r.filter(c => typeof c === 'string' && c.trim()).length >= 2); if (hr < 0) hr = 0; const h = (t.rows[hr] || []).map((x, i) => String(x ?? '') || L('عمود ', 'Column ') + (i + 1)), o = [['', '—'], ...h.map((x, i) => [i, x])];
    const d = await ask(L('أعمدة ملف المجتمع', 'Population columns'), [{ n: 'id', l: L('رقم البند', 'Item reference'), t: 'select', o, v: Math.max(0, guess(h, /رقم|كود|no|ref|code|id|فاتور/)) }, { n: 'amt', l: L('المبلغ', 'Amount'), t: 'select', o, v: guess(h, /مبلغ|قيمه|قيمة|رصيد|amount|value|balance|total/) }, { n: 'desc', l: L('البيان', 'Description'), t: 'select', o, v: guess(h, /بيان|وصف|اسم|desc|name/) }], { ok: L('قراءة', 'Read'), intro: f.name }); if (!d) return;
    if (d.amt === '') throw new Error(L('حدد عمود المبلغ.', 'Choose the amount column.')); let bad = 0; const list = [];
    t.rows.slice(hr + 1).forEach((r, i) => { const v = parseNum(r?.[d.amt]); if (v == null || (/^(ال)?(اجمالي|إجمالي|مجموع)|^total/i.test(String(r[d.id] ?? r[d.desc] ?? '').trim()))) return; if (Number.isNaN(v)) { bad++; return; } list.push({ id: String((d.id === '' ? '' : r[d.id]) || i + 1), amt: v, desc: d.desc === '' ? '' : String(r[d.desc] ?? '') }); });
    if (!list.length) throw new Error(L('لم تُقرأ أي بنود.', 'No items were read.')); await writeJSON(popFile(ref), { file: f.name, items: list.map(x => [x.id, x.amt, x.desc]) });
    app.eng.setMany({ [`wp.${ref}.sm.popsum`]: { file: f.name, count: list.length, sum: list.reduce((s, x) => s + x.amt, 0), abs: list.reduce((s, x) => s + Math.abs(x.amt), 0), t: Date.now() }, ...(G(`wp.${ref}.sm.N`, '') === '' ? { [`wp.${ref}.sm.N`]: String(list.length) } : {}) }); if (bad) toast(L(`تُجوهل ${bad} صف بمبلغ غير رقمي.`, `${bad} rows with a non-numeric amount were skipped.`), 'warn'); app.redraw();
  },
  'sm.pick': async el => {
    const ref = el.dataset.ref, k = `wp.${ref}.sm.`, v = sampleVars(ref), pop = await readJSON(popFile(ref)); if (!pop) throw new Error(L('ملف المجتمع غير محفوظ في هذا الارتباط. ارفعه مرة أخرى.', 'The population is not stored in this engagement. Upload it again.'));
    if (G(k + 'sel', null) && !await confirm(L('إعادة اختيار العينة', 'Select the sample again'), L('ستُمسح نتائج الفحص المسجلة للعينة الحالية.', 'Recorded test results for the current sample will be cleared.'), { danger: true, ok: L('إعادة الاختيار', 'Select again') })) return;
    const r = sampleSize(v); if (r.error) throw new Error(L(...SERR[r.error])); const seed = G(k + 'seed', '') || uid('').slice(-8), s = selectSample(pop.items.map(x => ({ id: x[0], amt: x[1], desc: x[2] })), v.method, v.method === 'full' ? pop.items.length : r.n, seed), o = {};
    if (s.items.length > 2000) throw new Error(L('العينة أكبر من 2000 بند؛ ضيّق المجتمع أو غيّر الطريقة.', 'The sample exceeds 2,000 items; narrow the population or change the method.'));
    for (const [q] of app.eng.entries(k + 't.')) o[q] = null; o[k + 'sel'] = { seed, method: v.method, n: r.n, interval: s.interval, conf: v.conf, items: s.items, t: Date.now(), by: app.session.id }; o[k + 'res'] = { n: r.n, interval: s.interval || r.interval || 0, method: v.method, conf: v.conf, tm: v.tm, pm: v.pm, om: v.om, rm: v.rm, pop: v.pop, by: app.session.id, t: Date.now() }; app.eng.setMany(o); app.redraw();
  },
});
export function a125(it, p, ref) {
  const X = extra(areaBy[it.area]).pr || [];
  return `<h2>${L('العينة', 'Sample')}</h2>${sampler(ref)}<h2 style="margin-top:1.4em">${L('الإجراءات المنفذة ونتائجها', 'Procedures performed and results')}</h2>${grid(gridKey(ref, 'tod'), { cols: [Tx('p', 'الإجراء'), Tx('as', 'التأكيدات'), Tx('n', 'حجم العينة / النطاق'), Sel('r', 'النتيجة', ['بدون استثناءات', 'استثناءات (انظر الأسفل)', 'لم يُنفذ']), N('e', 'مبلغ الاستثناء', 1), REF], n: X.length || 3, pre: X.map(x => ({ p: x[0], as: x[1] })) })}${fold('la:' + ref, L('تحريفات مكتشفة (جدول)', 'Misstatements found (table)'), () => legacyGrid(ref, 'a', papersData.adjustmentCols, []))}`;
}
