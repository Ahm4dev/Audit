/** ميزان المراجعة: الاستيراد خطوة بخطوة، الحسابات، التبويب، والسنة السابقة. */
import { app, G, readOnly, S } from '../core/app.js';
import { users } from '../core/auth.js';
import { readJSON, writeJSON } from '../core/data.js';
import { getLang, L, T } from '../core/i18n.js';
import { codeKey, fmt0, fmtDT, normAr, num } from '../core/util.js';
import { areaBy } from '../content/index.js';
import { buildAccounts, detectColumns, detectHeader, FIELDS, headerTexts, validate } from '../engine/tbimport.js';
import { applySign, diagnose, SIGNS } from '../engine/tbsign.js';
import { chartFollowsConvention, statements, suggest, taxonomy } from '../engine/classify.js';
import { lineAreas } from '../engine/ledger.js';
import { act, badge, btn, card, confirm, empty, esc, note, pickFile, toast } from './dom.js';
import { page } from './shell.js';
import { readFile } from './jobs.js';
import { fs, href, ledger, loadTb, packRow, paperLink, priorLabel, tbReady, TB_CHUNK, nameL } from './model.js';
import { head } from './records.js';

const nf = v => v == null ? '—' : v < 0 ? `(${fmt0(-v)})` : fmt0(v);
let W = null; const flt = { q: '', st: '', n: 200 };

