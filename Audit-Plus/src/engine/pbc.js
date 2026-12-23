/** طلبات العميل (PBC): ما ينطبق على المنشأة، وحالة كل طلب مع قراءة مفاتيح الإصدارات السابقة. */
import { pbc as P } from '../content/index.js';

export const STATUS = [['nr', 'لم يُطلب', 'Not requested'], ['rq', 'تم الطلب', 'Requested'], ['pt', 'تم الاستلام جزئيًا', 'Partly received'], ['rc', 'تم الاستلام', 'Received'], ['ok', 'تم الفحص', 'Reviewed'], ['nv', 'لا يوجد لدى العميل', 'Not available'], ['na', 'لا ينطبق', 'Not applicable']];
const LABEL = Object.fromEntries(STATUS.map(s => [s[1], s[0]]));
const OLD = 'pbc.A355Q.';

export function profile(get) {
  const p = get('pbx._prof', null) || {};
  const sectors = p.sectors?.length ? p.sectors : String(P.industryMap[get('eng.ind', '')] || '').split(',').filter(Boolean);
  return { legal: 'jsc', ...p, sectors, flags: p.flags || {} };
}
export function atoms(get, prof = profile(get)) {
  const s = new Set(['e_' + prof.legal, ...prof.sectors.map(x => 's_' + x)]);
  if (prof.legal === 'listed') s.add('pub');
  const bySector = new Set(prof.sectors.flatMap(x => String(P.sectorFlags[x] || '').split(',')));
  const all = [...P.flags.map(f => f[0]), ...Object.keys(P.flagDefaults), ...bySector, 'les', 'lsr', 'inv2', 'der', 'grp', 'fx', 'bio', 'int', 'pub'].filter(Boolean);
  const own = Object.fromEntries(P.flags.map(f => [f[0], !!f[2]]));
  for (const f of new Set(all)) {
    const e = get('eng.app.' + f, ''), v = e === 'y' ? true : e === 'n' ? false : prof.flags[f] ?? (bySector.has(f) || !!P.flagDefaults[f] || own[f]);
    if (v) s.add(f);
  }
  return s;
}
/** «و» بعلامة & و«أو» بالفاصلة والنفي بعلامة ! */
export const matches = (when, set) => !when || String(when).split('&').every(g => g.split(',').some(x => { x = x.trim(); return x[0] === '!' ? !set.has(x.slice(1)) : set.has(x); }));

export function readRequest(get, id, def = {}) {
  const g = (f, d) => get(`pbx.${id}.${f}`, null) ?? get(`${OLD}${f}.${id}`, d);
  const st = g('st', 'nr');
  return { st: LABEL[st] || st, ow: g('ow', ''), pr: g('pr', def.pr || 'M'), ph: g('ph', def.ph || 'P'), due: g('due', ''), rq: g('rq', ''), rcv: g('rcv', ''), nt: g('nt', ''), t: g('t', def.t), o: g('o', null) };
}
export function requests(get) {
  const set = atoms(get), out = [];
  const custom = (get('pbx._cus', null) || get(OLD + 'cus', []) || []).map(c => ({ ...c, custom: true }));
  for (const c of P.cats) {
    const on = matches(c.when, set), list = [];
    for (const it of [...c.items, ...custom.filter(x => x.cat === c.id)]) {
      const r = readRequest(get, it.id, it), auto = on && matches(it.when, set);
      list.push({ ...it, ...r, cat: c.id, ref: it.ref || '', on: r.o === 'y' ? true : r.o === 'n' ? false : auto, auto });
    }
    out.push({ cat: c, on: on || list.some(x => x.on), list });
  }
  const own = get('pbx._ccat', null) || get(OLD + 'ccat', []) || [];
  for (const c of own) out.push({ cat: { ...c, ar: c.ar || c.t, custom: true, papers: [] }, on: true, list: custom.filter(x => x.cat === c.id).map(it => ({ ...it, ...readRequest(get, it.id, it), cat: c.id, on: true })) });
  return out;
}
export function summary(list, today) {
  const on = list.flatMap(c => c.list).filter(x => x.on && x.st !== 'na'), got = on.filter(x => ['rc', 'ok', 'nv'].includes(x.st));
  return { total: on.length, got: got.length, requested: on.filter(x => ['rq', 'pt'].includes(x.st)).length, late: on.filter(x => x.due && x.due < today && !['rc', 'ok', 'nv'].includes(x.st)), pct: on.length ? Math.round(got.length / on.length * 100) : 0 };
}
