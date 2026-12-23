/** اتجاه الإشارة في الميزان: القياسي (مدين موجب)، المعكوس، أو ملف بلا إشارات يُستنتج اتجاهه من طبيعة الحساب. */
import { normAr } from '../core/util.js';
import { suggest } from './classify.js';

export const SIGNS = [['asis', 'كما في الملف: المدين موجب والدائن سالب', 'As in file: debit positive, credit negative'], ['flip', 'معكوس: الدائن موجب والمدين سالب', 'Reversed: credit positive, debit negative'], ['nature', 'بلا إشارات: يُستنتج من طبيعة الحساب', 'No signs: inferred from account nature']];
/** 1 مدين، ‎-1 دائن، 0 غير معروف. ألفاظ الحسابات المقابلة تسبق التبويب العام. */
export function nature(a) {
  const n = normAr(`${a.name || ''} ${a.nameEn || ''}`), exp = /(^| )(مصروف|مصاريف|خساير|خسائر)|expense/.test(n), s = suggest({ code: a.code, name: a.name, nameEn: a.nameEn, cb: 0 });
  if (/مجمع|accumulated|allowance/.test(n) || (/مخصص|provision/.test(n) && !exp)) return -1;
  if (/مردودات|خصم مسموح|sales returns|discount allowed|خزينه|treasury|خسائر مرحله|خساير مرحله|accumulated loss/.test(n)) return 1;
  if (!s || s.score < 3 || s.c.st === 'OCI') return 0;
  return /مطلوبات|ملكي|إيراد|ايراد/.test(s.c.g) ? -1 : 1;
}
/** يقارن إشارة كل رصيد بطبيعة حسابه ويقترح الاتجاه. */
export function diagnose(accts) {
  const l = accts.filter(a => Math.abs(a.cb) > 0.005).slice(0, 900), neg = l.filter(a => a.cb < 0).length; let agree = 0, against = 0;
  for (const a of l) { const n = nature(a); if (n) (a.cb > 0) === (n > 0) ? agree++ : against++; }
  const known = agree + against, rec = l.length >= 5 && !neg ? 'nature' : known >= 6 && against / known >= 0.75 ? 'flip' : 'asis';
  return { rec, agree, against, known };
}
/** يطبق الاتجاه على الأعمدة الصافية فقط؛ أعمدة المدين/الدائن المنفصلة اتجاهها معروف. */
export function applySign(accts, map, mode) {
  if (mode === 'asis' || !mode) return accts;
  const derived = map.cb == null && map.cbDr == null && map.cbCr == null;
  return accts.map(a => {
    const k = mode === 'flip' ? null : nature(a); if (k === 0) return a;
    const f = v => v == null ? v : mode === 'flip' ? -v || 0 : k > 0 ? Math.abs(v) : -Math.abs(v) || 0, o = { ...a };
    if (map.ob != null) o.ob = f(a.ob); if (map.cb != null) o.cb = f(a.cb); if (map.py != null) o.py = f(a.py); if (map.bud != null) o.bud = f(a.bud);
    if (derived) o.cb = o.ob + o.mvDr - o.mvCr; return o;
  });
}
