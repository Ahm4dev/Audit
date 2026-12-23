/** قراءة ملف الميزان: كشف صف العناوين، ربط الأعمدة، بناء الحسابات، والتحقق. */
import { fmt2, normAr, parseNum, round2 } from '../core/util.js';
import { L, SEP } from '../core/i18n.js';

export const FIELDS = [
  ['code', 'كود الحساب', 'Account code'], ['name', 'اسم الحساب (عربي)', 'Account name (Arabic)'], ['nameEn', 'اسم الحساب (إنجليزي)', 'Account name (English)'],
  ['obDr', 'أول المدة — مدين', 'Opening — debit'], ['obCr', 'أول المدة — دائن', 'Opening — credit'], ['ob', 'أول المدة (صافي)', 'Opening (net)'],
  ['mvDr', 'حركة الفترة — مدين', 'Movement — debit'], ['mvCr', 'حركة الفترة — دائن', 'Movement — credit'],
  ['cbDr', 'آخر المدة — مدين', 'Closing — debit'], ['cbCr', 'آخر المدة — دائن', 'Closing — credit'], ['cb', 'آخر المدة (صافي)', 'Closing (net)'],
  ['py', 'السنة السابقة (صافي)', 'Prior year (net)'], ['bud', 'الموازنة', 'Budget'], ['branch', 'الفرع / مركز التكلفة', 'Branch / cost centre'],
  ['stmt', 'القائمة المالية', 'Statement'], ['grp', 'بند القائمة', 'Statement group'], ['sub', 'التصنيف الفرعي', 'Sub-classification'], ['note', 'الإيضاح', 'Note'],
];
const KW = {
  code: ['كود الحساب', 'رقم الحساب', 'رمز الحساب', 'account code', 'account no', 'account number', 'acct no', 'gl code', 'gl account', 'الكود', 'كود', 'الرقم', 'code', 'number', 'no'],
  nameEn: ['english name', 'name en', 'name (en)', 'الاسم بالانجليزي', 'الاسم الانجليزي'],
  name: ['اسم الحساب', 'الحساب', 'account name', 'account description', 'البيان', 'الوصف', 'account', 'description', 'name'],
  py: ['رصيد السنه السابقه', 'السنه السابقه', 'سنه سابقه', 'العام السابق', 'السنه الماضيه', 'العام الماضي', 'سنه المقارنه', 'prior year', 'previous year', 'last year', 'comparative', 'py'],
  bud: ['الموازنه التقديريه', 'الموازنه', 'budget'], branch: ['مركز التكلفه', 'مركز تكلفه', 'الفرع', 'القسم', 'branch', 'cost center', 'cost centre', 'department'],
  stmt: ['القائمه الماليه', 'نوع القائمه', 'القائمه', 'statement'], grp: ['بند القائمه', 'بند القوائم', 'المجموعه', 'group'],
  sub: ['التصنيف الفرعي', 'التبويب', 'التصنيف', 'classification'], note: ['اسم الايضاح', 'الايضاح', 'note'],
};
for (const k in KW) KW[k] = KW[k].map(normAr);
const opening = h => /(اول|بدايه|افتتاح|open|begin|^ob\b|b\/f)/.test(h), closing = h => /(اخر|نهايه|ختام|clos|ending|^cb\b|c\/f)/.test(h);
const debit = h => /(مدين|debit|\bdr\b)/.test(h), credit = h => /(داين|credit|\bcr\b)/.test(h), movement = h => /(حركه|حركات|الفتره|خلال|مجاميع|movement|period|activity|transactions)/.test(h);

const known = h => Object.values(KW).some(l => l.some(k => h === k || (k.length > 3 && h.includes(k)))) || debit(h) || credit(h) || opening(h) || closing(h);
export function detectHeader(rows) {
  let best = 0, top = 0;
  for (let i = 0; i < Math.min(rows.length, 30); i++) { const s = (rows[i] || []).reduce((n, c) => n + (typeof c === 'string' && c.trim() ? (known(normAr(c)) ? 2 : 0.1) : 0), 0); if (s > top) { top = s; best = i; } }
  return best;
}

/** رؤوس من صفين (أول المدة | مدين/دائن): ندمج العنوان العلوي مع السفلي. */
export function headerTexts(rows, hr) {
  const h = (rows[hr] || []).map(c => String(c ?? '').trim()), up = rows[hr - 1] || [];
  if (hr < 1 || !up.some(c => { const n = normAr(c); return n && (opening(n) || closing(n) || movement(n)); }) || !h.some(x => debit(normAr(x)))) return h;
  let last = '';
  return h.map((x, i) => { const u = String(up[i] ?? '').trim(); if (u) last = u; const n = normAr(x); return (debit(n) || credit(n)) && !opening(n) && !closing(n) ? `${last} ${x}` : x || u; });
}

