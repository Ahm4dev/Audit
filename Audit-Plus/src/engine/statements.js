/** القوائم المالية من الميزان المبوّب: مركز مالي، دخل (IFRS 18 أو IAS 1)، دخل شامل، حقوق ملكية، تدفقات. */
import { viewSign, groupOrder } from './classify.js';

const add = (a, b) => ({ cy: a.cy + b.cy, py: a.py == null ? null : a.py + (b.py || 0) });
export const EQUITY_COLS = [['cap', 'رأس المال', 'Share capital'], ['prem', 'علاوة وأسهم خزينة', 'Premium & treasury'], ['res', 'احتياطيات', 'Reserves'], ['oci', 'احتياطي الدخل الشامل', 'OCI reserve'], ['re', 'أرباح مرحلة', 'Retained earnings'], ['nci', 'حقوق غير مسيطرة', 'NCI']];
const EQ_COL = { cap: 'cap', shp: 'prem', trs: 'prem', res: 'res', ocires: 'oci', re: 're', nci: 'nci' };

export function buildStatements(ledger) {
  const S = { SFP: new Map(), PL: new Map(), OCI: new Map(), EQ: new Map() };
  const hasPy = st => ledger.hasPrior && (!ledger.priorPartial || st === 'SFP');
  for (const x of ledger.rows) {
    if (!x.c || !S[x.c.st]) continue;
    const { st, g, line } = x.c, sg = viewSign(st, g), u = x.c.u || g;
    if (!S[st].has(g)) S[st].set(g, new Map());
    const m = S[st].get(g);
    if (!m.has(u)) m.set(u, { u, g, st, line, cy: 0, py: hasPy(st) ? 0 : null, rows: [] });
    const n = m.get(u);
    n.cy += x.cy * sg; if (n.py != null) n.py += (x.py || 0) * sg;
    n.rows.push({ x, cy: x.cy * sg, py: x.py == null ? null : x.py * sg });
  }
  const zero = st => ({ cy: 0, py: hasPy(st) ? 0 : null });
  const fs = {
    S, hasPy, ledger,
    groups(st) { const o = groupOrder[st] || []; return [...o.filter(g => S[st].has(g)), ...[...S[st].keys()].filter(g => !o.includes(g))]; },
    items(st, g) { return [...(S[st].get(g)?.values() || [])].sort((a, b) => Math.abs(b.cy) - Math.abs(a.cy)); },
    group(st, g) { return fs.items(st, g).reduce(add, zero(st)); },
    total(st) { return fs.groups(st).reduce((s, g) => add(s, fs.group(st, g)), zero(st)); },
    /** مجموع خطوط بإشارة العرض؛ يعمل على مستوى الحساب لأن البند قد يجمع أكثر من خط. */
    lines(st, ids) { let r = zero(st); for (const m of S[st].values()) for (const n of m.values()) for (const y of n.rows) if (ids.includes(y.x.c.line)) r = add(r, y); return r; },
    assets() { return fs.groups('SFP').filter(g => /موجودات/.test(g)).reduce((s, g) => add(s, fs.group('SFP', g)), zero('SFP')); },
    liabilities() { return ['مطلوبات غير متداولة', 'مطلوبات متداولة'].reduce((s, g) => add(s, fs.group('SFP', g)), zero('SFP')); },
    /** حقوق الملكية شاملة نتيجة العام غير المقفلة. سنة المقارنة من أول المدة تكون بعد الإقفال. */
    equity() {
      const base = fs.group('SFP', 'حقوق ملكية'), r = ['PL', 'OCI', 'EQ'].map(st => fs.total(st));
      return { cy: base.cy + r.reduce((s, x) => s + x.cy, 0), py: base.py == null ? null : base.py + r.reduce((s, x) => s + (x.py || 0), 0) };
    },
    difference() { const a = fs.assets(), e = fs.equity(), l = fs.liabilities(); return { cy: a.cy - e.cy - l.cy, py: a.py == null ? null : a.py - e.py - l.py }; },
  };
  /* ترقيم الإيضاحات ثابت الترتيب عبر كل القوائم */
  fs.notes = new Map(); let i = 0;
  for (const st of ['SFP', 'PL', 'OCI', 'EQ']) for (const g of fs.groups(st)) for (const n of fs.items(st, g)) fs.notes.set(n, ++i);
  return fs;
}

/* ---------- IFRS 18 ---------- */

