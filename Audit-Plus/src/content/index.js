/** تحميل المحتوى المهني وبناء الفهارس مرة واحدة. */
import { L } from '../core/i18n.js';
import catalog from './catalog.json';
import papersData from './papers.json';
import library from './library.json';
import formsData from './forms.json';
import templates from './templates.json';
import classification from './classification.json';
import pbc from './pbc.json';
import inquiries from './inquiries.json';
import coso from './coso.json';
import extras from './extras.json';

export { extras, library, templates, classification, pbc, inquiries, coso, formsData, papersData, catalog };

const index = (list, key = 'id') => Object.fromEntries(list.map(x => [x[key], x]));

/* الدليل: أوراق العمل الحالية ومجالات المراجعة */
export const items = catalog.items;
for (const ref in items) { items[ref].ref = ref; items[ref].isa ||= []; }
export const order = catalog.order;
export const areas = catalog.areas;
export const areaBy = index(areas);
export const sections = catalog.secs;
export const papers = papersData.papers;
for (const ref in papers) papers[ref].ref = ref;

/** يحوّل أي مرجع (رقم ظاهر أو مرجع قديم) إلى الورقة الحالية التي تحتويه. */
const byDisp = Object.fromEntries(Object.values(items).map(i => [i.disp, i.ref]));
export function resolveRef(ref) {
  ref = String(ref || '').trim();
  if (items[ref]) return ref;
  return byDisp[ref] || catalog.legacy[ref] || (papers[ref] ? ref : null);
}

export const accounts = index(library.accounts);
export const procs = index(library.procedures);
export const cycles = index(library.cycles);
export const industries = library.industries;
export const templateBy = index(templates.items);
export const assertions = library.assertions;

/* الأوراق القديمة تجمع إجراءاتها حسب مرجعها في برنامج المراجعة */
export const procsByPaper = {};
for (const p of library.procedures) for (const w of String(p.wp || '').split(/[,\s]+/).filter(Boolean)) (procsByPaper[w] ||= []).push(p);

export const areaProcs = a => library.procedures.filter(p => p.src === 'acc' && a.lines.includes(p.acc));
export const areaRisks = a => library.risks.filter(r => r.src === 'acc' && a.lines.includes(r.sid))
  .concat((catalog.areaExtra[a.id]?.rk || []).map((r, i) => ({ id: `x:${a.id}:${i}`, lv: r[0], sig: r[1].includes('S'), fr: r[1].includes('F'), as: r[2].split(','), d: r[3], src: 'area', sn: a.ar })));
export const areaControls = a => library.controls.filter(c => c.src === 'acc' && a.lines.includes(c.acc));

const AS_ORDER = ['E', 'O', 'C', 'A', 'CO', 'V', 'AL', 'R', 'CL', 'P', 'D'];
const asCache = {};
/** التأكيدات ذات الصلة بالمجال من مكتبة الحسابات. */
export function areaAssertions(a) {
  if (asCache[a.id]) return asCache[a.id];
  const s = new Set(a.lines.flatMap(l => String(accounts[l]?.as || '').split(/[,\s]+/)).filter(x => assertions[x]));
  return asCache[a.id] = s.size ? AS_ORDER.filter(x => s.has(x)) : a.sup === 'PL' ? ['O', 'C', 'A', 'CO', 'CL', 'P', 'D'] : ['E', 'C', 'R', 'V', 'CL', 'P', 'D'];
}
export const areaDefault = (a, f) => a.lines.map(l => accounts[l]?.[f]).find(Boolean) || 'M';

/** خط القائمة المالية ← اسم الحساب في المكتبة. */
export const lineName = l => accounts[l]?.n || l;
export const lineNameEn = l => accounts[l]?.en || l;
export const procTypesOf = t => { const x = library.procTypes[t]; return x ? L(x[1], x[0]) : t; };
