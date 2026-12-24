/** صفحات الارتباط العامة: النظرة العامة، البيانات، قائمة المراجعة، والسجل. */
import { app, can, G } from '../core/app.js';
import { users } from '../core/auth.js';
import { readTrail, saver } from '../core/data.js';
import { L, T } from '../core/i18n.js';
import { fmt0, fmtDT, today } from '../core/util.js';
import { areaBy, industries, procs, sections, templateBy, templates, items } from '../content/index.js';
import { act, avatar, badge, bar, btn, card, empty, esc, fold, level, LEVEL, note } from './dom.js';
import { ring, segbar } from './charts.js';
import { cov } from './coverage.js';
import { field, select } from './fields.js';
import { page } from './shell.js';
import { cosoState, customPapers, dispOf, flags, fs, href, ledger, liveAreas, liveRefs, mat, mis, paper, paperState, progress, riskOf, STATE, tbReady, titleOf, unitOf } from './model.js';
import { paperRow } from './paper.js';
import { head, noteRow } from './records.js';
import { ready } from './completion.js';
import { visibility } from './risk.js';

/* ---------- النظرة العامة ---------- */
function steps() {
  const l = ledger(), un = l?.unclassified.filter(x => Math.abs(x.cy) > 0.5).length || 0, as = liveAreas(), ra = as.filter(a => riskOf(a.id).assessed).length, p = progress(), jet = [...app.eng.entries('jet.')].length > 0, r = ready();
  return [
    [L('أكمل بيانات الارتباط', 'Complete the engagement setup'), !!(G('eng.period') && G('eng.partner')), 'setup', '', L('نهاية الفترة والشريك والإطار', 'Period end, partner and framework')],
    [L('ارفع ميزان المراجعة', 'Import the trial balance'), tbReady(), 'tb', 'import', L('منه تُبنى القوائم وتُحدد الأوراق المنطبقة', 'Drives statements and applicable papers')],
    [L('راجع تبويب الحسابات', 'Review account mapping'), tbReady() && !un, 'tb', 'classify', un ? `${un} ${L('غير مبوب', 'unmapped')}` : ''],
    [L('اعتمد الأهمية النسبية', 'Approve materiality'), mat().om > 0, 'materiality', '', mat().om ? fmt0(mat().om) : ''],
    [L('قيّم المخاطر', 'Assess risks'), as.length > 0 && ra === as.length, 'risks', '', `${ra}/${as.length} ${L('مجال', 'areas')}`],
    [L('افهم الرقابة الداخلية', 'Understand internal control'), cosoState().verdict !== 'open', 'controls', '', `${cosoState().done}/17`],
    [L('اختبر قيود اليومية', 'Test journal entries'), jet, 'jet', '', ''],
    [L('أعدّ أوراق العمل', 'Prepare working papers'), p.total > 0 && p.prepared === p.total, 'papers', '', `${p.prepared}/${p.total}`],
    [L('راجع وأغلق الملاحظات', 'Review and clear notes'), p.total > 0 && p.reviewed === p.total, 'review', '', `${p.reviewed}/${p.total}`],
    [L('أصدر التقرير', 'Issue the report'), !r.blocking.length, 'completion', '', r.blocking.length ? `${r.blocking.length} ${L('بند لازم', 'required items')}` : ''],
  ];
}
const kpi = (l, v, h = '', sub = '') => `<${h ? `a href="${h}"` : 'div'}><span>${l}</span><b>${v}</b>${sub ? `<small>${sub}</small>` : ''}</${h ? 'a' : 'div'}>`;
const PSEG = [['done', 'reviewed'], ['prep', 'prepared'], ['part', 'started'], ['gap', 'back'], ['none', 'new']];
/** المجالات الأعلى خطرًا أولًا، ثم الأكبر رصيدًا. */
function riskMap() {
  const V = { H: 3, M: 2, L: 1 }, l = ledger(), rows = liveAreas().map(a => ({ a, r: riskOf(a.id), v: Math.abs(l?.areas.get(a.id)?.cy || 0) })).sort((x, y) => V[y.r.level] - V[x.r.level] || y.r.significant - x.r.significant || y.v - x.v), n = k => rows.filter(x => x.r.level === k).length;
  return card(L('خريطة المخاطر', 'Risk map'), `${segbar([['H', 'gap'], ['M', 'part'], ['L', 'done']].map(([k, c]) => ({ k: c, n: n(k), l: L(LEVEL[k][0], LEVEL[k][1]) })))}<ul class="rmap">${rows.slice(0, 7).map(x => `<li><a href="${href('paper', x.a.main)}">${esc(L(x.a.ar, x.a.en))}</a>${x.r.significant ? badge(L('خطر مهم', 'Significant'), 'bad') : ''}<bdi class="mut">${x.v ? fmt0(x.v) : ''}</bdi>${level(x.r.level)}</li>`).join('')}</ul>`, { tools: `<a href="${href('risks', 'coverage')}">${L('تغطية المخاطر', 'Risk coverage')}</a>` });
}
page('home', {
  needs: 'eng', title: () => L('نظرة عامة', 'Overview'),
  html() {
    const s = steps(), now = s.findIndex(x => !x[1]), p = progress(), m = mat(), me = app.session.id, x = mis(), live = liveRefs(), mine = live.filter(r => { const q = paperState(r); return (q.as === me && !q.prepared) || (q.st === 'back' && (q.as === me || !q.as)); }), F = fs(), c = cov(), cur = s[now];
    const secs = sections.map(q => { const refs = live.filter(r => (items[r]?.sec || customPapers().find(c => c.ref === r)?.sec2) === q.id), g = progress(refs); return { q, g }; }).filter(y => y.g.total), cnt = live.reduce((o, r) => { const k = paperState(r).st; o[k] = (o[k] || 0) + 1; return o; }, {});
    return head(esc(app.company.name), `${L('السنة المالية', 'Fiscal year')} ${esc(G('eng.year', ''))}${G('eng.period') ? ` · ${L('المنتهية في', 'ended')} ${esc(G('eng.period'))}` : ''} · ${esc(T(G('eng.fw', '')))}`)
      + (G('eng.status') === 'archived' ? note(L('الارتباط مؤرشف ومتاح للقراءة فقط.', 'This engagement is archived and read-only.'), 'ok') : '')
      + `<section class="hub"><div class="hr">${ring(p.pct, L('أوراق أُعدت', 'Papers prepared'))}<div class="g"><h2>${L('أوراق العمل', 'Working papers')}</h2><p>${L(`أُعدت ${p.prepared} من ${p.total} ورقة منطبقة، وروجعت ${p.reviewed}.`, `${p.prepared} of ${p.total} applicable papers prepared, ${p.reviewed} reviewed.`)}</p>${segbar(PSEG.map(([k, st]) => ({ k, n: cnt[st] || 0, l: L(STATE[st][0], STATE[st][1]) })))}</div></div>
        ${cur ? `<div class="hn"><small>${L('الخطوة التالية', 'Next step')} · ${now + 1}/${s.length}</small><b>${cur[0]}</b>${cur[4] ? `<p>${esc(cur[4])}</p>` : ''}<a class="btn pri" href="${href(cur[2], cur[3])}">${L('متابعة', 'Continue')}</a></div>` : `<div class="hn"><small>${L('الخطوات', 'Steps')}</small><b>${L('اكتملت كل الخطوات', 'All steps complete')}</b><a class="btn pri" href="${href('completion', 'archive')}">${L('الأرشفة', 'Archive')}</a></div>`}</section>
      <div class="kpis">${kpi(L('الأهمية النسبية', 'Materiality'), m.om ? fmt0(m.om) : '—', href('materiality'), m.pm ? `${L('أهمية الأداء', 'Performance')} <bdi>${fmt0(m.pm)}</bdi>` : L('لم تُعتمد', 'Not approved'))}${kpi(L('تحريفات غير مصححة (ربح)', 'Uncorrected (profit)'), fmt0(x.net.profit), href('adjustments'))}${F ? kpi(L('صافي الربح', 'Net profit'), fmt0(F.total('PL').cy), href('fs', 'pl')) : ''}${kpi(L('تغطية المعايير', 'Standards coverage'), `${c.pct}%`, href('coverage'), L(`${c.met} من ${c.need} متطلبًا`, `${c.met} of ${c.need} requirements`))}</div>
      <div class="home"><div>${card(L('خطوات الارتباط', 'Engagement steps'), `<ol class="steps">${s.map((y, i) => `<li class="${y[1] ? 'done' : i === now ? 'now' : ''}"><a href="${href(y[2], y[3])}"><b>${y[0]}</b>${y[4] ? `<small>${esc(y[4])}</small>` : ''}</a></li>`).join('')}</ol>`, { tools: `<span class="mut">${s.filter(y => y[1]).length}/${s.length}</span>` })}
      ${card(L('تقدم أوراق العمل', 'Working paper progress'), `<div class="prog">${secs.map(y => `<a href="${href('papers', y.q.id)}"><span>${esc(L(y.q.ar, y.q.en))}</span>${bar(y.g.pct)}<small>${y.g.prepared}/${y.g.total}</small></a>`).join('')}</div>`)}</div>
      <div>${riskMap()}${card(L('المطلوب مني', 'Assigned to me'), mine.length ? `<ul class="wl">${mine.slice(0, 8).map(paperRow).join('')}</ul>${mine.length > 8 ? `<p class="hint">+${mine.length - 8}</p>` : ''}` : `<p class="hint">${L('لا أوراق مكلف بها. يحدد المدير المكلَّف والاستحقاق من رأس كل ورقة.', 'Nothing assigned to you. The assignee and due date are set at the top of each paper.')}</p>`)}</div></div>`;
  },
});

