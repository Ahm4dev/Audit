/** عرض القوائم المالية والتحليلات من الميزان المبوّب. */
import { app, G } from '../core/app.js';
import { L, T } from '../core/i18n.js';
import { fmt0, longDate, num } from '../core/util.js';
import { areaBy, lineName, lineNameEn } from '../content/index.js';
import { cashFlow, EQUITY_COLS, equityChanges, goingConcernFlags, I18_CATS, i18Category, i18Options, ifrs18, ratios } from '../engine/statements.js';
import { areaSign } from '../engine/ledger.js';
import { act, badge, btn, card, esc, level, note } from './dom.js';
import { select } from './fields.js';
import { columns } from './charts.js';
import { page } from './shell.js';
import { href, ledger, liveAreas, mat, paperLink, priorLabel, riskOf, fs, tbReady, nameL } from './model.js';
import { needTb, ratioText } from './area.js';
import { head } from './records.js';

const nf = v => v == null ? '—' : v < 0 ? `(${fmt0(-v)})` : fmt0(v);
/* IFRS 18 إلزامي للفترات التي تبدأ من 2027؛ قبلها العرض المعتاد هو IAS 1 إلا إن اختار المستخدم غير ذلك */
export const is18 = () => { const v = G('i18.on', ''); return v !== '' ? v === 'y' : num(String(G('eng.year', '')).match(/\d{4}/)?.[0]) >= 2027; };
const titles = () => ({ sfp: L('قائمة المركز المالي', 'Statement of financial position'), pl: L('قائمة الأرباح أو الخسائر', 'Statement of profit or loss'), oci: L('قائمة الدخل الشامل', 'Statement of comprehensive income'), soce: L('قائمة التغيرات في حقوق الملكية', 'Statement of changes in equity'), cf: L('قائمة التدفقات النقدية', 'Statement of cash flows'), notes: L('الإيضاحات', 'Notes') });
const r3 = (n, v, cls = '', nt = '') => [n, nt, v.cy, v.py, cls];

