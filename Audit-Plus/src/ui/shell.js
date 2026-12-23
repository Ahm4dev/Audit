/** الهيكل: التوجيه، شريط التنقل، البحث السريع، وإعادة الرسم مع حفظ التركيز والتمرير. */
import { app, can, G } from '../core/app.js';
import { companies, presence, saver, undo, engagementAt } from '../core/data.js';
import { users } from '../core/auth.js';
import { logErr } from '../core/fs.js';
import { getLang, isEn, L, T } from '../core/i18n.js';
import { normAr } from '../core/util.js';
import { items, library, order, papers, resolveRef, templates } from '../content/index.js';
import { $, $$, act, btn, dialog, esc, icon, lazy, openSet, refreshSlots, slots, toast } from './dom.js';
import { commitAll, grow, refreshGrids, wireFields } from './fields.js';
import { dispOf, href, ledger, liveRefs, loadTb, paperState, tbReady, titleOf } from './model.js';

function fillFold(z, id) {
  delete z.dataset.lazy;
  try { z.innerHTML = lazy.get(id)?.() || ''; } catch (e) { logErr('fold ' + id, e); z.innerHTML = `<div class="note bad">${icon('alert')}<div>${esc(e.message)}</div></div>`; }
  $$('textarea', z).forEach(grow); refreshGrids(z);
}
/* كل صفحة: {title, html(arg), needs:'eng'|'global', after(arg)} */
export const pages = {};
export const page = (id, def) => { pages[id] = { id, ...def }; };

const NAV = () => [
  ['', [['home', 'home', L('نظرة عامة', 'Overview')], ['setup', 'edit', L('بيانات الارتباط', 'Engagement setup')], ['papers', 'file', L('أوراق العمل', 'Working papers')]]],
  [L('الأرقام', 'Numbers'), [['tb', 'table', L('ميزان المراجعة', 'Trial balance')], ['fs', 'chart', L('القوائم المالية', 'Financial statements')], ['analytics', 'chart', L('التحليلات', 'Analytics')]]],
  [L('المخاطر والاستجابة', 'Risk and response'), [['materiality', 'shield', L('الأهمية النسبية', 'Materiality')], ['risks', 'alert', L('تقييم المخاطر', 'Risk assessment')], ['controls', 'shield', L('الرقابة الداخلية', 'Internal control')], ['sampling', 'dice', L('العينات', 'Sampling')], ['jet', 'search', L('اختبار القيود', 'Journal testing')], ['programme', 'check', L('برنامج المراجعة', 'Audit programme')]]],
  [L('العميل', 'Client'), [['requests', 'inbox', L('طلبات المستندات', 'Document requests')], ['inquiries', 'chat', L('الاستفسارات', 'Inquiries')]]],
  [L('المراجعة والإقفال', 'Review and completion'), [['review', 'eye', L('قائمة المراجعة', 'Review queue')], ['findings', 'flag', L('الملاحظات', 'Findings')], ['adjustments', 'edit', L('التسويات', 'Adjustments')], ['completion', 'check', L('إقفال الارتباط', 'Completion')], ['documents', 'doc', L('الخطابات والتقارير', 'Letters and reports')], ['exports', 'down', L('التصدير والطباعة', 'Export and print')], ['activity', 'clock', L('سجل النشاط', 'Activity log')]]],
];
const GLOBAL = () => [['', 'building', L('الشركات', 'Companies')], ['library', 'book', L('المكتبة المهنية', 'Library')], ['users', 'users', L('المستخدمون', 'Users'), 'users'], ['backup', 'save', L('النسخ الاحتياطي', 'Backups')], ['settings', 'gear', L('الإعدادات', 'Settings')], ['help', 'eye', L('دليل الاستخدام', 'Guide')]];

