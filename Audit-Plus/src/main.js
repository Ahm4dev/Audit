/** الإقلاع: التفضيلات، مكان الحفظ، الدخول، ثم توصيل الأحداث العامة. */
import { app } from './core/app.js';
import { createFirstAdmin, forgetSession, login, restoreSession, users } from './core/auth.js';
import { autoBackup } from './core/backup.js';
import { loadSettings, openStorage, pickFolder, presence, saver, saveSettings, sync } from './core/data.js';
import { FOLDER_OK, folderFS, KV, logErr, LS } from './core/fs.js';
import { hasDictionary, L, setDictionary, setLang } from './core/i18n.js';
import { inflate } from './io/zip.js';
import { unb64 } from './core/util.js';
import { $, act, btn, confirm, esc, icon, run, setErrorHandler, toast } from './ui/dom.js';
import { addFiles, commitAll } from './ui/fields.js';
import { draw, mount, pages, route, wireShell } from './ui/shell.js';
import { wireTips } from './ui/charts.js';
import { dropTb } from './ui/tb.js';
import { dropJet } from './ui/jet.js';
import { checkPw } from './ui/global.js';
import './ui/paper.js'; import './ui/home.js'; import './ui/fsview.js'; import './ui/risk.js'; import './ui/controls.js'; import './ui/programme.js'; import './ui/docs.js'; import './ui/coverage.js'; import './ui/completion.js'; import './ui/exports.js';

app.version = __VERSION__;
app.prefs = { lang: 'ar', theme: 'auto', font: 15, ...LS.get('meap.prefs', {}) }; if (!(+app.prefs.font >= 12 && +app.prefs.font <= 22)) app.prefs.font = 15;
setErrorHandler((n, e) => logErr('act ' + n, e));
addEventListener('error', e => logErr('window', e.error || e.message)); addEventListener('unhandledrejection', e => logErr('promise', e.reason));

const dark = matchMedia('(prefers-color-scheme: dark)');
async function applyPrefs() {
  const p = app.prefs, h = document.documentElement; if (p.lang === 'en' && !hasDictionary()) setDictionary(JSON.parse(new TextDecoder().decode(await inflate(unb64($('#dict').textContent.trim()), 'gzip'))));
  setLang(p.lang); h.lang = p.lang === 'en' ? 'en' : 'ar'; h.dir = p.lang === 'en' ? 'ltr' : 'rtl'; h.dataset.theme = p.theme === 'dark' || (p.theme === 'auto' && dark.matches) ? 'dark' : 'light'; h.style.setProperty('--fs', +p.font + 'px');
}
app.setPref = async (k, v) => { app.prefs[k] = v; LS.set('meap.prefs', app.prefs); await applyPrefs(); if (app.session) { commitAll(); mount(); draw(); } else screen(); };
app.reload = async () => { await pages[app.route.page]?.before?.(app.route.arg); draw(); };
dark.addEventListener('change', () => { if (app.prefs.theme === 'auto') applyPrefs(); });

