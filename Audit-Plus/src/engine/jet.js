/** اختبار قيود اليومية آليًا (ISA 240.33): اكتمال المجتمع، مؤشرات لكل قيد، وقانون بنفورد. يعمل داخل Worker. */
import { addDays, normAr, num, parseDate, parseNum, round2, words } from '../core/util.js';

export const JET_FIELDS = [['entry', 'رقم القيد', 'Entry no.', 1], ['date', 'تاريخ القيد', 'Entry date', 1], ['pdate', 'تاريخ الإدخال / الترحيل', 'Posted on'], ['acct', 'كود الحساب', 'Account code', 1], ['aname', 'اسم الحساب', 'Account name'], ['desc', 'البيان', 'Description'], ['dr', 'مدين', 'Debit'], ['cr', 'دائن', 'Credit'], ['amt', 'المبلغ (موجب مدين / سالب دائن)', 'Amount (signed)'], ['user', 'المستخدم', 'User'], ['src', 'المصدر / نوع القيد', 'Source / type']];
export const JET_TESTS = [
  ['unbal', 'قيود غير متوازنة', 'Unbalanced entries'], ['afterpe', 'بتاريخ أو ترحيل بعد نهاية الفترة', 'Dated or posted after period end'], ['nearpe', 'قرب نهاية الفترة وفوق حد الضآلة', 'Near period end, above trivial'],
  ['weekend', 'في أيام العطلة الأسبوعية', 'Posted at weekends'], ['round', 'مبالغ مقربة (10,000 فأكثر)', 'Round amounts (10,000+)'], ['rare', 'على حسابات نادرة الاستخدام', 'To seldom-used accounts'],
  ['kw', 'كلمات دالة في البيان', 'Keywords in description'], ['nodesc', 'بلا بيان', 'No description'], ['dup', 'سطور مكررة', 'Duplicate lines'], ['user', 'مستخدم غير معتاد أو غير مصرح', 'Unusual or unauthorised user'],
  ['thresh', 'أقل بقليل من حد الاعتماد', 'Just below approval limit'], ['manbig', 'يدوية تتجاوز أهمية الأداء', 'Manual, above performance materiality'],
  ['revpair', 'إيراد مقابل حساب غير معتاد', 'Revenue against an unusual account'],
];
const KW = {
  entry: ['رقم القيد', 'رقم السند', 'القيد', 'السند', 'journal no', 'je no', 'entry no', 'journal', 'voucher', 'document no', 'entry', 'je'], date: ['تاريخ القيد', 'تاريخ السند', 'التاريخ', 'posting date', 'gl date', 'effective date', 'date'],
  pdate: ['تاريخ الادخال', 'تاريخ الترحيل', 'تاريخ الانشاء', 'entered on', 'entry date', 'created on', 'posted on', 'system date'], acct: ['كود الحساب', 'رقم الحساب', 'account code', 'gl account', 'account no', 'الحساب', 'account'],
  aname: ['اسم الحساب', 'account name', 'account description'], desc: ['البيان', 'الوصف', 'الشرح', 'description', 'narration', 'memo'], dr: ['مدين', 'debit', 'dr'], cr: ['داين', 'credit', 'cr'], amt: ['المبلغ', 'amount', 'value'],
  user: ['المستخدم', 'المدخل', 'created by', 'entered by', 'prepared by', 'posted by', 'user'], src: ['المصدر', 'نوع القيد', 'source', 'journal type', 'module', 'type'],
};
for (const k in KW) KW[k] = KW[k].map(normAr);
export function detectJetColumns(headers) {
  const H = headers.map(normAr), m = {}, used = new Set(), ord = ['pdate', 'aname', 'entry', 'date', 'acct', 'desc', 'user', 'src', 'dr', 'cr', 'amt'];
  for (const test of [(h, k) => h === k, (h, k) => k.length > 2 && h.includes(k)]) for (const f of ord) if (m[f] == null) for (const k of KW[f]) { const i = H.findIndex((h, j) => !used.has(j) && test(h, k)); if (i >= 0) { m[f] = i; used.add(i); break; } }
  return m;
}

export function benford(values) {
  const c = Array(10).fill(0); let n = 0;
  for (const v of values) { const a = Math.abs(v); if (a < 10) continue; c[+String(a.toExponential())[0]]++; n++; }
  if (n < 300) return { n, ok: false };
  const rows = []; let mad = 0;
  for (let d = 1; d <= 9; d++) { const e = Math.log10(1 + 1 / d), o = c[d] / n; mad += Math.abs(o - e) / 9; rows.push({ d, n: c[d], o, e, z: Math.abs(o - e) / Math.sqrt(e * (1 - e) / n) }); }
  return { n, ok: true, mad, conf: mad < 0.006 ? 'close' : mad < 0.012 ? 'acceptable' : mad < 0.015 ? 'marginal' : 'non', rows };
}

const FLAG_WORDS = /(تسوي|عكس|تصحيح|خطا|موقت|معلق|اقفال|ادخال يدوي|adjust|revers|correct|error|suspense|temp|plug|\btest|misc|override|manual)/;
const MANUAL = /(يدوي|manual|\bgj\b|general journal|عامه|^jv)/;