export const I18_CATS = [['op', 'التشغيل', 'Operating'], ['inv', 'الاستثمار', 'Investing'], ['fin', 'التمويل', 'Financing'], ['tax', 'ضرائب الدخل والزكاة', 'Income taxes'], ['disc', 'العمليات المتوقفة', 'Discontinued operations']];
const I18_DEFAULT = { fininc: 'inv', assoc: 'inv', fincost: 'fin', taxx: 'tax' };
const MOVABLE = ['fxfv', 'nonop', 'fininc', 'assoc', 'fincost'];
export const i18Options = line => line === 'taxx' ? ['tax'] : MOVABLE.includes(line) ? ['op', 'inv', 'fin', 'disc'] : ['op', 'disc'];
export const i18Category = (line, get) => { const o = get('i18.cat.' + line, ''); return o && i18Options(line).includes(o) ? o : I18_DEFAULT[line] || 'op'; };

export function ifrs18(fs, get) {
  const cats = Object.fromEntries(I18_CATS.map(c => [c[0], new Map()])), z = () => ({ cy: 0, py: fs.hasPy('PL') ? 0 : null }), total = {};
  for (const g of fs.groups('PL')) for (const n of fs.items('PL', g)) for (const y of n.rows) {
    const cat = i18Category(y.x.c.line, get), key = n.g + '|' + n.u;
    if (!cats[cat].has(key)) cats[cat].set(key, { ...n, ...z(), rows: [], node: n, line: y.x.c.line });
    const o = cats[cat].get(key); o.cy += y.cy; if (o.py != null) o.py += y.py || 0; o.rows.push(y);
  }
  for (const c in cats) total[c] = [...cats[c].values()].reduce(add, z());
  const operating = total.op, beforeFin = add(operating, total.inv), beforeTax = add(beforeFin, total.fin), continuing = add(beforeTax, total.tax), profit = add(continuing, total.disc);
  return { cats, total, operating, beforeFin, beforeTax, continuing, profit };
}

/* ---------- حقوق الملكية ---------- */

export function equityChanges(fs) {
  const zero = () => Object.fromEntries(EQUITY_COLS.map(c => [c[0], 0]));
  const close = y => {
    const o = zero();
    for (const n of fs.items('SFP', 'حقوق ملكية')) for (const r of n.rows) o[EQ_COL[r.x.c.line] || 're'] += r[y] || 0;
    o.re += fs.total('PL')[y] || 0; o.oci += fs.total('OCI')[y] || 0;
    for (const g of fs.groups('EQ')) for (const n of fs.items('EQ', g)) for (const r of n.rows) o[EQ_COL[r.x.c.line] || 're'] += r[y] || 0;
    return o;
  };
  const closing = close('cy'), opening = fs.hasPy('SFP') ? close('py') : null;
  const profit = { ...zero(), re: fs.total('PL').cy }, oci = { ...zero(), oci: fs.total('OCI').cy }, moves = zero(), other = zero();
  for (const g of fs.groups('EQ')) for (const n of fs.items('EQ', g)) for (const r of n.rows) moves[EQ_COL[r.x.c.line] || 're'] += r.cy;
  if (opening) for (const c in other) other[c] = closing[c] - opening[c] - profit[c] - oci[c] - moves[c];
  return { opening, profit, oci, moves, other, closing };
}

/* ---------- التدفقات النقدية (غير المباشرة) ---------- */

const CF_LINES = {
  wc: [['المخزون', 'Inventories', ['inv'], 1], ['العملاء وأوراق القبض وأصول العقود', 'Receivables and contract assets', ['tr', 'nr', 'ca'], 1], ['مدينون آخرون ومدفوعات مقدمة وأطراف ذات علاقة', 'Other receivables, prepayments, related parties', ['rpr', 'orc', 'pre'], 1],
    ['الموردون وأوراق الدفع والمستحقات', 'Trade payables and accruals', ['tp', 'np', 'accr'], -1], ['دائنون آخرون والتزامات العقود', 'Other payables and contract liabilities', ['opay', 'emp', 'cl', 'rpp', 'finl'], -1], ['المخصصات ومزايا العاملين والتزامات أخرى', 'Provisions, employee benefits and other', ['prov', 'cont', 'ebo', 'oliab'], -1]],
  tax: [[['taxp', 'dtl'], -1], [['taxa'], 1]],
  capex: ['ppe', 'cip', 'rou', 'int', 'gw', 'ip', 'bio'], invest: ['isub', 'finv', 'der', 'ncao'],
  fin: [['القروض والتسهيلات والسندات', 'Borrowings and bonds', ['bor', 'bond']], ['التزامات عقود الإيجار', 'Lease liabilities', ['ll']], ['رأس المال والعلاوة وأسهم الخزينة', 'Capital, premium and treasury shares', ['cap', 'shp', 'trs', 'nci']]],
};

