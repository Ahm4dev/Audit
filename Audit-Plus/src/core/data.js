/**
 * محرك البيانات: لكل كاتب (مستخدم + جهاز) سجل عمليات خاص به يُضاف إليه ولا يُعدَّل،
 * وتُدمج السجلات بقاعدة «آخر كتابة تفوز» حسب (الوقت، المستخدم، التسلسل).
 * كل عملية تُكتب أولًا في ذاكرة الطوارئ المحلية قبل المجلد، فلا يضيع شيء بإغلاق الصفحة.
 */
import { app, can } from './app.js';
import { DEVICE, FOLDER_OK, KV, LS, browserFS, copyTree, folderFS, logErr, walk } from './fs.js';
import { localISO, natCmp, same, sanitizeName, sleep, uid } from './util.js';
import { L } from './i18n.js';
import { sessionValid } from './auth.js';
import { snapshot } from './snapshot.js';

export const writer = () => (app.session?.id || 'anon') + '__' + DEVICE;
const json = o => JSON.stringify(o, null, 1);
export const readJSON = async (p, d = null) => { const t = await app.fs.readText(p); if (!t) return d; try { return JSON.parse(t); } catch (e) { logErr('JSON ' + p, e); return d; } };
export const writeJSON = (p, o) => retry(() => app.fs.writeText(p, json(o)));

export function errMsg(e) {
  const n = e?.name || '';
  if (n === 'QuotaExceededError') return L('امتلأت مساحة التخزين. احذف مرفقات غير لازمة أو اختر مجلدًا على القرص.', 'Storage is full. Remove attachments or choose a disk folder.');
  if (n === 'NotAllowedError' || n === 'SecurityError') return L('لا يوجد إذن بالكتابة في مجلد الحفظ.', 'No permission to write to the data folder.');
  if (n === 'NotFoundError') return L('المسار غير موجود؛ ربما نُقل أو حُذف.', 'Path not found; it may have been moved or deleted.');
  return e?.message || String(e);
}
export async function retry(fn, tries = 3) {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) {
      if (i + 1 >= tries || e?.name === 'NotAllowedError' || e?.name === 'QuotaExceededError') throw e;
      await sleep(250 * 3 ** i);
    }
  }
}
const locked = fn => navigator.locks ? navigator.locks.request('meap-w-' + writer(), fn) : fn();

/* ---------- مكان الحفظ ---------- */

export async function openStorage() {
  const h = FOLDER_OK ? await KV.get('root').catch(() => null) : null;
  if (!h) return { fs: browserFS() };
  if (await h.queryPermission({ mode: 'readwrite' }) !== 'granted') return { handle: h, needsPermission: true };
  try { await h.entries().next(); } catch (e) { if (e.name === 'NotFoundError') return { handle: h, missing: true }; throw e; }
  return { fs: folderFS(h) };
}
/** يختار المستخدم مجلدًا؛ نستخدم مجلد البيانات بداخله إن وُجد وإلا ننشئه. */
export async function pickFolder() {
  const h = await window.showDirectoryPicker({ id: 'meap-data', mode: 'readwrite' });
  const names = ['Audit-Plus-Data', 'MEAP-Data'];
  if (names.includes(h.name)) return h;
  for (const n of names) { try { return await h.getDirectoryHandle(n); } catch (e) { if (e.name !== 'NotFoundError') throw e; } }
  return h.getDirectoryHandle(names[0], { create: true });
}

const DEFAULTS = { format: 'MEAP-settings', version: 1, schema: 3, firmName: '', poll: 8, backup: { freq: 'daily', keep: 10 }, attach: { maxMB: 100, maxFiles: 200, types: 'pdf,jpg,jpeg,png,gif,webp,bmp,tif,tiff,xlsx,xls,xlsm,csv,docx,doc,pptx,ppt,txt,msg,eml,json,xml,rtf,odt,ods' } };
const withDefaults = s => ({ ...DEFAULTS, ...s, attach: { ...DEFAULTS.attach, ...s.attach }, backup: { ...DEFAULTS.backup, ...s.backup } });