/* ---------- بيانات الارتباط ---------- */
export const FW = [['IFRS', 'IFRS', 'IFRS'], ['IFRS for SMEs', 'المعيار الدولي للمنشآت الصغيرة والمتوسطة', 'IFRS for SMEs'], ['EAS - معايير المحاسبة المصرية', 'معايير المحاسبة المصرية', 'Egyptian Accounting Standards'], ['المعايير الدولية المعتمدة في المملكة العربية السعودية', 'المعايير الدولية المعتمدة في السعودية', 'IFRS as endorsed in KSA'], ['Local GAAP', 'معايير محلية أخرى', 'Other local GAAP'], ['Special Purpose (ISA 800)', 'غرض خاص (ISA 800)', 'Special purpose (ISA 800)']];
export const JUR = [['INT', 'دولي', 'International'], ['EG', 'مصر', 'Egypt'], ['SA', 'السعودية', 'Saudi Arabia']];
export const IND = () => [['', '—'], ...industries.map(i => [i.id, L(i.n, i.en)])];
const ef = (...ids) => ids.map(id => templates.engFields.find(f => f[0] === id)).filter(Boolean).map(f => field('eng.' + f[0], { label: T(f[1]), t: f[2] === 'date' ? 'date' : 'text', ph: f[3] ? T(f[3]) : '' })).join('');
page('setup', {
  needs: 'eng', title: () => L('بيانات الارتباط', 'Engagement setup'),
  html: () => head(L('بيانات الارتباط', 'Engagement setup'), L('تُستخدم في رؤوس الأوراق والخطابات والتقارير.', 'Used in paper headings, letters and reports.')) + card(L('الفترة والإطار', 'Period and framework'), `<div class="fgrid">${field('eng.period', { label: L('تاريخ نهاية الفترة', 'Period end'), t: 'date' })}${select('eng.fw', FW.map(f => [f[0], L(f[1], f[2])]), { label: L('إطار التقرير المالي', 'Reporting framework'), re: 1 })}${select('eng.ind', IND(), { label: L('القطاع', 'Industry'), re: 1 })}${select('eng.jur', JUR.map(j => [j[0], L(j[1], j[2])]), { label: L('الاختصاص', 'Jurisdiction') })}${ef('cur', 'fees', 'law', 'regulator')}</div><h3>${L('الأطراف والأشخاص', 'People')}</h3><div class="fgrid">${ef('partner', 'tcwg', 'ceo', 'cfo')}</div><h3>${L('التقرير والمواعيد', 'Report and dates')}</h3><div class="fgrid">${ef('addr', 'city', 'rdate', 'deadline')}</div>`) + card(L('ما ينطبق على المنشأة', 'What applies to the entity'), visibility()),
});