export function counts() {
  if (!app.eng) return {};
  const me = app.session.id, open = app.eng.records('f').filter(f => ['Open', 'Management Responded'].includes(f.status || 'Open')).length, rn = app.eng.records('r').filter(r => r.status !== 'Cleared' && (r.to === me || !r.to)).length;
  const rev = can('review') ? liveRefs().filter(r => { const s = paperState(r); return s.prepared && !s.reviewed && s.prep?.u !== me; }).length : 0;
  return { findings: open, review: rn + rev, tb: ledger()?.unclassified.length || 0 };
}
function navHtml() {
  const c = counts(), item = (h, id, ic, label, n) => `<a class="i" href="${h}"${app.route.page === id || (id === 'papers' && app.route.page === 'paper') || (id === 'documents' && app.route.page === 'document') ? ' aria-current="page"' : ''}>${icon(ic)}<span>${esc(label)}</span>${n ? `<b>${n}</b>` : ''}</a>`;
  return `<a class="brand" href="#/"><i>A+</i>Audit-Plus</a>${app.eng ? `<a class="co" href="#/company/${encodeURIComponent(app.company.id)}">${esc(app.company.name)}<small>${L('السنة المالية', 'Fiscal year')} ${esc(G('eng.year', ''))}${G('eng.status') === 'archived' ? ' · ' + L('مؤرشف', 'Archived') : ''}</small></a>${NAV().map(g => (g[0] ? `<h6>${esc(g[0])}</h6>` : '') + g[1].map(x => item(href(x[0]), x[0], x[1], x[2], c[x[0]])).join('')).join('')}<h6>${L('المكتب', 'Firm')}</h6>` : ''}${GLOBAL().filter(x => !x[3] || can(x[3])).map(x => item('#/' + x[0], x[0] || 'companies', x[1], x[2])).join('')}`;
}
export const saveHtml = () => { const s = saver.state; return `${icon(s === 'error' ? 'alert' : s === 'saving' ? 'clock' : 'check')}<span>${s === 'error' ? esc(L('تعذر الحفظ: ', 'Not saved: ') + saver.err) : s === 'saving' ? L('جارٍ الحفظ…', 'Saving…') : L('محفوظ', 'Saved')}</span>`; };
function shellHtml() {
  return `<a class="skip" href="#main">${L('إلى المحتوى', 'Skip to content')}</a><div class="shell"><nav class="nav" aria-label="${L('التنقل', 'Navigation')}"></nav><div><header class="top">${btn('', 'nav', { ic: 'menu', title: L('القائمة', 'Menu'), kind: 'menu-b' })}<button type="button" class="srch" data-act="search">${icon('search')}<span>${L('ابحث أو انتقل…', 'Search or jump to…')}</span><kbd>Ctrl K</kbd></button><div class="save" role="status"></div><div class="who"></div>${btn('', 'undo', { ic: 'undo', title: L('تراجع (Ctrl+Z)', 'Undo (Ctrl+Z)') })}${btn('', 'theme', { ic: document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon', title: L('الوضع الليلي', 'Dark mode') })}${btn(isEn() ? 'ع' : 'EN', 'lang', { kind: 'ghost', title: isEn() ? 'العربية' : 'English' })}${btn('', 'logout', { ic: 'out', title: L('خروج', 'Sign out') + ' — ' + users.nameOf(app.session.id) })}</header><main id="main" tabindex="-1"></main></div></div>`;
}
function chrome() {
  $('.nav').innerHTML = navHtml(); const s = $('.save'); s.className = 'save ' + saver.state; s.innerHTML = saveHtml();
  $('.who').innerHTML = (app.eng ? presence.list : []).map(p => `<span title="${esc(users.nameOf(p.u) + (p.wp ? ' — ' + dispOf(p.wp) : ''))}">${esc(users.nameOf(p.u).slice(0, 1))}</span>`).join('');
  $('[data-act=undo]').disabled = !undo.list.length;
}

/* ---------- الرسم ---------- */
export function draw({ keep = true } = {}) {
  const m = $('#main'); if (!m) return;
  const def = pages[app.route.page] || pages.missing, a = document.activeElement, focus = keep && m.contains(a) ? { k: a.dataset.k, act: a.dataset.act, id: a.id, s: a.selectionStart, e: a.selectionEnd, key: a.dataset.key, v: a.dataset.v } : null, y = scrollY, wraps = keep ? $$('.tw', m).map(w => w.scrollLeft) : [];
  slots.clear(); lazy.clear(); let h;
  try { h = def.html(app.route.arg, app.route); } catch (e) { logErr('page ' + def.id, e); h = `<div class="note bad">${icon('alert')}<div>${L('تعذر عرض الصفحة: ', 'This page could not be shown: ')}${esc(e.message)}</div></div>`; }
  m.innerHTML = h; $$('textarea', m).forEach(grow); refreshGrids(); chrome(); def.after?.(app.route.arg);
  document.title = [typeof def.title === 'function' ? def.title(app.route.arg) : def.title, app.company?.name, 'Audit-Plus'].filter(Boolean).join(' — ');
  if (keep) {
    scrollTo(0, y); $$('.tw', m).forEach((w, i) => { if (wraps[i]) w.scrollLeft = wraps[i]; });
    if (focus) { const el = focus.k ? $(`[data-k="${CSS.escape(focus.k)}"]`, m) : focus.id ? document.getElementById(focus.id) : focus.key ? $(`[data-key="${CSS.escape(focus.key)}"]${focus.v ? `[data-v="${focus.v}"]` : ''}`, m) : null; if (el) { el.focus({ preventScroll: true }); try { if (focus.s != null) el.setSelectionRange(focus.s, focus.e); } catch { /* حقول بلا تحديد نص */ } } }
  } else { scrollTo(0, 0); m.focus({ preventScroll: true }); }
}
app.redraw = () => { commitAll(); draw(); };
let pend; app.changed = () => { cancelAnimationFrame(pend); pend = requestAnimationFrame(() => { refreshGrids(); refreshSlots(); chrome(); }); };