export async function loadSettings() {
  let s = await readJSON('_settings.json');
  if (s?.format !== 'MEAP-settings') {
    if (await app.fs.stat('_settings.json')) throw new Error(L('ملف الإعدادات _settings.json تالف. استعده من نسخة احتياطية.', 'The _settings.json file is damaged. Restore it from a backup.'));
    s = { ...DEFAULTS, storeId: uid('s_'), createdAt: localISO() };
    await app.fs.mkdir('_users'); await app.fs.mkdir('companies'); await writeJSON('_settings.json', s);
  }
  app.settings = withDefaults(s); app.storeId = app.fs.kind + ':' + s.storeId;
}
export async function saveSettings(patch) {
  const s = { ...await readJSON('_settings.json', {}), ...patch, updatedAt: localISO(), updatedBy: app.session?.id };
  await writeJSON('_settings.json', s); app.settings = withDefaults(s); audit('settings', { keys: Object.keys(patch) });
}

/** سجل عام للأعمال خارج الارتباط (شركات، مستخدمون، نسخ). */
export function audit(action, data) {
  app.fs.appendText('_audit/' + writer() + '.jsonl', JSON.stringify({ k: 'sys.' + action, v: data ?? null, t: Date.now(), u: app.session?.id || 'system' }) + '\n').catch(e => logErr('audit', e));
}

/* ---------- الشركات والارتباطات ---------- */

export const companies = {
  list: [],
  async load() {
    const dirs = (await app.fs.list('companies')).filter(d => d.kind === 'directory');
    const all = await Promise.all(dirs.map(async d => { const c = await readJSON('companies/' + d.name + '/company.json'); return c?.id != null ? { ...c, _dir: 'companies/' + d.name } : null; }));
    this.list = all.filter(Boolean).sort((a, b) => natCmp(a.id, b.id));
    return this.list;
  },
  byId(id) { return this.list.find(c => String(c.id) === String(id)); },
  nextId() { return String(Math.max(0, ...this.list.map(c => parseInt(c.id, 10) || 0)) + 1).padStart(3, '0'); },
  async save(c) {
    c = { ...c, format: 'MEAP-company', version: 1, updatedAt: localISO(), updatedBy: app.session.id };
    const isNew = !c._dir, dir = `companies/${sanitizeName(c.id, 20)}__${sanitizeName(c.name)}`;
    if (!String(c.name || '').trim()) throw new Error(L('اسم الشركة مطلوب.', 'Company name is required.'));
    if (isNew) {
      if (this.byId(c.id)) throw new Error(L('رقم الشركة مستخدم بالفعل.', 'Company number is already used.'));
      Object.assign(c, { createdAt: c.updatedAt, createdBy: app.session.id });
    } else if (c._dir !== dir) {
      if (await app.fs.stat(dir + '/company.json')) throw new Error(L('يوجد مجلد بهذا الاسم.', 'A folder with this name exists.'));
      await saver.flush();
      const n = (await walk(app.fs, c._dir)).length;
      await copyTree(app.fs, app.fs, c._dir, dir);
      if ((await walk(app.fs, dir)).length < n) throw new Error(L('تعذر نقل المجلد بالكامل؛ لم يُحذف القديم.', 'The folder could not be fully moved; the old one was kept.'));
      await app.fs.remove(c._dir);
    }
    const { _dir, ...out } = c;
    await writeJSON(dir + '/company.json', out);
    audit(isNew ? 'company.create' : 'company.update', { id: c.id, name: c.name });
    await this.load();
    return this.byId(c.id);
  },
  async remove(c) { await app.fs.remove(c._dir); audit('company.delete', { id: c.id, name: c.name }); await this.load(); },
  async engagements(c) {
    const dirs = (await app.fs.list(c._dir)).filter(d => d.kind === 'directory');
    const all = await Promise.all(dirs.map(async d => { const e = await readJSON(`${c._dir}/${d.name}/engagement.json`); return e ? { ...e, _path: `${c._dir}/${d.name}`, _folder: d.name } : null; }));
    return all.filter(Boolean).sort((a, b) => natCmp(b.year, a.year));
  },
};

export async function createEngagement(c, info, seed = {}) {
  const year = String(info.year || '').trim();
  if (!/^[\w\- ]{2,20}$/.test(year)) throw new Error(L('السنة المالية غير صالحة (مثال: 2026).', 'Invalid fiscal year (example: 2026).'));
  const path = c._dir + '/' + sanitizeName(year, 20);
  if (await app.fs.stat(path + '/engagement.json')) throw new Error(L('يوجد ارتباط لهذه السنة بالفعل.', 'An engagement for this year already exists.'));
  await app.fs.mkdir(path + '/_ops');
  const st = new Engagement(path, { companyId: c.id, companyName: c.name, year });
  await writeJSON(path + '/engagement.json', { format: 'MEAP-engagement', version: 3, companyId: c.id, year });
  temp.set(path, st);
  st.setMany({
    'eng.year': year, 'eng.period': info.period || '', 'eng.fw': info.fw || 'IFRS', 'eng.ind': info.ind || c.industry || '', 'eng.jur': info.jur || 'INT',
    'eng.status': 'active', 'eng.created': localISO(), 'eng.createdBy': app.session.id, ...seed,
  }, { sys: true });
  await saver.flush(); temp.delete(path); audit('engagement.create', { company: c.id, year });
  return path;
}

