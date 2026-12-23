/** تبويب الحسابات: من نص حر أو اسم حساب إلى (قائمة، بند، تصنيف فرعي، إيضاح) وخط قائمة مالية. */
import { classification as C } from '../content/index.js';
import { normAr } from '../core/util.js';

const noAl = s => s.replace(/(^| )(ال|لل)(?=\S{3})/g, '$1');
const tax = C.taxonomy.map((x, i) => ({ ...x, i, nn: normAr(x.n), nu: normAr(x.u), ng: normAr(x.g), kwn: x.kw.map(normAr) }));
for (const [line, kws] of C.extraKeywords) for (const x of tax) if (x.line === line) x.kwn.push(...kws.map(normAr));
for (const x of tax) x.kwn = [...new Set([...x.kwn, x.nn].map(noAl))].filter(k => k.length > 1);
export const taxonomy = tax;
export const statements = C.statements;
export const groupOrder = C.order;

function normStatement(s) {
  const h = normAr(s);
  if (!h) return '';
  if (/شامل|oci|comprehensive/.test(h)) return 'OCI';
  if (/مركز|ميزانيه|sfp|balance sheet|financial position/.test(h)) return 'SFP';
  if (/حقوق|equity|soce|تغير|^eq$/.test(h)) return 'EQ';
  if (/دخل|ارباح|خسائر|income|profit|p&l|^pl$|اداء/.test(h)) return 'PL';
  return '';
}
function normGroup(st, txt) {
  const h = normAr(txt), list = C.order[st] || [];
  if (!h) return '';
  const exact = list.find(g => normAr(g) === h);
  if (exact) return exact;
  if (st === 'SFP') {
    const nc = /غير متداول|طويل|non.?current|long/.test(h);
    if (/التزام|مطلوب|خصوم|liabilit/.test(h)) return nc ? 'مطلوبات غير متداولة' : 'مطلوبات متداولة';
    if (/حقوق|equity|راس/.test(h) && !/اصول|موجودات|assets/.test(h)) return 'حقوق ملكية';
    if (/اصول|موجودات|assets|متداول|current|طويل|قصير/.test(h)) return nc ? 'موجودات غير متداولة' : 'موجودات متداولة';
  }
  if (st === 'PL') {
    if (/ضريب|زكا|tax/.test(h)) return 'ضريبة الدخل';
    if (/اخر|تمويل|other|financ/.test(h)) return 'إيرادات ومصروفات أخرى';
    if (/تكلف|cost of/.test(h)) return 'تكلفة المبيعات';
    if (/ايراد|مبيعات|revenue|sales/.test(h)) return 'الإيرادات';
    if (/تشغيل|اداري|عمومي|بيع|مصروف|operating|admin|selling|expens/.test(h)) return 'المصروفات التشغيلية';
  }
  if (st === 'OCI') return /لن يعاد|not be/.test(h) ? list[0] : /يعاد|may be|will be/.test(h) ? list[1] : '';
  if (st === 'EQ') return list[0];
  return '';
}

const memo = new Map();
/** يحوّل أي صياغة تبويب إلى {st,g,u,n,line} أو null. */
export function resolveClass([st0, g0, u0, n0]) {
  const key = [st0, g0, u0, n0].join('\u0001');
  if (memo.has(key)) return memo.get(key);
  let st = C.order[st0] ? st0 : normStatement(st0), g = normGroup(st || 'SFP', g0);
  const u = String(u0 || '').trim(), n = String(n0 || '').trim(), nu = normAr(u), nn = normAr(n);
  const fits = x => (!st || x.st === st || (st === 'EQ' && x.st === 'SFP')) && (!g || x.g === g);
  let m = tax.find(x => x.st === st && x.g === g && x.nu === nu && x.nn === nn);
  if (!m && nn) m = tax.find(x => fits(x) && x.nn === nn) || (!st && tax.find(x => x.nn === nn));
  if (!m && nu) m = tax.find(x => fits(x) && x.nu === nu);
  if (!m && nn.length > 3) m = tax.find(x => fits(x) && x.nn.length > 3 && (nn.includes(x.nn) || x.nn.includes(nn)));
  if (!m && nu.length > 3) m = tax.find(x => fits(x) && x.nu.length > 3 && (nu.includes(x.nu) || x.nu.includes(nu)));
  if (m) { if (!st || st === 'EQ') st = m.st; g ||= m.g; }
  const r = st && g ? { st, g, u: u || m?.u || g, n: n || '', line: m?.line || C.defaultLine[st + '|' + g] || C.defaultLine[st + '|*'] || '' } : null;
  if (memo.size > 50000) memo.clear();
  memo.set(key, r);
  return r;
}