/**
 * اشتقاق من حركة الأرصدة. IFRS 18: البداية من ربح التشغيل والفوائد المقبوضة استثمار والمدفوعة تمويل.
 * الفرق غير المفسّر يُعرض صراحة ولا يُخفى داخل بند آخر.
 */
export function cashFlow(fs, get) {
  if (!fs.hasPy('SFP')) return null;
  const mv = ids => { let s = 0; for (const x of fs.ledger.rows) if (x.c?.st === 'SFP' && ids.includes(x.c.line)) s += x.cy - (x.py || 0); return s; };
  const pl = ids => fs.lines('PL', ids).cy, i18 = ifrs18(fs, get);
  const tax = pl(['taxx']), dep = -pl(['depx']), inv = i18.total.inv.cy, assoc = pl(['assoc']);
  const start = i18.operating.cy + i18.total.disc.cy;
  const adj = [['إهلاك وإطفاء', 'Depreciation and amortisation', dep]].filter(x => x[2]);
  /* الأصل: زيادة المدين استخدام للنقد؛ الالتزام: الحركة الدائنة مصدر. كلاهما = −(حركة المدين) */
  const wc = CF_LINES.wc.map(([a, e, ids]) => [a, e, -mv(ids)]);
  const taxPaid = tax - mv(['taxp', 'dtl', 'taxa']);
  const operating = start + dep + wc.reduce((s, x) => s + x[2], 0) + taxPaid;
  const investing = [['اقتناء واستبعاد أصول غير متداولة (صافي)', 'Non-current assets acquired and disposed (net)', -(mv(CF_LINES.capex) + dep)], ['استثمارات مالية وأرصدة طويلة الأجل (صافي)', 'Financial investments and long-term balances (net)', -(mv(CF_LINES.invest) - assoc)], ['فوائد وتوزيعات مقبوضة', 'Interest and dividends received', inv - assoc]];
  const dividends = fs.total('EQ').cy;
  const financing = [...CF_LINES.fin.map(([a, e, ids]) => [a, e, -mv(ids)]), ['توزيعات الأرباح وحركات الملكية المبوبة', 'Dividends and classified equity movements', dividends], ['فوائد وتكاليف تمويل مدفوعة', 'Interest and finance costs paid', i18.total.fin.cy]];
  const sum = l => l.reduce((s, x) => s + x[2], 0), net = operating + sum(investing) + sum(financing);
  const actual = mv(['cash']), cash = fs.lines('SFP', ['cash']);
  return { start, adj, wc, taxPaid, operating, investing, investTotal: sum(investing), financing, financeTotal: sum(financing), net, open: cash.py || 0, close: cash.cy, actual, unexplained: actual - net };
}

/* ---------- النسب ---------- */