/* ---------- مخزن الارتباط ---------- */

let seq = 0;
const cmp = (a, b) => (a.t - b.t) || (a.u < b.u ? -1 : a.u > b.u ? 1 : 0) || ((a.s || 0) - (b.s || 0));
const temp = new Map();

export class Engagement {
  constructor(path, meta = {}) { this.path = path; this.meta = meta; this.ver = 0; this.map = new Map(); this.sizes = {}; this.mine = new Map(); this.memo = new Map(); }

  async load() {
    await app.fs.mkdir(this.path + '/_ops');
    await this.pull();
    for (const w of wal.all()) if (w.p === this.path && this.apply(w.o)) saver.queue(this.path, w.o);
    return this;
  }
  apply(op) {
    if (typeof op?.k !== 'string' || typeof op.t !== 'number') return false;
    const cur = this.map.get(op.k);
    if (cur && cmp(cur, op) >= 0) return false;
    this.map.set(op.k, { v: op.v ?? null, t: op.t, u: op.u, s: op.s || 0 }); this.ver++;
    return true;
  }
  /** يقرأ ما استجد من سجلات كل الكاتبين ويعيد العمليات التي غيّرت الحالة. */
  async pull() {
    const changed = [];
    const files = (await app.fs.list(this.path + '/_ops')).filter(f => f.name.endsWith('.jsonl'));
    for (const f of files) {
      const p = this.path + '/_ops/' + f.name, st = await app.fs.stat(p);
      if (!st || this.sizes[f.name] === st.size) continue;
      const txt = await app.fs.readText(p) || '';
      this.sizes[f.name] = st.size;
      for (const line of txt.split('\n')) {
        if (!line) continue;
        let op; try { op = JSON.parse(line); } catch { continue; }
        if (this.apply(op)) changed.push(op);
      }
    }
    return changed;
  }
  get(k, d) { const v = this.map.get(k)?.v; return v == null ? d : v; }
  info(k) { return this.map.get(k); }
  set(k, v, o = {}) {
    if (!app.session) return false;
    if (!o.sys && !can('edit') && !(can('comment') && /\.(cm|so)\./.test(k))) { app.hooks.notify(L('دورك الحالي للقراءة فقط.', 'Your role is read-only.')); return false; }
    if (!o.sys && this.get('eng.status') === 'archived') { app.hooks.notify(L('الارتباط مؤرشف ومقفل.', 'This engagement is archived and locked.')); return false; }
    if (v === undefined) v = null;
    const prev = this.map.get(k), pv = prev?.v ?? null;
    if (same(pv, v) || (pv == null && v === '')) return false;
    const op = { k, v, t: Math.max(Date.now(), (prev?.t || 0) + 1), u: app.session.id, s: ++seq };
    this.map.set(k, { v, t: op.t, u: op.u, s: op.s }); this.ver++; this.mine.set(k, op);
    if (!o.sys && !o.noUndo) undo.push(this, k, pv, o.group);
    wal.push(this.path, op); saver.queue(this.path, op);
    return true;
  }
  /** مجموعة تغييرات تُسجَّل وتُتراجَع كخطوة واحدة. */
  setMany(obj, o = {}) { const g = uid('g'); let n = 0; wal.begin(); try { for (const k in obj) if (this.set(k, obj[k], { ...o, group: g })) n++; } finally { wal.end(); } return n; }
  *entries(prefix = '') { for (const [k, e] of this.map) if (e.v != null && k.startsWith(prefix)) yield [k, e.v]; }
  /** حفظ نتيجة حسابية حتى يتغير أي شيء في الارتباط. */
  cached(name, fn) { const c = this.memo.get(name); if (c && c.ver === this.ver) return c.v; const v = fn(); this.memo.set(name, { ver: this.ver, v }); return v; }

