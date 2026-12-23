/** تقييم الرقابة الداخلية وفق COSO 2013: حالة المبدأ، اقتراح الخطورة، وخلاصة المكونات. */
import { coso as C } from '../content/index.js';

const V = { L: 1, M: 2, H: 3 };
export const principles = C.components.flatMap(c => c.pr.map(p => ({ n: p[0], ar: p[1], en: p[2], isa: p[3], points: p[4], comp: c })));
export const STATES = { none: ['لم يُقيَّم', 'Not assessed', ''], na: ['لا ينطبق', 'Not applicable', ''], gap: ['فجوة تصميم أو تنفيذ', 'Design/implementation gap', 'bad'], fail: ['غير فعّال', 'Not operating', 'bad'], exc: ['فعّال مع استثناءات', 'Operating with exceptions', 'warn'], present: ['قائم (التصميم والتنفيذ)', 'Present', 'info'], ok: ['قائم ويعمل بفاعلية', 'Present and functioning', 'ok'] };

export function principle(get, n) {
  const g = f => get(`coso.${n}.${f}`, ''), des = g('des'), imp = g('imp'), ope = g('ope');
  const state = imp === 'NA' ? 'na' : des === 'I' || imp === 'N' ? 'gap' : ope === 'F' ? 'fail' : ope === 'X' ? 'exc' : ope === 'E' && des === 'A' && imp === 'Y' ? 'ok' : des && imp ? 'present' : 'none';
  const weak = ['gap', 'fail', 'exc'].includes(state) || des === 'P' || imp === 'P', score = (V[g('lk')] || 0) * (V[g('mg')] || 0), comp = !!String(g('cmp')).trim();
  const suggested = !weak ? '' : score >= 9 || (score >= 6 && !comp) || (score >= 4 && !comp && ['gap', 'fail'].includes(state)) ? 'S' : 'D';
  return { n, state, weak, suggested, sev: g('sev') || suggested, decided: !!g('sev') };
}
export function assess(get) {
  const rows = principles.map(p => ({ p, ...principle(get, p.n) })), done = rows.filter(r => r.state !== 'none');
  const comps = C.components.map(c => { const l = rows.filter(r => r.p.comp === c); return { c, list: l, sig: l.filter(r => r.sev === 'S').length, def: l.filter(r => r.weak && r.sev === 'D').length, done: l.filter(r => r.state !== 'none').length }; });
  const sig = rows.filter(r => r.weak && r.sev === 'S');
  return { rows, comps, done: done.length, total: rows.length, sig, verdict: done.length < rows.length ? 'open' : sig.length ? 'ineffective' : rows.some(r => r.weak) ? 'deficient' : 'effective' };
}