/* ---------- التوجيه ---------- */
let ticket = 0;
export async function route() {
  commitAll(); const my = ++ticket, seg = location.hash.replace(/^#\/?/, '').split('/').map(s => { try { return decodeURIComponent(s); } catch { return s; } });
  document.body.classList.remove('navopen');
  try {
    if (seg[0] === 'e') {
      const path = await enter(seg[1], seg[2]); if (my !== ticket) return;
      if (!path) { app.route = { page: 'missing', arg: '' }; } else app.route = { page: pages[seg[3] || 'home']?.needs === 'eng' ? seg[3] || 'home' : 'missing', arg: seg[4] || '', sub: seg[5] || '' };
    } else { await leave(); if (my !== ticket) return; const p = seg[0] || 'companies'; app.route = { page: pages[p] && pages[p].needs !== 'eng' ? p : 'missing', arg: seg[1] || '', sub: seg[2] || '' }; }
    await pages[app.route.page]?.before?.(app.route.arg); if (my !== ticket) return;
  } catch (e) { logErr('route', e); toast(e.message, 'bad'); }
  draw({ keep: false }); presence.beat(app.route.page === 'paper' ? app.route.arg : '').catch(() => {});
}
async function enter(cid, folder) {
  if (!companies.list.length) await companies.load();
  const c = companies.byId(cid); if (!c) return null; const path = c._dir + '/' + folder;
  if (app.eng?.path === path) { app.company = c; return path; }
  if (!await app.fs.stat(path + '/engagement.json')) return null;
  await leave(); $('#main').innerHTML = '<div class="skel"></div>';
  const st = await engagementAt(path); st.meta = { companyId: c.id, companyName: c.name }; app.company = c; app.tb = null; openSet.clear();
  try { await loadTb(st).then(tb => { app.tb = tb; }); } catch (e) { logErr('tb', e); toast(L('تعذرت قراءة الميزان: ', 'Trial balance could not be read: ') + e.message, 'bad'); app.tb = { v: null, id: '0', rows: [] }; }
  app.eng = st; undo.list.length = 0;
  return path;
}
async function leave() { if (!app.eng) return; await saver.flush(); await presence.leave(); app.eng = null; app.tb = null; app.company = null; presence.list = []; }

/* ---------- البحث السريع ---------- */
const INDEX = {};
function searchIndex() {
  const key = getLang() + (app.eng ? 'e' : '');
  return INDEX[key] ||= [
    ...(app.eng ? NAV().flatMap(g => g[1].map(x => ({ t: x[2], s: L('صفحة', 'Page'), h: () => href(x[0]), w: 5 }))) : []), ...GLOBAL().map(x => ({ t: x[2], s: L('صفحة', 'Page'), h: () => '#/' + x[0], w: 4 })),
    ...(app.eng ? order.map(r => ({ t: `${items[r].disp} ${L(items[r].ar, items[r].en)}`, s: L('ورقة عمل', 'Working paper'), h: () => href('paper', r), w: 3 })) : []),
    ...(app.eng ? Object.values(papers).map(p => ({ t: `${p.ref} ${L(p.ar, p.en)}`, s: L('نموذج داخل ورقة', 'Form in a paper'), h: () => href('paper', resolveRef(p.ref)), w: 1 })) : []),
    ...(app.eng ? templates.items.map(t => ({ t: L(t.ar, t.en), s: L('مستند', 'Document'), h: () => href('document', t.id), w: 3 })) : []),
    ...library.isa.map(i => ({ t: `ISA ${i[0]} ${L(i[2], i[1])}`, s: L('معيار', 'Standard'), h: () => '#/library/isa', w: 2 })),
    ...library.procedures.map(p => ({ t: T(p.tx), s: L('إجراء', 'Procedure'), h: () => app.eng ? href('programme', p.src + '~' + p.sid) : '#/library/procedures', w: 0 })),
  ].map(x => ({ ...x, n: normAr(x.t) }));
}
function find(q) {
  const ws = normAr(q).split(' ').filter(Boolean); if (!ws.length) return searchIndex().filter(x => x.w >= 4).slice(0, 12);
  const out = [];
  if (app.eng && tbReady()) for (const x of ledger().rows) { const n = normAr(x.code + ' ' + x.name); if (ws.every(w => n.includes(w))) { out.push({ t: `${x.code} ${x.name}`, s: L('حساب', 'Account'), h: () => href('tb', 'accounts') + '/' + encodeURIComponent(x.code), sc: n.startsWith(ws[0]) ? 9 : 5 }); if (out.length > 25) break; } }
  for (const x of companies.list) if (ws.every(w => normAr(x.id + ' ' + x.name).includes(w))) out.push({ t: x.name, s: L('شركة', 'Company'), h: () => '#/company/' + encodeURIComponent(x.id), sc: 8 });
  for (const x of searchIndex()) if (ws.every(w => x.n.includes(w))) out.push({ ...x, sc: x.w + (x.n.startsWith(ws.join(' ')) ? 5 : 0) + (x.n.split(' ').some(p => p === ws[0]) ? 1 : 0) });
  return out.sort((a, b) => b.sc - a.sc).slice(0, 40);
}
async function palette() {
  if ($('.pal')) return; let list = [], at = 0;
  const show = (d, q) => { list = find(q); at = 0; $('ul', d).innerHTML = list.map((x, i) => `<li role="option" aria-selected="${!i}"><a href="${x.h()}">${esc(x.t.slice(0, 130))}<small>${esc(x.s)}</small></a></li>`).join('') || `<li class="empty">${L('لا نتائج.', 'No results.')}</li>`; };
  await dialog({ title: L('بحث وانتقال', 'Search'), wide: true, buttons: [], body: `<div class="pal"><input type="search" aria-label="${L('بحث', 'Search')}" placeholder="${L('ورقة، حساب، إجراء، معيار…', 'Paper, account, procedure, standard…')}" autofocus><ul role="listbox"></ul></div>`, onOpen: d => {
    const i = $('input', d); show(d, ''); i.oninput = () => show(d, i.value);
    i.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); if (list[at]) { location.hash = list[at].h().slice(1); d.close(); } } else if (/^Arrow(Up|Down)$/.test(ev.key)) { ev.preventDefault(); at = Math.max(0, Math.min(list.length - 1, at + (ev.key === 'ArrowDown' ? 1 : -1))); $$('li', d).forEach((li, k) => { li.setAttribute('aria-selected', k === at); if (k === at) li.scrollIntoView({ block: 'nearest' }); }); } };
    $('ul', d).onclick = ev => { if (ev.target.closest('a')) d.close(); };
  } });
}

