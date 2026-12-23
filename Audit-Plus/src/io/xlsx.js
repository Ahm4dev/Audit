/** كتابة XLSX منسق: عناوين، أرقام، مجاميع بمعادلات حقيقية، تجميد الرأس، اتجاه يمين. */
import { writeZip } from './zip.js';
import { getLang } from '../core/i18n.js';

const x = s => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const colName = i => { let s = ''; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
/* الأنماط: 0 عادي، 1 رأس، 2 رقم، 3 مجموع، 4 عنوان، 5 نسبة، 6 نص ملتف، 7 مجموعة */
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0;(#,##0);\\-"/></numFmts><fonts count="4"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font><font><b/><sz val="14"/><name val="Arial"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F4E4A"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8EFED"/></patternFill></fill></fills><borders count="3"><border/><border><bottom style="thin"><color rgb="FFD5DAD8"/></bottom></border><border><top style="thin"/><bottom style="double"/></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="8"><xf borderId="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf><xf fontId="1" fillId="2" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="164" borderId="1" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf><xf numFmtId="164" fontId="2" borderId="2" applyNumberFormat="1" applyFont="1" applyBorder="1"/><xf fontId="3" applyFont="1"/><xf numFmtId="10" borderId="1" applyNumberFormat="1" applyBorder="1"/><xf borderId="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf fontId="2" fillId="3" applyFont="1" applyFill="1"/></cellXfs></styleSheet>`;

/**
 * sheets: [{name, title?, meta?:[..], cols:[{h,w?,t?:'n'|'p'|'w'}], rows:[[..]|{group:نص}], sum?:[أرقام الأعمدة]}]
 */
export async function buildXlsx(sheets) {
  const used = new Set(), files = [], names = [];
  sheets.forEach((s, i) => {
    let base = String(s.name || 'Sheet').replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31) || 'Sheet', n = base, k = 2;
    while (used.has(n.toLowerCase())) n = base.slice(0, 28) + ' ' + k++; used.add(n.toLowerCase()); names.push(n);
    const out = []; let r = 0;
    const cell = (c, v, st) => v == null || v === '' ? `<c r="${colName(c)}${r}" s="${st}"/>` : typeof v === 'number' && Number.isFinite(v) ? `<c r="${colName(c)}${r}" s="${st}"><v>${v}</v></c>` : `<c r="${colName(c)}${r}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`;
    const line = (cells, ht) => { r++; out.push(`<row r="${r}"${ht ? ` ht="${ht}" customHeight="1"` : ''}>${cells()}</row>`); };
    if (s.title) line(() => cell(0, s.title, 4), 22);
    for (const m of s.meta || []) line(() => cell(0, m, 0));
    if (r) line(() => '');
    if (!s.plain) line(() => s.cols.map((c, j) => cell(j, c.h, 1)).join(''), 24);
    const top = r;
    for (const row of s.rows) line(() => row.head ? s.cols.map((_, j) => cell(j, row.head[j], 1)).join('') : s.plain && Array.isArray(row) ? s.cols.map((_, j) => cell(j, row[j], typeof row[j] === 'number' ? 2 : 6)).join('') : Array.isArray(row) ? s.cols.map((c, j) => cell(j, row[j], c.t === 'n' ? 2 : c.t === 'p' ? 5 : c.t === 'w' ? 6 : 0)).join('') : s.cols.map((_, j) => cell(j, j ? '' : row.group, 7)).join(''));
    if (s.sum?.length && s.rows.length) { const a = top + 1, b = r; line(() => s.cols.map((_, j) => s.sum.includes(j) ? `<c r="${colName(j)}${r}" s="3"><f>SUM(${colName(j)}${a}:${colName(j)}${b})</f><v>${s.rows.reduce((t, q) => t + (Array.isArray(q) && +q[j] || 0), 0)}</v></c>` : cell(j, '', 3)).join('')); }
    files.push({ name: `xl/worksheets/sheet${i + 1}.xml`, data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"${getLang() === 'ar' ? ' rightToLeft="1"' : ''}>${s.plain ? '' : `<pane ySplit="${top}" topLeftCell="A${top + 1}" activePane="bottomLeft" state="frozen"/>`}</sheetView></sheetViews><cols>${s.cols.map((c, j) => `<col min="${j + 1}" max="${j + 1}" width="${c.w || (c.t === 'n' ? 16 : 24)}" customWidth="1"/>`).join('')}</cols><sheetData>${out.join('')}</sheetData>${s.rows.length ? `<autoFilter ref="A${top}:${colName(s.cols.length - 1)}${top + s.rows.length}"/>` : ''}<pageSetup orientation="landscape" paperSize="9" fitToHeight="0"/></worksheet>` });
  });
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', T = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
  return writeZip([
    { name: '[Content_Types].xml', data: `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${T}sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${T}styles+xml"/>${names.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${T}worksheet+xml"/>`).join('')}</Types>` },
    { name: '_rels/.rels', data: `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: 'xl/workbook.xml', data: `${X}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><sheets>${names.map((n, i) => `<sheet name="${x(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${names.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>` },
    { name: 'xl/styles.xml', data: STYLES }, ...files,
  ], T + 'sheet');
}
