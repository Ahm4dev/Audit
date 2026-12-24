import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './setup.mjs';

const M = await load(`
export * as util from './core/util.js'; export * as i18n from './core/i18n.js'; export * as content from './content/index.js';
export * as expr from './engine/expr.js'; export * as smp from './engine/sampling.js'; export * as mat from './engine/materiality.js';
export * as sgn from './engine/tbsign.js'; export * as cls from './engine/classify.js'; export * as imp from './engine/tbimport.js'; export * as led from './engine/ledger.js';
export * as st from './engine/statements.js'; export * as risk from './engine/risk.js'; export * as mis from './engine/misstatements.js';
export * as jet from './engine/jet.js'; export * as docs from './engine/docs.js'; export * as ws from './engine/worksheets.js';
export * as cov from './engine/coverage.js'; export * as pbc from './engine/pbc.js'; export * as iq from './engine/inquiries.js'; export * as coso from './engine/coso.js'; export * as tax from './engine/tax.js';
export * as xlsx from './io/xlsx.js'; export * as sheet from './io/sheet.js'; export * as docx from './io/docx.js'; export * as zip from './io/zip.js';
`);
const store = o => ({ get: (k, d) => o[k] ?? d, entries: function* (p = '') { for (const k in o) if (k.startsWith(p)) yield [k, o[k]]; }, records: () => [] });
const near = (a, b, e = 0.01) => assert.ok(Math.abs(a - b) <= e, `${a} ≉ ${b}`);

test('بصمة المفاتيح ثابتة (توافق البيانات القديمة)', () => {
  assert.equal(M.util.fnv(''), (0x811c9dc5).toString(36));
  assert.equal(M.util.fnv('a'), (0xe40c292c).toString(36));
  assert.equal(M.util.codeKey('1.10/2'), '1%2E10%2F2');
});
test('تحليل الأرقام', () => {
  for (const [s, v] of [['(1,234.50)', -1234.5], ['1,234-', -1234], ['١٬٢٣٤٫٥', 1234.5], ['1.234,56', 1234.56], ['500 دائن', -500], ['12,5', 12.5], ['1,234', 1234], ['0', 0]]) assert.equal(M.util.parseNum(s), v, s);
  assert.equal(M.util.parseNum(' '), null); assert.ok(Number.isNaN(M.util.parseNum('abc')));
});
test('التواريخ', () => {
  assert.equal(M.util.parseDate('31/12/2025'), '2025-12-31'); assert.equal(M.util.parseDate('12/31/2025'), '2025-12-31');
  assert.equal(M.util.parseDate(46022), '2025-12-31'); assert.equal(M.util.parseDate('31/02/2025'), null); assert.equal(M.util.addDays('2025-12-31', -5), '2025-12-26');
});
test('المعادلات', () => {
  const e = M.expr.evaluate;
  assert.equal(e('max(0,a-b)*2', { a: 5, b: 3 }), 4); assert.equal(e('if(p>50,1,0)', { p: 60 }), 1); assert.equal(e('10/0', {}), 0); assert.equal(e('-2^2', {}), -4); assert.equal(e('50%', {}), 0.5); assert.ok(Number.isNaN(e('1+', {})));
});
test('العينات: قيم مرجعية', () => {
  const s = M.smp; near(s.reliability(0.95), 2.9957, 1e-3); near(s.reliability(0.95, 1), 4.7439, 1e-3); near(s.reliability(0.9), 2.3026, 1e-3);
  assert.equal(s.sampleSize({ method: 'mus', pop: 1e6, tm: 5e4, emp: 0, conf: 0.95 }).n, 60);
  assert.equal(s.sampleSize({ method: 'attr', conf: 0.95, tdr: 0.05, edr: 0 }).n, 59);
  assert.ok(s.sampleSize({ method: 'mus', pop: 1e6, tm: 5e4, emp: 0.9, conf: 0.95 }).error);
  near(s.upperRate(0, 59, 0.95), 0.0495, 5e-4); near(s.binomCdf(2, 10, 0.5), 0.0546875, 1e-9);
});
test('اختيار MUS قابل للتكرار ويشمل البنود الرئيسية', () => {
  const l = Array.from({ length: 200 }, (_, i) => ({ id: i, amt: i === 7 ? 90000 : 100 + i })), a = M.smp.selectSample(l, 'mus', 20, 's'), b = M.smp.selectSample(l, 'mus', 20, 's');
  assert.deepEqual(a, b); assert.ok(a.items.find(x => x.id === 7).key); assert.ok(a.items.length <= 20 && a.items.length >= 18);
});
test('إسقاط MUS يستخدم ثقة الاختيار', () => {
  const items = [{ amt: 1000 }, { amt: 500 }], o = { method: 'mus', interval: 10000, tm: 60000, items, errors: [100, 0], deviated: [] };
  const a = M.smp.evaluateSample({ ...o, conf: 0.95 }), b = M.smp.evaluateSample({ ...o, conf: 0.8 });
  near(a.projected, 1000); near(a.upper, 10000 * (2.9957 + 1.7482 * 0.1), 5); assert.ok(b.upper < a.upper);
  near(M.smp.evaluateSample({ ...o, conf: 0.95, errors: [0, 0] }).upper, 29957, 5);
});

