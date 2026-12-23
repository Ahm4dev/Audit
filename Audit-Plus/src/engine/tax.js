/** الزكاة وضريبة الدخل: تسوية الربح المحاسبي بالوعاء، والضريبة المؤجلة (IAS 12)، ومقارنة بالمسجل. */
import { gridRows, gridSum, N, R, T, gridKey } from './grid.js';
import { num } from '../core/util.js';

export const TAX_GRIDS = [
  ['tadd', 'إضافات إلى الربح المحاسبي (مصروفات غير قابلة للخصم)', 'Add-backs (non-deductible)', ['الإهلاك المحاسبي', 'مخصصات غير مقبولة ضريبيًا', 'غرامات وجزاءات', 'تبرعات تتجاوز الحد', 'فوائد تتجاوز الحد']],
  ['tded', 'خصومات من الربح المحاسبي', 'Deductions', ['الإهلاك الضريبي', 'المستخدم من المخصصات', 'إيرادات معفاة', 'توزيعات خاضعة لضريبة قطعية']],
  ['zadd', 'مكونات الوعاء الزكوي الموجبة', 'Zakat base additions', ['حقوق الملكية أول المدة', 'المخصصات أول المدة', 'التزامات طويلة الأجل مموِّلة لأصول محسومة']],
  ['zded', 'المحسوم من الوعاء الزكوي', 'Zakat base deductions', ['صافي الأصول الثابتة وما في حكمها', 'استثمارات خاضعة للزكاة لدى الغير', 'مشروعات تحت التنفيذ']],
];
export const taxSpec = g => ({ n: 6, pre: g[3].map(d => ({ d })), cols: [T('d', 'البند'), N('a', 'المبلغ', 1), R('r', 'المرجع / التعليق')] });

export function computeTax(get, ref, fs) {
  const n = (k, d) => num(get('tzk.' + k, d)), g = Object.fromEntries(TAX_GRIDS.map(x => [x[0], gridSum(gridRows(get, gridKey(ref, x[0]), taxSpec(x)), 'a')]));
  const booked = fs ? -fs.group('PL', 'ضريبة الدخل').cy : 0, auto = fs ? fs.total('PL').cy + booked : 0, own = get('tzk.pbt', '');
  const pbt = own !== '' ? num(own) : auto, adjusted = pbt + g.tadd - g.tded, loss = Math.min(Math.max(0, adjusted), n('loss', 0)), taxable = Math.max(0, adjusted - loss);
  const current = taxable * n('rate', 22.5) / 100 * n('shT', 100) / 100;
  const base = Math.max(g.zadd - g.zded, Math.max(0, adjusted)), zakat = n('shZ', 0) ? Math.max(0, base) * n('zr', 2.5) / 100 * n('shZ', 0) / 100 : 0;
  const deferred = (n('dtc', 0) - n('dto', 0)) - n('dtoci', 0), total = current + zakat + deferred;
  return { ...g, pbt, auto, adjusted, loss, taxable, current, base, zakat, deferred, total, booked, diff: total - booked, etr: pbt ? total / pbt * 100 : null, statutory: pbt * n('rate', 22.5) / 100 };
}