  /** سجلات من نوع واحد: f ملاحظات، a تسويات، r ملاحظات مراجعة، ref مراجع. */
  records(kind) {
    return this.cached('rec:' + kind, () => {
      const m = new Map();
      for (const [k, v] of this.entries(kind + '.')) {
        const i = k.indexOf('.', kind.length + 1); if (i < 0) continue;
        const id = k.slice(kind.length + 1, i);
        if (!m.has(id)) m.set(id, { id });
        m.get(id)[k.slice(i + 1)] = v;
      }
      return [...m.values()].filter(r => !r._del).sort((a, b) => (a.t || 0) - (b.t || 0));
    });
  }
  addRecord(kind, data) {
    let n = 0;
    for (const [k, v] of this.entries(kind + '.')) if (k.endsWith('.no')) n = Math.max(n, parseInt(v, 10) || 0);
    const id = uid(kind + '_'), all = { no: String(n + 1).padStart(3, '0'), date: localISO().slice(0, 10), t: Date.now(), by: app.session.id, ...(kind === 'a' ? {} : { status: 'Open' }), ...data }, o = {};
    for (const f in all) if (all[f] !== '' && all[f] != null) o[`${kind}.${id}.${f}`] = all[f];
    this.setMany(o);
    return id;
  }
  /** سجل كبير: ينقل التاريخ الكامل إلى _audit ويبقي آخر عملية لكل مفتاح. */
  async compact() {
    const name = writer() + '.jsonl', p = this.path + '/_ops/' + name, st = await app.fs.stat(p);
    if (!st || st.size < 600000) return;
    await locked(async () => {
      const txt = await app.fs.readText(p), last = new Map();
      for (const l of txt.split('\n')) { if (!l) continue; try { const o = JSON.parse(l), c = last.get(o.k); if (!c || cmp(c, o) < 0) last.set(o.k, o); } catch { /* سطر مبتور */ } }
      const out = [...last.values()].map(o => JSON.stringify(o)).join('\n') + '\n';
      if (out.length > st.size * 0.8) return;
      await app.fs.appendText(this.path + '/_audit/' + name, txt);
      await app.fs.writeText(p, out);
      delete this.sizes[name];
    });
  }
}

export async function engagementAt(path) {
  if (app.eng?.path === path) return app.eng;
  if (!temp.has(path)) temp.set(path, await new Engagement(path).load());
  return temp.get(path);
}
export const dropTemp = () => temp.clear();

/* ---------- ذاكرة الطوارئ ---------- */

const opId = x => x.o.k + '|' + x.o.t + '|' + x.o.s;
export const wal = {
  buf: null, ok: true,
  key: () => `meap.wal.${app.storeId}.${app.session?.id || 'x'}`,
  all() { return LS.get(this.key(), []); },
  push(p, o) { if (this.buf) this.buf.push({ p, o }); else this.ok = LS.set(this.key(), [...this.all(), { p, o }]); },
  begin() { this.buf ||= []; },
  end() { const b = this.buf; this.buf = null; if (b?.length) this.ok = LS.set(this.key(), [...this.all(), ...b]); },
  drop(items) { const ids = new Set(items.map(opId)); this.ok = LS.set(this.key(), this.all().filter(x => !ids.has(opId(x)))); },
};

/* ---------- الحفظ التلقائي ---------- */

export const saver = {
  q: [], timer: 0, busy: null, fails: 0, state: 'saved', err: '',
  queue(p, o) { this.q.push({ p, o }); this.kick(300); },
  kick(ms) { clearTimeout(this.timer); if (!this.fails) this.show('saving'); this.timer = setTimeout(() => this.flush(), ms); },
  show(s, e = '') { this.state = s; this.err = e; app.hooks.saveState(s, e); },
  pending() { return this.q.length > 0 || !!this.busy; },
  async flush() {
    clearTimeout(this.timer);
    if (this.busy) await this.busy;
    if (!this.q.length) { if (this.state !== 'error') this.show('saved'); return; }
    const batch = this.q.splice(0);
    this.busy = (async () => {
      try {
        await this.write(batch); this.fails = 0; wal.drop(batch);
        if (this.q.length) this.kick(60); else this.show('saved');
        channel?.postMessage({ store: app.storeId });
      } catch (e) {
        this.q.unshift(...batch); this.fails++; logErr('save', e); this.show('error', errMsg(e));
        this.timer = setTimeout(() => this.flush(), Math.min(30000, 1000 * 2 ** Math.min(this.fails, 5)));
      } finally { this.busy = null; }
    })();
    return this.busy;
  },
  async write(batch) {
    const by = new Map();
    for (const x of batch) { if (!by.has(x.p)) by.set(x.p, []); by.get(x.p).push(x.o); }
    for (const [path, ops] of by) {
      if (!await app.fs.stat(path + '/engagement.json')) throw Object.assign(new Error('missing ' + path), { name: 'NotFoundError' });
      await retry(() => locked(() => app.fs.appendText(path + '/_ops/' + writer() + '.jsonl', ops.map(o => JSON.stringify(o)).join('\n') + '\n')));
      const st = await engagementAt(path);
      await snapshot(st, ops.map(o => o.k), writeJSON).catch(e => logErr('snapshot', e, 'warn'));
      st.compact().catch(e => logErr('compact', e, 'warn'));
    }
  },
};