const HEAD = ['كود الحساب', 'اسم الحساب', 'مدين', 'دائن'];
const DATA = [['1101', 'النقدية بالبنك', 500000, 0], ['1201', 'العملاء', 300000, 0], ['1301', 'المخزون', 200000, 0], ['1501', 'آلات ومعدات', 1000000, 0], ['2101', 'الموردون', 0, 250000], ['2501', 'قروض طويلة الأجل', 0, 400000], ['3101', 'رأس المال', 0, 1000000], ['3301', 'أرباح مرحلة', 0, 150000], ['4101', 'إيرادات المبيعات', 0, 900000], ['5101', 'تكلفة المبيعات', 500000, 0], ['5201', 'مصروفات إدارية وعمومية', 150000, 0], ['5301', 'فوائد تمويلية', 50000, 0]];
function build(extra = {}, entries = [], prior = null) {
  const cols = M.imp.detectColumns(HEAD, DATA), { accounts } = M.imp.buildAccounts([HEAD, ...DATA], 0, cols), o = { ...extra };
  for (const a of accounts) { const s = M.cls.suggest(a, true); assert.ok(s, a.name); o['tbc.' + M.util.codeKey(a.code)] = [s.c.st, s.c.g, s.c.u, s.c.n]; }
  const s = store(o), ledger = M.led.buildLedger({ rows: accounts, get: s.get, entries, prior }); return { s, ledger, fs: M.st.buildStatements(ledger), accounts };
}
test('استيراد الميزان وتبويبه وقوائمه', () => {
  const { ledger, fs } = build();
  assert.equal(ledger.unclassified.length, 0); near(fs.assets().cy, 2000000); near(fs.liabilities().cy, 650000); near(fs.total('PL').cy, 200000); near(fs.equity().cy, 1350000); near(fs.difference().cy, 0);
  const i = M.st.ifrs18(fs, () => ''); near(i.operating.cy, 250000); near(i.profit.cy, 200000);
  for (const [area, v] of [['CASH', 500000], ['REC', 300000], ['INVT', 200000], ['PPE', 1000000], ['PAY', -250000], ['REV', -900000], ['COS', 500000]]) near(ledger.areas.get(area).cy, v);
});
test('كشف الحسابات الرئيسية والميزان غير المتوازن', () => {
  const rows = [HEAD, ['1', 'الأصول', 300, 0], ['11', 'نقدية', 100, 0], ['12', 'عملاء', 200, 0], ['2', 'التزامات', 0, 250]], r = M.imp.buildAccounts(rows, 0, M.imp.detectColumns(HEAD, rows.slice(1)));
  assert.deepEqual(r.accounts.map(a => a.code), ['11', '12', '2']); assert.equal(r.issues.parents, 1); assert.equal(M.imp.validate(r.accounts, r.issues).errors.length, 1);
});
test('رأس من صفين', () => {
  const rows = [['', '', 'رصيد أول المدة', '', 'الحركة', '', 'رصيد آخر المدة', ''], ['الكود', 'البيان', 'مدين', 'دائن', 'مدين', 'دائن', 'مدين', 'دائن'], ['11', 'x', 10, 0, 5, 3, 12, 0]];
  const m = M.imp.detectColumns(M.imp.headerTexts(rows, 1), [rows[2]]); assert.deepEqual([m.obDr, m.obCr, m.mvDr, m.mvCr, m.cbDr, m.cbCr, m.code, m.name], [2, 3, 4, 5, 6, 7, 0, 1]);
  const a = M.imp.buildAccounts(rows, 1, m).accounts[0]; assert.equal(a.cb, 12); assert.equal(a.ob, 10);
});
test('التسويات متعددة الأطراف تصل إلى القوائم', () => {
  const e = { adj: 'Adjusted', lines: [{ code: '5201', dr: 30000 }, { code: '2101', cr: 20000 }, { code: '1201', cr: 10000 }] }, { fs } = build({}, [e]);
  assert.ok(M.led.entryBalanced(e)); near(fs.total('PL').cy, 170000); near(fs.liabilities().cy, 670000); near(fs.assets().cy, 1990000); near(fs.difference().cy, 0);
  assert.deepEqual(M.led.entryLines({ drc: '1', crc: '2', amt: '1,000' }).map(l => l.amt), [1000, -1000]);
});
test('التدفقات النقدية تتوازن', () => {
  const prior = new Map([['1101', 300000], ['1201', 250000], ['1301', 220000], ['1501', 1000000], ['2101', -220000], ['2501', -400000], ['3101', -1000000], ['3301', -150000]]);
  const { fs } = build({}, [], prior), c = M.st.cashFlow(fs, () => ''); near(c.actual, 200000); near(c.unexplained, 0); near(c.operating, 250000 - 50000 + 20000 + 30000);
  const q = M.st.equityChanges(fs); near(q.closing.re, 350000); near(q.other.re, 0);
});
test('التحريفات تُقاس بالأثر الصافي', () => {
  const { ledger } = build(), a = { id: '1', adj: 'Proposed', drc: '5201', crc: '2101', amt: 60000 }, b = { id: '2', adj: 'Proposed', drc: '1201', crc: '4101', amt: 50000 }, m = { om: 70000, pm: 40000, ct: 3000 };
  const r = M.mis.evaluateMisstatements({ entries: [a, b], ledger, m }); near(r.net.profit, -10000); near(r.net.assets, 50000); near(r.net.liabilities, 60000); near(r.gross, 110000); assert.equal(r.status, 'near');
  assert.equal(M.mis.evaluateMisstatements({ entries: [a, a], ledger, m }).status, 'over'); assert.equal(M.mis.evaluateMisstatements({ entries: [], ledger, m }).status, 'none');
});
test('المخاطر', () => {
  const a = M.content.areaBy.REC, r = M.risk.areaRisk(store({ 'rmm.REC.E.ir': 'H', 'rmm.REC.E.cr': 'H', 'rmm.REC.V.sg': true }).get, a); assert.equal(r.level, 'H'); assert.ok(r.significant);
  assert.equal(M.risk.combine('L', 'M'), 'L'); assert.equal(M.risk.combine('M', 'M'), 'M'); assert.equal(M.risk.combine('H', 'M'), 'H');
  const { ledger } = build(); assert.equal(M.risk.areaApplies(() => '', 'REC', M.content.extras.appFlags, ledger).on, true); assert.equal(M.risk.areaApplies(() => '', 'AGR', M.content.extras.appFlags, ledger).on, false);
});
test('اختبار القيود', () => {
  const rows = [['رقم القيد', 'التاريخ', 'كود الحساب', 'البيان', 'مدين', 'دائن'], ['1', '2025-12-30', '1101', 'تحصيل', 100, 0], ['1', '2025-12-30', '1201', 'تحصيل', 0, 100], ['2', '2026-01-03', '5201', 'تسوية', 50000, 0], ['2', '2026-01-03', '1101', '', 0, 40000]];
  const r = M.jet.runJet({ rows, header: 0, map: M.jet.detectJetColumns(rows[0]), opt: { period: '2025-12-31', weekend: '5,6' }, tb: [{ code: '1101', name: '', mv: -39900 }] });
  assert.equal(r.entries, 2); assert.equal(r.counts.unbal, 1); assert.equal(r.counts.afterpe, 1); assert.equal(r.counts.kw, 1); assert.equal(r.counts.nearpe, 1); assert.equal(r.counts.round, 1); assert.equal(r.completeness.n, 2);
});
test('نماذج المجالات كلها تُحسب بلا خطأ', () => {
  const { s, ledger, fs } = build({ 'wt.130-101.alw': '20000', 'wp.130-101.cg.age.v.r0.am': '320000' });
  for (const area of M.content.areas) { const f = M.ws.familyOf(area.id); if (!f) continue; for (const [L, F] of [[ledger, fs], [null, null]]) { const r = M.ws.worksheetResults({ ref: area.main, area, get: s.get, ledger: L, fs: F, m: { pm: 1000, ct: 10 } }); assert.ok(r.length, area.id); } }
  const r = M.ws.worksheetResults({ ref: '130-101', area: M.content.areaBy.REC, get: s.get, ledger, fs, m: { pm: 1000, ct: 10 } }); assert.equal(r.find(x => x.t === 'tie').status, 'ok');
  assert.ok(M.ws.worksheetStarted(s, '130-101', 'REC')); assert.ok(!M.ws.worksheetStarted(s, '100-101', 'INVT'));
});
test('كل القوالب تُبنى', () => {
  const { s, ledger, fs } = build(), ctx = { get: s.get, st: s, company: 'شركة', firm: 'مكتب', m: { om: 1, pm: 1, ct: 1 }, ledger, fs, mis: M.mis.evaluateMisstatements({ entries: [], ledger, m: {} }), points: () => M.docs.letterPoints({ get: s.get, st: s }), progress: () => ({ total: 1, prepared: 0, reviewed: 0 }), accountsText: () => '', size: () => 0 };
  for (const t of M.content.templates.items) { const d = M.docs.buildDoc(ctx, t.id); assert.ok(d.secs.length, t.id); const txt = JSON.stringify(d.secs.map(x => x.blocks)); assert.ok(!/\[\[[A-Z_]+\]\]|\{\{|\{\//.test(txt), t.id + ' ' + txt.match(/.{20}(\[\[[A-Z_]+\]\]|\{\{|\{\/).{20}/)?.[0]); }
  assert.equal(M.docs.conditional('أ{x}ب{y}ج{/}د', k => k === 'x'), 'أبد'); assert.equal(M.docs.opinionFor('S', 2), 'D'); assert.equal(M.docs.test('a=1|2&!b;c', k => ({ a: '2' })[k]), true);
});
test('PBC والاستفسارات و COSO والضريبة', () => {
  const r = M.pbc.requests(store({ 'eng.ind': 'manufacturing', 'pbc.A355Q.st.gen1': 'تم الاستلام' }).get), c = id => r.find(x => x.cat.id === id);
  assert.ok(c('x_mfg').on); assert.ok(!c('x_bank').on); assert.equal(c('gen').list[0].st, 'rc'); assert.ok(M.pbc.matches('a,b&!c', new Set(['b'])));
  assert.equal(M.iq.forPaper(() => undefined, 'A205')[0].id, 'q1');
  const q = M.coso.principle(store({ 'coso.1.des': 'I', 'coso.1.imp': 'N', 'coso.1.lk': 'H', 'coso.1.mg': 'H' }).get, 1); assert.equal(q.state, 'gap'); assert.equal(q.suggested, 'S');
  const { s, fs } = build({ 'wp.X.cg.tadd.v.r0.a': '100000' }), t = M.tax.computeTax(s.get, 'X', fs); near(t.pbt, 200000); near(t.current, 67500);
});
test('الأهمية النسبية', () => { const { fs } = build(), b = M.mat.benchmarks(fs); near(b.PBT, 200000); near(b.REV, 900000); near(b.TA, 2000000); assert.equal(M.mat.suggestedPm({ first: 1, est: 1 }), 60); assert.equal(M.util.fmtStore(1234.4), '1,234'); });
test('XLSX: كتابة ثم قراءة، و DOCX صالح', async () => {
  const b = await M.xlsx.buildXlsx([{ name: 'أ/ب', cols: [{ h: 'الاسم' }, { h: 'المبلغ', t: 'n' }], rows: [['<نص> & "اقتباس"', 12.5], ['y', -3]], sum: [1] }]), t = await M.sheet.readTable(await b.arrayBuffer(), 'x.xlsx');
  assert.deepEqual(t.rows.slice(0, 3), [['الاسم', 'المبلغ'], ['<نص> & "اقتباس"', 12.5], ['y', -3]]); assert.equal(t.rows[3][1], 9.5);
  assert.deepEqual(M.sheet.parseCsv('a;b\n"x;1";"q""z"\n'), [['a', 'b'], ['x;1', 'q"z']]);
  const d = M.zip.readZip(await (await M.docx.buildDocx([{ t: 'p', x: 'نص \u0001ناقص\u0002' }, { t: 'table', head: ['a'], rows: [['b']] }])).arrayBuffer()); assert.match(new TextDecoder().decode(await d.get('word/document.xml')()), /highlight/);
});
test('ترجمة القاموس بأطول عبارة', () => { M.i18n.setLang('en'); M.i18n.setDictionary({ 'النقدية': 'Cash', 'النقدية بالبنك': 'Cash at bank', 'خلال # يوم': 'within # days' }); assert.equal(M.i18n.T('النقدية بالبنك، خلال ٣٠ يوم'), 'Cash at bank, within 30 days'); M.i18n.setLang('ar'); assert.equal(M.i18n.T('النقدية'), 'النقدية'); });
test('إشارات الميزان: المعكوس وبلا إشارات', () => {
  const A = [['1101', 'نقدية بالبنك', 200], ['1102', 'العملاء', 400], ['1201', 'آلات ومعدات', 600], ['1202', 'مجمع إهلاك آلات ومعدات', -150], ['2101', 'الموردون', -400], ['3101', 'رأس المال', -400], ['4101', 'إيرادات المبيعات', -1000], ['5101', 'تكلفة المبيعات', 600], ['5201', 'أجور ومرتبات', 150]].map(x => ({ code: x[0], name: x[1], cb: x[2], ob: 0, mvDr: 0, mvCr: 0 })), map = { cb: 2 };
  const same = l => l.map(a => a.cb).join() === A.map(a => a.cb).join(); assert.equal(M.sgn.diagnose(A).rec, 'asis');
  const f = A.map(a => ({ ...a, cb: -a.cb })); assert.equal(M.sgn.diagnose(f).rec, 'flip'); assert.ok(same(M.sgn.applySign(f, map, 'flip')));
  const n = A.map(a => ({ ...a, cb: Math.abs(a.cb) })); assert.equal(M.sgn.diagnose(n).rec, 'nature'); assert.ok(same(M.sgn.applySign(n, map, 'nature')), JSON.stringify(M.sgn.applySign(n, map, 'nature')));
});
