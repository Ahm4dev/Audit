/** التصدير: Excel وWord والطباعة. الأوراق تُصدَّر من نفس عرضها على الشاشة، فلا يختلف الملف عنها. */
import { app, G } from '../core/app.js';
import { walk } from '../core/fs.js';
import { L, T, isEn, SEP } from '../core/i18n.js';
import { parseNum, sanitizeName, today } from '../core/util.js';
import { items, sections, templates } from '../content/index.js';
import { buildXlsx } from '../io/xlsx.js';
import { writeZip } from '../io/zip.js';
import { FIELDS } from '../engine/tbimport.js';
import { JET_TESTS } from '../engine/jet.js';
import { equityChanges, EQUITY_COLS } from '../engine/statements.js';
import { act, btn, card, download, esc, icon, printHtml, toast } from './dom.js';
import { refreshGrids } from './fields.js';
import { page } from './shell.js';
import { firm, dispOf, fs, ledger, liveRefs, paperState, STATE, tbReady, titleOf, customPapers, nameL } from './model.js';
import { users } from '../core/auth.js';
import { paperFull } from './paper.js';
import { statement, statementRows } from './fsview.js';
import { pbcData } from './client.js';
import { STATUS as PST } from '../engine/pbc.js';
import { docFile } from './docs.js';
import { head } from './records.js';

const meta = () => [`${app.company?.name || ''} — ${G('eng.year', '')}`, `${firm().name} · ${today()}`];
const name = x => sanitizeName(`${x} - ${app.company.name} ${G('eng.year', '')}`, 110);
const xlsx = async (sheets, n) => download(await buildXlsx(sheets), name(n) + '.xlsx');
const N = h => ({ h, w: 17, t: 'n' }), W = (h, w = 40) => ({ h, w, t: 'w' }), C = (h, w = 14) => ({ h, w });

export const tbSheet = () => { const l = ledger(), ob = l.hasOpening, py = l.hasPrior; return { name: L('الميزان', 'Trial balance'), title: L('ميزان المراجعة', 'Trial balance'), meta: meta(), cols: [C(L('الكود', 'Code')), W(L('الحساب', 'Account')), ...(ob ? [N(L('أول المدة', 'Opening'))] : []), N(L('قبل التسويات', 'Unadjusted')), N(L('التسويات', 'Adjustments')), N(L('النهائي', 'Final')), ...(py ? [N(L('السابق', 'Prior'))] : []), W(L('بند القوائم', 'Statement item'), 30)], rows: l.rows.map(x => [x.code, nameL(x), ...(ob ? [x.ob] : []), x.cyu, x.adj, x.cy, ...(py ? [x.py] : []), x.c ? T(x.c.u) : '']), sum: [2, 3, 4, ...(ob ? [5] : []), ...(py ? [ob ? 6 : 5] : [])] }; };
export const exportTb = () => xlsx([tbSheet()], L('ميزان المراجعة', 'Trial balance'));
export const tbTemplate = async () => download(await buildXlsx([{ name: 'TB', cols: FIELDS.filter(f => !['ob', 'cb', 'stmt', 'grp', 'sub', 'note'].includes(f[0])).map(f => ({ h: L(f[1], f[2]), w: 20 })), rows: [] }]), L('نموذج ميزان المراجعة', 'Trial balance template') + '.xlsx');
export function statementSheets() {
  const y = String(G('eng.year', '')), T0 = { sfp: L('المركز المالي', 'Financial position'), pl: L('الأرباح أو الخسائر', 'Profit or loss'), oci: L('الدخل الشامل', 'Comprehensive income'), cf: L('التدفقات النقدية', 'Cash flows') }, out = [];
  for (const id in T0) { const r = statementRows(id); if (r) out.push({ name: T0[id], title: T0[id], meta: meta(), cols: [W(L('البند', 'Item'), 55), C(L('إيضاح', 'Note'), 9), N(y || L('الحالي', 'Current')), N(L('السابق', 'Prior'))], rows: r.map(x => x[4] === 'grp' ? { group: x[0] } : [x[0], x[1], x[2], x[3]]) }); }
  const e = equityChanges(fs()), row = (n, o) => [n, ...EQUITY_COLS.map(c => o[c[0]]), EQUITY_COLS.reduce((s, c) => s + o[c[0]], 0)], eq = L('التغيرات في الملكية', 'Changes in equity'); out.push({ name: eq, title: eq, meta: meta(), cols: [W('', 34), ...EQUITY_COLS.map(c => N(L(c[1], c[2]))), N(L('الإجمالي', 'Total'))], rows: [...(e.opening ? [row(L('أول العام', 'Opening'), e.opening)] : []), row(L('ربح العام', 'Profit'), e.profit), row(L('الدخل الشامل الآخر', 'OCI'), e.oci), row(L('توزيعات وحركات', 'Distributions and movements'), e.moves), row(L('حركات أخرى', 'Other movements'), e.other), row(L('آخر العام', 'Closing'), e.closing)] });
  return out;
}
export const exportStatements = () => xlsx(statementSheets(), L('القوائم المالية', 'Financial statements'));
export const exportRequests = () => { const st = Object.fromEntries(PST.map(s => [s[0], L(s[1], s[2])])), rows = []; let n = 0; for (const c of pbcData()) { const l = c.list.filter(x => x.on); if (l.length) rows.push({ group: T(c.cat.ar) }, ...l.map(x => [++n, T(x.t), x.ow || '', x.due || '', st[x.st], x.rcv || '', x.nt || ''])); } return xlsx([{ name: L('الطلبات', 'Requests'), title: L('المستندات المطلوبة', 'Documents requested'), meta: meta(), cols: [C('#', 6), W(L('المستند', 'Document'), 70), W(L('المسؤول', 'Contact'), 20), C(L('مطلوب في', 'Due')), C(L('الحالة', 'Status'), 18), C(L('استُلم', 'Received')), W(L('ملاحظات', 'Notes'), 34)], rows }], L('طلبات المستندات', 'Document requests')); };
export const exportJet = R => { const tn = Object.fromEntries(JET_TESTS.map(t => [t[0], L(t[1], t[2])])); return xlsx([{ name: L('القيود', 'Entries'), title: L('قيود للمتابعة', 'Entries to follow up'), meta: [...meta(), R.file || ''], cols: [C(L('القيد', 'Entry')), C(L('التاريخ', 'Date')), C(L('المستخدم', 'User')), W(L('البيان', 'Description'), 44), N(L('مدين', 'Debit')), N(L('دائن', 'Credit')), W(L('المؤشرات', 'Flags'), 44)], rows: R.flagged.map(x => [x.e, x.d || '', x.u, x.ds, x.dr, x.cr, x.flags.map(f => tn[f]).join(SEP())]) }], L('اختبار القيود', 'Journal testing')); };

