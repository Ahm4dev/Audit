/** قراءة XLSX و CSV إلى مصفوفة صفوف. تعمل في الصفحة أو داخل Worker (بلا DOMParser). */
import { readZip } from './zip.js';

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unesc = s => s.replace(/&(#x?[\da-f]+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m).replace(/_x([\dA-F]{4})_/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
const attr = (tag, n) => { const m = new RegExp(`(?:^|\\s)${n}="([^"]*)"`).exec(tag); return m ? unesc(m[1]) : null; };
const texts = xml => { let s = ''; const re = /<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g; let m; const x = xml.replace(/<(?:\w+:)?rPh[\s\S]*?<\/(?:\w+:)?rPh>/g, ''); while ((m = re.exec(x))) s += unesc(m[1]); return s; };
const colNo = ref => { let n = 0; for (const c of ref) { const k = c.charCodeAt(0); if (k < 65 || k > 90) break; n = n * 26 + k - 64; } return n - 1; };

export async function openXlsx(buf) {
  const zip = readZip(buf), dec = new TextDecoder(), get = async n => { const f = zip.get(n); return f ? dec.decode(await f()) : ''; };
  const wb = await get('xl/workbook.xml'); if (!wb) throw new Error('NOT_XLSX');
  const rel = {}; for (const m of (await get('xl/_rels/workbook.xml.rels')).matchAll(/<Relationship\s([^>]*)>/g)) rel[attr(m[1], 'Id')] = attr(m[1], 'Target').replace(/^\/?(xl\/)?/, 'xl/');
  const sheets = [...wb.matchAll(/<(?:\w+:)?sheet\s([^>]*)>/g)].map(m => ({ name: attr(m[1], 'name'), path: rel[attr(m[1], 'r:id')], hidden: /hidden/i.test(attr(m[1], 'state') || '') })).filter(s => s.path);
  const shared = [...(await get('xl/sharedStrings.xml')).matchAll(/<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>|<(?:\w+:)?si\/>/g)].map(m => texts(m[1] || ''));
  return {
    sheets,
    async rows(i = 0) {
      const xml = await get(sheets[i].path), out = [], re = /<(?:\w+:)?c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g; let r = 0;
      for (const rm of xml.matchAll(/<(?:\w+:)?row(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)) {
        r = +(attr(rm[1] || '', 'r') || r + 1); const row = []; let c = -1, m; re.lastIndex = 0;
        while ((m = re.exec(rm[2] || ''))) {
          const ref = attr(m[1], 'r'), t = attr(m[1], 't'); c = ref ? colNo(ref) : c + 1;
          const v = /<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/.exec(m[2] || '')?.[1];
          row[c] = t === 'inlineStr' ? texts(m[2] || '') : v == null ? null : t === 's' ? shared[+v] ?? '' : t === 'str' ? unesc(v) : t === 'b' ? v === '1' : t === 'e' ? null : +v;
        }
        while (out.length < r - 1) out.push([]);
        for (let k = 0; k < row.length; k++) if (row[k] === undefined) row[k] = null;
        out[r - 1] = row;
      }
      return out;
    },
  };
}

export function parseCsv(text) {
  text = text.replace(/^\uFEFF/, '');
  const head = text.split(/\r?\n/).slice(0, 15).join('\n'), delim = [',', ';', '\t', '|'].map(d => [d, head.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const out = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; continue; }
    if (c === '"' && cur === '') q = true;
    else if (c === delim) { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); out.push(row); row = []; cur = ''; }
    else cur += c;
  }
  if (cur !== '' || row.length) { row.push(cur); out.push(row); }
  return out;
}
export function decodeText(u8) {
  if (u8[0] === 0xFF && u8[1] === 0xFE) return new TextDecoder('utf-16le').decode(u8);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch { return new TextDecoder('windows-1256').decode(u8); }
}
/** ملف ← {sheets, rows}. sheet: رقم الورقة، أو تعبير نمطي لاختيارها بالاسم. */
export async function readTable(buf, name, sheet) {
  const u8 = new Uint8Array(buf);
  if (u8[0] === 0x50 && u8[1] === 0x4B) {
    const wb = await openXlsx(u8); let i = typeof sheet === 'number' ? sheet : -1;
    if (sheet instanceof RegExp) i = wb.sheets.findIndex(s => sheet.test(s.name));
    if (i < 0) i = Math.max(0, wb.sheets.findIndex(s => !s.hidden));
    return { sheets: wb.sheets.map(s => s.name), sheet: i, rows: await wb.rows(i) };
  }
  if (u8[0] === 0xD0 && u8[1] === 0xCF) throw new Error('OLD_XLS');
  return { sheets: [], sheet: 0, rows: parseCsv(decodeText(u8)) };
}