/* ---------- قائمة المراجعة ---------- */
page('review', {
  needs: 'eng', title: () => L('قائمة المراجعة', 'Review queue'),
  html() {
    const me = app.session.id, st = liveRefs().map(r => ({ r, s: paperState(r) })), wait = st.filter(x => x.s.prepared && !x.s.reviewed), stale = st.filter(x => x.s.stale), part = st.filter(x => x.s.rev && !x.s.part), n = app.eng.records('r').filter(r => r.status !== 'Cleared'), own = wait.filter(x => x.s.prep?.u === me).length, late = st.filter(x => x.s.due && x.s.due < today() && !x.s.reviewed);
    const c = (t, l, hint = '') => l.length ? card(`${t} ${badge(l.length)}`, `${hint ? `<p class="hint">${hint}</p>` : ''}<ul class="wl">${l.slice(0, 150).map(x => paperRow(x.r)).join('')}</ul>`) : '';
    const body = c(L('بانتظار المراجعة', 'Awaiting review'), wait, own ? L(`${own} منها أعددتها أنت ويجب أن يراجعها غيرك.`, `${own} were prepared by you and need another reviewer.`) : '') + c(L('عُدّلت بعد التوقيع', 'Changed after sign-off'), stale) + (n.length ? card(`${L('ملاحظات مراجعة مفتوحة', 'Open review notes')} ${badge(n.length)}`, `<ul class="list">${n.map(noteRow).join('')}</ul>`) : '') + c(L('متأخرة عن الاستحقاق', 'Overdue'), late) + (can('partner') ? c(L('روجعت ولم يوقعها الشريك', 'Reviewed, no partner sign-off'), part) : '');
    return head(L('قائمة المراجعة', 'Review queue'), L('كل ما يحتاج نظر المراجع في مكان واحد.', 'Everything that needs a reviewer in one place.'), can('review') && G('eng.status') !== 'archived' ? btn(L('ملاحظة مراجعة', 'Add review note'), 'r.new', { ic: 'plus' }) : '') + (body || empty(L('لا شيء ينتظر المراجعة', 'Nothing awaiting review'), L('تظهر الورقة هنا بعد توقيع المُعِدّ.', 'Papers appear here after the preparer signs.')));
  },
});