export const exportCoverage = (c, stdName, status) => xlsx([{ name: L('تغطية المعايير', 'Coverage'), title: L('تغطية متطلبات معايير المراجعة', 'Coverage of auditing standard requirements'), meta: meta(), cols: [C(L('الفقرات', 'Paragraphs'), 12), W(L('المتطلب', 'Requirement'), 70), W(L('أوراق العمل', 'Working papers'), 40), C(L('الحالة', 'Status'), 16), W(L('سبب عدم الانطباق', 'Reason not applicable'), 40)], rows: c.list.flatMap(s => [{ group: `${stdName(s.id)} ${L(s.ar, s.en)}` }, ...s.rows.map(r => [r.p, L(r.ar, r.en), (r.refs.length ? r.refs : r.all).map(dispOf).join(SEP()), status(r.st), r.why])]) }], L('تغطية المعايير', 'Standards coverage'));

/* ---------- من الشاشة إلى جدول أو صفحة مطبوعة ---------- */
/** يستبدل عناصر الإدخال بقيمها ويحذف الأزرار. */
function flat(html) {
  const d = document.createElement('div'); d.innerHTML = html; refreshGrids(d);
  for (const e of d.querySelectorAll('input,textarea,select,output')) {
    let v = e.tagName === 'OUTPUT' ? e.textContent : e.type === 'checkbox' ? (e.checked ? '☑ ' : '☐ ') : e.tagName === 'SELECT' ? (e.value ? e.selectedOptions[0]?.text || '' : '') : e.value; const s = document.createElement('span'); s.className = 'val'; s.textContent = v; e.replaceWith(s);
  }
  for (const e of d.querySelectorAll('.yn')) { const s = document.createElement('b'); s.textContent = e.querySelector('[aria-pressed=true]')?.textContent || '—'; e.replaceWith(s); }
  for (const e of d.querySelectorAll('button.lnk')) e.replaceWith(e.textContent); d.querySelectorAll('button,.btn,datalist,svg,.drop,.hint,.tl').forEach(e => e.remove());
  for (const l of d.querySelectorAll('label.f')) if (!l.querySelector('.val')?.textContent.trim()) l.remove();
  for (const t of d.querySelectorAll('tbody tr')) if ([...t.cells].length > 1 && [...t.cells].every(c => !c.textContent.trim() || c.textContent.trim() === '0.00')) t.remove();
  for (const f of d.querySelectorAll('details')) { const b = f.querySelector('.fb'); if (!b?.textContent.trim()) { f.remove(); continue; } const x = document.createElement('section'), h = document.createElement('h3'); h.textContent = f.querySelector('summary').childNodes.length ? [...f.querySelector('summary').childNodes].filter(n => !n.classList?.contains('sx')).map(n => n.textContent).join(' ') : ''; x.append(h, ...b.childNodes); f.replaceWith(x); }
  for (const a of d.querySelectorAll('a')) a.removeAttribute('href');
  return d;
}
const cellVal = c => { const t = c.textContent.replace(/\s+/g, ' ').trim(); if (c.classList.contains('num')) { const n = parseNum(t); if (n != null && Number.isFinite(n) && !/%/.test(t)) return n; } return t; };
/** صفوف مسطحة من محتوى الورقة. */
function toRows(d) {
  const rows = [], txt = e => e.textContent.replace(/\s+/g, ' ').trim(), walkEl = e => {
    if (e.nodeType === 3) { const t = e.textContent.trim(); if (t) rows.push([t]); return; } if (e.nodeType !== 1) return;
    if (/^H[1-4]$/.test(e.tagName)) { const t = txt(e); if (t) rows.push({ group: t }); } else if (e.tagName === 'TABLE') { for (const r of e.rows) { const v = [...r.cells].flatMap(c => [cellVal(c), ...Array(Math.max(0, c.colSpan - 1)).fill('')]); if (v.some(x => x !== '')) rows.push(r.parentElement.tagName === 'THEAD' ? { head: v } : v); } rows.push([]); }
    else if (e.matches('label.f')) rows.push([txt(e.querySelector('span')), txt(e.querySelector('.val'))]); else if (e.matches('.q')) rows.push([...e.children].map(txt)); else if (e.matches('.stats>div')) rows.push([...e.children].map(txt)); else if (e.matches('li,p,.stats>div,.note,.ck')) { const t = txt(e); if (t) rows.push([t]); } else for (const c of e.childNodes) walkEl(c);
  }; walkEl(d); return rows;
}
const paperSheet = ref => { const d = flat(paperFull(ref)); d.querySelector('h1')?.remove(); const rows = toRows(d), n = Math.max(2, ...rows.map(r => (r.head || (Array.isArray(r) ? r : [])).length)); return { name: dispOf(ref), title: `${dispOf(ref)} ${titleOf(ref)}`, meta: meta(), plain: true, cols: Array.from({ length: n }, (_, i) => ({ h: '', w: i ? 20 : 46 })), rows }; };
export const exportPaper = ref => xlsx([paperSheet(ref)], dispOf(ref));
export const printPapers = refs => { const h = refs.map(r => flat(paperFull(r)).innerHTML).join(''); printHtml(name(refs.length === 1 ? dispOf(refs[0]) : L('ملف المراجعة', 'Audit file')), h, isEn() ? 'ltr' : 'rtl'); };
const index = refs => ({ name: L('الفهرس', 'Index'), title: L('فهرس أوراق العمل', 'Working paper index'), meta: meta(), cols: [C(L('المرجع', 'Ref')), W(L('الورقة', 'Paper'), 60), C(L('الحالة', 'Status'), 16), W(L('أعدها', 'Prepared'), 20), W(L('راجعها', 'Reviewed'), 20)], rows: refs.map(r => { const s = paperState(r), x = STATE[s.st]; return [dispOf(r), titleOf(r), L(x[0], x[1]), users.nameOf(s.prep?.u), users.nameOf(s.rev?.u)]; }) });

