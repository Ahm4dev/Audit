/** جداول أوراق العمل: صفوف قابلة للإضافة وأعمدة محسوبة. لا تعتمد على الواجهة. */
import { evaluate } from './expr.js';
import { num } from '../core/util.js';

export const gridKey = (ref, id) => `wp.${ref}.cg.${id}`;
export const defaultRows = spec => Array.from({ length: Math.max(spec.n || 0, spec.pre?.length || 0) || 3 }, (_, i) => 'r' + i);
export const gridRowIds = (get, key, spec) => { const r = get(key + '.rows', null); return Array.isArray(r) ? r : defaultRows(spec); };
export function gridCell(get, key, spec, rid, col) {
  const v = get(`${key}.v.${rid}.${col}`, null);
  if (v != null) return v;
  const m = /^r(\d+)$/.exec(rid);
  return m ? spec.pre?.[+m[1]]?.[col] ?? '' : '';
}
/** صف كامل بقيمه: النصوص كما هي، والأرقام محوّلة، والمعادلات محسوبة. */
export function gridRow(get, key, spec, rid) {
  const o = { _rid: rid }, vars = {};
  for (const c of spec.cols) if (c.t !== 'f') { const v = gridCell(get, key, spec, rid, c.k); o[c.k] = c.t === 'n' ? num(v) : v; if (c.t === 'n') vars[c.k] = o[c.k]; }
  for (const c of spec.cols) if (c.t === 'f') { const v = evaluate(c.f, vars); o[c.k] = vars[c.k] = Number.isFinite(v) ? v : 0; }
  return o;
}
export const gridRows = (get, key, spec) => gridRowIds(get, key, spec).map(r => gridRow(get, key, spec, r));
export const gridSum = (rows, col) => rows.reduce((s, r) => s + (Number.isFinite(r[col]) ? r[col] : 0), 0);
export const T = (k, h) => ({ k, h, t: 't' }), N = (k, h, sum) => ({ k, h, t: 'n', sum: sum ? 1 : 0 }), F = (k, h, f, sum, fmt) => ({ k, h, t: 'f', f, sum: sum ? 1 : 0, fmt });
export const Sel = (k, h, opts) => ({ k, h, t: 's', opts }), R = (k, h) => ({ k, h, t: 'r' });