export function mount() { $('#app').innerHTML = shellHtml(); wireFields($('#main'), { changed: () => app.changed(), rerender: () => app.redraw() }); }
export function wireShell() {
  addEventListener('hashchange', () => { if (app.session) route(); });
  addEventListener('keydown', ev => {
    if (!app.session) return; const t = ev.target, typing = /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
    if ((ev.ctrlKey || ev.metaKey) && ev.code === 'KeyK') { ev.preventDefault(); palette(); } else if ((ev.ctrlKey || ev.metaKey) && ev.code === 'KeyZ' && !typing) { ev.preventDefault(); undoLast(); } else if ((ev.ctrlKey || ev.metaKey) && ev.code === 'KeyS') { ev.preventDefault(); commitAll(); saver.flush(); } else if (ev.key === 'Escape') document.body.classList.remove('navopen');
  });
  document.addEventListener('toggle', ev => { const d = ev.target; if (!d.dataset?.d) return; openSet.set(d.dataset.d, d.open); const z = d.open && d.querySelector(':scope>[data-lazy]'); if (z) fillFold(z, d.dataset.d); }, true);
  document.addEventListener('click', ev => { if (document.body.classList.contains('navopen') && !ev.target.closest('.nav,.menu-b')) document.body.classList.remove('navopen'); });
  addEventListener('beforeunload', ev => { commitAll(); if (saver.pending()) { saver.flush(); ev.preventDefault(); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { commitAll(); saver.flush(); } });
  app.hooks.saveState = () => { const s = $('.save'); if (s) { s.className = 'save ' + saver.state; s.innerHTML = saveHtml(); } };
  app.hooks.undo = () => { const b = $('[data-act=undo]'); if (b) b.disabled = !undo.list.length; };
  app.hooks.notify = m => toast(m, 'warn');
  app.hooks.remote = async (ops, conflicts) => {
    if (conflicts.length) toast(L(`عدّل مستخدم آخر ${conflicts.length} حقلًا كنت قد عدّلته قبل قليل؛ بقيت قيمته الأحدث.`, `Another user changed ${conflicts.length} field(s) you edited recently; the latest value was kept.`), 'warn', 8000);
    if (ops.some(o => o.k === 'tbv.active')) await loadTb();
    if (ops.length) { const a = document.activeElement; if ($('#main')?.contains(a) && /^(INPUT|TEXTAREA)$/.test(a.tagName)) app.changed(); else draw(); } else chrome();
  };
}
const undoLast = () => { commitAll(); if (undo.pop()) { toast(L('تم التراجع.', 'Undone.'), 'ok', 2000); draw(); } };
act({ nav: () => document.body.classList.toggle('navopen'), search: palette, undo: undoLast });