export function detectColumns(headers, sample = []) {
  const H = headers.map(normAr), m = {}, used = new Set();
  const take = (f, i) => { if (i >= 0 && m[f] == null && !used.has(i)) { m[f] = i; used.add(i); } };
  const find = f => { for (const k of KW[f]) { const i = H.findIndex((h, j) => !used.has(j) && h === k); if (i >= 0) return i; } for (const k of KW[f]) { if (k.length < 4) continue; const i = H.findIndex((h, j) => !used.has(j) && h.includes(k) && !debit(h) && !credit(h)); if (i >= 0) return i; } return -1; };
  for (const f of ['nameEn', 'py', 'bud', 'branch', 'stmt', 'grp', 'sub', 'note']) take(f, find(f));
  H.forEach((h, i) => {
    if (used.has(i)) return;
    const w = opening(h) ? 'ob' : closing(h) ? 'cb' : movement(h) ? 'mv' : '';
    if (w && debit(h)) take(w + 'Dr', i); else if (w && credit(h)) take(w + 'Cr', i); else if (w === 'ob') take('ob', i); else if (w === 'cb') take('cb', i);
  });
  /* أعمدة مدين/دائن بلا وصف: زوج واحد = الختامي؛ زوجان = حركة ثم ختامي؛ ثلاثة = افتتاحي ثم حركة ثم ختامي */
  const d = H.map((h, i) => i).filter(i => !used.has(i) && debit(H[i])), c = H.map((h, i) => i).filter(i => !used.has(i) && credit(H[i]));
  const slots = ['ob', 'mv', 'cb'].filter(w => m[w + 'Dr'] == null && m[w + 'Cr'] == null && m[w] == null).slice(-d.length || 3);
  d.forEach((i, j) => slots[j] && take(slots[j] + 'Dr', i)); c.forEach((i, j) => slots[j] && take(slots[j] + 'Cr', i));
  take('code', find('code')); take('name', find('name'));
  if (m.cb == null && m.cbDr == null) take('cb', H.findIndex((h, j) => !used.has(j) && /(رصيد|balance|amount|المبلغ)/.test(h)));
  if (m.code == null) take('code', H.findIndex((h, k) => !used.has(k) && sample.length && sample.filter(r => /^[\d.\-/ ]{2,}$/.test(String(r[k] ?? '').trim())).length > sample.length * 0.7));
  if (m.name == null) take('name', H.findIndex((h, k) => !used.has(k) && sample.filter(r => /[\u0600-\u06FFa-z]{3}/i.test(String(r[k] ?? ''))).length > sample.length * 0.7));
  return m;
}

/** الصفوف ← حسابات بأرصدة صافية (مدين موجب). الحسابات الرئيسية التجميعية تُستبعد عند تفعيل الخيار. */
export function buildAccounts(rows, hr, map, { dropParents = true } = {}) {
  const out = [], issues = { blank: 0, totals: 0, noCode: 0, parents: 0, bad: [], roll: [] };
  const txt = (r, f) => map[f] == null ? '' : String(r[map[f]] ?? '').trim();
  for (let i = hr + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    if (!r.some(c => c != null && String(c).trim() !== '')) { issues.blank++; continue; }
    const code = txt(r, 'code').replace(/\.0$/, ''), name = txt(r, 'name'), nameEn = txt(r, 'nameEn');
    if (/^(ال)?(اجمالي|مجموع)|^(grand |sub)?total/.test(normAr(code || name || nameEn))) { issues.totals++; continue; }
    const n = f => { if (map[f] == null) return null; const v = parseNum(r[map[f]]); if (Number.isNaN(v)) { issues.bad.push({ row: i + 1, field: f, value: String(r[map[f]]) }); return 0; } return v; };
    const net = w => map[w] != null ? n(w) || 0 : Math.abs(n(w + 'Dr') || 0) * Math.sign(n(w + 'Dr') || 1) - (n(w + 'Cr') || 0);
    const has = w => map[w] != null || map[w + 'Dr'] != null || map[w + 'Cr'] != null;
    if (!code) { issues.noCode++; continue; }
    const a = { row: i + 1, code, name: name || nameEn, nameEn, ob: round2(net('ob')), mvDr: round2(n('mvDr')), mvCr: round2(n('mvCr')), py: map.py == null ? null : round2(n('py')), bud: map.bud == null ? null : n('bud'), branch: txt(r, 'branch'), stmt: txt(r, 'stmt'), grp: txt(r, 'grp'), sub: txt(r, 'sub'), note: txt(r, 'note') };
    a.cb = has('cb') ? round2(net('cb')) : round2(a.ob + a.mvDr - a.mvCr);
    if (has('cb') && has('ob') && map.mvDr != null && Math.abs(a.ob + a.mvDr - a.mvCr - a.cb) > 0.5) issues.roll.push({ code, diff: round2(a.ob + a.mvDr - a.mvCr - a.cb) });
    out.push(a);
  }
  return dropParents ? removeParents(out, issues) : { accounts: merge(out, issues), issues };
}