/** [المفتاح، عربي، إنجليزي، المجموعة، الصيغة، الوحدة، المجالات، المرجع] */
export const RATIOS = [
  ['cur', 'نسبة التداول', 'Current ratio', 'سيولة', v => v.ca / v.cl, 'x', ['PAY', 'CBR', 'CASH', 'INVT', 'REC'], 'ISA 570'],
  ['quick', 'السيولة السريعة', 'Quick ratio', 'سيولة', v => (v.ca - v.inv) / v.cl, 'x', ['CASH', 'REC', 'PAY'], 'ISA 570'],
  ['gm', 'هامش مجمل الربح', 'Gross margin', 'ربحية', v => v.gp / v.rev * 100, '%', ['REV', 'COS', 'INVT'], 'ISA 240'],
  ['om', 'هامش ربح التشغيل', 'Operating margin', 'ربحية', v => v.op / v.rev * 100, '%', ['REV', 'OOE', 'EMP'], 'ISA 315'],
  ['nm', 'هامش صافي الربح', 'Net margin', 'ربحية', v => v.np / v.rev * 100, '%', ['REV', 'ITX', 'FIN'], 'ISA 315'],
  ['roa', 'العائد على الأصول', 'Return on assets', 'ربحية', v => v.np / v.ta * 100, '%', ['PPE', 'INVT', 'REC'], 'ISA 315'],
  ['roe', 'العائد على حقوق الملكية', 'Return on equity', 'ربحية', v => v.eq > 0 ? v.np / v.eq * 100 : NaN, '%', ['EQY'], 'ISA 315'],
  ['dso', 'فترة التحصيل', 'Days sales outstanding', 'نشاط', v => v.rec / v.rev * 365, 'd', ['REC', 'REV'], 'ISA 540'],
  ['dio', 'فترة بقاء المخزون', 'Days inventory', 'نشاط', v => v.inv / v.cos * 365, 'd', ['INVT', 'COS'], 'ISA 501'],
  ['dpo', 'فترة السداد', 'Days payable', 'نشاط', v => v.pay / v.cos * 365, 'd', ['PAY', 'COS'], 'ISA 315'],
  ['at', 'دوران الأصول', 'Asset turnover', 'نشاط', v => v.rev / v.ta, 'x', ['REV', 'PPE'], 'ISA 315'],
  ['dte', 'الديون إلى حقوق الملكية', 'Debt to equity', 'تمويل', v => v.eq > 0 ? v.debt / v.eq : NaN, 'x', ['CBR', 'BOR', 'EQY', 'LES'], 'ISA 570'],
  ['lta', 'المطلوبات إلى الأصول', 'Liabilities to assets', 'تمويل', v => v.liab / v.ta * 100, '%', ['PAY', 'BOR', 'EQY'], 'ISA 570'],
  ['icr', 'تغطية الفوائد', 'Interest cover', 'تمويل', v => (v.pbt + v.fcost) / v.fcost, 'x', ['FIN', 'BOR', 'CBR'], 'ISA 570'],
];
export function ratioInputs(fs, y = 'cy') {
  const g = (st, n) => fs.group(st, n)[y] || 0, ln = (st, ids) => fs.lines(st, ids)[y] || 0;
  const rev = g('PL', 'الإيرادات'), cos = -g('PL', 'تكلفة المبيعات'), np = fs.total('PL')[y] || 0, tax = g('PL', 'ضريبة الدخل');
  return { ca: g('SFP', 'موجودات متداولة'), cl: g('SFP', 'مطلوبات متداولة'), inv: ln('SFP', ['inv']), rec: ln('SFP', ['tr', 'nr']), pay: ln('SFP', ['tp', 'np']), rev, cos, gp: rev - cos, op: rev - cos + g('PL', 'المصروفات التشغيلية'), np, pbt: np - tax, ta: fs.assets()[y] || 0, eq: fs.equity()[y] || 0, liab: fs.liabilities()[y] || 0, debt: ln('SFP', ['bor', 'bond', 'll']), fcost: -ln('PL', ['fincost']) };
}
export function ratios(fs) {
  const cy = ratioInputs(fs), py = fs.hasPy('PL') ? ratioInputs(fs, 'py') : null, val = (f, v) => { const r = v ? f(v) : NaN; return Number.isFinite(r) ? r : null; };
  return RATIOS.map(([id, ar, en, grp, f, unit, areas, isa]) => ({ id, ar, en, grp, unit, areas, isa, cy: val(f, cy), py: val(f, py) }));
}
/** مؤشرات أولية للاستمرارية (ISA 570.A3): مؤشرات للفحص لا استنتاج. */
export function goingConcernFlags(fs) {
  const v = ratioInputs(fs), p = fs.hasPy('PL') ? ratioInputs(fs, 'py') : null, out = [], cf = cashFlow(fs, () => '');
  if (v.eq < 0) out.push(['حقوق ملكية سالبة', 'Negative equity']);
  if (v.cl > v.ca) out.push(['المطلوبات المتداولة تتجاوز الموجودات المتداولة', 'Current liabilities exceed current assets']);
  if (v.np < 0) out.push(p && p.np < 0 ? ['خسائر للسنة الثانية على التوالي', 'Losses for a second consecutive year'] : ['صافي خسارة للعام', 'Net loss for the year']);
  if (cf && cf.operating < 0) out.push(['تدفق نقدي تشغيلي سالب (مشتق)', 'Negative operating cash flow (derived)']);
  if (v.fcost > 0 && v.pbt + v.fcost < v.fcost * 1.5) out.push(['تغطية الفوائد أقل من 1.5 مرة', 'Interest cover below 1.5x']);
  if (p && p.rev > 0 && v.rev < p.rev * 0.8) out.push(['انخفاض الإيراد أكثر من 20%', 'Revenue fell by more than 20%']);
  return out;
}