/** قوائم كصفوف بيانات [الاسم، الإيضاح، الحالي، السابق، النمط] تُستخدم للعرض و Excel و Word. */
export function statementRows(id) {
  const F = fs(), out = [], g = (st, x) => { out.push([T(x), '', null, null, 'grp']); for (const n of F.items(st, x)) out.push(r3(T(n.u), n, 'sub1', F.notes.get(n))); out.push(r3(L('إجمالي ', 'Total ') + T(x), F.group(st, x), 'tot')); };
  if (id === 'sfp') {
    const gs = F.groups('SFP'); for (const x of gs.filter(y => /موجودات/.test(y))) g('SFP', x); out.push(r3(L('إجمالي الأصول', 'Total assets'), F.assets(), 'tot gt'));
    out.push([T('حقوق ملكية'), '', null, null, 'grp']); for (const n of F.items('SFP', 'حقوق ملكية')) out.push(r3(T(n.u), n, 'sub1', F.notes.get(n)));
    const e = F.equity(), b = F.group('SFP', 'حقوق ملكية'), open = { cy: e.cy - b.cy, py: e.py == null ? null : e.py - b.py }; if (Math.abs(open.cy) > 0.5 || Math.abs(open.py || 0) > 0.5) out.push(r3(L('نتيجة العام والدخل الشامل والتوزيعات (غير مقفلة)', 'Result for the year, OCI and distributions (not yet closed)'), open, 'sub1'));
    out.push(r3(L('إجمالي حقوق الملكية', 'Total equity'), e, 'tot')); for (const x of gs.filter(y => /مطلوبات/.test(y))) g('SFP', x); const l = F.liabilities(); out.push(r3(L('إجمالي حقوق الملكية والالتزامات', 'Total equity and liabilities'), { cy: e.cy + l.cy, py: e.py == null ? null : e.py + l.py }, 'tot gt'));
  } else if (id === 'pl' && is18()) {
    const x = ifrs18(F, G), sub = { op: [L('ربح التشغيل', 'Operating profit'), x.operating], inv: [L('الربح قبل التمويل وضرائب الدخل', 'Profit before financing and income taxes'), x.beforeFin], fin: [L('الربح قبل ضرائب الدخل', 'Profit before income taxes'), x.beforeTax], tax: [L('الربح من العمليات المستمرة', 'Profit from continuing operations'), x.continuing] };
    for (const [c, ar, en] of I18_CATS) { const l = [...x.cats[c].values()]; if (!l.length && !(c === 'op')) { if (sub[c] && c !== 'tax') out.push(r3(...sub[c], 'tot')); continue; } out.push([L(ar, en), '', null, null, 'grp']); for (const n of l) out.push(r3(T(n.u), n, 'sub1', F.notes.get(n.node))); if (sub[c] && !(c === 'tax' && !x.cats.disc.size)) out.push(r3(...sub[c], 'tot')); }
    out.push(r3(L('صافي ربح (خسارة) العام', 'Profit (loss) for the year'), x.profit, 'tot gt'));
  } else if (id === 'pl') {
    let run = { cy: 0, py: F.hasPy('PL') ? 0 : null }; const add = v => { run = { cy: run.cy + v.cy, py: run.py == null ? null : run.py + v.py }; }, S = { 'تكلفة المبيعات': L('مجمل الربح', 'Gross profit'), 'المصروفات التشغيلية': L('ربح التشغيل', 'Operating profit'), 'إيرادات ومصروفات أخرى': L('الربح قبل الضريبة', 'Profit before tax') };
    for (const x of F.groups('PL')) { out.push([T(x), '', null, null, 'grp']); for (const n of F.items('PL', x)) out.push(r3(T(n.u), n, 'sub1', F.notes.get(n))); add(F.group('PL', x)); if (S[x]) out.push(r3(S[x], run, 'tot')); }
    out.push(r3(L('صافي ربح (خسارة) العام', 'Profit (loss) for the year'), F.total('PL'), 'tot gt'));
  } else if (id === 'oci') {
    const p = F.total('PL'), o = F.total('OCI'); out.push(r3(L('صافي ربح (خسارة) العام', 'Profit (loss) for the year'), p, 'tot')); for (const x of F.groups('OCI')) g('OCI', x); out.push(r3(L('إجمالي الدخل الشامل', 'Total comprehensive income'), { cy: p.cy + o.cy, py: p.py == null ? null : p.py + (o.py || 0) }, 'tot gt'));
  } else if (id === 'cf') {
    const c = cashFlow(F, G); if (!c) return null; const row = (n, v, k = 'sub1') => out.push([n, '', v, null, k]);
    row(L('الأنشطة التشغيلية', 'Operating activities'), null, 'grp'); row(L('ربح التشغيل', 'Operating profit'), c.start); for (const [a, e, v] of [...c.adj, ...c.wc]) if (Math.abs(v) > 0.5) row(L(a, e), v); if (Math.abs(c.taxPaid) > 0.5) row(L('ضرائب مدفوعة', 'Income taxes paid'), c.taxPaid); row(L('صافي النقد من التشغيل', 'Net cash from operating activities'), c.operating, 'tot');
    row(L('الأنشطة الاستثمارية', 'Investing activities'), null, 'grp'); for (const [a, e, v] of c.investing) if (Math.abs(v) > 0.5) row(L(a, e), v); row(L('صافي النقد من الاستثمار', 'Net cash from investing activities'), c.investTotal, 'tot');
    row(L('الأنشطة التمويلية', 'Financing activities'), null, 'grp'); for (const [a, e, v] of c.financing) if (Math.abs(v) > 0.5) row(L(a, e), v); row(L('صافي النقد من التمويل', 'Net cash from financing activities'), c.financeTotal, 'tot');
    row(L('صافي التغير في النقدية', 'Net change in cash'), c.net, 'tot'); row(L('النقدية أول العام', 'Opening cash'), c.open); if (Math.abs(c.unexplained) > 0.5) row(L('فرق غير مفسَّر', 'Unexplained difference'), c.unexplained, 'b-bad'); row(L('النقدية آخر العام', 'Closing cash'), c.close, 'tot gt');
  }
  return out;
}
const years = () => { const y = String(G('eng.year', '')), n = +y.match(/^\d{4}$/)?.[0]; return [y || L('الحالي', 'Current'), n ? String(n - 1) : L('السابق', 'Prior')]; };
export function statement(id) {
  if (!tbReady()) return needTb(); const F = fs(), y = years();
  if (id === 'soce') {
    const e = equityChanges(F), sum = o => EQUITY_COLS.reduce((s, c) => s + o[c[0]], 0), row = (n, o, cls = '') => o ? `<tr class="${cls}"><td>${n}</td>${EQUITY_COLS.map(c => `<td class="num">${nf(o[c[0]])}</td>`).join('')}<td class="num"><b>${nf(sum(o))}</b></td></tr>` : '';
    const other = Object.values(e.other).some(v => Math.abs(v) > 0.5);
    return (e.opening ? '' : note(L('ارفع ميزان السنة السابقة لتظهر الأرصدة الافتتاحية.', 'Import prior-year balances to show opening equity.'), 'warn')) + `<div class="tw"><table><thead><tr><th></th>${EQUITY_COLS.map(c => `<th class="num">${L(c[1], c[2])}</th>`).join('')}<th class="num">${L('الإجمالي', 'Total')}</th></tr></thead><tbody>${row(L('الرصيد أول العام', 'Opening balance'), e.opening, 'tot')}${row(L('ربح العام', 'Profit for the year'), e.profit)}${row(L('الدخل الشامل الآخر', 'Other comprehensive income'), e.oci)}${row(L('توزيعات وحركات مبوبة', 'Dividends and classified movements'), e.moves)}${other ? row(L('حركات أخرى تحتاج تفسيرًا', 'Other movements to be explained'), e.other, 'b-warn') : ''}${row(L('الرصيد آخر العام', 'Closing balance'), e.closing, 'tot gt')}</tbody></table></div>`;
  }
  if (id === 'notes') return ['SFP', 'PL', 'OCI', 'EQ'].flatMap(st => F.groups(st).flatMap(g => F.items(st, g))).map(n => { const a = n.rows[0]?.x.area; return `<h3>${F.notes.get(n)}. ${esc(T(n.u))} ${a && areaBy[a] ? paperLink(areaBy[a].main) : ''}</h3><div class="tw"><table><thead><tr><th>${L('الحساب', 'Account')}</th><th class="num">${esc(y[0])}</th><th class="num">${esc(y[1])}</th></tr></thead><tbody>${n.rows.filter(r => r.cy || r.py).slice(0, 60).map(r => `<tr><td><span class="ref">${esc(r.x.code)}</span> ${esc(nameL(r.x))}</td><td class="num">${nf(r.cy)}</td><td class="num">${nf(r.py)}</td></tr>`).join('')}<tr class="tot"><td>${L('الإجمالي', 'Total')}</td><td class="num">${nf(n.cy)}</td><td class="num">${nf(n.py)}</td></tr></tbody></table></div>`; }).join('');
  const rows = statementRows(id); if (!rows) return note(`${L('تُشتق التدفقات من حركة الأرصدة بين سنتين. ارفع ميزان السنة السابقة.', 'Cash flows are derived from movements between two years. Import prior-year balances.')} <a href="${href('tb', 'prior')}">${L('السنة السابقة', 'Prior year')}</a>`, 'warn');
  const py = rows.some(r => r[3] != null), nt = rows.some(r => r[1]);
  return `<div class="tw"><table><thead><tr><th>${esc(titles()[id])}</th>${nt ? `<th>${L('إيضاح', 'Note')}</th>` : ''}<th class="num">${esc(y[0])}</th>${py ? `<th class="num">${esc(y[1])}</th>` : ''}</tr></thead><tbody>${rows.map(r => `<tr class="${r[4]}"><td>${esc(r[0])}</td>${nt ? `<td>${r[1]}</td>` : ''}<td class="num">${r[4] === 'grp' ? '' : nf(r[2])}</td>${py ? `<td class="num">${r[4] === 'grp' ? '' : nf(r[3])}</td>` : ''}</tr>`).join('')}</tbody></table></div>`;
}
export function fsChecks() {
  const F = fs(), l = ledger(), d = F.difference(), un = l.unclassified.filter(x => Math.abs(x.cy) > 0.5), cf = cashFlow(F, G), ok = (t, good, x = '') => ({ t, good, x });
  return [ok(L('المركز المالي متوازن', 'Statement of financial position balances'), Math.abs(d.cy) < 1, Math.abs(d.cy) < 1 ? '' : fmt0(d.cy)), ok(L('كل الحسابات ذات الرصيد مبوبة', 'All accounts with balances are mapped'), !un.length, un.length ? `${un.length} ${L('حساب', 'accounts')}` : ''), ...(d.py != null && l.hasPrior && !l.priorPartial ? [ok(L('مركز السنة السابقة متوازن', 'Prior-year position balances'), Math.abs(d.py) < 1, Math.abs(d.py) < 1 ? '' : fmt0(d.py))] : []), ...(cf ? [ok(L('التدفقات تفسر حركة النقدية', 'Cash flows explain the change in cash'), Math.abs(cf.unexplained) <= Math.max(1, mat().ct), Math.abs(cf.unexplained) > 0.5 ? fmt0(cf.unexplained) : '')] : [])];
}
export const checksHtml = () => tbReady() ? `<ul class="list">${fsChecks().map(c => `<li><span class="g">${c.t}</span>${badge(c.x || (c.good ? L('سليم', 'OK') : L('يحتاج فحصًا', 'Needs attention')), c.good ? 'ok' : 'bad')}</li>`).join('')}</ul>` : '';
const catsHtml = () => { const F = fs(), lines = new Set(); for (const x of F.ledger.rows) if (x.c?.st === 'PL' && x.cy) lines.add(x.c.line); const l = [...lines].filter(x => i18Options(x).length > 1); return `<p class="hint">${L('غيّر الفئة فقط حين يقتضي النشاط الرئيسي ذلك (مثل بنك أو شركة استثمار).', 'Change a category only if the main business activity requires it (for example a bank or investment entity).')}</p><div class="fgrid">${l.map(x => select('i18.cat.' + x, i18Options(x).map(o => { const c = I18_CATS.find(y => y[0] === o); return [o, L(c[1], c[2])]; }), { label: L(lineName(x), lineNameEn(x)), dv: i18Category(x, G), re: 1 })).join('')}</div>`; };
page('fs', {
  needs: 'eng', title: () => L('القوائم المالية', 'Financial statements'),
  html(arg) {
    const t = titles(), id = t[arg] ? arg : 'sfp';
    return head(L('القوائم المالية', 'Financial statements'), L('تُبنى من الميزان المبوّب بعد التسويات التي سجلها العميل.', 'Built from the mapped trial balance after adjustments booked by the client.'), tbReady() ? `<div class="row">${btn('Excel', 'fs.xlsx', { ic: 'down' })}${btn(L('طباعة', 'Print'), 'fs.print', { ic: 'print' })}</div>` : '')
      + `<nav class="tabs">${Object.entries(t).map(([k, v]) => `<a href="${href('fs', k)}"${k === id ? ' aria-current="page"' : ''}>${v}</a>`).join('')}</nav>` + (tbReady() ? card(`${esc(app.company.name)} — ${t[id]}`, (G('eng.period') ? `<p class="hint">${L('عن الفترة المنتهية في', 'For the period ended')} ${esc(L(longDate(G('eng.period')), G('eng.period')))}</p>` : '') + statement(id), { tools: id === 'pl' || id === 'cf' ? select('i18.on', [['', L('العرض تلقائي', 'Automatic format')], ['y', 'IFRS 18'], ['n', 'IAS 1']], { re: 1, al: L('صيغة العرض', 'Format') }) : '' }) + (id === 'pl' && is18() ? card(L('فئات IFRS 18', 'IFRS 18 categories'), catsHtml()) : '') + card(L('فحوص الاتساق', 'Consistency checks'), checksHtml()) : needTb());
  },
});
act({ 'fs.print': () => window.print(), 'fs.xlsx': async () => (await import('./exports.js')).exportStatements() });