/** حساب أب = كوده بادئة لأكواد تليه ومجموعها يساوي رصيده. */
function removeParents(list, issues) {
  const codes = [...list].sort((a, b) => a.code < b.code ? -1 : a.code > b.code ? 1 : 0), drop = new Set();
  const stack = [];
  const close = p => { if (p.n > 0 && Math.abs(p.sum - p.a.cb) < 0.5) drop.add(p.a); };
  for (const a of codes) {
    while (stack.length && !a.code.startsWith(stack.at(-1).a.code)) close(stack.pop());
    const p = stack.at(-1);
    if (p && a.code !== p.a.code) { p.sum += a.cb; p.n++; }
    stack.push({ a, sum: 0, n: 0 });
  }
  while (stack.length) close(stack.pop());
  issues.parents = drop.size;
  return { accounts: merge(list.filter(a => !drop.has(a)), issues), issues };
}
function merge(list, issues) {
  const m = new Map(); issues.dups = [];
  for (const a of list) {
    const o = m.get(a.code);
    if (!o) { m.set(a.code, { ...a }); continue; }
    issues.dups.push(a.code);
    for (const f of ['ob', 'mvDr', 'mvCr', 'cb']) o[f] = round2(o[f] + a[f]);
    if (a.py != null) o.py = round2((o.py || 0) + a.py);
    if (a.bud != null) o.bud = (o.bud || 0) + a.bud;
    if (a.branch !== o.branch) o.branch = '';
  }
  return [...m.values()];
}

export function validate(accts, issues, prior) {
  const errors = [], warnings = [], info = [], t = (f, g = x => x) => accts.reduce((s, a) => s + g(a[f] || 0), 0);
  const dr = t('cb', x => Math.max(0, x)), cr = t('cb', x => Math.max(0, -x)), net = dr - cr;
  if (!accts.length) errors.push(L('لم تُقرأ أي حسابات. راجع صف العناوين وعمود الكود.', 'No accounts were read. Check the header row and the code column.'));
  else if (Math.abs(net) > 1) errors.push(L(`الميزان غير متوازن: مدين ${fmt2(dr)} ودائن ${fmt2(cr)}، الفرق ${fmt2(net)}.`, `Trial balance does not balance: Dr ${fmt2(dr)}, Cr ${fmt2(cr)}, difference ${fmt2(net)}.`));
  else info.push(L(`الميزان متوازن عند ${fmt2(dr)}.`, `Balanced at ${fmt2(dr)}.`));
  if (issues.bad.length) errors.push(L(`${issues.bad.length} قيمة غير رقمية عوملت كصفر: `, `${issues.bad.length} non-numeric values treated as zero: `) + issues.bad.slice(0, 6).map(x => L(`صف ${x.row} «${x.value}»`, `row ${x.row} "${x.value}"`)).join(SEP()));
  if (Math.abs(t('ob')) > 1) warnings.push(L(`أرصدة أول المدة غير متوازنة بفرق ${fmt2(t('ob'))}.`, `Opening balances are out by ${fmt2(t('ob'))}.`));
  if (Math.abs(t('mvDr') - t('mvCr')) > 1) warnings.push(L(`حركة المدين لا تساوي حركة الدائن (الفرق ${fmt2(t('mvDr') - t('mvCr'))}).`, `Debit movement differs from credit movement by ${fmt2(t('mvDr') - t('mvCr'))}.`));
  if (issues.dups.length) warnings.push(L(`جُمعت ${issues.dups.length} من السطور المكررة لنفس الكود: `, `${issues.dups.length} duplicate code lines were merged: `) + [...new Set(issues.dups)].slice(0, 8).join(SEP()));
  if (issues.noCode) warnings.push(L(`استُبعد ${issues.noCode} صف بلا كود.`, `${issues.noCode} rows without a code were skipped.`));
  if (issues.roll.length) warnings.push(L(`${issues.roll.length} حسابًا لا تتحقق فيه معادلة (أول المدة + الحركة = آخر المدة): `, `${issues.roll.length} accounts fail opening + movement = closing: `) + issues.roll.slice(0, 6).map(x => `${x.code} (${fmt2(x.diff)})`).join(SEP()));
  if (issues.parents) info.push(L(`استُبعد ${issues.parents} حسابًا رئيسيًا تجميعيًا لمنع التكرار.`, `${issues.parents} parent (summary) accounts were excluded to avoid double counting.`));
  if (prior?.size) {
    const cur = new Set(accts.map(a => a.code)), gone = [...prior].filter(([c, v]) => !cur.has(c) && Math.abs(v) > 0.5);
    if (gone.length) warnings.push(L(`${gone.length} حسابًا له رصيد في السنة السابقة وغير موجود الآن: `, `${gone.length} accounts with prior-year balances are missing: `) + gone.slice(0, 8).map(x => x[0]).join(SEP()));
  }
  return { errors, warnings, info, totals: { dr: round2(dr), cr: round2(cr), net: round2(net), accounts: accts.length } };
}
