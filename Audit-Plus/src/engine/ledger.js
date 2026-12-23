/** نموذج الميزان: الحسابات + التبويب + التسويات المعتمدة + المجالات. كل الأرصدة: مدين موجب. */
import { areaBy, areas } from '../content/index.js';
import { codeKey, normAr, num } from '../core/util.js';
import { resolveClass } from './classify.js';

/** سطور القيد: إما قائمة متعددة الأطراف أو الصيغة القديمة (مدين واحد ودائن واحد). */
export function entryLines(a) {
  if (Array.isArray(a.lines) && a.lines.length) return a.lines.map(l => ({ code: l.code || '', name: l.name || '', amt: num(l.dr) - num(l.cr) }));
  const v = Math.abs(num(a.amt)), out = [];
  if (a.drc || a.dr) out.push({ code: a.drc || '', name: a.dr || '', amt: v });
  if (a.crc || a.cr) out.push({ code: a.crc || '', name: a.cr || '', amt: -v });
  return out;
}
export const entryBalanced = a => Math.abs(entryLines(a).reduce((s, l) => s + l.amt, 0)) < 0.01;
export const isBooked = a => a.adj === 'Adjusted';

export function adjustmentMap(entries, filter = isBooked) {
  const m = new Map();
  for (const a of entries) if (filter(a)) for (const l of entryLines(a)) if (l.code) m.set(l.code, (m.get(l.code) || 0) + l.amt);
  return m;
}

/* تمييز المجالات التي تشترك في نفس خط القائمة */
const HINT = {
  GG: /منح|منحه|grant/, LSR: /تاجير تمويلي|مؤجر|lessor|finance lease|صافي الاستثمار/, DEF: /ايرادات مؤجله|ايراد مؤجل|deferred (income|revenue)/,
  DTX: /مؤجل|deferred/, ZKT: /زكا|zakat/, ITB: /ضريبه الدخل|ضرايب الدخل|income tax|ضريبه الشركات|ارباح تجاريه/, OTX: /قيمه مضافه|كسب العمل|مرتبات|خصم|اضافه|دمغه|vat|withholding|stamp|payroll/,
  SBP: /خيارات|مدفوعات مبنيه|share.?based|sbp|esop/,
};
const byLine = {};
for (const a of areas) for (const l of a.lines) (byLine[l] ||= []).push(a);
export const lineAreas = byLine;

export function areaFor(r, c) {
  let list = byLine[c?.line];
  if (!list) return null;
  if (list.length === 1) return list[0];
  const txt = normAr(`${r.name} ${r.nameEn || ''} ${c.u} ${c.n}`);
  for (const id of ['GG', 'LSR', 'DEF', 'DTX', 'ZKT', 'ITB', 'OTX', 'SBP']) if (HINT[id].test(txt)) { const a = list.find(x => x.id === id); if (a) return a; }
  if (c.line === 'oliab' && c.g === 'مطلوبات متداولة') return areaBy.OCL;
  if (c.line === 'nonop') return areaBy[r.cb < 0 ? 'OIN' : 'OEX'];
  const g = list.filter(a => !a.gf || a.gf === c.g);
  if (g.length) list = g;
  return list.find(a => !HINT[a.id]) || list[0];
}
/** إشارة العرض الطبيعية لكل مجال. */
export const areaSign = a => ['EQ', 'NCL', 'CL'].includes(a.sup) || ['REV', 'OIN', 'OCI'].includes(a.id) ? -1 : 1;

/**
 * يبني النموذج. rows: صفوف الميزان؛ get: قارئ مفاتيح الارتباط؛ entries: التسويات؛
 * prior: خريطة أرصدة السابقة؛ priorPartial: المقارنة من أرصدة أول المدة (مركز مالي فقط).
 */
export function buildLedger({ rows, get, entries = [], prior = null, priorPartial = false, filter }) {
  const adj = adjustmentMap(entries, filter), list = [], by = new Map(), unclassified = [];
  const data = new Map(areas.map(a => [a.id, { rows: [], cy: 0, cyu: 0, py: null, ob: 0, bud: null, plCy: 0, plPy: null, area: a }]));
  const all = rows.slice(), codes = new Set(rows.map(r => r.code));
  /* حساب استحدثته تسوية ولم يرد في الميزان */
  for (const a of entries) if ((filter || isBooked)(a)) for (const l of entryLines(a)) if (l.code && !codes.has(l.code)) { codes.add(l.code); all.push({ code: l.code, name: l.name || l.code, nameEn: '', ob: 0, mvDr: 0, mvCr: 0, cb: 0, extra: true }); }
  /* رصيد سابق لحساب اختفى من ميزان هذه السنة */
  if (prior && !priorPartial) for (const [c, v] of prior) if (!codes.has(c) && Math.abs(v) > 0.005) { codes.add(c); all.push({ code: c, name: get('tbn.' + codeKey(c), c), nameEn: '', ob: 0, mvDr: 0, mvCr: 0, cb: 0, gone: true }); }
  for (const r of all) {
    const k = codeKey(r.code), o = get('tbc.' + k, null);
    let c = Array.isArray(o) ? resolveClass(o) : o === '-' ? null : r.stmt ? resolveClass([r.stmt, r.grp ?? r.cgrp, r.sub, r.note]) : null;
    const line = get('tbm.' + k, null);
    if (c && line && line !== '-') c = { ...c, line };
    const pl = c && c.st !== 'SFP';
    const x = { r, code: r.code, name: r.name, nameEn: r.nameEn, c, cyu: r.cb, adj: adj.get(r.code) || 0, ob: r.ob || 0, bud: r.bud ?? null, py: prior && !(priorPartial && pl) ? prior.get(r.code) || 0 : null };
    x.cy = x.cyu + x.adj;
    const forced = areaBy[get('tba.' + k, '')];
    x.area = c ? (forced || areaFor(r, c))?.id || '' : '';
    list.push(x); by.set(r.code, x);
    if (!c) { if (!r.gone) unclassified.push(x); continue; }
    const d = data.get(x.area);
    if (!d) continue;
    d.rows.push(x);
    /* مجال المركز المالي: رصيده من المركز المالي وحده، ومصروفه المرتبط (إهلاك، خسائر ائتمان…) يُعرض منفصلًا */
    if (pl && d.area.sup !== 'PL') { x.related = true; d.plCy += x.cy; if (x.py != null) d.plPy = (d.plPy || 0) + x.py; } else { d.cy += x.cy; d.cyu += x.cyu; d.ob += x.ob; if (x.py != null) d.py = (d.py || 0) + x.py; if (x.bud != null) d.bud = (d.bud || 0) + x.bud; }
  }
  const lines = {};
  for (const x of list) if (x.c?.line) lines[x.c.line] = (lines[x.c.line] || 0) + x.cy;
  return { rows: list, by, areas: data, unclassified, lines, hasPrior: !!prior, priorPartial, hasOpening: rows.some(r => Math.abs(r.ob || 0) > 0.005) };
}
