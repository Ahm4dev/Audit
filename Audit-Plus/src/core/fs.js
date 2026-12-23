import { rnd36 } from './util.js';

/* ---------- سجل الأخطاء: آخر 300 خطأ ---------- */
const LOG_KEY = 'meap.errlog';
export const errorLog = (() => { try { return JSON.parse(localStorage.getItem(LOG_KEY) || '[]'); } catch { return []; } })();
export function logErr(ctx, e, level = 'error') {
  errorLog.push({ t: Date.now(), ctx: String(ctx), lv: level, m: String(e?.message || e || '').slice(0, 500), st: String(e?.stack || '').split('\n').slice(0, 3).join(' | ').slice(0, 400) });
  errorLog.splice(0, Math.max(0, errorLog.length - 300));
  try { localStorage.setItem(LOG_KEY, JSON.stringify(errorLog)); } catch { /* الذاكرة وحدها تكفي */ }
}

/* ---------- تفضيلات الجهاز ---------- */
const memory = new Map();
export const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return memory.has(k) ? JSON.parse(memory.get(k)) : d; } },
  set(k, v) { const s = JSON.stringify(v); try { localStorage.setItem(k, s); return true; } catch { memory.set(k, s); return false; } },
  del(k) { memory.delete(k); try { localStorage.removeItem(k); } catch { /* لا شيء محفوظ */ } },
};
export const DEVICE = LS.get('meap.device', null) || (() => { const d = rnd36(10); LS.set('meap.device', d); return d; })();