/* ---------- التحليلات ---------- */
export function analyticsHtml() {
  if (!tbReady()) return needTb(); const F = fs(), R = ratios(F), m = mat(), gc = goingConcernFlags(F), g = (st, x) => F.group(st, x), bars = [[L('الأصول', 'Assets'), F.assets()], [L('الالتزامات', 'Liabilities'), F.liabilities()], [L('الملكية', 'Equity'), F.equity()], [L('الإيرادات', 'Revenue'), g('PL', 'الإيرادات')], [L('صافي الربح', 'Net profit'), F.total('PL')]];
  const ch = liveAreas().map(a => ({ a, d: ledger().areas.get(a.id), s: areaSign(a) })).filter(x => x.d.py != null).map(x => ({ ...x, v: x.d.cy - x.d.py })).sort((p, q) => Math.abs(q.v) - Math.abs(p.v)), hot = ch.filter(x => m.pm && Math.abs(x.v) > m.pm), show = (hot.length ? hot : ch).slice(0, 12), GEN = { تمويل: 'Leverage' }, gr = ['سيولة', 'ربحية', 'نشاط', 'تمويل'];
  return card(L('الأرقام الرئيسية', 'Key figures'), columns(bars.map(b => ({ label: b[0], a: b[1].cy, b: b[1].py })))) + (gc.length ? note(`<b>${L('مؤشرات تستدعي النظر في الاستمرارية (ISA 570)', 'Indicators to consider for going concern (ISA 570)')}</b><ul>${gc.map(x => `<li>${esc(L(x[0], x[1]))}</li>`).join('')}</ul>${paperLink('B600')}`, 'warn') : '')
    + card(L('أكبر التغيرات حسب المجال', 'Largest changes by area'), show.length ? `<p class="hint">${L('المقارنة من: ', 'Comparatives from: ')}${esc(priorLabel())}</p><div class="tw"><table><thead><tr><th>${L('المجال', 'Area')}</th><th class="num">${L('الحالي', 'Current')}</th><th class="num">${L('السابق', 'Prior')}</th><th class="num">${L('التغير', 'Change')}</th><th class="num">%</th><th>${L('الخطر', 'Risk')}</th></tr></thead><tbody>${show.map(x => `<tr class="${m.pm && Math.abs(x.v) > m.pm ? 'b-warn' : ''}"><td>${paperLink(x.a.main)} ${esc(L(x.a.ar, x.a.en))}</td><td class="num">${nf(x.d.cy * x.s)}</td><td class="num">${nf(x.d.py * x.s)}</td><td class="num">${nf(x.v * x.s)}</td><td class="num">${x.d.py ? (x.v * x.s / Math.abs(x.d.py) * 100).toFixed(0) + '%' : '—'}</td><td>${level(riskOf(x.a.id).level)}</td></tr>`).join('')}</tbody></table></div>${m.pm ? '' : `<p class="hint">${L('حدد الأهمية النسبية لتمييز التغيرات المهمة.', 'Set materiality to highlight significant changes.')}</p>`}` : note(L('لا توجد أرقام للسنة السابقة للمقارنة.', 'No prior-year figures to compare.'), 'warn'))
    + card(L('النسب المالية', 'Financial ratios'), `<div class="tw"><table><thead><tr><th>${L('النسبة', 'Ratio')}</th><th class="num">${L('الحالي', 'Current')}</th><th class="num">${L('السابق', 'Prior')}</th><th>${L('أوراق مرتبطة', 'Related papers')}</th></tr></thead><tbody>${gr.map(n => `<tr class="grp"><td colspan="4">${esc(L(n, GEN[n] || T(n)))}</td></tr>${R.filter(r => r.grp === n).map(r => `<tr><td>${esc(L(r.ar, r.en))}</td><td class="num">${ratioText(r, r.cy)}</td><td class="num">${ratioText(r, r.py)}</td><td>${r.areas.filter(a => areaBy[a]).slice(0, 3).map(a => paperLink(areaBy[a].main)).join(' ')}</td></tr>`).join('')}`).join('')}</tbody></table></div>`);
}
page('analytics', { needs: 'eng', title: () => L('التحليلات', 'Analytics'), html: () => head(L('التحليلات', 'Analytics'), L('نظرة تحليلية تساعد في تحديد مواضع الخطر قبل الاختبار التفصيلي.', 'An analytical view to spot risk before detailed testing.'), `<a class="btn" href="${href('paper', 'B100')}">${L('توثيق الاستنتاج في', 'Document conclusion in')} B100</a>`) + analyticsHtml() });
