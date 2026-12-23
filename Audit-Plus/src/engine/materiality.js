import { num } from '../core/util.js';

/** المؤشرات: [المفتاح، عربي، إنجليزي، حد أدنى %، حد أقصى %، الشائع %] */
export const BASES = [
  ['PBT', 'الربح قبل الضريبة من العمليات المستمرة', 'Profit before tax (continuing)', 3, 7, 5],
  ['REV', 'إجمالي الإيرادات', 'Total revenue', 0.5, 1, 0.75],
  ['GP', 'مجمل الربح', 'Gross profit', 1, 2, 1.5],
  ['EXP', 'إجمالي المصروفات (جهات غير هادفة للربح)', 'Total expenses (NPO)', 0.5, 2, 1],
  ['TA', 'إجمالي الأصول', 'Total assets', 0.5, 1, 0.75],
  ['EQ', 'حقوق الملكية / صافي الأصول', 'Equity / net assets', 1, 2, 1.5],
  ['AVG', 'متوسط ربح ثلاث سنوات', 'Three-year average profit', 3, 7, 5],
];
export const PM_FACTORS = [
  ['first', 'ارتباط لأول مرة / أرصدة افتتاحية غير مراجعة', 'Initial engagement / unaudited opening balances', 10],
  ['pmis', 'تحريفات أو أوجه قصور جوهرية في سنوات سابقة', 'Prior-year misstatements or significant deficiencies', 10],
  ['fraud', 'مخاطر احتيال مرتفعة أو تجاوز إدارة ملحوظ', 'High fraud risk or management override', 10],
  ['env', 'بيئة رقابة ضعيفة أو أنظمة غير موثوقة', 'Weak control environment or unreliable systems', 10],
  ['pie', 'منشأة ذات مصلحة عامة أو مدرجة', 'Public interest or listed entity', 5],
  ['gc', 'شك في الاستمرارية أو ضائقة مالية', 'Going-concern doubt or financial distress', 10],
  ['est', 'تقديرات محاسبية معقدة', 'Complex accounting estimates', 5],
  ['rp', 'معاملات أطراف ذات علاقة جوهرية', 'Significant related-party transactions', 5],
];
export const baseOf = id => BASES.find(b => b[0] === id) || BASES[0];

/** الأرقام الأساسية من القوائم: مبالغ بإشارة العرض. */
export function benchmarks(fs, year = 'cy') {
  const v = (st, g) => fs.group(st, g)?.[year] || 0;
  const rev = v('PL', 'الإيرادات'), cos = v('PL', 'تكلفة المبيعات'), tax = v('PL', 'ضريبة الدخل'), net = fs.total('PL')[year] || 0;
  return { REV: rev, GP: rev + cos, PBT: net - tax, EXP: Math.abs(net - tax - rev), TA: fs.assets()[year] || 0, EQ: fs.equity()[year] || 0 };
}

export const suggestedPm = flags => Math.max(50, 75 - PM_FACTORS.reduce((s, f) => s + (flags?.[f[0]] ? f[3] : 0), 0));

/**
 * القيم المعتمدة للأهمية. om/pm/ct المحفوظة هي المعتمدة؛ وما لم تُعتمد قيمة تُعرض المحسوبة فقط في الورقة.
 */
export function materiality(get) {
  const om = num(get('eng.mat', 0)), pm = num(get('eng.pm', 0)), ct = num(get('eng.ct', 0));
  return { om, pm, ct, specific: (get('eng.sm', []) || []).filter(x => x && num(x.amt) > 0).map(x => ({ ...x, amt: num(x.amt) })) };
}
export function computeMateriality({ base, value, mp, pmp, ctp }) {
  const om = Math.abs(num(value)) * num(mp) / 100;
  return { base, om, pm: om * num(pmp) / 100, ct: om * num(ctp) / 100 };
}
/** حد التحريف المقبول لمجال: أهمية الأداء، أو الأهمية الخاصة إن كانت أدنى (ISA 320.10). */
export function areaTolerable(m, area) {
  const s = m.specific.filter(x => area?.lines.includes(x.line) || x.line === area?.id).map(x => x.amt);
  return s.length ? Math.min(m.pm || Infinity, ...s) : m.pm;
}
