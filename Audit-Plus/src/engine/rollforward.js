/** ما يُرحَّل من ارتباط السنة السابقة: بيانات المنشأة، الملف الدائم، الأوراق المخصصة، ونقاط خطاب الإدارة. */
import { extras, items, resolveRef } from '../content/index.js';

const ENG = /^eng\.(fw|ind|jur|partner|city|addr|tcwg|ceo|cfo|cur|law|regulator|eqreq|bm|mp|pmp|ctp|app\.\w+)$/;
const PERM = new Set(extras.permanentPapers);
export function rollForward(st, points = []) {
  const o = {};
  for (const [k, v] of st.entries()) {
    const [h, id] = k.split('.');
    if (ENG.test(k) || h === 'cwp' || /^art\./.test(k) || /^i18\./.test(k) || /^tb[cam]\./.test(k) || k === 'pbx._cus') o[k] = v;
    else if (k === 'pbx._prof') o[k] = { ...v, due: '' };
    else if (/^coso\.\d+\.dsc$/.test(k)) o[k] = v;
    /* الملف الدائم: المحتوى دون التوقيعات والمرفقات */
    else if (h === 'wp' && (PERM.has(id) || (items[id] && PERM.has(resolveRef(id)))) && !/\.(so|wf|att|cm|as|due|excluded)(\.|$)/.test(k)) o[k] = v;
  }
  points.filter(p => p.inc).forEach((p, i) => { o[`mlp.y${i + 1}`] = { cond: p.title + (p.cond && p.cond !== p.title ? ' — ' + p.cond : ''), rec: p.rec || '', from: String(st.get('eng.year', '')) }; });
  return o;
}
