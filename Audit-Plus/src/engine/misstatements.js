/** تقييم التحريفات (ISA 450): الأثر الصافي باتجاهه على الربح والأصول والالتزامات والملكية، لا مجموع القيم المطلقة. */
import { num } from '../core/util.js';
import { entryLines, isBooked } from './ledger.js';
import { suggest } from './classify.js';

const zero = () => ({ profit: 0, assets: 0, liabilities: 0, equity: 0, revenue: 0, unknown: 0 });

function classOf(line, ledger) {
  const x = line.code && ledger?.by.get(line.code);
  if (x?.c) return x.c;
  return line.name ? suggest({ code: line.code || '', name: line.name, cb: line.amt })?.c || null : null;
}
/** أثر قيد التصحيح لو سُجّل. التحريف القائم هو عكس هذا الأثر. */
export function entryEffect(a, ledger) {
  const e = zero();
  for (const l of entryLines(a)) {
    const c = classOf(l, ledger);
    if (!c) { e.unknown += Math.abs(l.amt); continue; }
    if (c.st === 'PL') { e.profit -= l.amt; if (c.g === 'الإيرادات') e.revenue -= l.amt; }
    else if (c.st === 'SFP' && /موجودات/.test(c.g)) e.assets += l.amt;
    else if (c.st === 'SFP' && /مطلوبات/.test(c.g)) e.liabilities -= l.amt;
    else e.equity -= l.amt;
  }
  e.equity += e.profit;
  return e;
}
export const entrySize = a => entryLines(a).reduce((s, l) => s + Math.max(0, l.amt), 0) || Math.abs(num(a.amt));

/**
 * @param entries التسويات. @param findings ملاحظات التحريف التي لم تتحول إلى قيد.
 * status: none | ok | near (تجاوز أهمية الأداء) | over (تجاوز الأهمية الكلية)
 */
export function evaluateMisstatements({ entries, findings = [], ledger, m }) {
  const open = entries.filter(a => !isBooked(a)), booked = entries.filter(isBooked), net = zero(), bookedNet = zero(), byType = {};
  let gross = 0, trivial = 0;
  const rows = open.map(a => {
    const e = entryEffect(a, ledger), size = entrySize(a);
    if (m.ct && size < m.ct) trivial++;
    for (const k in net) net[k] += e[k];
    gross += size; const t = a.type || 'Factual'; byType[t] = (byType[t] || 0) + size;
    return { a, e, size };
  });
  for (const a of booked) { const e = entryEffect(a, ledger); for (const k in bookedNet) bookedNet[k] += e[k]; }
  /* مبالغ مسجلة كملاحظات بلا قيد: اتجاهها غير معروف فتُضاف بقيمتها المطلقة */
  const loose = findings.filter(f => /Misstatement/i.test(f.type || '') && ['Open', 'Management Responded'].includes(f.status || 'Open') && num(f.amt) && !entries.some(a => a.pl === f.id || a.finding === f.id));
  const looseTotal = loose.reduce((s, f) => s + Math.abs(num(f.amt)), 0);
  const unclear = net.unknown + looseTotal, peak = Math.max(...['profit', 'assets', 'liabilities', 'equity'].map(k => Math.abs(net[k]))) + unclear;
  const status = !open.length && !loose.length ? 'none' : m.om && peak > m.om ? 'over' : m.pm && Math.max(peak, gross + looseTotal) > m.pm ? 'near' : 'ok';
  return { rows, net, booked: bookedNet, bookedCount: booked.length, gross, trivial, byType, loose, looseTotal, unclear, peak, status };
}