/* ---------- شاشات ما قبل الدخول ---------- */
let screen = () => {};
const show = f => { screen = f; f(); };
const auth = (title, body) => { $('#app').innerHTML = `<div class="auth"><div class="box"><div class="brand"><i>A+</i>Audit-Plus</div><h1>${title}</h1>${body}<p class="row" style="justify-content:space-between">${btn(app.prefs.lang === 'en' ? 'العربية' : 'English', 'lang', { sm: 1 })}<small>${app.fs ? app.fs.kind === 'idb' ? L('البيانات في هذا المتصفح', 'Data in this browser') : L('المجلد: ', 'Folder: ') + esc(app.fs.root.name) : ''}</small></p></div></div>`; document.title = 'Audit-Plus'; };
const input = (n, l, t = 'text', ac = '', v = '') => `<label class="f"><span>${l}</span><input name="${n}" type="${t}" autocomplete="${ac}" value="${esc(v)}" required${n === 'u' || n === 'firm' ? ' autofocus' : ''}></label>`;
const onSubmit = fn => { const f = $('.auth form'); f.onsubmit = async ev => { ev.preventDefault(); const b = $('button[type=submit]', f); b.disabled = true; try { await fn(Object.fromEntries(new FormData(f))); } catch (e) { toast(e.message, 'bad'); b.disabled = false; } }; $('[autofocus]', f)?.focus(); };
const folderBtn = () => FOLDER_OK ? btn(app.fs?.kind === 'fs' ? L('فتح مجلد آخر', 'Open another folder') : L('فتح مجلد بيانات موجود أو إنشاؤه', 'Open or create a data folder'), 'st.pick', { ic: 'box' }) : '';
const loginScreen = () => { auth(L('تسجيل الدخول', 'Sign in'), `<form>${input('u', L('اسم المستخدم', 'Username'), 'text', 'username')}${input('p', L('كلمة المرور', 'Password'), 'password', 'current-password')}<button class="btn pri" type="submit">${L('دخول', 'Sign in')}</button></form>${folderBtn()}`); onSubmit(async d => { await login(d.u, d.p); await start(); }); };
const firstScreen = () => {
  auth(L('إعداد البرنامج', 'Set up Audit-Plus'), `<p>${L('أنشئ حساب مدير النظام. لا توجد طريقة لاستعادة كلمة المرور إن نُسيت، فاحفظها جيدًا.', 'Create the administrator account. A forgotten password cannot be recovered, so keep it safe.')}</p><form>${input('firm', L('اسم المكتب', 'Firm name'), 'text', 'organization')}${input('n', L('اسمك', 'Your name'), 'text', 'name')}${input('u2', L('اسم المستخدم', 'Username'), 'text', 'username')}${input('p', L('كلمة المرور (8 أحرف على الأقل)', 'Password (at least 8 characters)'), 'password', 'new-password')}${input('p2', L('تأكيد كلمة المرور', 'Confirm password'), 'password', 'new-password')}<button class="btn pri" type="submit">${L('إنشاء الحساب والبدء', 'Create account and start')}</button></form>${folderBtn()}`);
  onSubmit(async d => { checkPw(d.p, d.p2); await createFirstAdmin({ username: d.u2, display: d.n, password: d.p }); await saveSettings({ firmName: d.firm }); await start(); });
};
const folderScreen = s => () => auth(s.missing ? L('مجلد البيانات غير موجود', 'Data folder not found') : L('متابعة العمل من المجلد', 'Continue with your folder'), `<p>${s.missing ? L(`لم نعثر على المجلد «${esc(s.handle.name)}». أعد توصيل القرص أو الشبكة ثم أعد المحاولة، أو اختر مكانه الجديد.`, `The folder "${esc(s.handle.name)}" was not found. Reconnect the drive or network and retry, or choose its new location.`) : L(`يحتاج المتصفح إذنك لفتح المجلد «${esc(s.handle.name)}».`, `The browser needs your permission to open "${esc(s.handle.name)}".`)}</p><div class="row">${btn(s.missing ? L('إعادة المحاولة', 'Retry') : L('السماح والمتابعة', 'Allow and continue'), 'st.allow', { kind: 'pri' })}${btn(L('اختيار مجلد', 'Choose a folder'), 'st.pick')}${btn(L('استخدام تخزين المتصفح', 'Use browser storage'), 'st.idb')}</div>`);
let pending = null;
act({
  'st.allow': async () => { if (!pending?.missing && await pending.handle.requestPermission({ mode: 'readwrite' }) !== 'granted') throw new Error(L('لم يُمنح الإذن.', 'Permission was not granted.')); await boot(); },
  'st.pick': async () => { const h = await pickFolder(); await KV.set('root', h); app.fs = folderFS(h); await ready(); }, 'st.idb': async () => { await KV.del('root'); await boot(); },
  theme: () => app.setPref('theme', document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'), lang: () => app.setPref('lang', app.prefs.lang === 'en' ? 'ar' : 'en'),
  logout: async () => { commitAll(); await saver.flush(); if (saver.pending() && !await confirm(L('تعديلات لم تُحفظ', 'Unsaved changes'), L('تعذر حفظ آخر التعديلات في مكان الحفظ. ستُحفظ تلقائيًا عند دخولك التالي من هذا الجهاز.', 'The latest changes could not be saved. They will be saved when you next sign in on this device.'), { ok: L('خروج', 'Sign out') })) return; await presence.leave(); await forgetSession(); end(); },
});
const end = () => { sync.stop(); app.session = null; app.eng = null; app.tb = null; app.company = null; location.reload(); };

async function boot() { const s = await openStorage(); if (!s.fs) { pending = s; show(folderScreen(s)); return; } app.fs = s.fs; await ready(); }
async function ready() {
  await loadSettings(); const d = await users.load(); if (!d?.users.length) { show(firstScreen); return; }
  if (await restoreSession()) await start(); else show(loginScreen);
}
let wired = false;
async function start() {
  if (!wired) { wireShell(); wireTips(); wired = true; app.hooks.sessionEnded = () => { toast(L('انتهت الجلسة: تغير حسابك أو كلمة مرورك.', 'Your session ended because your account or password changed.'), 'warn'); setTimeout(end, 1500); }; }
  mount(); await route(); sync.start(); autoBackup(); navigator.storage?.persist?.().catch(() => {});
}

/* ---------- الأحداث العامة ---------- */
document.addEventListener('click', ev => { const el = ev.target.closest('[data-act]'); if (el && !el.disabled) { if (el.tagName !== 'INPUT') ev.preventDefault(); run(el.dataset.act, el, ev); } });
document.addEventListener('input', ev => { const a = ev.target.dataset?.actIn; if (a) run(a, ev.target, ev); });
let typing; document.addEventListener('input', ev => { const el = ev.target, a = el.dataset?.actCh; if (!a || el.type !== 'search') return; clearTimeout(typing); typing = setTimeout(() => { if (el.isConnected && el.value !== el.defaultValue) run(a, el, ev); }, 300); });
document.addEventListener('change', ev => { const a = ev.target.dataset?.actCh; if (a) run(a, ev.target, ev); });
const zone = ev => ev.target.closest?.('[data-drop]');
document.addEventListener('dragover', ev => { ev.preventDefault(); const z = zone(ev); for (const x of document.querySelectorAll('.dragging')) if (x !== z) x.classList.remove('dragging'); z?.classList.add('dragging'); ev.dataTransfer.dropEffect = z ? 'copy' : 'none'; });
document.addEventListener('drop', async ev => {
  ev.preventDefault(); const z = zone(ev), f = [...ev.dataTransfer.files]; document.querySelectorAll('.dragging').forEach(x => x.classList.remove('dragging')); if (!z || !f.length) return;
  try { if (z.dataset.drop === 'tb') await dropTb(f[0]); else if (z.dataset.drop === 'jet') await dropJet(f[0]); else await addFiles(z.dataset.owner, f); } catch (e) { logErr('drop', e); toast(e.message, 'bad'); }
});

applyPrefs().then(boot).catch(e => { logErr('boot', e); $('#app').innerHTML = `<div class="auth"><div class="box"><h1>${L('تعذر تشغيل البرنامج', 'The app could not start')}</h1><p>${icon('alert')} ${esc(e.message)}</p>${btn(L('إعادة المحاولة', 'Retry'), 'st.retry', { kind: 'pri' })}</div></div>`; });
act({ 'st.retry': () => location.reload() });
