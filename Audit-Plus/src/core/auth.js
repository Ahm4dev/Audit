/**
 * المستخدمون والدخول. لا تُحفظ كلمة مرور أو اسم مستخدم بنص صريح:
 * PBKDF2 (310 ألف دورة) للتحقق ولاشتقاق مفتاح يفك مفتاح الدليل، و AES-GCM لأسماء المستخدمين.
 */
import { app, ROLES } from './app.js';
import { KV, LS, logErr } from './fs.js';
import { b64, unb64, uid, localISO } from './util.js';
import { L } from './i18n.js';

const FILE = '_users/users.json';
const enc = new TextEncoder(), dec = new TextDecoder();
const rnd = n => crypto.getRandomValues(new Uint8Array(n));
const norm = u => String(u || '').normalize('NFKC').trim().toLowerCase();

async function pbkdf2(pw, salt, iterations, bits) {
  const k = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, k, bits));
}
const sha = async b => new Uint8Array(await crypto.subtle.digest('SHA-256', b));
const aes = raw => crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
const seal = async (key, bytes) => { const iv = rnd(12); return { iv: b64(iv), ct: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes)) }; };
const open = async (key, o) => new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(o.iv) }, key, unb64(o.ct)));
const sealText = (k, s) => seal(k, enc.encode(String(s)));
const openText = async (k, o) => dec.decode(await open(k, o));
const nameHash = async (u, salt) => b64(await pbkdf2(norm(u), unb64(salt), 100000, 256));
async function derive(pw, salt) { const b = await pbkdf2(pw, salt, 310000, 512); return { hash: b64(await sha(b.slice(0, 32))), kek: await aes(b.slice(32)) }; }
const version = async r => b64(await sha(enc.encode(r.pSalt + '|' + r.pHash))).slice(0, 22);
function equal(a, b) { a = String(a); b = String(b); if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
const sessionKey = () => 'session:' + app.storeId;

export const users = {
  doc: null, mtime: 0, names: {}, logins: {},
  async load() {
    const txt = await app.fs.readText(FILE);
    const d = txt ? JSON.parse(txt) : null;
    if (d && (!Array.isArray(d.users) || typeof d.uSalt !== 'string')) throw new Error(L('بنية ملف المستخدمين غير صحيحة', 'The users file is malformed'));
    this.doc = d; this.mtime = (await app.fs.stat(FILE))?.mtime || 0;
    return d;
  },
  async write(d) { d.updatedAt = localISO(); await app.fs.writeText(FILE, JSON.stringify(d, null, 1)); this.doc = d; this.mtime = (await app.fs.stat(FILE))?.mtime || 0; },
  /** قراءة ثم تعديل ثم كتابة: قد يكون مدير آخر عدّل الملف. */
  async change(fn) { const d = await this.load(); await fn(d); await this.write(d); await this.reveal(); },
  async reveal() {
    this.names = {}; this.logins = {};
    if (!app.session || !this.doc) return;
    for (const u of this.doc.users) {
      try { this.names[u.id] = await openText(app.session.dk, u.disp); this.logins[u.id] = await openText(app.session.dk, u.name); } catch { this.names[u.id] = '؟'; }
    }
  },
  active() { return (this.doc?.users || []).filter(u => u.active !== false); },
  nameOf(id) { return this.names[id] || (id ? String(id).slice(0, 8) : ''); },
};

async function record(dkRaw, uSalt, { username, display, password, role }, by) {
  const pSalt = rnd(16), { hash, kek } = await derive(password, pSalt), dk = await aes(dkRaw);
  const r = {
    id: uid('u_'), uh: await nameHash(username, uSalt), pSalt: b64(pSalt), pHash: hash, wDK: await seal(kek, dkRaw),
    name: await sealText(dk, norm(username)), disp: await sealText(dk, display || username),
    role: ROLES.includes(role) ? role : 'assistant', active: true, created: localISO(), createdBy: by || null,
  };
  r.pv = await version(r);
  return r;
}

export async function createFirstAdmin(o) {
  const have = await users.load();
  if (have?.users.length) throw new Error(L('يوجد مستخدمون بالفعل هنا. سجّل الدخول.', 'Users already exist here. Please sign in.'));
  const dkRaw = rnd(32), uSalt = b64(rnd(16));
  await users.write({
    format: 'MEAP-users', version: 1, kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: 310000, usernameIterations: 100000, cipher: 'AES-GCM-256' },
    uSalt, users: [await record(dkRaw, uSalt, { ...o, role: 'admin' })], createdAt: localISO(),
  });
  return login(o.username, o.password);
}

