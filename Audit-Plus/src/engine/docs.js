/**
 * محرك الخطابات والتقارير. يعيد كتلًا (عنوان/فقرة/بند/جدول) تُستخدم للعرض والطباعة و Word معًا.
 * الشروط: «؛» أو، «&» و، الذرات: x | !x | x=V|W | x!=V|W. الحقل الناقص يُحاط بعلامتي MISS.
 */
import { library, papers, templateBy, templates } from '../content/index.js';
import { L, T } from '../core/i18n.js';
import { fmt0, fnv, longDate, num, today } from '../core/util.js';

export const MISS = ['\u0001', '\u0002'];
export const DOC_STATUS = [['NS', 'لم يبدأ', 'Not started'], ['DR', 'مسودة', 'Draft'], ['RV', 'قيد المراجعة', 'In review'], ['FN', 'نهائي', 'Final']];
const varLabel = Object.fromEntries(templates.vars.map(v => [v[0], v[1]]));

export function option(get, id, o) {
  const def = (templateBy[id]?.opts || []).find(x => x[0] === o);
  return get(`doc.${id}.o.${o}`, null) ?? (o === 'jur' ? get('eng.jur', 'INT') : def ? def[3] : '');
}
export function test(expr, get) {
  if (!expr) return true;
  const on = v => !!v && v !== '0';
  return String(expr).split(';').some(c => c.split('&').every(a => {
    a = a.trim(); if (!a) return true;
    const m = /^(\w+)(!?=)(.*)$/.exec(a);
    if (m) return m[3].split('|').includes(String(get(m[1]) ?? '')) === (m[2] === '=');
    return a[0] === '!' ? !on(get(a.slice(1))) : on(get(a));
  }));
}
/** {شرط}نص{/} — العلامات المتجاورة تُجمع بـ «و». */
export function conditional(s, get) {
  const re = /(?<!\{)\{([^{}]*)\}(?!\})/g; let out = '', cur = null, last = 0, end = -1, m;
  while ((m = re.exec(s))) {
    if (cur === null || test(cur, get)) out += s.slice(last, m.index);
    const c = m[1].trim(); cur = c === '/' ? null : end === m.index && cur ? cur + '&' + c : c; last = end = re.lastIndex;
  }
  return cur === null || test(cur, get) ? out + s.slice(last) : out;
}
const LABEL = Symbol('label');
/** يمنع «شركة شركة …» حين يبدأ اسم المنشأة بكلمة شركة. */
const dedupe = s => s.replace(/شركة شركة(?=\s)/g, 'شركة');
export const fill = (s, vars) => dedupe(s.replace(/\{\{(\w+)\}\}/g, (_, k) => { const v = vars[k]; return v != null && String(v).trim() !== '' ? String(v) : MISS[0] + (vars[LABEL]?.[k] || varLabel[k] || k) + MISS[1]; }));
export const plain = s => String(s).replace(/\u0001([^\u0002]*)\u0002/g, '[$1]');

export function variables(ctx, id) {
  const { get, st, company, firm } = ctx, t = templateBy[id] || {}, jur = templates.jurisdictions[option(get, id, 'jur')] || templates.jurisdictions.INT;
  const v = { company, year: get('eng.year', ''), period: longDate(get('eng.period', '')), fw: get('eng.fw', ''), firm, om: get('eng.mat', ''), pm: get('eng.pm', ''), ct: get('eng.ct', ''), today: longDate(today()), stdname: jur[0], ethics: jur[1] };
  for (const f of templates.engFields) if (f[2] !== 'jur') { const x = get('eng.' + f[0], ''); v[f[0]] = f[2] === 'date' ? longDate(x || (f[0] === 'rdate' ? today() : '')) : x || f[3] || ''; }
  v[LABEL] = {}; for (const x of t.vars || []) { v[x[0]] = x[2] || ''; v[LABEL][x[0]] = x[1]; }
  if (ctx.firmaddr) v.firmaddr = ctx.firmaddr;
  const pre = `doc.${id}.v.`; for (const [k, x] of st.entries(pre)) v[k.slice(pre.length)] = x;
  return v;
}