/* ---------- مخزن مفتاح/قيمة صغير: مقبض المجلد والجلسة ---------- */
function openDb(name, init) {
  let p;
  return () => p ||= new Promise((res, rej) => {
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => init(r.result);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
function txRunner(db, store) {
  return (mode, fn) => db().then(d => new Promise((res, rej) => {
    const x = d.transaction(store, mode); let out;
    fn(x.objectStore(store), v => { out = v; });
    x.oncomplete = () => res(out);
    x.onerror = () => rej(x.error || new Error('IndexedDB error'));
    x.onabort = () => rej(x.error || Object.assign(new Error('IndexedDB aborted'), { name: 'QuotaExceededError' }));
  }));
}
const kvTx = txRunner(openDb('meap-local', db => db.createObjectStore('kv')), 'kv');
export const KV = {
  get: k => kvTx('readonly', (s, set) => { const r = s.get(k); r.onsuccess = () => set(r.result); }),
  set: (k, v) => kvTx('readwrite', s => { s.put(v, k); }),
  del: k => kvTx('readwrite', s => { s.delete(k); }),
};

const clean = p => String(p).replace(/^\/+|\/+$/g, '');

/** نظام ملفات افتراضي داخل المتصفح. */
export function browserFS() {
  const run = txRunner(openDb('meap-vfs', db => db.createObjectStore('f', { keyPath: 'p' })), 'f');
  const rec = p => run('readonly', (s, set) => { const g = s.get(clean(p)); g.onsuccess = () => set(g.result); });
  return {
    kind: 'idb', label: 'IndexedDB',
    async readText(p) { const r = await rec(p); return !r ? null : typeof r.d === 'string' ? r.d : r.d.text(); },
    async readBlob(p) { const r = await rec(p); return !r ? null : r.d instanceof Blob ? r.d : new Blob([r.d]); },
    writeText: (p, t) => run('readwrite', s => { t = String(t); s.put({ p: clean(p), d: t, m: Date.now(), s: t.length }); }),
    writeBlob: (p, b) => run('readwrite', s => { s.put({ p: clean(p), d: b, m: Date.now(), s: b.size }); }),
    appendText: (p, t) => run('readwrite', s => {
      p = clean(p); const g = s.get(p);
      g.onsuccess = () => { const d = (typeof g.result?.d === 'string' ? g.result.d : '') + t; s.put({ p, d, m: Date.now(), s: d.length }); };
    }),
    async stat(p) { const r = await rec(p); return r ? { size: r.s, mtime: r.m } : null; },
    async list(dir) {
      const pre = clean(dir) ? clean(dir) + '/' : '';
      const keys = await run('readonly', (s, set) => { const g = s.getAllKeys(IDBKeyRange.bound(pre, pre + '\uffff')); g.onsuccess = () => set(g.result); });
      const m = new Map();
      for (const k of keys) {
        const rest = k.slice(pre.length), i = rest.indexOf('/');
        if (!rest) continue;
        if (i < 0) { if (rest !== '.keep') m.set(rest, 'file'); } else m.set(rest.slice(0, i), 'directory');
      }
      return [...m].map(([name, kind]) => ({ name, kind }));
    },
    mkdir: d => run('readwrite', s => { s.put({ p: clean(d) + '/.keep', d: '', m: Date.now(), s: 0 }); }),
    remove: p => run('readwrite', s => { p = clean(p); s.delete(p); s.delete(IDBKeyRange.bound(p + '/', p + '/\uffff')); }),
  };
}

/** مجلد حقيقي على القرص عبر File System Access. الكتابة ذرّية: ملف مؤقت ثم استبدال. */
export function folderFS(root) {
  const parts = p => String(p).split('/').filter(Boolean);
  const missing = e => e && (e.name === 'NotFoundError' || e.name === 'TypeMismatchError');
  const dir = async (ps, create) => { let d = root; for (const n of ps) d = await d.getDirectoryHandle(n, { create }); return d; };
  const file = async (p, create) => { const ps = parts(p), n = ps.pop(); return (await dir(ps, create)).getFileHandle(n, { create }); };
  const write = async (p, data, append) => {
    const h = await file(p, true);
    const pos = append ? (await h.getFile()).size : 0;
    const w = await h.createWritable({ keepExistingData: !!append });
    try { await w.write(append ? { type: 'write', position: pos, data } : data); await w.close(); } catch (e) { await w.abort().catch(() => {}); throw e; }
  };
  const orNull = async fn => { try { return await fn(); } catch (e) { if (missing(e)) return null; throw e; } };
  return {
    kind: 'fs', root, label: root.name,
    readText: p => orNull(async () => (await (await file(p)).getFile()).text()),
    readBlob: p => orNull(async () => (await file(p)).getFile()),
    writeText: (p, t) => write(p, new Blob([String(t)], { type: 'application/json' })),
    writeBlob: (p, b) => write(p, b),
    appendText: (p, t) => write(p, t, true),
    stat: p => orNull(async () => { const f = await (await file(p)).getFile(); return { size: f.size, mtime: f.lastModified }; }),
    async list(p) {
      const d = await orNull(() => dir(parts(p), false)), out = [];
      if (d) for await (const [name, h] of d.entries()) if (!name.endsWith('.crswap') && name !== '.keep') out.push({ name, kind: h.kind });
      return out;
    },
    mkdir: async p => { await dir(parts(p), true); },
    remove: async p => { const ps = parts(p), n = ps.pop(); await orNull(async () => { await (await dir(ps, false)).removeEntry(n, { recursive: true }); }); },
  };
}

export const FOLDER_OK = typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';

/** يعيد مسارات كل الملفات تحت مجلد. */
export async function walk(fs, path, skip = () => false, out = []) {
  for (const it of await fs.list(path)) {
    const p = path ? path + '/' + it.name : it.name;
    if (skip(p)) continue;
    if (it.kind === 'directory') await walk(fs, p, skip, out); else out.push(p);
  }
  return out;
}

/** نسخ شجرة مع دمج سجلات العمليات (اتحاد السطور) إن وُجدت في الوجهة. */
export async function copyTree(src, dst, from = '', to = from, onp = () => {}) {
  const files = await walk(src, from);
  let n = 0;
  for (const p of files) {
    const q = to + p.slice(from.length);
    if (/(^|\/)(_ops|_audit)\/[^/]+\.jsonl$/.test(q) && await dst.stat(q)) {
      const have = new Set((await dst.readText(q)).split('\n'));
      const add = (await src.readText(p)).split('\n').filter(l => l && !have.has(l));
      if (add.length) await dst.appendText(q, add.join('\n') + '\n');
    } else { const b = await src.readBlob(p); if (b) await dst.writeBlob(q, b); }
    onp(++n, files.length);
  }
  return n;
}
