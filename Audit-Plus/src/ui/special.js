/** النماذج الخاصة داخل أوراق العمل: كل اسم في الدليل (X:name) ← دالة عرض. */
import { G } from '../core/app.js';
import { L, T } from '../core/i18n.js';
import { fmt0, fnv } from '../core/util.js';
import { extras, formsData } from '../content/index.js';
import { gridKey, F, N, R, T as Tx } from '../engine/grid.js';
import { cashFlow } from '../engine/statements.js';
import { computeTax, TAX_GRIDS, taxSpec } from '../engine/tax.js';
import { esc, fold, note, slot } from './dom.js';
import { check, checklist, field, grid } from './fields.js';
import { a101, a101e, a120, a125, needTb } from './area.js';
import { artSettings, areasTable, biasGrid, engRisk, entityGrid, estOutcome, inherentTable, matHtml, pmSettings, registerHtml, responseTable, timeBudget, todSettings, visibility } from './risk.js';
import { controlReport, cosoHtml, toc } from './controls.js';
import { analyticsHtml, checksHtml, statement } from './fsview.js';
import { misSummary } from './records.js';
import { requestsHtml } from './client.js';
import { completionBody } from './completion.js';
import { fs, href, tbReady, mat, ledger } from './model.js';

const REF = R('w', 'المرجع / التعليق'), FORMS = formsData.forms;
const st = (...ids) => () => ids.map(statement).join('');
const text = (ref, k, ar, en) => field(`wp.${ref}.${k}`, { label: L(ar, en), t: 'area' });
const link = (p, ar, en) => `<p><a class="btn" href="${href(p)}">${L(ar, en)}</a></p>`;
/** نموذج بسيط (قائمة أسئلة وجداول) يُستدعى من نماذج خاصة. */
const plainForm = (ref, key) => { const f = FORMS[key]; return f ? (f.blocks || [f]).map((b, i) => { const id = key.replace(/\W/g, '') + i, kp = `wp.${ref}.${id}`; return (b.h ? `<h3>${esc(T(b.h))}</h3>` : '') + (b.chk ? checklist(b.chk, q => `${kp}.ck.${fnv(q)}`, q => `${kp}.ckc.${fnv(q)}`) : '') + (b.memo ? b.memo.map(q => field(`${kp}.memo.${fnv(q)}`, { label: T(q), t: 'area' })).join('') : '') + (b.grid ? grid(gridKey(ref, id), { n: 3, ...b.grid }) : ''); }).join('') : ''; };