/** ctx: {get, st, company, firm, m, mis, ledger, fs, areas, progress, ties} */
export function buildDoc(ctx, id) {
  const t = templateBy[id], opt = o => option(ctx.get, id, o), vars = variables(ctx, id), secs = [];
  for (const [sid, head0, paras, cond] of t.secs) {
    const m = /^\{([^{}]*)\}(.*)$/.exec(head0 || ''), head = m ? m[2] : head0 || '';
    if (!test(cond, opt) || (m && !test(m[1], opt))) continue;
    const auto = paras.some(p => /^\[\[[A-Z_]+\]\]$/.test(p.trim())), own = ctx.get(`doc.${id}.s.${sid}`, null);
    const text = paras.map(p => conditional(p, opt)).filter(p => p.trim()).join('\n\n');
    secs.push({ sid, head: plain(fill(conditional(head, opt), vars)), auto, edited: own != null, source: own ?? plain(fill(text, vars)), blocks: toBlocks(own ?? text, vars, ctx, id) });
  }
  return { id, t, vars, secs, missing: [...new Set(JSON.stringify(secs.map(s => s.blocks)).match(/\\u0001[^\\]*\\u0002/g) || [])].map(x => x.slice(6, -6)) };
}
function toBlocks(text, vars, ctx, id) {
  const out = [];
  for (const p0 of String(text).split(/\n{2,}|\n(?=- )/)) {
    const p = p0.trim(); if (!p) continue;
    const a = /^\[\[([A-Z_]+)\]\]$/.exec(p);
    if (a) { out.push(...(AUTO[a[1]]?.(ctx, id) || [])); continue; }
    out.push(p.startsWith('- ') ? { t: 'li', x: fill(p.slice(2), vars) } : { t: 'p', x: fill(p, vars) });
  }
  return out;
}

/* ---------- نقاط خطاب الإدارة ---------- */
export const ML_CATS = templates.mlCats, ML_FIELDS = templates.mlFields;
const CAT = Object.keys(ML_CATS), SEV = ['H', 'M', 'L'];
export const sevName = s => ({ H: L('مرتفعة', 'High'), M: L('متوسطة', 'Medium'), L: L('منخفضة', 'Low') }[s] || s);

export function letterPoints({ get, st, ties = [], cosoWeak = [] }) {
  const out = [], findings = st.records('f'), D = templates.mlDefaults, covered = new Set(findings.map(f => f.proc).filter(Boolean));
  const push = p => {
    const g = f => get(`ml.${p.key}.${f}`, null);
    for (const f of [...ML_FIELDS.map(x => x[0]), 'cat', 'sev', 'title']) { const v = g(f); if (v != null) p[f] = v; }
    for (const f of ['crit', 'eff', 'rec']) p[f] ||= D[f][p.cat] || '';
    const inc = g('inc'); p.inc = inc == null ? p.on !== false : !!inc && inc !== '0'; p.ord = num(g('ord')); out.push(p);
  };
  for (const f of findings) {
    if (f.status === 'Cleared') continue;
    const ty = f.type || '', cat = /Significant/i.test(ty) ? 'SD' : /Control/i.test(ty) ? 'CD' : /Compliance/i.test(ty) ? 'NC' : 'OT';
    push({ key: 'f-' + f.id, src: ['finding', f.id], cat, sev: f.sev || 'M', title: String(f.title || String(f.desc || '').split(/[.\n،]/)[0]).slice(0, 90), cond: f.desc || '', crit: f.crit, cause: f.cause, eff: f.eff, rec: f.rec, mr: f.mr, owner: f.owner, due: f.due, amt: f.amt, ref: f.ref, on: !/Misstatement/i.test(ty) });
  }
  for (const p of library.procedures) if (get('st.' + p.id, '') === 'EX' && !covered.has(p.id)) {
    const ctl = ['TOC', 'ITGC'].includes(p.t), note = get('nt.' + p.id, '');
    push({ key: 'ex-' + p.id, src: ['proc', p.id], cat: ctl ? 'CD' : 'OT', sev: p.lv || 'M', title: (ctl ? 'استثناء في اختبار رقابة: ' : 'استثناء في إجراء: ') + p.tx.replace(/^\[[^\]]*\]\s*/, '').slice(0, 80), cond: `نتج عن تنفيذ الإجراء «${p.tx}» استثناء. ${note}`.trim(), ref: String(p.wp || '').split(/[,\s]/)[0] });
  }
  for (const [k, v] of st.entries('wp.')) {
    const m = v === 'N' && /^wp\.([^.]+)\.ck\.([^.]+)$/.exec(k), w = m && papers[m[1]]; if (w?.k !== 'icq') continue;
    const q = (w.it || []).find(x => fnv(x) === m[2]); if (!q) continue;
    const c = get(`wp.${m[1]}.ckc.${m[2]}`, '');
    push({ key: `ck-${m[1]}-${m[2]}`, src: ['paper', m[1]], cat: 'CD', sev: 'M', title: 'إجابة «لا» في استبيان الرقابة ' + m[1], cond: `السؤال: «${q}» — الإجابة: لا.${c ? ' التعليق: ' + c : ''}`, ref: m[1] });
  }
  for (const r of cosoWeak) push({ key: 'coso-' + r.n, src: ['paper', 'B340'], cat: r.sev === 'S' ? 'SD' : 'CD', sev: r.sev === 'S' ? 'H' : 'M', title: 'مبدأ COSO رقم ' + r.n + ': ' + r.p.ar, cond: get(`coso.${r.n}.nt`, '') || `لم يتحقق المبدأ «${r.p.ar}» بصورة كاملة.`, ref: 'B340', on: !!r.decided });
  for (const d of ties) push({ key: 'tb-' + d.ref, src: ['paper', d.ref], cat: 'OT', sev: d.status === 'bad' ? 'H' : 'M', title: 'فرق غير مطابق: ' + d.label, cond: `يوجد فرق قدره ${fmt0(d.diff)} بين المحتسب (${fmt0(d.a)}) والمقابل (${fmt0(d.b)}) في ${d.name}.`, ref: d.ref, on: false });
  return out.sort((a, b) => a.ord - b.ord || CAT.indexOf(a.cat) - CAT.indexOf(b.cat) || SEV.indexOf(a.sev) - SEV.indexOf(b.sev) || num(b.amt) - num(a.amt));
}