/* ---------- سجل النشاط ---------- */
let trail = null, tf = { u: '', q: '', n: 200 };
const FN = { cc: ['الاستنتاج', 'Conclusion'], so: ['توقيع', 'Sign-off'], att: ['مرفق', 'Attachment'], cm: ['تعليق', 'Comment'], lk: ['رابط', 'Link'], sm: ['العينة', 'Sample'], cg: ['جدول', 'Table'], g: ['جدول', 'Table'], ck: ['قائمة فحص', 'Checklist'], excluded: ['الاستبعاد', 'Exclusion'], as: ['المكلَّف', 'Assignee'], due: ['الاستحقاق', 'Due date'] };
const ENG = { mat: ['الأهمية النسبية', 'Materiality', 'materiality'], pm: ['أهمية الأداء', 'Performance materiality', 'materiality'], ct: ['حد التافه', 'Trivial threshold', 'materiality'], matlog: ['اعتماد الأهمية', 'Materiality approval', 'materiality'], bm: ['أساس الأهمية', 'Materiality benchmark', 'materiality'], bv: ['قيمة الأساس', 'Benchmark value', 'materiality'], mp: ['نسبة الأهمية', 'Materiality percentage', 'materiality'], pmp: ['نسبة أهمية الأداء', 'Performance percentage', 'materiality'], pmf: ['عوامل أهمية الأداء', 'Performance factors', 'materiality'], ctp: ['نسبة حد التافه', 'Trivial percentage', 'materiality'], sm: ['أهمية خاصة', 'Specific materiality', 'materiality'], year: ['السنة', 'Year'], period: ['نهاية الفترة', 'Period end'], fw: ['إطار التقرير', 'Framework'], ind: ['القطاع', 'Industry'], jur: ['الاختصاص', 'Jurisdiction'], partner: ['الشريك', 'Partner'], city: ['المدينة', 'City'], status: ['حالة الارتباط', 'Engagement status', 'completion'], rdate: ['تاريخ التقرير', 'Report date', 'completion'], eqreq: ['مراجعة الجودة', 'Quality review', 'completion'], eqr: ['مراجعة الجودة', 'Quality review', 'completion'], isarev: ['إصدار المعايير', 'Standards version', 'coverage'], reopened: ['إعادة الفتح', 'Reopening', 'completion'], archivedAt: ['وقت الأرشفة', 'Archive time', 'completion'] };
/** وصف مقروء لمفتاح العملية. */
export function describe(o) {
  const p = o.k.split('.'), h = p[0], ref = ['wp', 'wt'].includes(h) && (paper(unitOf(p[1])) ? unitOf(p[1]) : p[1]);
  if (ref) { const f = FN[p[2]] || FN[p[3]] || ['المحتوى', 'Content']; return [L(f[0], f[1]), href('paper', ref), `${dispOf(ref)} ${titleOf(ref)}`]; }
  if (h === 'st' || h === 'nt') return [L('إجراء', 'Procedure'), href('programme', procs[p[1]] ? `${procs[p[1]].src}~${procs[p[1]].sid}` : ''), T(procs[p[1]]?.tx || '').slice(0, 90)];
  if (h === 'rmm' || h === 'inh') return [L('تقييم مخاطر', 'Risk assessment'), href('risks'), areaBy[p[1]] ? L(areaBy[p[1]].ar, areaBy[p[1]].en) : p[1]]; if (h === 'doc') return [L('مستند', 'Document'), href('document', p[1]), templateBy[p[1]] ? L(templateBy[p[1]].ar, templateBy[p[1]].en) : p[1]];
  if (h === 'eng') { const fl = p[1] === 'app' && flags.find(x => x[0] === p[2]), e = ENG[p[1]]; return [L('بيانات الارتباط', 'Engagement data'), href(e?.[2] || 'setup'), fl ? T(fl[1]) : e ? L(e[0], e[1]) : '']; }
  if (h === 'req') return [L('تغطية المعايير', 'Standards coverage'), href('coverage', p[1]), `ISA ${p[1]}.${p[2]}`];
  if (h === 'tbv') return [L('إصدار الميزان', 'Trial balance version'), href('tb'), p[1] === 'active' ? L('الإصدار النشط', 'Active version') : L(`الإصدار ${p[1]}`, `Version ${p[1]}`)];
  const M = { f: ['ملاحظة', 'Finding', 'findings'], a: ['تسوية', 'Adjustment', 'adjustments'], r: ['ملاحظة مراجعة', 'Review note', 'review'], tbv: ['إصدار الميزان', 'Trial balance version', 'tb'], tbc: ['تبويب حساب', 'Account mapping', 'tb'], tbq: ['تبويب حساب', 'Account mapping', 'tb'], tba: ['مجال حساب', 'Account area', 'tb'], pbx: ['طلب مستند', 'Document request', 'requests'], iq: ['استفسار', 'Inquiry', 'inquiries'], coso: ['COSO', 'COSO', 'controls'], jet: ['اختبار القيود', 'Journal testing', 'jet'], eng: ['بيانات الارتباط', 'Engagement data', 'setup'], ml: ['خطاب الإدارة', 'Management letter', 'documents'] }[h];
  return M ? [L(M[0], M[1]), href(M[2]), h === 'f' || h === 'a' || h === 'r' ? G(`${h}.${p[1]}.title`) || G(`${h}.${p[1]}.desc`) || G(`${h}.${p[1]}.note`) || '' : p.slice(1).join(' ')] : [h, href(), p.slice(1).join(' ')];
}
const clock = t => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
/** يوم لكل بطاقة؛ والعمليات المتتالية المتشابهة لمستخدم واحد تُطوى في سطر واحد. */
function days(l) {
  const by = new Map(); for (const o of l) { const k = fmtDT(o.t).slice(0, 10), d = describe(o), g = by.get(k) || by.set(k, []).get(k), p = g.at(-1); if (p && p.u === o.u && p.d[0] === d[0] && Math.abs(p.t - o.t) < 36e5) p.l.push({ o, d }); else g.push({ u: o.u, t: o.t, d, l: [{ o, d }] }); }
  const line = ({ o, d }) => `<a href="${d[1]}">${esc(d[2] || d[0])}</a>${val(o.v) && !/^tbv.*hasob$/.test(o.k) ? ` <bdi class="mut">${esc(val(o.v))}</bdi>` : ''}`;
  return [...by].map(([k, gs]) => card(`<bdi>${esc(k)}</bdi>`, `<ul class="feed">${gs.map(g => `<li><time>${clock(g.t)}</time>${avatar(users.nameOf(g.u))}<div class="g"><b>${esc(users.nameOf(g.u))}</b> <span class="mut">${esc(g.d[0])}</span> ${g.l.length < 4 ? g.l.map(x => `<p>${line(x)}</p>`).join('') : fold(`ac:${g.t}:${g.u}:${g.d[0]}`, L(`عدد التعديلات: ${g.l.length}`, `${g.l.length} changes`), () => `<ul class="list">${g.l.map(x => `<li><time>${clock(x.o.t)}</time><span class="g">${line(x)}</span></li>`).join('')}</ul>`)}</div></li>`).join('')}</ul>`)).join('');
}
const val = v => v == null ? L('(حُذف)', '(removed)') : typeof v === 'object' ? v.u ? users.nameOf(v.u) : v.name || '' : typeof v === 'number' && v > 1e12 ? fmtDT(v) : typeof v === 'boolean' ? (v ? L('نعم', 'Yes') : L('لا', 'No')) : String(v).slice(0, 120);
page('activity', {
  needs: 'eng', title: () => L('سجل النشاط', 'Activity log'),
  async before() { trail = null; tf.n = 200; await saver.flush(); trail = await readTrail(app.eng.path); },
  html() {
    const l = (trail || []).filter(o => (!tf.u || o.u === tf.u) && (!tf.q || o.k.includes(tf.q) || describe(o).join(' ').includes(tf.q)));
    return head(L('سجل النشاط', 'Activity log'), L('كل تعديل بصاحبه ووقته. السجل يُضاف إليه فقط ولا يُعدَّل من البرنامج.', 'Every change with its author and time. The log is append-only.')) + `<div class="filters"><select data-act-ch="ac.f" data-f="u" aria-label="${L('المستخدم', 'User')}"><option value="">${L('كل المستخدمين', 'Everyone')}</option>${[...new Set((trail || []).map(o => o.u))].map(u => `<option value="${esc(u)}"${tf.u === u ? ' selected' : ''}>${esc(users.nameOf(u))}</option>`).join('')}</select><input type="search" data-act-ch="ac.f" data-f="q" value="${esc(tf.q)}" placeholder="${L('ورقة أو نوع', 'Paper or type')}" aria-label="${L('بحث', 'Search')}"></div>` + (l.length ? days(l.slice(0, tf.n)) + (l.length > tf.n ? btn(L(`عرض المزيد (${l.length - tf.n})`, `Show more (${l.length - tf.n})`), 'ac.more') : '') : empty(L('لا نشاط مطابق', 'No matching activity')));
  },
});
act({ 'ac.f': el => { tf[el.dataset.f] = el.value; app.redraw(); }, 'ac.more': () => { tf.n += 400; app.redraw(); } });