const CF = [['مطابقة نقدية آخر العام مع الميزان وكشوف البنوك ومصادقاتها.', 'Agree closing cash to the trial balance, bank statements and confirmations.'], ['مطابقة نقدية أول العام مع قوائم السنة السابقة.', 'Agree opening cash to prior-year statements.'], ['فحص تصنيف التدفقات بين التشغيل والاستثمار والتمويل (IAS 7).', 'Test classification between operating, investing and financing (IAS 7).'], ['إعادة احتساب القائمة والتحقق من التسويات غير النقدية.', 'Recompute the statement and verify non-cash adjustments.'], ['مطابقة البنود مع حركة الحسابات وأوراق المجالات.', 'Agree lines to account movements and area papers.'], ['فحص المعاملات غير النقدية الكبيرة والإفصاح عنها.', 'Review significant non-cash transactions and disclosure.'], ['بحث الفروق غير المفسرة وأثر العملات.', 'Investigate unexplained differences and FX effects.'], ['مراجعة الإفصاحات: النقدية المقيدة والتسهيلات غير المسحوبة.', 'Review disclosures: restricted cash and undrawn facilities.'], ['مراجعة الأحداث اللاحقة المؤثرة على التدفقات والاستمرارية.', 'Review subsequent events affecting cash flows and going concern.']];
const cfproc = (it, p, ref) => `<div class="tw"><table class="grid"><thead><tr><th>#</th><th class="txt">${L('الإجراء', 'Procedure')}</th><th class="txt">${L('العمل المنفذ والنتيجة', 'Work done and result')}</th><th>${L('المرجع', 'Reference')}</th><th>${L('المنفذ', 'By')}</th></tr></thead><tbody>${CF.map((x, i) => `<tr><td style="padding:7px 9px">${i + 1}</td><td style="padding:7px 9px">${L(x[0], x[1])}</td><td>${field(`wp.${ref}.res.${i}`, { t: 'area', rows: 1, al: L('النتيجة', 'Result') })}</td><td>${field(`wp.${ref}.wp.${i}`, { al: L('المرجع', 'Reference') })}</td><td>${field(`wp.${ref}.by.${i}`, { al: L('المنفذ', 'By') })}</td></tr>`).join('')}</tbody></table></div>${text(ref, 'concl', 'الاستنتاج حول قائمة التدفقات', 'Conclusion on the cash flow statement')}`;
function cfsupport(it, p, ref) {
  if (!tbReady()) return needTb(); const c = cashFlow(fs(), G); if (!c) return statement('cf');
  const rows = [[L('ربح التشغيل', 'Operating profit'), c.start], ...[...c.adj, ...c.wc].map(x => [L(x[0], x[1]), x[2]]), [L('ضرائب مدفوعة', 'Taxes paid'), c.taxPaid], ...[...c.investing, ...c.financing].map(x => [L(x[0], x[1]), x[2]])];
  return `<div class="tw"><table class="grid"><thead><tr><th class="txt">${L('البند', 'Line')}</th><th class="num">${L('المبلغ', 'Amount')}</th><th>${L('ورقة العمل', 'Paper')}</th><th class="txt">${L('الدليل', 'Evidence')}</th></tr></thead><tbody>${rows.map((r, i) => `<tr><td style="padding:7px 9px">${esc(r[0])}</td><td class="num" style="padding:7px 9px">${fmt0(r[1])}</td><td>${field(`wp.${ref}.ref.${i}`, { al: L('المرجع', 'Reference'), list: 'dl-papers' })}</td><td>${field(`wp.${ref}.note.${i}`, { al: L('الدليل', 'Evidence') })}</td></tr>`).join('')}</tbody></table></div><p>${L('صافي التغير المحتسب', 'Computed net change')} <b>${fmt0(c.net)}</b> · ${L('الفعلي', 'Actual')} <b>${fmt0(c.actual)}</b> · ${L('الفرق', 'Difference')} <b>${fmt0(c.unexplained)}</b></p>${text(ref, 'diffx', 'تفسير الفرق', 'Explanation of difference')}`;
}
function groupings() {
  if (!tbReady()) return needTb(); const F1 = fs(), out = [];
  for (const s of ['SFP', 'PL', 'OCI', 'EQ']) for (const g of F1.groups(s)) { out.push(`<tr class="grp"><td colspan="3">${esc(T(g))}</td></tr>`); for (const n of F1.items(s, g)) out.push(`<tr class="sub1"><td>${esc(T(n.u))} <small>${n.rows.length}</small></td><td class="num">${fmt0(n.cy)}</td><td class="num">${n.py == null ? '—' : fmt0(n.py)}</td></tr>`); const t = F1.group(s, g); out.push(`<tr class="tot"><td>${L('الإجمالي', 'Total')}</td><td class="num">${fmt0(t.cy)}</td><td class="num">${t.py == null ? '—' : fmt0(t.py)}</td></tr>`); }
  return `<div class="tw"><table><thead><tr><th>${L('المجموعة والبند', 'Group and item')}</th><th class="num">${L('الحالي', 'Current')}</th><th class="num">${L('السابق', 'Prior')}</th></tr></thead><tbody>${out.join('')}</tbody></table></div><p><a href="${href('tb', 'classify')}">${L('تعديل التبويب', 'Edit mapping')}</a> · ${L('غير مبوب', 'Unmapped')}: ${ledger().unclassified.length}</p>`;
}
function taxzk(it, p, ref) {
  const f = (k, ar, en, d) => field('tzk.' + k, { label: L(ar, en), t: 'n', ph: d == null ? '' : fmt0(d), hint: d == null ? '' : L('فارغ = من الميزان', 'Blank = from the trial balance') }), dv = (k, ar, en, v) => field('tzk.' + k, { label: L(ar, en), t: 'n', dv: v }), c0 = computeTax(G, ref, fs());
  const row = (n, v, b) => `<tr${b ? ' class="tot"' : ''}><td>${n}</td><td class="num">${fmt0(v)}</td></tr>`;
  return `<div class="fgrid">${f('pbt', 'الربح قبل الضريبة والزكاة', 'Profit before tax and zakat', c0.auto)}${dv('rate', 'سعر ضريبة الدخل %', 'Income tax rate %', 22.5)}${dv('shT', 'حصة خاضعة للضريبة %', 'Share subject to tax %', 100)}${dv('zr', 'نسبة الزكاة %', 'Zakat rate %', 2.5)}${dv('shZ', 'حصة خاضعة للزكاة %', 'Share subject to zakat %', 0)}${f('loss', 'خسائر مرحلة مستخدمة', 'Losses brought forward used')}${f('dto', 'ضريبة مؤجلة أول المدة', 'Opening deferred tax')}${f('dtc', 'ضريبة مؤجلة آخر المدة', 'Closing deferred tax')}${f('dtoci', 'مؤجلة ضمن الدخل الشامل', 'Deferred tax in OCI')}</div>
    ${TAX_GRIDS.map(g => grid(gridKey(ref, g[0]), taxSpec(g), { title: L(g[1], g[2]) })).join('')}
    ${slot('tax', () => { const c = computeTax(G, ref, fs()), pm = mat().pm; return `<div class="tw"><table><tbody>${row(L('الربح قبل الضريبة', 'Profit before tax'), c.pbt)}${row(L('الإضافات', 'Add-backs'), c.tadd)}${row(L('الخصومات', 'Deductions'), -c.tded)}${row(L('خسائر مستخدمة', 'Losses used'), -c.loss)}${row(L('الوعاء الضريبي', 'Taxable profit'), c.taxable, 1)}${row(L('الضريبة الجارية', 'Current tax'), c.current)}${row(L('الوعاء الزكوي', 'Zakat base'), c.base)}${row(L('الزكاة', 'Zakat'), c.zakat)}${row(L('الضريبة المؤجلة', 'Deferred tax'), c.deferred)}${row(L('إجمالي المصروف المحتسب', 'Total computed charge'), c.total, 1)}${row(L('المسجل في الميزان', 'Booked'), c.booked)}${row(L('الفرق', 'Difference'), c.diff, 1)}</tbody></table></div><p class="hint">${L('السعر الفعلي', 'Effective rate')}: ${c.etr == null ? '—' : c.etr.toFixed(1) + '%'}</p>${tbReady() ? note(Math.abs(c.diff) <= Math.max(1, mat().ct) ? L('المحتسب مطابق للمسجل.', 'Computed agrees to booked.') : L('المحتسب يختلف عن المسجل. فسّر الفرق أو سجّل تسوية.', 'Computed differs from booked. Explain or record an adjustment.'), Math.abs(c.diff) <= Math.max(1, mat().ct) ? 'ok' : pm && Math.abs(c.diff) > pm ? 'bad' : 'warn') : ''}`; })}
    <h3>${L('قائمة الفحص', 'Checklist')}</h3>${extras.taxChecks.map((t, i) => check('tzk.chk.' + i, T(t))).join('')}`;
}
const DC = ['إجمالي المدين = إجمالي الدائن لكل القيود المستوردة', 'تسلسل أرقام القيود لا ينقطع أو فُسِّرت الفجوات', 'نطاق التواريخ يغطي الفترة كاملة (من أول يوم إلى آخر يوم)', 'مطابقة مجاميع حركة الحسابات من القيود مع حركة الميزان', 'عدم وجود قيود مكررة أو مرفوضة', 'الاستيراد من النظام المصدر مباشرة دون تعديل وسلامة سلسلة الحيازة'];
const completeness = (it, p, ref) => checklist(DC, q => `wp.${ref}.dc.${fnv(q)}`, q => `wp.${ref}.dcc.${fnv(q)}`) + grid(gridKey(ref, 'rec'), { cols: [Tx('a', 'البند'), N('j', 'حسب القيود', 1), N('t', 'حسب الميزان', 1), F('d', 'الفرق', 'j-t', 1), Tx('x', 'التفسير')], n: 4, pre: [{ a: 'إجمالي حركة المدين' }, { a: 'إجمالي حركة الدائن' }] }, { title: 'مطابقة مع الميزان' }) + link('jet', 'اختبار القيود يطابق الحركة آليًا', 'Journal testing reconciles movements automatically');
const CONF = ['أرصدة العملاء', 'أرصدة الموردين', 'البنوك والتسهيلات', 'المستشار القانوني', 'القروض طويلة الأجل', 'المخزون لدى الغير', 'الاستثمارات والأوراق المالية', 'الأطراف ذات العلاقة'];
const PS = [['الأمور الجوهرية التي تمت معالجتها', 'Key matters addressed'], ['القرارات المهنية الصعبة والاستشارات', 'Difficult judgements and consultations'], ['الاستمرارية والأحداث اللاحقة', 'Going concern and subsequent events'], ['التحريفات غير المسواة وأثرها', 'Uncorrected misstatements and effect'], ['الرأي المقترح وأمور تتطلب انتباه الشريك', 'Proposed opinion and matters for the partner']];
const all = (it, p, ref) => ['sfp', 'pl', 'oci', 'soce', 'cf'].map(x => statement(x)).join('') + (ref === 'D400' ? '' : fold('nts:' + ref, L('الإيضاحات', 'Notes'), () => tbReady() ? statement('notes') : ''));