const picked = () => { const s = document.getElementById('xsec')?.value || '', only = document.getElementById('xdone')?.checked; return liveRefs().filter(r => (!s || (items[r]?.sec || customPapers().find(c => c.ref === r)?.sec2) === s) && (!only || paperState(r).st !== 'new')); };
page('exports', {
  needs: 'eng', title: () => L('التصدير والطباعة', 'Export and print'),
  html: () => head(L('التصدير والطباعة', 'Export and print'), L('كل الملفات تُنشأ على جهازك.', 'All files are created on your computer.'))
    + '<div class="g2 xp">' + card(icon('file') + L('أوراق العمل', 'Working papers'), `<div class="filters"><select id="xsec" aria-label="${L('القسم', 'Section')}"><option value="">${L('كل الأقسام', 'All sections')}</option>${sections.map(s => `<option value="${s.id}">${esc(L(s.ar, s.en))}</option>`).join('')}</select><label class="ck"><input type="checkbox" id="xdone" checked><span>${L('الأوراق التي بها عمل فقط', 'Only papers with work')}</span></label></div><div class="row">${btn(L('Excel: ملف واحد بفهرس', 'Excel: one workbook with index'), 'x.papers', { ic: 'down', kind: 'pri' })}${btn(L('طباعة أو حفظ PDF', 'Print or save as PDF'), 'x.print', { ic: 'print' })}</div>`)
    + card(icon('table') + L('الأرقام', 'Numbers'), tbReady() ? `<div class="row">${btn(L('القوائم المالية Excel', 'Financial statements Excel'), 'fs.xlsx', { ic: 'down' })}${btn(L('طباعة القوائم والإيضاحات', 'Print statements and notes'), 'x.fs', { ic: 'print' })}${btn(L('الميزان بعد التسويات Excel', 'Adjusted trial balance Excel'), 'tb.xlsx', { ic: 'down' })}</div>` : `<p class="hint">${L('ارفع الميزان أولًا.', 'Import the trial balance first.')}</p>`)
    + card(icon('mail') + L('الخطابات والطلبات', 'Letters and requests'), `<div class="row">${btn(L('الخطابات التي بدأ العمل بها (Word)', 'Started letters (Word)'), 'x.docs', { ic: 'down' })}${btn(L('طلبات المستندات Excel', 'Document requests Excel'), 'pb.xlsx', { ic: 'down' })}</div>`)
    + card(icon('save') + L('ملف الارتباط كاملًا', 'Whole engagement file'), `<p class="hint">${L('ملف مضغوط بكل البيانات والمرفقات وسجل العمليات، للحفظ أو النقل إلى جهاز آخر من صفحة النسخ الاحتياطي.', 'A zip with all data, attachments and the operation log, to keep or to import on another computer from the Backups page.')}</p>${btn(L('تنزيل ملف الارتباط', 'Download engagement file'), 'x.zip', { ic: 'box' })}`) + '</div>',
});
const none = () => { throw new Error(L('لا توجد أوراق بهذا الاختيار.', 'No papers match this selection.')); };
act({
  'x.papers': async () => { const r = picked(); if (!r.length) none(); toast(L(`جارٍ تجهيز ${r.length} ورقة…`, `Preparing ${r.length} papers…`)); await new Promise(q => setTimeout(q, 30)); const sh = [index(r)]; for (const x of r) { sh.push(paperSheet(x)); if (sh.length % 8 === 0) await new Promise(q => setTimeout(q)); } await xlsx(sh, L('أوراق العمل', 'Working papers')); },
  'x.print': async () => { const r = picked(); if (!r.length) none(); printPapers(r); }, 'x.fs': () => printHtml(name(L('القوائم المالية', 'Financial statements')), ['sfp', 'pl', 'oci', 'soce', 'cf', 'notes'].map(s => `<section class="full"><h2>${esc(app.company.name)}</h2>${flat(statement(s)).innerHTML}</section>`).join(''), isEn() ? 'ltr' : 'rtl'),
  'x.docs': async () => { const l = templates.items.filter(t => G(`doc.${t.id}.st`, 'NS') !== 'NS'); if (!l.length) throw new Error(L('لم يبدأ أي خطاب بعد. غيّر حالة الخطاب إلى مسودة أولًا.', 'No letter has been started. Set a letter to Draft first.')); const f = []; for (const t of l) { const d = await docFile(t.id); f.push({ name: sanitizeName(d.name.replace(/\.docx$/, ''), 100) + '.docx', data: d.blob }); } download(await writeZip(f), name(L('الخطابات', 'Letters')) + '.zip'); },
  'x.zip': async () => { const p = app.eng.path, root = app.company._dir, f = []; for (const x of [...await walk(app.fs, p, q => /\/_presence(\/|$)/.test(q)), root + '/company.json', root + '/tb-class.json']) { const b = await app.fs.readBlob(x); if (b) f.push({ name: x, data: b }); } download(await writeZip(f), name(L('ملف الارتباط', 'Engagement file')) + '.zip'); },
});