/* ---------- الاستيراد ---------- */
async function start(f, prior) {
  const t = await readFile(f), hr = detectHeader(t.rows); W = { f, prior, sheets: t.sheets, sheet: t.sheet, rows: t.rows, hr, drop: true, sign: 'asis' }; mapCols(); app.redraw();
}
const mapCols = () => { W.h = headerTexts(W.rows, W.hr); W.map = detectColumns(W.h, W.rows.slice(W.hr + 1, W.hr + 60)); check(); };
function check() {
  W.err = '';
  if (W.map.code == null) { W.err = L('حدد عمود كود الحساب.', 'Choose the account code column.'); W.res = null; return; }
  if (W.map.cb == null && W.map.cbDr == null && W.map.cbCr == null && W.map.mvDr == null && W.map.ob == null && W.map.obDr == null) { W.err = L('حدد عمود الرصيد الختامي أو عمودي المدين والدائن.', 'Choose the closing balance column, or its debit and credit columns.'); W.res = null; return; }
  const r = buildAccounts(W.rows, W.hr, W.map, { dropParents: W.drop }), net = W.map.cb != null || W.map.ob != null; W.diag = net ? diagnose(r.accounts) : null; if (!W.pickedSign) W.sign = W.diag?.rec || 'asis'; r.accounts = applySign(r.accounts, W.map, W.sign); W.res = r; W.v = validate(r.accounts, r.issues, W.prior ? null : app.tb.prior?.map);
}
function wizard() {
  if (!W) return card('', `<div class="drop" data-drop="tb">${L('اسحب ملف الميزان هنا أو', 'Drag the trial balance here or')} ${btn(L('اختر الملف', 'Choose file'), 'tb.pick', { ic: 'up', kind: 'pri' })}</div><p class="hint">${L('Excel أو CSV. تُكتشف الأعمدة تلقائيًا: الكود، الاسم، أول المدة، الحركة، الرصيد الختامي، السنة السابقة، والموازنة. ولا يُعدَّل ملفك.', 'Excel or CSV. Columns are detected automatically: code, name, opening, movement, closing, prior year and budget. Your file is not changed.')}</p>${btn(L('تنزيل نموذج فارغ', 'Download blank template'), 'tb.tpl', { ic: 'down', sm: 1 })}`);
  const o = W.h.map((x, i) => [i, `${x || L('عمود', 'Column')} (${i + 1})`]), S1 = ['code', 'name'], sample = W.rows.slice(W.hr + 1, W.hr + 6);
  const sel = x => `<label class="f"><span>${L(x[1], x[2])}${S1.includes(x[0]) ? ' *' : ''}</span><select data-act-ch="tb.map" data-f="${x[0]}"><option value="">—</option>${o.map(y => `<option value="${y[0]}"${W.map[x[0]] === y[0] ? ' selected' : ''}>${esc(y[1])}</option>`).join('')}</select></label>`;
  const used = new Set(Object.values(W.map)), li = (l, tone) => l.map(x => note(esc(x), tone)).join('');
  return card(`${L('مراجعة الملف', 'Review file')}: ${esc(W.f.name)}`, `<div class="fgrid">${W.sheets?.length > 1 ? `<label class="f"><span>${L('ورقة العمل في الملف', 'Worksheet')}</span><select data-act-ch="tb.sheet">${W.sheets.map(s => `<option${s === W.sheet ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select></label>` : ''}<label class="f"><span>${L('صف العناوين', 'Header row')}</span><input type="number" min="1" max="${Math.min(60, W.rows.length)}" value="${W.hr + 1}" data-act-ch="tb.hr"></label></div>
    <div class="fgrid">${FIELDS.filter(x => !W.prior || ['code', 'name', 'cb', 'cbDr', 'cbCr'].includes(x[0])).map(sel).join('')}</div>${W.diag ? `<label class="f"><span>${L('اتجاه الإشارة', 'Sign convention')}</span><select data-act-ch="tb.sign">${SIGNS.map(x => `<option value="${x[0]}"${W.sign === x[0] ? ' selected' : ''}>${L(x[1], x[2])}</option>`).join('')}</select>${W.diag.rec !== 'asis' ? `<small>${W.diag.rec === 'flip' ? L(`${W.diag.against} من ${W.diag.known} حسابًا إشارتها عكس طبيعتها.`, `${W.diag.against} of ${W.diag.known} accounts have signs opposite to their nature.`) : L('كل الأرصدة في الملف موجبة.', 'All balances in the file are positive.')}</small>` : ''}</label>` : ''}<label class="ck"><input type="checkbox" data-act-ch="tb.drop"${W.drop ? ' checked' : ''}> ${L('استبعاد الحسابات الرئيسية التجميعية', 'Exclude parent (summary) accounts')}</label>
    <div class="tw" style="max-height:230px;overflow:auto"><table><thead><tr>${W.h.map((x, i) => `<th>${esc(x || '—')}${used.has(i) ? '<br>' + badge(L(...(FIELDS.find(f => W.map[f[0]] === i) || ['', '', '']).slice(1)), 'info') : ''}</th>`).join('')}</tr></thead><tbody>${sample.map(r => `<tr>${W.h.map((_, i) => `<td>${esc(String(r[i] ?? ''))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    ${W.err ? note(W.err, 'bad') : `<div class="stats"><div><span>${L('حسابات', 'Accounts')}</span><b>${W.v.totals.accounts}</b></div><div><span>${L('مدين', 'Debit')}</span><b>${fmt0(W.v.totals.dr)}</b></div><div><span>${L('دائن', 'Credit')}</span><b>${fmt0(W.v.totals.cr)}</b></div></div>${li(W.v.errors, 'bad')}${li(W.v.warnings, 'warn')}${li(W.v.info, 'ok')}`}
    <div class="row">${btn(W.prior ? L('حفظ كأرصدة السنة السابقة', 'Save as prior year') : L('اعتماد الميزان', 'Save trial balance'), 'tb.save', { kind: 'pri', ic: 'check', disabled: !!W.err || !W.res?.accounts.length })}${btn(L('إلغاء', 'Cancel'), 'tb.cancel')}</div>`);
}
async function saveTb() {
  const { errors, totals } = W.v, acc = W.res.accounts;
  if (errors.length && !await confirm(L('في الميزان مشكلات', 'The trial balance has problems'), errors.join(' ') + ' ' + L('هل تعتمده رغم ذلك؟', 'Save it anyway?'), { danger: true, ok: L('اعتماد رغم المشكلات', 'Save anyway') })) return;
  if (W.prior) { await writeJSON(app.eng.path + '/tb/prior/y1.json', { rows: acc.map(a => [a.code, a.name, a.cb]), file: W.f.name, createdAt: new Date().toISOString(), year: num(G('eng.year', 0)) - 1 || '', net: totals.net }); W = null; await loadTb(); toast(L('حُفظت أرصدة السنة السابقة.', 'Prior-year balances saved.'), 'ok'); location.hash = href('fs').slice(1); return; }
  const dirs = (await app.fs.list(app.eng.path + '/tb')).map(d => +/^v(\d+)$/.exec(d.name)?.[1] || 0), v = Math.max(0, ...dirs) + 1, dir = `${app.eng.path}/tb/v${v}`, chunks = Math.max(1, Math.ceil(acc.length / TB_CHUNK));
  const rows = acc.map(a => packRow({ ...a, stmt: a.stmt || '', grp: a.grp || '', sub: a.sub || '', note: a.note || '' }));
  for (let i = 0; i < chunks; i++) await writeJSON(`${dir}/rows-${String(i + 1).padStart(4, '0')}.json`, { format: 'MEAP-tb-rows', version: 1, v, chunk: i + 1, rows: rows.slice(i * TB_CHUNK, (i + 1) * TB_CHUNK) });
  await app.fs.writeBlob(`${dir}/source.${W.f.name.split('.').pop().toLowerCase()}`, W.f);
  await writeJSON(dir + '/meta.json', { format: 'MEAP-tb', version: 1, v, chunks, accounts: acc.length, file: W.f.name, sheet: W.sheet || '', createdAt: new Date().toISOString(), by: app.session.id, totals });
  const o = { 'tbv.active': v, [`tbv.${v}.at`]: Date.now(), [`tbv.${v}.sign`]: { mode: W.sign, file: W.f.name, map: W.map }, [`tbv.${v}.hasob`]: acc.some(a => a.ob) ? 1 : 0 }; app.eng.setMany(o, { noUndo: true }); W = null; await loadTb(); const n = await autoClassify();
  toast(L(`حُفظ الميزان (${acc.length} حسابًا) وبُوِّب منه ${n} تلقائيًا.`, `Trial balance saved (${acc.length} accounts); ${n} mapped automatically.`), 'ok', 7000); location.hash = href('tb', ledger().unclassified.length || lowList().length ? 'classify' : 'accounts').slice(1);
}

/* ---------- التبويب ---------- */
const classFile = () => app.company._dir + '/tb-class.json';
/** يبوّب غير المبوّب: من تبويب السنوات السابقة للشركة أولًا، ثم الاقتراح الآلي. */
async function autoClassify() {
  const l = ledger(), saved = (await readJSON(classFile()))?.map || {}, conv = chartFollowsConvention(app.tb.rows), o = {}; let n = 0;
  for (const x of l.unclassified) { const s = saved[x.code], k = codeKey(x.code); if (Array.isArray(s) && s[0]) { o['tbc.' + k] = s.slice(0, 4); n++; continue; } const g = suggest(x.r, conv); if (g) { o['tbc.' + k] = [g.c.st, g.c.g, g.c.u, g.c.n]; if (g.score < 5) o['tbq.' + k] = Math.round(g.score); n++; } }
  app.eng.setMany(o); return n;
}
async function remember() {
  const m = (await readJSON(classFile()))?.map || {}; for (const x of ledger().rows) if (x.c && !G('tbq.' + codeKey(x.code), null)) m[x.code] = [x.c.st, x.c.g, x.c.u, x.c.n, normAr(x.name)];
  await writeJSON(classFile(), { format: 'MEAP-tb-class', version: 1, map: m, updatedAt: new Date().toISOString() });
}
const lowList = () => ledger().rows.filter(x => G('tbq.' + codeKey(x.code), null) && x.c);
let TAX = [], taxLang = '';
const taxList = () => { if (taxLang !== getLang()) { taxLang = getLang(); TAX = taxonomy.map((x, i) => ({ i, v: `${T(x.n)}${x.u !== x.n ? ' — ' + T(x.u) : ''}`, x })); } return TAX; };
const taxOptions = c => { const at = c ? taxonomy.findIndex(x => x.st === c.st && x.g === c.g && x.u === c.u && x.n === c.n) : -1; return `<option value="">${L('— غير مبوب —', '— Unmapped —')}</option>${c && at < 0 ? `<option value="" selected>${esc(T(c.n || c.u))}</option>` : ''}${statements.map(s => { const gs = [...new Set(taxonomy.filter(x => x.st === s[0]).map(x => x.g))]; return gs.map(g => `<optgroup label="${esc(L(s[2], s[3]))} — ${esc(T(g))}">${taxList().filter(t => t.x.st === s[0] && t.x.g === g).map(t => `<option value="${t.i}"${t.i === at ? ' selected' : ''}>${esc(t.v)}</option>`).join('')}</optgroup>`).join(''); }).join('')}`; };
function classify() {
  const l = ledger(), un = l.unclassified.filter(x => Math.abs(x.cy) > 0.5 || !x.c), low = lowList(), mode = flt.st || (un.length ? 'un' : low.length ? 'low' : 'all'), base = mode === 'un' ? un : mode === 'low' ? low : l.rows, q = normAr(flt.q), list = base.filter(x => !q || normAr(x.code + ' ' + x.name).includes(q)).sort((a, b) => mode === 'all' ? 0 : Math.abs(b.cy) - Math.abs(a.cy)), sh = list.slice(0, flt.n);
  return `<div class="filters"><div class="seg">${[['un', L('غير مبوب', 'Unmapped'), un.length], ['low', L('اقتراح يحتاج تأكيدًا', 'Suggested, to confirm'), low.length], ['all', L('الكل', 'All'), l.rows.length]].map(x => `<button data-act="tb.st" data-v="${x[0]}" aria-pressed="${mode === x[0]}">${x[1]} (${x[2]})</button>`).join('')}</div><input type="search" data-act-ch="tb.q" value="${esc(flt.q)}" placeholder="${L('بحث ثم Enter', 'Search, then Enter')}" aria-label="${L('بحث', 'Search')}">${readOnly() ? '' : (un.length ? btn(L('اقتراح تلقائي', 'Suggest'), 'tb.auto') : '') + (mode === 'low' && low.length ? btn(L('تأكيد كل المعروض', 'Confirm all shown'), 'tb.okall', { ic: 'check' }) : '')}</div>
    ${sh.length ? card('', `${readOnly() ? '' : `<div class="row"><select class="w" id="bulkcls" style="max-width:330px" aria-label="${L('تبويب للمحدد', 'Mapping for selected')}">${taxOptions(null)}</select>${btn(L('تطبيق على المحدد', 'Apply to selected'), 'tb.bulk', { sm: 1 })}</div>`}<div class="tw"><table class="grid"><thead><tr><th><input type="checkbox" data-act-ch="tb.all" aria-label="${L('تحديد الكل', 'Select all')}"></th><th>${L('الكود', 'Code')}</th><th>${L('الحساب', 'Account')}</th><th class="num">${L('الرصيد', 'Balance')}</th><th class="txt" style="min-width:260px">${L('البند في القوائم', 'Statement item')}</th><th class="txt">${L('مجال المراجعة', 'Audit area')}</th><th></th></tr></thead><tbody>${sh.map(x => { const k = codeKey(x.code), as = x.c ? lineAreas[x.c.line] || [] : [], lo = G('tbq.' + k, null); return `<tr><td style="padding:8px"><input type="checkbox" data-pick="${esc(x.code)}" aria-label="${esc(x.code)}"></td><td style="padding:8px" class="ref">${esc(x.code)}</td><td style="padding:8px">${esc(nameL(x))}</td><td class="num" style="padding:8px">${nf(x.cy)}</td><td><select data-act-ch="tb.cls" data-code="${esc(x.code)}" aria-label="${L('البند', 'Item')} ${esc(x.code)}"${readOnly() ? ' disabled' : ''}>${taxOptions(x.c)}</select></td><td>${as.length > 1 ? `<select data-act-ch="tb.area" data-code="${esc(x.code)}" aria-label="${L('المجال', 'Area')} ${esc(x.code)}"${readOnly() ? ' disabled' : ''}>${as.map(a => `<option value="${a.id}"${a.id === x.area ? ' selected' : ''}>${esc(L(a.ar, a.en))}</option>`).join('')}</select>` : `<span style="padding:8px;display:block">${x.area ? esc(L(areaBy[x.area].ar, areaBy[x.area].en)) : ''}</span>`}</td><td style="padding:4px">${lo && !readOnly() ? btn(L('تأكيد', 'Confirm'), 'tb.ok', { data: { code: x.code }, sm: 1 }) : ''}</td></tr>`; }).join('')}</tbody></table></div>${list.length > flt.n ? btn(L(`عرض المزيد (${list.length - flt.n})`, `Show more (${list.length - flt.n})`), 'tb.more') : ''}`) : empty(mode === 'un' ? L('كل الحسابات مبوبة', 'All accounts are mapped') : L('لا حسابات هنا', 'No accounts here'))}`;
}
function accounts(code) {
  const l = ledger(), py = l.hasPrior; if (code) flt.q = code;
  const q = normAr(flt.q), list = l.rows.filter(x => !q || normAr(x.code + ' ' + x.name + ' ' + (x.nameEn || '')).includes(q)), sh = list.slice(0, flt.n), t = list.reduce((s, x) => ({ u: s.u + x.cyu, a: s.a + x.adj, c: s.c + x.cy, p: s.p + (x.py || 0) }), { u: 0, a: 0, c: 0, p: 0 });
  return `<div class="filters"><input type="search" data-act-ch="tb.q" value="${esc(flt.q)}" placeholder="${L('بحث بالكود أو الاسم ثم Enter', 'Search by code or name, then Enter')}" aria-label="${L('بحث', 'Search')}">${btn('Excel', 'tb.xlsx', { ic: 'down' })}</div>${card('', `<div class="tw"><table><thead><tr><th>${L('الكود', 'Code')}</th><th>${L('الحساب', 'Account')}</th>${l.hasOpening ? `<th class="num">${L('أول المدة', 'Opening')}</th>` : ''}<th class="num">${L('قبل التسويات', 'Unadjusted')}</th><th class="num">${L('التسويات', 'Adjustments')}</th><th class="num">${L('النهائي', 'Final')}</th>${py ? `<th class="num">${L('السابق', 'Prior')}</th>` : ''}<th>${L('البند والورقة', 'Item and paper')}</th></tr></thead><tbody>${sh.map(x => `<tr><td class="ref">${esc(x.code)}</td><td>${esc(nameL(x))}${x.r.gone ? ' ' + badge(L('سنة سابقة فقط', 'Prior year only')) : ''}</td>${l.hasOpening ? `<td class="num">${nf(x.ob)}</td>` : ''}<td class="num">${nf(x.cyu)}</td><td class="num">${x.adj ? nf(x.adj) : '—'}</td><td class="num"><b>${nf(x.cy)}</b></td>${py ? `<td class="num">${nf(x.py)}</td>` : ''}<td>${x.c ? esc(T(x.c.u)) : badge(L('غير مبوب', 'Unmapped'), 'warn')} ${x.area ? paperLink(areaBy[x.area].main) : ''}</td></tr>`).join('')}</tbody><tfoot><tr><td></td><td>${L('الإجمالي', 'Total')} (${list.length})</td>${l.hasOpening ? '<td></td>' : ''}<td class="num">${nf(t.u)}</td><td class="num">${nf(t.a)}</td><td class="num">${nf(t.c)}</td>${py ? `<td class="num">${nf(t.p)}</td>` : ''}<td></td></tr></tfoot></table></div>${list.length > flt.n ? btn(L(`عرض المزيد (${list.length - flt.n})`, `Show more (${list.length - flt.n})`), 'tb.more') : ''}`)}`;
}
let versions = [];
page('tb', {
  needs: 'eng', title: () => L('ميزان المراجعة', 'Trial balance'),
  async before(arg) { flt.n = 200; if (!['import', 'prior'].includes(arg)) W = null; else if (W && !!W.prior !== (arg === 'prior')) W = null; if (app.route.arg !== 'accounts' || !app.route.sub) flt.q = ''; versions = []; if (!arg || arg === 'versions') for (const d of await app.fs.list(app.eng.path + '/tb')) if (/^v\d+$/.test(d.name)) { const m = await readJSON(`${app.eng.path}/tb/${d.name}/meta.json`); if (m) versions.push({ ...m, v: +d.name.slice(1) }); } versions.sort((a, b) => b.v - a.v); },
  html(arg, route) {
    const ready = tbReady(), id = arg || (ready ? 'versions' : 'import'), tabs = [['versions', L('الملخص والإصدارات', 'Summary and versions')], ['import', L('الاستيراد', 'Import')], ['classify', L('التبويب', 'Mapping')], ['accounts', L('الحسابات', 'Accounts')], ['prior', L('السنة السابقة', 'Prior year')]];
    const body = id === 'import' ? (readOnly() ? note(L('الاستيراد غير متاح في وضع القراءة.', 'Import is not available in read-only mode.')) : wizard()) : id === 'prior' ? prior() : !ready ? empty(L('لا يوجد ميزان بعد', 'No trial balance yet'), L('ابدأ برفع ملف الميزان.', 'Start by importing the trial balance file.'), `<a class="btn pri" href="${href('tb', 'import')}">${L('رفع الميزان', 'Import')}</a>`) : id === 'classify' ? classify() : id === 'accounts' ? accounts(route.sub) : summaryHtml();
    return head(L('ميزان المراجعة', 'Trial balance'), L('مصدر الأرقام لكل القوائم وأوراق العمل.', 'The source of figures for every statement and paper.')) + `<nav class="tabs">${tabs.map(t => `<a href="${href('tb', t[0])}"${t[0] === id ? ' aria-current="page"' : ''}>${t[1]}</a>`).join('')}</nav>${body}`;
  },
});
function summaryHtml() {
  const l = ledger(), F = fs(), d = F.difference();
  return card(L('الميزان النشط', 'Active trial balance'), `<div class="stats"><div><span>${L('حسابات', 'Accounts')}</span><b>${app.tb.rows.length}</b></div><div><span>${L('غير مبوب', 'Unmapped')}</span><b>${l.unclassified.length}</b></div><div><span>${L('إجمالي الأصول', 'Total assets')}</span><b>${nf(F.assets().cy)}</b></div><div><span>${L('صافي الربح', 'Net profit')}</span><b>${nf(F.total('PL').cy)}</b></div><div><span>${L('فرق المركز المالي', 'Position difference')}</span><b>${nf(d.cy)}</b></div></div>${l.unclassified.length ? note(`${L('الحسابات غير المبوبة لا تظهر في القوائم.', 'Unmapped accounts are missing from the statements.')} <a href="${href('tb', 'classify')}">${L('بوّبها الآن', 'Map them now')}</a>`, 'warn') : ''}`)
    + card(L('الإصدارات', 'Versions'), `<ul class="list">${versions.map(v => `<li><span class="g">${esc(v.file || '')} <small>v${v.v} · ${fmtDT(Date.parse(v.createdAt) || v.createdAt)} · ${esc(users.nameOf(v.by))} · ${v.accounts || v.n || ''}</small></span>${v.v === app.tb.v ? badge(L('النشط', 'Active'), 'ok') : readOnly() ? '' : btn(L('استخدام', 'Use'), 'tb.use', { data: { v: v.v }, sm: 1 })}</li>`).join('')}</ul>`);
}
function prior() {
  const p = app.tb.prior; return (p ? note(`${L('المقارنة الحالية من: ', 'Current comparatives from: ')}<b>${esc(priorLabel())}</b> (${p.map.size}).${p.src === 'file' && !readOnly() ? ' ' + btn(L('إزالة الملف', 'Remove file'), 'tb.priordel', { sm: 1 }) : ''}`, p.partial ? 'warn' : 'ok') : note(L('لا توجد أرصدة سابقة. ارفع ميزان السنة السابقة، أو أنشئ ارتباطها في نفس الشركة.', 'No prior balances. Import the prior-year trial balance, or create that engagement in the same company.'), 'warn')) + (readOnly() ? '' : wizard());
}
const setCls = (o, code, i) => { const k = codeKey(code), x = i === '' ? null : taxonomy[i]; o['tbc.' + k] = x ? [x.st, x.g, x.u, x.n] : '-'; o['tbq.' + k] = null; o['tba.' + k] = null; o['tbm.' + k] = null; };
act({
  'tb.pick': async () => { const f = await pickFile('.xlsx,.xlsm,.csv,.tsv,.txt,.xls'); if (f) await start(f, app.route.arg === 'prior'); }, 'tb.sign': el => { W.sign = el.value; W.pickedSign = true; check(); app.redraw(); }, 'tb.drop': el => { W.drop = el.checked; check(); app.redraw(); }, 'tb.cancel': () => { W = null; app.redraw(); }, 'tb.save': saveTb,
  'tb.sheet': async el => { const t = await readFile(W.f, el.value); Object.assign(W, { rows: t.rows, sheet: t.sheet, hr: detectHeader(t.rows) }); mapCols(); app.redraw(); }, 'tb.hr': el => { W.hr = Math.max(0, Math.min(W.rows.length - 1, el.value - 1)); mapCols(); app.redraw(); }, 'tb.map': el => { const f = el.dataset.f; for (const k in W.map) if (el.value !== '' && W.map[k] === +el.value) delete W.map[k]; if (el.value === '') delete W.map[f]; else W.map[f] = +el.value; check(); app.redraw(); },
  'tb.q': el => { flt.q = el.value; app.redraw(); }, 'tb.st': el => { flt.st = el.dataset.v; flt.n = 200; app.redraw(); }, 'tb.more': () => { flt.n += 500; app.redraw(); }, 'tb.auto': async () => { const n = await autoClassify(); toast(L(`بُوِّب ${n} حسابًا. راجع الاقتراحات منخفضة الثقة.`, `${n} accounts mapped. Review the low-confidence suggestions.`), 'ok'); app.redraw(); },
  'tb.cls': async el => { const o = {}; setCls(o, el.dataset.code, el.value); app.eng.setMany(o); await remember(); app.redraw(); }, 'tb.area': el => { S('tba.' + codeKey(el.dataset.code), el.value); app.redraw(); }, 'tb.ok': async el => { S('tbq.' + codeKey(el.dataset.code), null); await remember(); app.redraw(); },
  'tb.okall': async () => { const o = {}; for (const c of document.querySelectorAll('[data-pick]')) o['tbq.' + codeKey(c.dataset.pick)] = null; app.eng.setMany(o); await remember(); app.redraw(); }, 'tb.all': el => { for (const c of document.querySelectorAll('[data-pick]')) c.checked = el.checked; },
  'tb.bulk': async () => { const v = document.getElementById('bulkcls').value, l = [...document.querySelectorAll('[data-pick]:checked')]; if (v === '' || !l.length) throw new Error(L('اختر البند وحدد حسابًا واحدًا على الأقل.', 'Choose an item and select at least one account.')); const o = {}; for (const c of l) setCls(o, c.dataset.pick, v); app.eng.setMany(o); await remember(); app.redraw(); },
  'tb.use': async el => { S('tbv.active', +el.dataset.v, { noUndo: true }); await loadTb(); app.redraw(); }, 'tb.priordel': async () => { await app.fs.remove(app.eng.path + '/tb/prior/y1.json'); await loadTb(); app.redraw(); },
  'tb.tpl': async () => (await import('./exports.js')).tbTemplate(), 'tb.xlsx': async () => (await import('./exports.js')).exportTb(),
});
export const dropTb = async f => start(f, app.route.arg === 'prior');
