/**
 * جاهزية الإقفال: فحوص آلية تُبنى من حالة الارتباط، لكل منها درجة ورابط.
 * tone: bad يمنع الإصدار، warn يحتاج قرارًا موثقًا، ok مكتمل.
 */
import { fnv } from '../core/util.js';
import { library } from '../content/index.js';
import { L } from '../core/i18n.js';
import { needsEqr } from './coverage.js';

export const listState = (get, kind, c) => { const n = c.it.filter(q => get(`ck.${kind}:${c.id}:${fnv(q)}`, '')).length, no = c.it.filter(q => get(`ck.${kind}:${c.id}:${fnv(q)}`, '') === 'N').length; return { n, no, total: c.it.length, done: n === c.it.length }; };

/** c: {get, refs, state(ref), refName, tb, unclassified, sfpDiff, m, mis, records(kind), staleSamples, ties, sigNoResponse, pbc, coso, opinion, jetRuns} */
export function readiness(c) {
  const out = [], add = (id, grp, ok, tone, t, n, page, arg = '') => out.push({ id, grp, ok: !!ok, tone: ok ? 'ok' : tone, t, n, page, arg });
  const st = c.refs.map(r => ({ r, s: c.state(r) })), un = st.filter(x => !x.s.prepared), nr = st.filter(x => x.s.prepared && !x.s.reviewed), stale = st.filter(x => x.s.stale), self = st.filter(x => x.s.self);
  const rn = c.records('r').filter(r => r.status !== 'Cleared'), f = c.records('f').filter(x => ['Open', 'Management Responded'].includes(x.status || 'Open')), prop = c.records('a').filter(a => (a.adj || 'Proposed') === 'Proposed');
  const W = L('أوراق العمل', 'Working papers'), N = L('الأرقام', 'Numbers'), F = L('المخاطر والتحريفات', 'Risks and misstatements'), O = L('الإصدار', 'Issue');
  add('tb', N, c.tb, 'bad', L('ميزان المراجعة مرفوع', 'Trial balance imported'), '', 'tb');
  if (c.tb) { add('cls', N, !c.unclassified, 'bad', L('كل الحسابات مبوبة', 'All accounts mapped'), c.unclassified, 'tb', 'classify'); add('sfp', N, Math.abs(c.sfpDiff) < 1, 'bad', L('المركز المالي متوازن', 'Financial position balances'), '', 'fs'); add('ties', N, !c.ties.length, 'warn', L('نماذج العمل مطابقة للميزان', 'Worksheets agree to the trial balance'), c.ties.length, 'paper', c.ties[0]?.ref); }
  add('mat', F, c.m.om > 0, 'bad', L('الأهمية النسبية معتمدة', 'Materiality approved'), '', 'materiality');
  add('sig', F, !c.sigNoResponse, 'bad', L('لكل خطر مهم استجابة موثقة', 'Every significant risk has a response'), c.sigNoResponse, 'risks', 'register');
  add('hiu', F, !c.untested, 'warn', L('كل تأكيد مرتفع الخطر له إجراء مكتمل', 'Every high-risk assertion has a completed procedure'), c.untested, 'risks', 'coverage');
  add('jet', F, c.jetRuns, 'warn', L('اختبار قيود اليومية منفذ (ISA 240)', 'Journal testing performed (ISA 240)'), '', 'jet');
  add('smp', F, !c.staleSamples.length, 'bad', L('العينات محدثة بعد آخر تغيير في الأهمية والمخاطر', 'Samples are current with materiality and risk'), c.staleSamples.length, 'sampling');
  add('coso', F, c.coso.verdict !== 'open', 'warn', L('مبادئ COSO مقيّمة', 'COSO principles assessed'), c.coso.total - c.coso.done, 'controls');
  add('fnd', F, !f.length, 'warn', L('لا ملاحظات مفتوحة', 'No open findings'), f.length, 'findings');
  add('adj', F, !prop.length, 'warn', L('كل تسوية لها رد من العميل', 'Client has responded to every adjustment'), prop.length, 'adjustments');
  add('mis', F, c.mis.status !== 'over' || c.opinion !== 'U', 'bad', L('الرأي يتسق مع التحريفات غير المصححة', 'Opinion is consistent with uncorrected misstatements'), '', 'adjustments');
  if (c.mis.status === 'near') add('misn', F, false, 'warn', L('التحريفات غير المصححة تتجاوز أهمية الأداء', 'Uncorrected misstatements exceed performance materiality'), '', 'adjustments');
  add('prep', W, !un.length, 'bad', L('كل الأوراق المنطبقة أُعدت', 'All applicable papers prepared'), un.length, 'papers');
  add('rev', W, !nr.length && !un.length, 'bad', L('كل الأوراق روجعت', 'All papers reviewed'), nr.length, 'review');
  add('cov', W, !c.gaps, 'bad', L('كل متطلب في المعايير له ورقة منطبقة أو سبب موثق', 'Every requirement has an applicable paper or a documented reason'), c.gaps, 'coverage');
  add('stale', W, !stale.length, 'bad', L('لا أوراق عُدلت بعد التوقيع', 'No papers changed after sign-off'), stale.length, 'papers');
  add('self', W, !self.length, 'warn', L('لا أوراق راجعها من أعدها', 'No paper reviewed by its preparer'), self.length, 'paper', self[0]?.r);
  add('rn', W, !rn.length, 'bad', L('كل ملاحظات المراجعة مغلقة', 'All review notes cleared'), rn.length, 'review');
  add('pbc', O, !c.pbc.requested, 'warn', L('لا مستندات مطلوبة لم تصل', 'No requested documents outstanding'), c.pbc.requested, 'requests');
  const cl = library.completion.filter(x => !listState(c.get, 'comp', x).done), op = c.opinion, need = { basis: op !== 'U', qual: op === 'Q', adv: op === 'A', disc2: op === 'D' };
  const must = cl.filter(x => need[x.id] !== false);
  add('cl', O, !must.length, 'warn', L('قوائم الإقفال مكتملة', 'Completion checklists done'), must.length, 'completion', 'lists');
  add('rep', O, c.get('doc.replet.st', '') === 'FN', 'bad', L('خطاب الإقرار نهائي', 'Representation letter final'), '', 'document', 'replet');
  add('aud', O, c.get('doc.audrep.st', '') === 'FN', 'bad', L('تقرير المراجع نهائي', "Auditor's report final"), '', 'document', 'audrep');
  if (needsEqr(c.get)) add('eqr', O, !!c.get('eng.eqr', null)?.t, 'bad', L('مراجعة جودة الارتباط مكتملة (ISQM 2)', 'Engagement quality review complete (ISQM 2)'), '', 'completion');
  return { list: out, blocking: out.filter(x => !x.ok && x.tone === 'bad'), open: out.filter(x => !x.ok), done: out.filter(x => x.ok).length };
}
/** تاريخ إقفال الملف: خلال 60 يومًا من تاريخ التقرير (ISA 230 / ISQM 1). */
export const assemblyDays = 60;
