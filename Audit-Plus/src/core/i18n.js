/**
 * اللغة: نصوص الواجهة تُكتب بجوار بعضها L('عربي','English')،
 * والمحتوى المهني (عربي الأصل) يُترجم من القاموس بأطول عبارة مطابقة عبر T(نص).
 */
let lang = 'ar', dict = null, first = null, sorted = null;
const cache = new Map();

export const getLang = () => lang;
export const isEn = () => lang === 'en';
export const setLang = l => { lang = l === 'en' ? 'en' : 'ar'; };
export const L = (ar, en) => lang === 'en' ? en : ar;
/** فاصلة القوائم باللغة الحالية. */
export const SEP = () => lang === 'en' ? ', ' : '، ';

const AR = /[\u0600-\u06FF\u0750-\u077F]/;
const TOKEN = /[\u0600-\u060B\u060D-\u061A\u061C-\u061E\u0620-\u06FF\u0750-\u077F]+|[0-9٠-٩]+(?:[.,٫٬][0-9٠-٩]+)*|[A-Za-z_]+|\s+|[\s\S]/g;
const PUNCT = { '،': ',', '؛': ';', '؟': '?', '«': '"', '»': '"', '٪': '%', 'ـ': '' };
const isNum = s => /^[0-9٠-٩]/.test(s);
const west = s => s.replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660));

function tokens(text) {
  const out = [];
  for (const t of text.match(TOKEN) || []) {
    if (/^\s+$/.test(t)) { if (out.length && out[out.length - 1].k !== ' ') out.push({ k: ' ', r: ' ' }); } else out.push({ k: isNum(t) ? '#' : t, r: t });
  }
  return out;
}

export function setDictionary(d) {
  dict = d; first = new Map(); sorted = null; cache.clear();
  for (const key in d) {
    const k = tokens(key);
    if (!k.length) continue;
    if (!first.has(k[0].k)) first.set(k[0].k, new Set());
    first.get(k[0].k).add(k.length);
  }
  for (const [f, s] of first) first.set(f, [...s].sort((a, b) => b - a));
}
export const hasDictionary = () => !!dict;

export function T(text) {
  if (lang !== 'en' || !text || !dict) return text;
  text = String(text);
  if (!AR.test(text)) return text;
  const hit = cache.get(text);
  if (hit !== undefined) return hit;
  const lead = text.match(/^\s*/)[0], tail = text.match(/\s*$/)[0];
  const tk = tokens(text.trim());
  let out = '', i = 0;
  while (i < tk.length) {
    let done = false;
    for (const n of first.get(tk[i].k) || []) {
      if (i + n > tk.length) continue;
      const part = tk.slice(i, i + n);
      const e = dict[part.map(t => t.k).join('')];
      if (e === undefined) continue;
      const nums = part.filter(t => t.k === '#').map(t => west(t.r));
      out += e.replace(/#/g, () => nums.shift() || '#');
      i += n; done = true; break;
    }
    if (!done) { const r = tk[i].r; out += PUNCT[r] ?? west(r); i++; }
  }
  out = lead + out + tail;
  if (cache.size > 30000) cache.clear();
  cache.set(text, out);
  return out;
}
/** نص مزدوج جاهز: يُفضَّل الإنجليزي المكتوب يدويًا على القاموس. */
export const bi = (ar, en) => lang === 'en' ? (en || T(ar)) : ar;