export async function login(username, password) {
  const f = LS.get('meap.fails', { n: 0, t: 0 });
  if (f.n >= 5 && Date.now() - f.t < 30000) throw new Error(L('محاولات كثيرة. انتظر 30 ثانية.', 'Too many attempts. Wait 30 seconds.'));
  const doc = await users.load();
  if (!doc) throw new Error(L('لا يوجد مستخدمون بعد.', 'No users yet.'));
  const uh = await nameHash(username, doc.uSalt);
  const r = doc.users.find(u => equal(u.uh, uh) && u.active !== false);
  const d = await derive(password, r ? unb64(r.pSalt) : rnd(16));
  if (!r || !equal(d.hash, r.pHash)) {
    LS.set('meap.fails', { n: (Date.now() - f.t < 30000 ? f.n : 0) + 1, t: Date.now() });
    throw new Error(L('اسم المستخدم أو كلمة المرور غير صحيحة.', 'Wrong username or password.'));
  }
  LS.del('meap.fails');
  const raw = await open(d.kek, r.wDK);
  await begin(r, raw);
  await KV.set(sessionKey(), { id: r.id, pv: app.session.pv, dk: b64(raw), at: localISO() }).catch(e => logErr('session save', e));
}

async function begin(r, raw) {
  app.session = { id: r.id, role: r.role, pv: await version(r), dk: await aes(raw), raw };
  await users.reveal();
  app.session.name = users.nameOf(r.id);
}

export async function restoreSession() {
  const s = await KV.get(sessionKey()).catch(() => null);
  const doc = s && await users.load();
  const r = doc?.users.find(u => u.id === s.id && u.active !== false);
  if (!r) return false;
  if (!equal(await version(r), s.pv)) { await KV.del(sessionKey()); return false; }
  await begin(r, unb64(s.dk));
  return true;
}
export const forgetSession = () => KV.del(sessionKey());

/** يُستدعى مع كل مزامنة: تعطيل المستخدم أو تغيير كلمة مروره يُنهي جلسته. */
export async function sessionValid() {
  const st = await app.fs.stat(FILE);
  if (st && st.mtime === users.mtime) return true;
  await users.load();
  const r = users.doc?.users.find(u => u.id === app.session.id && u.active !== false);
  if (!r || !equal(await version(r), app.session.pv)) { await forgetSession(); return false; }
  app.session.role = r.role; await users.reveal();
  return true;
}

export const addUser = o => users.change(async d => {
  if (!norm(o.username) || !o.password) throw new Error(L('أدخل اسم المستخدم وكلمة المرور.', 'Enter a username and password.'));
  const uh = await nameHash(o.username, d.uSalt);
  if (d.users.some(u => equal(u.uh, uh))) throw new Error(L('اسم المستخدم مستخدم بالفعل.', 'Username already taken.'));
  d.users.push(await record(app.session.raw, d.uSalt, o, app.session.id));
});

const otherAdmin = (d, id) => d.users.some(u => u.role === 'admin' && u.active !== false && u.id !== id);
const find = (d, id) => { const r = d.users.find(u => u.id === id); if (!r) throw new Error(L('المستخدم غير موجود', 'User not found')); return r; };

export const updateUser = (id, o) => users.change(async d => {
  const r = find(d, id);
  if (r.role === 'admin' && ((o.role && o.role !== 'admin') || o.active === false) && !otherAdmin(d, id)) throw new Error(L('لا يمكن إزالة آخر مدير.', 'The last administrator cannot be removed.'));
  if (o.display) r.disp = await sealText(app.session.dk, o.display);
  if (ROLES.includes(o.role)) r.role = o.role;
  if (o.active != null) r.active = !!o.active;
  if (o.password) {
    const salt = rnd(16), { hash, kek } = await derive(o.password, salt);
    Object.assign(r, { pSalt: b64(salt), pHash: hash, wDK: await seal(kek, app.session.raw) });
    r.pv = await version(r);
    if (id === app.session.id) { app.session.pv = r.pv; await KV.set(sessionKey(), { id, pv: r.pv, dk: b64(app.session.raw), at: localISO() }); }
  }
  r.updated = localISO(); r.updatedBy = app.session.id;
});

export const deleteUser = id => users.change(d => {
  if (id === app.session.id) throw new Error(L('لا يمكنك حذف حسابك الحالي.', 'You cannot delete your own account.'));
  if (find(d, id).role === 'admin' && !otherAdmin(d, id)) throw new Error(L('لا يمكن حذف آخر مدير.', 'The last administrator cannot be deleted.'));
  d.users = d.users.filter(u => u.id !== id);
});