export const special = {
  a101, a120, a125, a101e: (it, p, ref) => a101e(it, p, ref, plainForm), a101q: () => `<p class="hint">${L('استفسارات المجال في قسم «الاستفسارات» أدناه.', 'Area inquiries are in the Inquiries section below.')}</p>`,
  cfsupport, cfproc, groupings, taxzk, completeness, eng_risk: (i, p, r) => engRisk(r), bias: (i, p, r) => biasGrid(r), timebudget: (i, p, r) => timeBudget(r), pbc: () => requestsHtml(), inherent: () => inherentTable(), mat: () => matHtml(),
  csvimport: () => link('jet', 'استيراد القيود واختبارها', 'Import and test journals'), jetlink: () => link('jet', 'فتح اختبار القيود', 'Open journal testing'), completeness_res: (i, p, r) => text(r, 't.res', 'نتائج فحص الاكتمال ومدى الاعتماد على البيانات', 'Completeness results and reliance on the data'),
  analytics_prelim: () => analyticsHtml(), est_outcome: (i, p, r) => estOutcome(r), est_outcome2: (i, p, r) => estOutcome(r), coso: () => cosoHtml(), control_report: (i, p, r) => controlReport(r),
  rmm: (i, p, r) => areasTable() + entityGrid(r) + text(r, 't.other', 'ملاحظات أخرى', 'Other notes'), risk_report: () => registerHtml(), risk_summary: (i, p, r) => areasTable() + text(r, 't.rsum', 'ملخص المخاطر والاستجابة العامة', 'Summary of risks and overall response'), toc,
  response: () => responseTable(), art_dynamic: () => responseTable(), art_settings: () => artSettings(), visibility: () => visibility(), pmsd: () => pmSettings(), tod_settings: () => todSettings(),
  confirmations: (i, p, r) => grid(gridKey(r, 'cf'), { cols: [Tx('t', 'نوع المصادقة'), Tx('p', 'المجتمع (عدد / مبلغ)'), N('s', 'أُرسلت', 1), N('r', 'وردت', 1), N('x', 'استثناءات', 1), Tx('a', 'إجراءات بديلة'), REF], n: 8, pre: CONF.map(t => ({ t })) }),
  mis_summary: (i, p, r) => misSummary() + text(r, 't.miscc', 'الاستنتاج حول التحريفات (ISA 450)', 'Conclusion on misstatements (ISA 450)'), partner_summary: (i, p, r) => completionBody() + PS.map((x, n) => text(r, 't.ps' + n, x[0], x[1])).join(''),
  fs_simple: all, fs_draft: (i, p, r) => all(i, p, r) + text(r, 'draftnote', 'ملاحظات على المسودة', 'Notes on the draft'), fs_final: (i, p, r) => `<h3>${L('فحوص قبل الإصدار', 'Checks before issue')}</h3>${checksHtml()}${all(i, p, r)}`, fs_sfp: st('sfp'), fs_pl: st('pl'), fs_oci: st('oci'), fs_soce: st('soce'), fs_cf: st('cf'), fs_notes: st('notes'),
};