/* ---------- التراجع ---------- */

export const undo = {
  list: [],
  push(st, k, prev, group) {
    const top = this.list.at(-1), now = Date.now();
    if (group && top?.group === group) { top.items.push([k, prev]); return; }
    if (!group && top && top.st === st && top.items.length === 1 && top.items[0][0] === k && now - top.t < 2500) { top.t = now; return; }
    this.list.push({ st, items: [[k, prev]], group, t: now });
    if (this.list.length > 200) this.list.shift();
    app.hooks.undo();
  },
  pop() {
    const u = this.list.pop(); if (!u) return false;
    wal.begin(); for (const [k, v] of u.items.reverse()) u.st.set(k, v, { noUndo: true }); wal.end();
    app.hooks.undo();
    return true;
  },
};

/* ---------- الحضور والمزامنة ---------- */

export const presence = {
  list: [], last: 0,
  async beat(paper = '') {
    if (!app.eng || (Date.now() - this.last < 40000 && this.paper === paper)) return;
    this.last = Date.now(); this.paper = paper;
    await app.fs.writeText(`${app.eng.path}/_presence/${writer()}.json`, JSON.stringify({ u: app.session.id, device: DEVICE, view: app.route.page, wp: paper, t: this.last }));
  },
  async read() {
    const dir = app.eng.path + '/_presence', out = [];
    for (const f of await app.fs.list(dir)) { const p = await readJSON(dir + '/' + f.name); if (p && Date.now() - p.t < 130000 && !(p.u === app.session.id && p.device === DEVICE)) out.push(p); }
    this.list = out;
  },
  leave: async () => { if (app.eng && app.session) await app.fs.remove(`${app.eng.path}/_presence/${writer()}.json`).catch(() => {}); },
};

const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('meap') : null;
if (channel) channel.onmessage = ev => { if (ev.data?.store === app.storeId) setTimeout(() => sync.tick(), 200); };

export const sync = {
  timer: 0, running: false,
  start() { this.stop(); const loop = async () => { await this.tick(); this.timer = setTimeout(loop, (app.fs.kind === 'idb' ? 12 : app.settings.poll || 8) * 1000); }; this.timer = setTimeout(loop, 3000); },
  stop() { clearTimeout(this.timer); },
  async tick() {
    if (this.running || !app.session) return;
    this.running = true;
    try {
      if (!await sessionValid()) { app.hooks.sessionEnded(); return; }
      const st = app.eng; if (!st) return;
      const ops = await st.pull();
      const conflicts = ops.filter(o => { const m = st.mine.get(o.k); return o.u !== app.session.id && m && Math.abs(o.t - m.t) < 9e5 && !same(o.v, m.v); });
      await presence.beat(app.route.page === 'paper' ? app.route.arg : ''); await presence.read();
      if (st === app.eng) app.hooks.remote(ops, conflicts);
    } catch (e) { logErr('sync', e, 'warn'); } finally { this.running = false; }
  },
};

/** كل العمليات المسجلة مرتبة من الأحدث، لسجل النشاط. */
export async function readTrail(path) {
  const out = [], seen = new Set();
  for (const sub of ['_ops', '_audit']) for (const f of await app.fs.list(path + '/' + sub)) {
    if (!f.name.endsWith('.jsonl')) continue;
    for (const l of (await app.fs.readText(`${path}/${sub}/${f.name}`) || '').split('\n')) {
      if (!l) continue;
      try { const o = JSON.parse(l), id = o.k + '|' + o.t + '|' + o.u + '|' + o.s; if (!seen.has(id)) { seen.add(id); out.push(o); } } catch { /* سطر مبتور */ }
    }
  }
  return out.sort((a, b) => b.t - a.t);
}
