/** العمل الثقيل خارج خيط الواجهة: قراءة الملفات واختبار القيود. */
import { readTable } from './io/sheet.js';
import { runJet } from './engine/jet.js';

const jobs = { read: a => readTable(a.buf, a.name, a.sheet), jet: a => runJet(a) };
self.onmessage = async ({ data: { id, job, args } }) => {
  try { self.postMessage({ id, ok: await jobs[job](args) }); } catch (e) { self.postMessage({ id, err: e.message || String(e) }); }
};
