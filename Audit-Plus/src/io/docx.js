/** كتابة مستند Word من كتل محرك المستندات. */
import { writeZip } from './zip.js';

const x = s => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
/** opts: {title, header, footer, rtl}; blocks: {t:'title'|'h'|'h4'|'p'|'li'|'table', x, b?, head?, rows?} */
export async function buildDocx(blocks, { title = '', header = '', rtl = true } = {}) {
  const bidi = rtl ? '<w:bidi/>' : '', rr = rtl ? '<w:rtl/>' : '';
  /* الحقول الناقصة تظهر بتظليل أصفر داخل المستند */
  const runs = (s, bold, size) => String(s ?? '').split(/(\u0001[^\u0002]*\u0002)/).filter(Boolean).map(p => {
    const miss = p[0] === '\u0001', t = miss ? `[${p.slice(1, -1)}]` : p, pr = `<w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>${bold ? '<w:b/><w:bCs/>' : ''}<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>${miss ? '<w:highlight w:val="yellow"/>' : ''}${rr}</w:rPr>`;
    return t.split('\n').map((l, i) => `<w:r>${pr}${i ? '<w:br/>' : ''}<w:t xml:space="preserve">${x(l)}</w:t></w:r>`).join('');
  }).join('');
  const para = (inner, { jc = 'start', before = 0, after = 120, ind = '', keep = '' } = {}) => `<w:p><w:pPr>${keep}${bidi}<w:spacing w:before="${before}" w:after="${after}" w:line="300" w:lineRule="auto"/>${ind}<w:jc w:val="${jc}"/></w:pPr>${inner}</w:p>`;
  const cell = (v, head) => `<w:tc><w:tcPr>${head ? '<w:shd w:val="clear" w:color="auto" w:fill="E8EFED"/>' : ''}</w:tcPr>${para(runs(v, head, 19), { after: 40, before: 40 })}</w:tc>`;
  const table = b => `<w:tbl><w:tblPr>${rtl ? '<w:bidiVisual/>' : ''}<w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(s => `<w:${s} w:val="single" w:sz="4" w:color="B9C4C1"/>`).join('')}</w:tblBorders></w:tblPr><w:tr><w:trPr><w:tblHeader/></w:trPr>${b.head.map(h => cell(h, true)).join('')}</w:tr>${b.rows.map(r => `<w:tr>${r.map(c => cell(c)).join('')}</w:tr>`).join('')}</w:tbl>${para('', { after: 80 })}`;
  const body = blocks.map(b => b.t === 'table' ? table(b) : b.t === 'title' ? para(runs(b.x, true, 32), { jc: 'center', after: 240 }) : b.t === 'h' ? para(runs(b.x, true, 25), { before: 240, keep: '<w:keepNext/>' }) : b.t === 'h4' ? para(runs(b.x, true, 22), { before: 160, keep: '<w:keepNext/>' }) : b.t === 'li' ? para(runs('•  ' + b.x, false, 22), { ind: '<w:ind w:start="360" w:hanging="220"/>', after: 60 }) : para((b.b ? runs(b.b + ': ', true, 22) : '') + runs(b.x, false, 22), { jc: 'both' })).join('');
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"', X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', T = 'application/vnd.openxmlformats-officedocument.wordprocessingml.';
  return writeZip([
    { name: '[Content_Types].xml', data: `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${T}document.main+xml"/><Override PartName="/word/header1.xml" ContentType="${T}header+xml"/><Override PartName="/word/footer1.xml" ContentType="${T}footer+xml"/></Types>` },
    { name: '_rels/.rels', data: `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/></Relationships>` },
    { name: 'word/_rels/document.xml.rels', data: `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/header" Target="header1.xml"/><Relationship Id="rId2" Type="${R}/footer" Target="footer1.xml"/></Relationships>` },
    { name: 'word/header1.xml', data: `${X}<w:hdr ${W}>${para(runs(header, false, 17), { jc: 'center' })}</w:hdr>` },
    { name: 'word/footer1.xml', data: `${X}<w:ftr ${W}><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText>PAGE</w:instrText></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>` },
    { name: 'word/document.xml', data: `${X}<w:document ${W}><w:body>${title ? para(runs(title, true, 32), { jc: 'center', after: 240 }) : ''}${body}<w:sectPr><w:headerReference w:type="default" r:id="rId1"/><w:footerReference w:type="default" r:id="rId2"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1300" w:right="1200" w:bottom="1200" w:left="1200" w:header="600" w:footer="500" w:gutter="0"/>${bidi}</w:sectPr></w:body></w:document>` },
  ], T + 'document');
}