export const PRIOR_STATUS = [['NI', 'لم يُنفذ', 'Not implemented'], ['PI', 'نُفذ جزئيًا', 'Partly implemented'], ['IM', 'نُفذ', 'Implemented'], ['NA', 'لم يعد ينطبق', 'No longer applicable']];
export const priorPoints = st => [...st.entries('mlp.')].filter(([k, v]) => /^mlp\.[^.]+$/.test(k) && v).map(([k, v]) => ({ id: k.slice(4), ...v }));

const table = (head, rows) => ({ t: 'table', head, rows }), P = x => ({ t: 'p', x }), LI = x => ({ t: 'li', x });
const points = c => c.points().filter(p => p.inc);
function pointBlocks(c, list, resp) {
  if (!list.length) return [P('لا توجد ملاحظات للإبلاغ عنها.')];
  const out = []; let n = 0;
  for (const cat of CAT) {
    const l = list.filter(p => p.cat === cat); if (!l.length) continue;
    out.push({ t: 'h', x: ML_CATS[cat][0] });
    for (const p of l) {
      out.push({ t: 'h4', x: `${++n}. ${p.title} (${sevName(p.sev)})` });
      for (const f of ML_FIELDS) if ((resp || f[0] !== 'mr') && p[f[0]]) out.push({ t: 'p', b: f[1].replace(/ \(.*\)$/, ''), x: String(p[f[0]]) });
      if (p.ref) out.push({ t: 'p', b: 'المرجع', x: p.ref + (p.amt ? ` — المبلغ: ${p.amt}` : '') });
    }
  }
  return out;
}
const AUTO = {
  ML_POINTS: (c, id) => pointBlocks(c, points(c), option(c.get, id, 'resp') !== '0'),
  ML_SIG: c => pointBlocks(c, points(c).filter(p => p.cat === 'SD'), true),
  ML_CTRL: c => pointBlocks(c, points(c).filter(p => p.cat === 'SD' || p.cat === 'CD'), true),
  ML_SUMMARY: c => { const l = points(c), r = CAT.map(k => [ML_CATS[k][0], ...SEV.map(s => l.filter(p => p.cat === k && p.sev === s).length)]).filter(x => x[1] + x[2] + x[3]); return r.length ? [table(['الفئة', 'مرتفعة', 'متوسطة', 'منخفضة', 'الإجمالي'], r.map(x => [...x, x[1] + x[2] + x[3]]))] : [P('لم تُحدد ملاحظات للإبلاغ عنها.')]; },
  ML_PRIOR: c => { const l = priorPoints(c.st); return l.length ? [table(['#', 'ملاحظة السنة السابقة', 'التوصية', 'الوضع الحالي'], l.map((x, i) => [i + 1, x.cond || '', x.rec || '', PRIOR_STATUS.find(o => o[0] === c.get(`mlp.${x.id}.st`, 'NI'))[1]]))] : [P('لا توجد ملاحظات مرحّلة من السنة السابقة.')]; },
  AJE_TABLE: c => { const l = c.st.records('a'); return l.length ? [table(['#', 'البيان', 'الحسابات', 'المبلغ', 'النوع', 'الحالة'], l.map(a => [a.no, a.desc || '', c.accountsText(a), fmt0(c.size(a)), T(TYPE[a.type] || a.type || ''), ADJ[a.adj] || 'مقترحة']))] : [P('لا توجد تسويات مسجلة.')]; },
  AJE_EVAL: c => { const { net, status, loose, looseTotal } = c.mis; return [table(['الأثر الصافي للتحريفات غير المصححة', 'المبلغ'], [['الربح', fmt0(net.profit)], ['الأصول', fmt0(net.assets)], ['الالتزامات', fmt0(net.liabilities)], ['حقوق الملكية', fmt0(net.equity)], ...(loose.length ? [['تحريفات بلا قيد (قيمة مطلقة)', fmt0(looseTotal)]] : []), ['الأهمية النسبية', fmt0(c.m.om)], ['أهمية الأداء', fmt0(c.m.pm)]]), P({ none: 'لا توجد تحريفات غير مصححة.', ok: 'التحريفات غير المصححة، منفردة ومجتمعة، دون أهمية الأداء.', near: 'التحريفات غير المصححة تتجاوز أهمية الأداء ولا تتجاوز الأهمية النسبية؛ يلزم تقييم خطر التحريفات غير المكتشفة.', over: 'التحريفات غير المصححة تتجاوز الأهمية النسبية؛ يلزم التصحيح أو تعديل الرأي وفق ISA 705.' }[status])]; },
  ENG_STATUS: c => { const p = c.progress(); return [LI(`أوراق العمل المنطبقة: ${p.total}، أُعد منها ${p.prepared}، وروجع ${p.reviewed}.`), LI(`الملاحظات المسجلة: ${c.st.records('f').length}، والتسويات: ${c.st.records('a').length}.`)]; },
  OPEN_ITEMS: c => { const rn = c.st.records('r').filter(r => r.status !== 'Cleared'), fo = c.st.records('f').filter(f => ['Open', 'Management Responded'].includes(f.status || 'Open')); return [LI(`ملاحظات مراجعة مفتوحة: ${rn.length}`), LI(`ملاحظات أو استثناءات مفتوحة: ${fo.length}`), LI('مستندات غير نهائية: ' + (templates.items.filter(t => ['DR', 'RV'].includes(c.get(`doc.${t.id}.st`, ''))).map(t => t.ar).join('، ') || 'لا يوجد'))]; },
  OPINION: c => { const op = option(c.get, 'audrep', 'op'), o = templateBy.audrep.opts.find(x => x[0] === 'op'); return [P('نوع الرأي المختار في تقرير مراقب الحسابات: ' + (o[2].find(x => x[0] === op)?.[1] || op))]; },
  CTRL_TABLE: c => { const g = new Map(); for (const p of library.procedures) if (p.t === 'TOC' || p.t === 'ITGC') { const k = p.src === 'itc' ? 'الرقابة العامة لتقنية المعلومات' : p.sn; if (!g.has(k)) g.set(k, [k, 0, 0, 0]); const r = g.get(k), s = c.get('st.' + p.id, 'NS'); r[1]++; if (['CP', 'RV', 'CL', 'NA'].includes(s)) r[2]++; if (s === 'EX') r[3]++; } return [table(['الدورة', 'اختبارات الرقابة', 'المكتمل', 'الاستثناءات'], [...g.values()])]; },
  TB_ANALYTICS: c => { if (!c.fs) return [P(`${MISS[0]}لم يُستورد ميزان المراجعة بعد${MISS[1]}`)]; const row = (n, v) => [n, fmt0(v.cy), v.py == null ? '—' : fmt0(v.py), v.py == null ? '—' : fmt0(v.cy - v.py), v.py ? ((v.cy - v.py) / Math.abs(v.py) * 100).toFixed(1) + '%' : '—']; return [table(['البند', 'الحالي', 'السابق', 'التغير', '%'], [row('إجمالي الأصول', c.fs.assets()), row('إجمالي المطلوبات', c.fs.liabilities()), row('حقوق الملكية', c.fs.equity()), row('الإيرادات', c.fs.group('PL', 'الإيرادات')), row('صافي الربح', c.fs.total('PL'))])]; },
};
export const TYPE = { Factual: 'فعلي', Judgmental: 'حكمي', Projected: 'مُسقَط' };
export const ADJ = { Proposed: 'مقترحة', Adjusted: 'مسجلة', 'Unadjusted (Passed)': 'غير مصححة' };

/** ISA 705: الطبيعة × الانتشار. */
export const opinionFor = (nature, extent) => ({ M: ['U', 'Q', 'A'], S: ['U', 'Q', 'D'] })[nature][extent];

/** خطابات النماذج القديمة تستخدم {firm} و{company}. */
export const fillLetter = (text, v) => text.replace(/\{(\w+)\}/g, (_, k) => v[k] ? String(v[k]) : '__________');
