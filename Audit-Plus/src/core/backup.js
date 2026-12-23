/** نسخ احتياطية تزايدية: كل ملف يُخزَّن مرة واحدة ببصمة SHA-256، والنسخة قائمة ببصمات الملفات. */
import { app } from './app.js';
import { logErr, walk } from './fs.js';
import { audit, readJSON, retry, writeJSON } from './data.js';
import { localISO, rnd36 } from './util.js';
import { L } from './i18n.js';

const ROOT = '_backups';
const skip = p => /^_backups(\/|$)|(^|\/)_presence(\/|$)/.test(p);
const obj = h => `${ROOT}/objects/${h.slice(0, 2)}/${h}`;
const hash = async b => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await b.arrayBuffer())), x => x.toString(16).padStart(2, '0')).join('');

export async function createBackup(kind = 'manual', note = '', onp = () => {}) {
  const files = await walk(app.fs, '', skip);
  const man = { format: 'MEAP-backup', version: 2, id: 'bk-' + localISO().replace(/[:T+]/g, '-').slice(0, 19) + '-' + rnd36(4), kind, note, createdAt: localISO(), by: app.session?.id || 'system', byName: app.session?.name || '', files: [], bytes: 0, newObjects: 0 };
  let i = 0;
  for (const p of files) {
    const b = await app.fs.readBlob(p); if (!b) continue;
    const h = await hash(b);
    if (!await app.fs.stat(obj(h))) { await retry(() => app.fs.writeBlob(obj(h), b)); man.newObjects++; }
    man.files.push({ path: p, size: b.size, sha256: h }); man.bytes += b.size;
    onp(++i, files.length);
  }
  await writeJSON(`${ROOT}/snapshots/${man.id}.json`, man);
  await writeJSON(ROOT + '/state.json', { last: Date.now(), lastId: man.id, by: man.by });
  audit('backup.create', { id: man.id, kind, files: man.files.length });
  await prune();
  return man;
}

export async function listBackups() {
  const out = [];
  for (const f of await app.fs.list(ROOT + '/snapshots')) { const m = await readJSON(`${ROOT}/snapshots/${f.name}`); if (m) out.push({ ...m, files: m.files.length }); }
  return out.sort((a, b) => String(b.createdAt).localeCompare(a.createdAt));
}
const manifest = async id => { const m = await readJSON(`${ROOT}/snapshots/${id}.json`); if (!m) throw new Error(L('النسخة غير موجودة.', 'Backup not found.')); return m; };

export async function verifyBackup(id) {
  const m = await manifest(id), bad = [], seen = new Set();
  for (const f of m.files) { if (seen.has(f.sha256)) continue; seen.add(f.sha256); const b = await app.fs.readBlob(obj(f.sha256)); if (!b || await hash(b) !== f.sha256) bad.push(f.path); }
  audit('backup.verify', { id, bad: bad.length });
  return { files: m.files.length, bad };
}

/**
 * الاستعادة تأخذ نسخة أولًا، وتتحقق من كل ملف قبل كتابته، ثم تزيل ما أُضيف بعد النسخة ضمن النطاق؛
 * ولو بقيت سجلات العمليات الأحدث لأعادت الدمج إلى الحالة الجديدة.
 */
export async function restoreBackup(id, prefix = '', onp = () => {}) {
  const m = await manifest(id), v = await verifyBackup(id);
  if (v.bad.length) throw new Error(L('النسخة تالفة: ', 'The backup is damaged: ') + v.bad.slice(0, 3).join(', '));
  const pre = await createBackup('pre-restore', id);
  const want = m.files.filter(f => f.path.startsWith(prefix)), keep = new Set(want.map(f => f.path));
  if (!want.length) throw new Error(L('لا ملفات ضمن هذا النطاق في النسخة.', 'No files in this scope in the backup.'));
  let n = 0;
  for (const f of want) {
    const cur = await app.fs.readBlob(f.path);
    if (!cur || cur.size !== f.size || await hash(cur) !== f.sha256) await app.fs.writeBlob(f.path, await app.fs.readBlob(obj(f.sha256)));
    onp(++n, want.length);
  }
  for (const p of await walk(app.fs, prefix.replace(/\/$/, ''), skip)) if (!keep.has(p) && p !== '_settings.json' && !p.startsWith('_audit/')) await app.fs.remove(p);
  audit('backup.restore', { id, prefix, files: n, preRestore: pre.id });
  return n;
}

export async function deleteBackup(id) { await app.fs.remove(`${ROOT}/snapshots/${id}.json`); await sweep(); }

async function prune() {
  const keep = Math.max(1, +app.settings.backup.keep || 10);
  const auto = (await listBackups()).filter(b => b.kind === 'auto').slice(keep);
  for (const b of auto) await app.fs.remove(`${ROOT}/snapshots/${b.id}.json`);
  if (auto.length) await sweep();
}
/** حذف الكائنات التي لا تشير إليها أي نسخة. */
async function sweep() {
  const used = new Set();
  for (const f of await app.fs.list(ROOT + '/snapshots')) { const m = await readJSON(`${ROOT}/snapshots/${f.name}`); if (!m) return; m.files.forEach(x => used.add(x.sha256)); }
  for (const p of await walk(app.fs, ROOT + '/objects')) if (!used.has(p.split('/').pop())) await app.fs.remove(p);
}

export async function autoBackup() {
  const every = { off: 0, daily: 864e5, weekly: 7 * 864e5 }[app.settings.backup.freq] ?? 864e5;
  if (!every) return;
  const s = await readJSON(ROOT + '/state.json', { last: 0 });
  if (Date.now() - s.last < every || !(await app.fs.list('companies')).length) return;
  await createBackup('auto').catch(e => logErr('auto backup', e, 'warn'));
}
