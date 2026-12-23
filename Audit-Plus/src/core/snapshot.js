/** ملفات مقروءة بشريًا تُشتق من الحالة المدمجة. المصدر الحقيقي هو سجل العمليات؛ هذه للاطلاع خارج البرنامج. */
import { items, papers, procs } from '../content/index.js';
import { localISO, sanitizeName } from './util.js';

const DIR = { f: 'findings', a: 'adjustments', r: 'review-notes', ref: 'references' };

export function paperTitle(st, ref) { return items[ref] || papers[ref] || st.get('cwp.' + ref, null) || { ar: ref, en: ref }; }
export const paperDir = (st, ref) => `${st.path}/working-papers/${sanitizeName(ref, 16)}__${sanitizeName(paperTitle(st, ref).en || paperTitle(st, ref).ar || 'Working Paper')}`;

function engagementFile(st) {
  const o = { format: 'MEAP-engagement', version: 3, companyId: st.meta.companyId ?? null, year: st.get('eng.year', ''), info: {}, procedures: { status: {}, notes: {} }, checklists: {}, conclusions: {}, customWorkingPapers: {}, summary: {}, updatedAt: localISO() };
  for (const [k, v] of st.entries()) {
    const i = k.indexOf('.'), h = k.slice(0, i), r = k.slice(i + 1);
    if (h === 'eng') o.info[r] = v; else if (h === 'st') o.procedures.status[r] = v; else if (h === 'nt') o.procedures.notes[r] = v;
    else if (h === 'ck' || h === 'ckc') o.checklists[k] = v; else if (h === 'cc') o.conclusions[r] = v; else if (h === 'cwp') o.customWorkingPapers[r] = v;
  }
  const s = Object.values(o.procedures.status), done = s.filter(x => ['CP', 'RV', 'CL', 'NA'].includes(x)).length, total = Object.keys(procs).length;
  o.summary = { proceduresTotal: total, proceduresDone: done, exceptions: s.filter(x => x === 'EX').length, pct: Math.round(done / total * 100), findings: st.records('f').length, adjustments: st.records('a').length, reviewNotesOpen: st.records('r').filter(r => r.status !== 'Cleared').length };
  return o;
}

export async function snapshot(st, keys, write) {
  const eng = new Set(['eng', 'st', 'nt', 'ck', 'ckc', 'cc', 'cwp', 'f', 'a', 'r']);
  let main = false;
  const wps = new Set(), recs = new Set(), docs = new Set(); let pbc = false;
  for (const k of keys) {
    const [h, id] = k.split('.');
    if (eng.has(h)) main = true;
    if (h === 'wp') wps.add(id); else if (DIR[h]) recs.add(h + ':' + id); else if (h === 'doc') docs.add(id); else if (h === 'pbx') pbc = true;
  }
  if (main) await write(st.path + '/engagement.json', engagementFile(st));
  for (const ref of wps) {
    const pre = `wp.${ref}.`, t = paperTitle(st, ref), data = {};
    for (const [k, v] of st.entries(pre)) data[k.slice(pre.length)] = v;
    await write(paperDir(st, ref) + '/data.json', { format: 'MEAP-working-paper', version: 4, ref, title: { ar: t.ar, en: t.en }, data, updatedAt: localISO() });
  }
  for (const x of recs) {
    const [h, id] = x.split(':'), pre = `${h}.${id}.`, data = {};
    for (const [k, v] of st.entries(pre)) data[k.slice(pre.length)] = v;
    await write(`${st.path}/${DIR[h]}/${sanitizeName(id, 40)}.json`, { format: 'MEAP-' + DIR[h], id, ...data });
  }
  for (const id of docs) { const pre = `doc.${id}.`, data = {}; for (const [k, v] of st.entries(pre)) data[k.slice(pre.length)] = v; await write(`${st.path}/documents/${sanitizeName(id, 40)}/data.json`, { format: 'MEAP-document', version: 2, template: id, data, updatedAt: localISO() }); }
  if (pbc) { const data = {}; for (const [k, v] of st.entries('pbx.')) data[k.slice(4)] = v; await write(st.path + '/pbc/requests.json', { format: 'MEAP-pbc', data, updatedAt: localISO() }); }
}
