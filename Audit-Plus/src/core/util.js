/** أدوات عامة بلا أي اعتماد على المتصفح أو على حالة التطبيق. */

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const words = s => String(s ?? '').split(/[,\s]+/).filter(Boolean);

/** بصمة FNV-1a 32 بت. مفاتيح القوائم والجداول المحفوظة مبنية عليها، فلا يجوز تغييرها. */
export function fnv(s) {
  s = String(s);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}

const digits = s => s
  .replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x660))
  .replace(/[\u06F0-\u06F9]/g, d => String(d.charCodeAt(0) - 0x6F0));

/** توحيد النص العربي والإنجليزي للبحث: الألف والياء والتاء المربوطة والتشكيل والأرقام. */
export function normAr(s) {
  return digits(String(s ?? '').normalize('NFKC').toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627')
    .replace(/\u0649/g, '\u064A').replace(/\u0629/g, '\u0647')
    .replace(/\u0624/g, '\u0648').replace(/\u0626/g, '\u064A'))
    .replace(/\s+/g, ' ').trim();
}

/* ---------- الأرقام ---------- */

export const round2 = n => Math.round((n || 0) * 100) / 100;

/**
 * تحليل صارم لخلية رقمية: يعيد null للفارغ و NaN لما ليس رقمًا.
 * يقبل (1,234.50) و 1,234- والأرقام العربية ولاحقة مدين/دائن.
 */
export function parseNum(v) {
  if (v == null) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  if (typeof v === 'boolean') return NaN;
  let s = String(v).trim();
  if (!s || s === '-' || s === '—') return null;
  s = digits(s).replace(/٫/g, '.').replace(/[\s٬\u00A0'’]/g, '').replace(/[\u2212\u2013]/g, '-');
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  if (/-$/.test(s)) { neg = !neg; s = s.slice(0, -1); }
  if (/^-/.test(s)) { neg = !neg; s = s.slice(1); }
  if (/(cr|دائن|د)$/i.test(s)) { neg = !neg; s = s.replace(/(cr|دائن|د)$/i, ''); } else s = s.replace(/(dr|مدين|م)$/i, '');
  s = s.replace(/^[^\d.,]+|[^\d.,]+$/g, '');
  if (!s) return NaN;
  const c = s.lastIndexOf(','), d = s.lastIndexOf('.');
  if (c > -1 && d > -1) s = c > d ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (c > -1) {
    const p = s.split(',');
    s = /^\d{1,3}(,\d{3})+$/.test(s) || p.length !== 2 || p[1].length > 2 ? s.replace(/,/g, '') : s.replace(',', '.');
  }
  if (!/^\d*\.?\d+$|^\d+\.$/.test(s)) return NaN;
  const n = parseFloat(s);
  return neg ? -n : n;
}

/** تحويل متسامح إلى رقم: أي شيء غير مفهوم يصبح صفرًا. */
export const num = v => { const n = parseNum(typeof v === 'string' ? v.replace(/%$/, '') : v); return Number.isFinite(n) ? n : 0; };

export const fmt0 = v => v == null || !Number.isFinite(v) ? '—' : v < -0.5 ? `(${Math.abs(Math.round(v)).toLocaleString('en-US')})` : Math.abs(Math.round(v)).toLocaleString('en-US');
export const fmt2 = v => {
  if (v == null || !Number.isFinite(v)) return '';
  const t = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return v < 0 && t !== '0.00' ? `(${t})` : t;
};
/** صيغة تخزين حدود الأهمية النسبية (متوافقة مع البيانات السابقة). */
export const fmtStore = v => Number.isFinite(v) && v ? Math.round(v).toLocaleString('en-US') : '-';
export const fmtPct = (v, d = 1) => v == null || !Number.isFinite(v) ? '—' : v.toFixed(d) + '%';
export const fmtSize = b => b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : (b / 1048576).toFixed(1) + ' MB';

/* ---------- التواريخ ---------- */

const p2 = n => String(Math.floor(n)).padStart(2, '0');
export function localISO(d) {
  d = d == null ? new Date() : new Date(d);
  const o = -d.getTimezoneOffset(), a = Math.abs(o);
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}${o >= 0 ? '+' : '-'}${p2(a / 60)}:${p2(a % 60)}`;
}
export const today = () => localISO().slice(0, 10);
export const fmtDT = ms => { if (!ms) return ''; const t = localISO(ms); return t.startsWith('NaN') ? '' : `${t.slice(0, 10)} ${t.slice(11, 16)}`; };
export function addDays(iso, n) { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return localISO(d).slice(0, 10); }
export const daysBetween = (a, b) => Math.round((Date.parse(b + 'T12:00:00') - Date.parse(a + 'T12:00:00')) / 864e5);

const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
export const longDate = s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return m ? `${+m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}` : String(s || ''); };

/** يقبل رقم إكسل التسلسلي أو نصًا بترتيب سنة-شهر-يوم أو يوم/شهر/سنة. */
export function parseDate(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return v > 20000 && v < 80000 ? new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10) : null;
  const s = digits(String(v).trim());
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s);
  const ok = (y, mo, d) => mo >= 1 && mo <= 12 && d >= 1 && d <= new Date(y, mo, 0).getDate() ? `${y}-${p2(mo)}-${p2(d)}` : null;
  if (m) return ok(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/.exec(s);
  if (m) {
    let d = +m[1], mo = +m[2], y = +m[3];
    if (y < 100) y += 2000;
    if (mo > 12 && d <= 12) [d, mo] = [mo, d];
    return ok(y, mo, d);
  }
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : localISO(t).slice(0, 10);
}

/* ---------- المعرّفات والملفات ---------- */

export function rnd36(n) {
  const a = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(a, b => '0123456789abcdefghijklmnopqrstuvwxyz'[b % 36]).join('');
}
export const uid = (p = '') => p + Date.now().toString(36) + rnd36(6);
/** ترميز كود الحساب داخل مفتاح العملية (النقطة فاصل المفاتيح). */
export const codeKey = c => encodeURIComponent(String(c)).replace(/\./g, '%2E');

export function sanitizeName(s, max = 60) {
  s = String(s ?? '').normalize('NFC').replace(/[<>:"/\\|?*\u0000-\u001F\u007F]/g, '_').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').replace(/^[. ]+/, '');
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(s)) s = '_' + s;
  if (s.length > max) s = s.slice(0, max).replace(/[. ]+$/, '');
  return s || '_';
}

export function b64(buf) {
  const a = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000));
  return btoa(s);
}
export const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

/* ---------- متفرقات ---------- */

export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const sum = (a, f = x => x) => a.reduce((s, x) => s + (f(x) || 0), 0);
export function groupBy(list, f) { const m = new Map(); for (const x of list) { const k = f(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; }
export function debounce(fn, ms) { let h; const d = (...a) => { clearTimeout(h); h = setTimeout(() => fn(...a), ms); }; d.cancel = () => clearTimeout(h); return d; }
export const natCmp = (a, b) => String(a).localeCompare(String(b), 'en', { numeric: true });