/** opt: {period, ct, pm, weekend:'5,6', limit, users, nearDays}; tb: [{code,name,mv}]؛ kinds: كود ← 'rev'|'ok'|… */
export function runJet({ rows, header, map, opt, tb, kinds = {} }) {
  const lines = [], cell = (r, f) => map[f] == null ? null : r[map[f]], txt = (r, f) => String(cell(r, f) ?? '').trim();
  for (let i = header + 1; i < rows.length; i++) {
    const r = rows[i] || []; if (!r.some(c => c != null && String(c).trim() !== '')) continue;
    const n = f => { const v = parseNum(cell(r, f)); return Number.isFinite(v) ? v : 0; };
    lines.push({ e: txt(r, 'entry'), d: parseDate(cell(r, 'date')), pd: parseDate(cell(r, 'pdate')), a: txt(r, 'acct').replace(/\.0$/, ''), ds: txt(r, 'desc'), u: txt(r, 'user'), s: txt(r, 'src'), amt: round2(map.amt != null ? n('amt') : n('dr') - n('cr')) });
  }
  const E = new Map(), use = new Map(), byUser = new Map(), seen = new Map(), lineKey = l => `${l.d}|${l.a}|${l.amt}|${normAr(l.ds)}`;
  for (const l of lines) {
    let x = E.get(l.e); if (!x) E.set(l.e, x = { e: l.e, d: l.d, pd: l.pd, u: l.u, s: l.s, ds: l.ds, dr: 0, cr: 0, lines: [], flags: new Set() });
    x.lines.push(l); if (l.amt > 0) x.dr += l.amt; else x.cr -= l.amt; x.ds ||= l.ds;
    const k = lineKey(l); if (!seen.has(k)) seen.set(k, new Set()); seen.get(k).add(l.e);
  }
  for (const x of E.values()) { for (const a of new Set(x.lines.map(l => l.a))) use.set(a, (use.get(a) || 0) + 1); byUser.set(x.u, (byUser.get(x.u) || 0) + 1); }
  const wk = new Set(words(opt.weekend).map(Number)), limit = num(opt.limit), auth = new Set(String(opt.users || '').split(/[,،\n]+/).map(normAr).filter(Boolean)), pe = opt.period || '', near = pe ? addDays(pe, -(num(opt.nearDays) || 5)) : '', ct = opt.ct || 0, pm = opt.pm || 0;
  const counts = Object.fromEntries(JET_TESTS.map(t => [t[0], 0])), listed = Object.fromEntries(JET_TESTS.map(t => [t[0], []]));
  for (const x of E.values()) {
    const big = Math.max(x.dr, x.cr), flag = (id, on) => { if (on) { x.flags.add(id); counts[id]++; if (listed[id].length < 1000) listed[id].push(x.e); } };
    flag('unbal', Math.abs(x.dr - x.cr) > 0.5);
    flag('weekend', x.d && wk.has(new Date(x.d + 'T12:00:00').getDay()));
    flag('afterpe', pe && ((x.d && x.d > pe) || (x.pd && x.pd > pe)));
    flag('nearpe', pe && x.d && x.d <= pe && x.d >= near && big >= ct);
    flag('round', x.lines.some(l => Math.abs(l.amt) >= 10000 && Math.abs(l.amt) % 1000 === 0));
    flag('rare', big >= ct && x.lines.some(l => use.get(l.a) < 3));
    flag('kw', FLAG_WORDS.test(x.lines.map(l => normAr(l.ds)).join(' ')));
    flag('nodesc', !x.ds);
    flag('dup', x.lines.some(l => seen.get(lineKey(l)).size > 1));
    flag('user', x.u && (auth.size ? !auth.has(normAr(x.u)) : byUser.get(x.u) <= Math.max(2, E.size * 0.002)));
    flag('thresh', limit && x.lines.some(l => Math.abs(l.amt) >= limit * 0.95 && Math.abs(l.amt) < limit));
    flag('manbig', pm && big >= pm && MANUAL.test(normAr(x.s)));
    /* الإيراد يقابله عادة عملاء أو نقدية أو ضريبة أو إيراد مؤجل */
    flag('revpair', x.lines.some(l => l.amt < 0 && kinds[l.a] === 'rev') && x.lines.some(l => l.amt > 0 && kinds[l.a] === 'odd'));
  }
  let complete = null;
  if (tb?.length) {
    const mv = new Map(); for (const l of lines) mv.set(l.a, (mv.get(l.a) || 0) + l.amt);
    const diffs = [], codes = new Set(tb.map(r => r.code));
    for (const r of tb) { const j = round2(mv.get(r.code) || 0); if (Math.abs(r.mv - j) > 0.5) diffs.push({ a: r.code, n: r.name, tb: r.mv, je: j, d: round2(j - r.mv) }); }
    for (const [a, v] of mv) if (!codes.has(a) && Math.abs(v) > 0.5) diffs.push({ a, n: '', tb: 0, je: round2(v), d: round2(v) });
    diffs.sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
    complete = { ok: !diffs.length, n: diffs.length, diffs: diffs.slice(0, 500) };
  }
  const flagged = [...E.values()].filter(x => x.flags.size).sort((a, b) => b.flags.size - a.flags.size || Math.max(b.dr, b.cr) - Math.max(a.dr, a.cr));
  return {
    lines: lines.length, entries: E.size, counts, tests: Object.fromEntries(JET_TESTS.map(([id]) => [id, { count: counts[id], entries: listed[id] }])), benford: benford(lines.map(l => l.amt)), completeness: complete, flaggedTotal: flagged.length,
    flagged: flagged.slice(0, 5000).map(x => ({ e: x.e, d: x.d, pd: x.pd, u: x.u, s: x.s, ds: x.ds, dr: round2(x.dr), cr: round2(x.cr), n: x.lines.length, flags: [...x.flags], accts: [...new Set(x.lines.map(l => l.a))].slice(0, 8) })),
  };
}