const FALLBACK = [[/^1/, 'SFP', ['موجودات متداولة', 'موجودات غير متداولة']], [/^2/, 'SFP', ['مطلوبات متداولة', 'مطلوبات غير متداولة']], [/^3/, 'SFP', ['حقوق ملكية']], [/^4/, 'PL', ['الإيرادات', 'إيرادات ومصروفات أخرى']], [/^[5-9]/, 'PL', ['المصروفات التشغيلية', 'تكلفة المبيعات', 'إيرادات ومصروفات أخرى', 'ضريبة الدخل']]];

/**
 * دليل الحسابات قد يتبع ترقيمًا مختلفًا عن (1 أصول، 2 التزامات…)؛ لا نستخدم الترقيم إلا إذا أيّدته الأسماء.
 */
export function chartFollowsConvention(rows) {
  let ok = 0, n = 0;
  for (const r of rows) { const s = suggest(r, false); if (!s || s.score < 6) continue; const f = FALLBACK.find(x => x[0].test(r.code)); if (!f) continue; n++; if (f[1] === s.c.st && f[2].includes(s.c.g)) ok++; }
  return n >= 5 && ok / n > 0.7;
}

/** اقتراح تبويب من اسم الحساب ورصيده. يعيد {c, score 0..10, why} أو null. */
export function suggest(r, convention = false) {
  const name = ' ' + noAl(normAr(`${r.name || ''} ${r.nameEn || ''}`)) + ' ';
  const fb = convention ? FALLBACK.find(x => x[0].test(r.code)) : null;
  let best = null;
  for (const x of tax) {
    if (x.st === 'EQ' || x.st === 'OCI') { if (!/شامل|comprehensive|اعاده تقييم|توزيعات ارباح|dividend/.test(name)) continue; }
    let s = 0;
    for (const k of x.kwn) {
      const at = name.indexOf(k); if (at < 0) continue;
      const whole = /\s/.test(name[at - 1] ?? ' ') || name[at - 1] === 'و';
      const v = (whole ? 3 : 1) + Math.min(5, k.length / 3) + (k.includes(' ') ? 2 : 0) + (at <= 1 ? 1 : 0);
      if (v > s) s = v;
    }
    if (!s) continue;
    if (fb) s += fb[1] === x.st && fb[2].includes(x.g) ? 3 : -5;
    /* الرصيد يرجّح الجهة: مدين للأصول والمصروفات، ودائن لغيرها */
    const debit = x.st === 'PL' ? !/الإيرادات/.test(x.g) && !/ايراد|ارباح|income/.test(x.nn) : /موجودات/.test(x.g);
    const contra = /مجمع|مخصص|مردود|خصم مسموح|خزينه|مسحوبات|خسائر مرحله|accum|allowance|treasury|drawing/.test(name);
    if (Math.abs(r.cb) > 0.5 && !contra) s += (r.cb > 0) === debit ? 1.5 : -2;
    if (!best || s > best.score) best = { x, score: s };
  }
  if (best && best.score >= 3) { const { x, score } = best; return { c: { st: x.st, g: x.g, u: x.u, n: x.n, line: x.line }, score: Math.min(10, score) }; }
  if (fb && Math.abs(r.cb) > 0) {
    const g = fb[2][0], x = tax.find(t => t.st === fb[1] && t.g === g && t.line === C.defaultLine[fb[1] + '|' + g]) || tax.find(t => t.st === fb[1] && t.g === g);
    return { c: { st: x.st, g, u: x.u, n: x.n, line: x.line }, score: 2 };
  }
  return null;
}

/** إشارة العرض: الأصول مدينة موجبة، وما عداها دائن موجب. */
export const viewSign = (st, g) => st === 'SFP' && /موجودات/.test(g) ? 1 : -1;
