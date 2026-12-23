/** تنفيذ العمل الثقيل في Worker، مع بديل على الخيط الرئيسي إن منعه المتصفح. */
import code from 'virtual:worker';
import { readTable } from '../io/sheet.js';
import { runJet } from '../engine/jet.js';
import { L } from '../core/i18n.js';

let w = null, off = false, n = 0; const wait = new Map();
function worker() {
  if (w || off) return w;
  try {
    w = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
    w.onmessage = ({ data }) => { const p = wait.get(data.id); wait.delete(data.id); data.err ? p.no(new Error(data.err)) : p.ok(data.ok); };
    w.onerror = () => { off = true; w = null; for (const p of wait.values()) p.no(new Error('worker')); wait.clear(); };
  } catch { off = true; }
  return w;
}
const local = { read: a => readTable(a.buf, a.name, a.sheet), jet: a => runJet(a) };
export function job(name, args) { const x = worker(); if (!x) return Promise.resolve(local[name](args)); return new Promise((ok, no) => { const id = ++n; wait.set(id, { ok, no }); x.postMessage({ id, job: name, args }); }); }
export async function readFile(f, sheet) {
  try { return await job('read', { buf: await f.arrayBuffer(), name: f.name, sheet }); } catch (e) {
    if (/OLD_XLS/.test(e.message)) throw new Error(L('صيغة xls القديمة غير مدعومة. احفظ الملف بصيغة xlsx أو csv ثم أعد رفعه.', 'The old .xls format is not supported. Save the file as .xlsx or .csv and upload again.'));
    if (/NOT_XLSX/.test(e.message)) throw new Error(L('الملف ليس ملف Excel صالحًا.', 'This is not a valid Excel file.')); throw e;
  }
}
