/**
 * تغطية المعايير: كل فقرة متطلبات في معايير المراجعة ← أوراق العمل التي تنفذها ← حالتها الفعلية.
 * لا تعتمد على الواجهة؛ تُمرَّر إليها قراءات الارتباط.
 */
import data from '../content/requirements.json';

export const { standards } = data;
/** بداية سريان ISA 240 (المعدل) وISA 570 (المعدل 2024): الفترات التي تبدأ من هذا التاريخ. */
export const REVISED_FROM = '2026-12-15';
export const AREAS = '@areas';
export const reqKey = (std, p) => `req.${std}.${p}`;

/** بداية الفترة مفترضة اثني عشر شهرًا قبل نهايتها. */
export function periodStart(end) {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(end || ''); if (!m) return '';
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + 1)); return `${d.getUTCFullYear() - 1}${d.toISOString().slice(4, 10)}`;
}
export function usesRevised(get) {
  const c = get('eng.isarev', ''); if (c) return c === 'y';
  const s = periodStart(get('eng.period', '')); return !!s && s >= REVISED_FROM;
}
export const needsEqr = get => get('eng.app.listed', '') === 'y' || get('eng.app.pub', '') === 'y' || get('doc.audrep.o.listed', '') === '1' || !!get('eng.eqreq', false);

/** هل الشرط متحقق؟ flags: أسئلة الانطباق [id, نص, مجالات, أوراق, 'opt'؟] */
export function condition(get, flags, cond) {
  if (!cond) return true;
  if (cond === 'new' || cond === 'old') return usesRevised(get) === (cond === 'new');
  if (cond === 'eqr') return needsEqr(get);
  const f = flags.find(x => x[0] === cond), a = get('eng.app.' + cond, ''); return f?.[4] === 'opt' ? a === 'y' : a !== 'n';
}

/** ST: na لا ينطبق، gap لا ورقة منطبقة، none لم يبدأ، part جارٍ، prep أُعدت أوراقه، done روجعت. */
export const ORDER = ['done', 'prep', 'part', 'none', 'gap', 'na'];
/** c: {get, flags, isOn(ref), unit(ref), state(ref), areas: [أوراق المجالات المنطبقة]} */
export function coverage(c) {
  const total = Object.fromEntries(ORDER.map(k => [k, 0])), list = standards.map(s => {
    const base = condition(c.get, c.flags, s.cond), n = Object.fromEntries(ORDER.map(k => [k, 0]));
    const rows = s.req.map(r => {
      const k = reqKey(s.id, r.p), man = !!c.get(k + '.na', false), why = c.get(k + '.nt', ''), refs = [...new Set(r.papers.flatMap(p => p === AREAS ? c.areas : [p]).map(c.unit))], live = refs.filter(c.isOn);
      let st = 'na', auto = '';
      if (!base || !condition(c.get, c.flags, r.cond)) auto = 'cond';
      else if (man) st = why ? 'na' : 'gap';
      else if (!live.length) st = why ? 'na' : 'gap';
      else { const x = live.map(c.state); st = x.every(y => y.reviewed) ? 'done' : x.every(y => y.prepared) ? 'prep' : x.some(y => y.st !== 'new') ? 'part' : 'none'; }
      n[st]++; total[st]++;
      return { ...r, key: k, st, auto, man, why, refs: live, all: refs };
    });
    return { ...s, rows, n };
  });
  const need = ORDER.filter(k => k !== 'na').reduce((a, k) => a + total[k], 0);
  return { list, total, need, met: total.done + total.prep, pct: need ? Math.round((total.done + total.prep) / need * 100) : 0 };
}

/** فهرس عكسي: الورقة ← المتطلبات التي تغطيها. */
const back = {};
for (const s of standards) for (const r of s.req) for (const p of r.papers) (back[p] ||= []).push({ std: s, r });
export const requirementsOf = (ref, isArea) => [...(back[ref] || []), ...(isArea ? back[AREAS] : [])];
export const requirementCount = standards.reduce((a, s) => a + s.req.length, 0);
/** عدد فقرات المتطلبات في كل المعايير المدرجة. */
export const paragraphCount = standards.reduce((a, s) => a + s.to - s.from + 1, 0);
