/** تقييم المخاطر: الملازم × الرقابة على مستوى التأكيد، مع تجميع على مستوى المجال (ISA 315). */
import { areaAssertions, areaDefault, areas, items, resolveRef } from '../content/index.js';

const V = { L: 1, M: 2, H: 3 };
export const combine = (ir, cr) => { const p = (V[ir] || 2) * (V[cr] || 2); return p >= 6 ? 'H' : p >= 3 ? 'M' : 'L'; };
export const worst = list => list.reduce((b, x) => (V[x] || 0) > (V[b] || 0) ? x : b, 'L');

/** مستوى مقترح للخطر الملازم من عوامله الخمسة (التعقيد، الحكم، التغيير، عدم التأكد، التحيز). */
export function inherentLevel(get, areaId) {
  const v = ['cx', 'sb', 'ch', 'un', 'bf'].map(f => V[get(`inh.${areaId}.${f}`, '')]).filter(Boolean);
  if (!v.length) return null;
  const m = v.reduce((a, b) => a + b, 0) / v.length;
  return m >= 2.34 ? 'H' : m >= 1.67 ? 'M' : 'L';
}

/** صف لكل تأكيد: {as, ir, cr, sg, fr, nt, rmm, set} */
export function areaRisk(get, area) {
  const ir0 = inherentLevel(get, area.id) || areaDefault(area, 'ir'), cr0 = areaDefault(area, 'cr');
  const rows = areaAssertions(area).map(as => {
    const g = (f, d) => get(`rmm.${area.id}.${as}.${f}`, d), ir = g('ir', ir0), cr = g('cr', cr0), sg = g('sg', false), fr = g('fr', false);
    /* الخطر الجوهري أو خطر الغش يعامَل كمرتفع مهما كان تقييم الرقابة */
    return { as, ir, cr, sg, fr, nt: g('nt', ''), rmm: sg || fr ? 'H' : combine(ir, cr), set: get(`rmm.${area.id}.${as}.ir`, null) != null || get(`rmm.${area.id}.${as}.cr`, null) != null };
  });
  return { area, rows, level: worst(rows.map(r => r.rmm)), significant: rows.some(r => r.sg || r.fr), assessed: rows.some(r => r.set) || !!inherentLevel(get, area.id), relies: rows.some(r => r.cr !== 'H') };
}

/**
 * الانطباق. القرار الصريح (استبعاد/إدراج، أو إجابة بيانات المنشأة) يسبق الاستنتاج من الميزان.
 * يعيد {on, why}
 */
export function areaApplies(get, areaId, flags, ledger) {
  const f = flags.find(x => x[2].includes(areaId)), a = f && get('eng.app.' + f[0], '');
  if (a === 'n') return { on: false, why: 'flag' };
  if (a === 'y') return { on: true, why: 'flag' };
  if (!ledger) return { on: true, why: 'default' };
  const d = ledger.areas.get(areaId), bal = d && d.rows.some(x => Math.abs(x.cy) > 0.5 || Math.abs(x.py || 0) > 0.5);
  return { on: !!bal, why: 'tb' };
}
export function paperApplies(get, ref, flags, ledger) {
  const ex = get(`wp.${ref}.excluded`, null);
  if (ex === true || ex === 1 || ex === '1') return { on: false, why: 'manual' };
  if (ex === false || ex === 0 || ex === '0') return { on: true, why: 'manual' };
  const it = items[ref];
  if (it?.area) return areaApplies(get, it.area, flags, ledger);
  /* أوراق أُضيفت في الإصدار 4 لا تغيّر حالة ملف أُرشف قبلها */
  if (it?.v && get('eng.status', '') === 'archived' && !(get('eng.archivedV', 0) >= it.v)) return { on: false, why: 'default' };
  const f = flags.find(x => x[3].some(r => resolveRef(r) === ref));
  if (f?.[4] === 'opt' && get('eng.app.' + f[0], '') !== 'y') return { on: false, why: 'flag' };
  if (f && get('eng.app.' + f[0], '') === 'n') return { on: false, why: 'flag' };
  return { on: true, why: 'default' };
}
export const applicableAreas = (get, flags, ledger) => areas.filter(a => areaApplies(get, a.id, flags, ledger).on);
