/** استفسارات موجهة: أسئلة جاهزة لكل ورقة، ومشتركة لكل مجال، وأخرى يضيفها الفريق. */
import { inquiries as Q, items, order } from '../content/index.js';

export const STATUS = [['nr', 'لم يُوجَّه', 'Not asked'], ['rq', 'وُجِّه', 'Asked'], ['an', 'تم الرد', 'Answered'], ['fu', 'يحتاج متابعة', 'Follow-up'], ['ok', 'مغلق', 'Closed'], ['na', 'لا ينطبق', 'Not applicable']];
const byHost = {}; let count = {};
for (const g of Q.hosts) { const h = byHost[g.host] ||= []; for (const it of g.items) { count[g.host] = (count[g.host] || 0) + 1; h.push({ ...it, id: 'q' + count[g.host], title: g.title }); } }
const common = []; for (const g of Q.common) for (const it of g.items) common.push({ ...it, id: 'c' + (common.length + 1), title: g.title });

const base = ref => [...(byHost[ref] || []), ...(items[ref]?.kind === 'main' ? common : [])];
export function forPaper(get, ref) {
  const own = (get(`iq.${ref}._cus`, []) || []).map(x => ({ isa: '', lk: [], ...x, title: '', custom: true }));
  return [...base(ref), ...own].map(q => {
    const g = (f, d) => get(`iq.${ref}~${q.id}.${f}`, d);
    return { ...q, host: ref, st: g('st', 'nr'), to: g('to', q.to), due: g('due', ''), a: g('a', ''), t: g('t', q.t), hidden: g('x', '') === 'h' };
  });
}
export const hosts = get => order.filter(ref => base(ref).length || get(`iq.${ref}._cus`, null));
export const forAll = (get, applies) => hosts(get).filter(applies).flatMap(ref => forPaper(get, ref).filter(q => !q.hidden));
