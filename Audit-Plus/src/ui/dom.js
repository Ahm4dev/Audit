/** أدوات الواجهة: سجل الأفعال، النوافذ، الرسائل، الأيقونات، والمقاطع الحية. */
import { app } from '../core/app.js';
import { esc } from '../core/util.js';
import { L } from '../core/i18n.js';

export { esc };
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
/** قالب HTML: يحوّل المصفوفات إلى نص ويُسقط القيم الفارغة. القيم الخارجية تُمرَّر عبر esc. */
export const html = (s, ...v) => s.reduce((o, x, i) => o + x + (i < v.length ? (Array.isArray(v[i]) ? v[i].join('') : v[i] == null || v[i] === false ? '' : v[i]) : ''), '');

/* ---------- الأفعال ---------- */
const actions = {};
export const act = o => Object.assign(actions, o);
export async function run(name, el, ev) {
  const f = actions[name]; if (!f) return;
  try { await f(el, ev); } catch (e) { if (e?.name !== 'AbortError') { onError(name, e); toast(e.message || String(e), 'bad'); } }
}
let onError = () => {}; export const setErrorHandler = f => { onError = f; };

/* ---------- الأيقونات ---------- */
const I = {
  scale: 'M12 4v16M7 20h10M5 7h14M5 7l-3 7a3.500 3.500 0 006 0zM19 7l-3 7a3.500 3.500 0 006 0z', target: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 8a4 4 0 100 8 4 4 0 000-8zM12 12v.5', list: 'M9 6h11M9 12h11M9 18h11M4 6v.5M4 12v.5M4 18v.5', lock: 'M6 11h12v9H6zM8 11V8a4 4 0 018 0v3', swap: 'M4 8h14M14 4l4 4-4 4M20 16H6M10 12l-4 4 4 4', pct: 'M5 19L19 5M7.500 5a2.500 2.500 0 100 5 2.500 2.500 0 000-5zM16.500 14a2.500 2.500 0 100 5 2.500 2.500 0 000-5z', mail: 'M3 6h18v12H3zM3 7l9 7 9-7', cover: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM14 17l2 2 4-5',
  home: 'M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10', file: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6', table: 'M3 5h18v14H3zM3 10h18M3 15h18M9 5v14', shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z', inbox: 'M4 13l3-8h10l3 8v6H4zM4 13h5a3 3 0 006 0h5',
  check: 'M4 12l5 5L20 6', doc: 'M5 4h14v16H5zM8 8h8M8 12h8M8 16h5', book: 'M5 4h12a2 2 0 012 2v14H7a2 2 0 01-2-2zM5 18a2 2 0 012-2h12', gear: 'M12 9a3 3 0 100 6 3 3 0 000-6zM19 12l2-1-1-3-2 .5-1.500-1.500L17 5l-3-1-1 2h-2L10 4 7 5l.5 2L6 8.500 4 8l-1 3 2 1v1l-2 1 1 3 2-.5L7.500 18 7 20l3 1 1-2h2l1 2 3-1-.5-2 1.500-1.500 2 .5 1-3-2-1z',
  users: 'M9 11a3.500 3.500 0 100-7 3.500 3.500 0 000 7zM2.500 20a6.500 6.500 0 0113 0M16 4.500a3.500 3.500 0 010 6.500M18 14c2 .7 3.500 3 3.500 6', plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l5 5', undo: 'M8 5L4 9l4 4M4 9h10a6 6 0 010 12h-3', trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13',
  up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6', clip: 'M20 11l-8 8a5 5 0 01-7-7l8-8a3.500 3.500 0 015 5l-8 8a2 2 0 01-3-3l7-7', link: 'M10 14a4 4 0 006 0l3-3a4 4 0 00-6-6l-1 1M14 10a4 4 0 00-6 0l-3 3a4 4 0 006 6l1-1', chat: 'M4 5h16v11H10l-5 4v-4H4z', flag: 'M6 21V4h12l-3 4 3 4H6', alert: 'M12 4l9 16H3zM12 10v4M12 17v.5', building: 'M5 21V4h9v17M14 9h5v12M8 8h3M8 12h3M8 16h3M3 21h18',
  sun: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500L19 19M5 19l1.500-1.500M17.500 6.500L19 5', moon: 'M20 14A8 8 0 0110 4a8 8 0 1010 10z', print: 'M7 9V3h10v6M7 17H4V9h16v8h-3M7 14h10v7H7z', chev: 'M9 6l6 6-6 6', dots: 'M5 12v.5M12 12v.5M19 12v.5', edit: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3', menu: 'M4 7h16M4 12h16M4 17h16', clock: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 8v4l3 2', box: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8', dice: 'M5 5h14v14H5zM9 9v.5M15 9v.5M9 15v.5M15 15v.5M12 12v.5', out: 'M14 4H5v16h9M10 12h11M17 8l4 4-4 4', chart: 'M4 20V4M4 20h16M8 16v-5M12 16V7M16 16v-3', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z', save: 'M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6',
};
export const icon = (n, c = '') => `<svg class="ic ${c}" viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n] || ''}"/></svg>`;

/** أيقونة كل صفحة، في القائمة الجانبية وفي رأس الصفحة. */
export const PAGE_IC = { setup: 'edit', materiality: 'pct', risks: 'shield', controls: 'lock', tb: 'scale', adjustments: 'swap', fs: 'table', analytics: 'chart', programme: 'list', sampling: 'target', jet: 'search', requests: 'inbox', inquiries: 'chat', findings: 'flag', review: 'eye', coverage: 'cover', completion: 'check', documents: 'mail', exports: 'print', activity: 'clock', papers: 'file', companies: 'building', library: 'book', users: 'users', backup: 'save', settings: 'gear', help: 'doc' };

/* ---------- عناصر صغيرة ---------- */
export const btn = (label, action, { ic, kind = '', data = {}, title, disabled, sm } = {}) => `<button type="button" class="btn ${kind}${sm ? ' sm' : ''}${label ? '' : ' icon'}" data-act="${action}"${Object.entries(data).map(([k, v]) => ` data-${k}="${esc(v)}"`).join('')}${title || !label ? ` title="${esc(title || '')}" aria-label="${esc(title || label)}"` : ''}${disabled ? ' disabled' : ''}>${ic ? icon(ic) : ''}${label ? `<span>${esc(label)}</span>` : ''}</button>`;
/** قائمة إجراءات ثانوية تُغلق عند الاختيار أو النقر خارجها. */
export const menu = (items, title) => `<details class="menu"><summary class="btn sm" title="${esc(title)}">${icon('dots')}<span>${esc(title)}</span></summary><div>${items}</div></details>`;
export const badge = (x, tone = '') => `<span class="badge ${tone}">${esc(x)}</span>`;
export const note = (x, tone = 'info') => `<div class="note ${tone}">${icon(tone === 'ok' ? 'check' : tone === 'info' ? 'eye' : 'alert')}<div>${x}</div></div>`;
export const empty = (title, body = '', actionHtml = '') => `<div class="empty"><h3>${esc(title)}</h3>${body ? `<p>${esc(body)}</p>` : ''}${actionHtml}</div>`;
export const card = (title, body, { tools = '', cls = '', id = '' } = {}) => `<section class="card ${cls}"${id ? ` id="${id}"` : ''}>${title || tools ? `<header><h2>${title}</h2><div class="tools">${tools}</div></header>` : ''}${body}</section>`;
/** شريط مصغر مع كسر مكتوب، لرؤوس الأقسام المطوية. */
export const frac = (d, n) => `<span class="fr">${bar(n ? d / n * 100 : 0)}</span><span class="cvn">${d}/${n}</span>`;
/** حرف الاسم الأول في دائرة. */
export const avatar = (name, cls = '') => `<span class="av ${cls}" aria-hidden="true">${esc(String(name || '?').trim().replace(/^(شركة|مؤسسة)\s+/, '').replace(/^ال(?=.{2})/, '').slice(0, 1))}</span>`;
export const bar = (pct, tone = '') => `<span class="bar ${tone}" role="progressbar" aria-valuenow="${Math.round(pct)}" aria-valuemin="0" aria-valuemax="100"><i style="width:${Math.max(0, Math.min(100, pct))}%"></i></span>`;
export const LEVEL = { L: ['منخفض', 'Low', 'ok'], M: ['متوسط', 'Medium', 'warn'], H: ['مرتفع', 'High', 'bad'] };
export const level = l => { const x = LEVEL[l]; return x ? badge(L(x[0], x[1]), x[2]) : ''; };
/** قسم قابل للطي يتذكر حالته أثناء الجلسة. */
export const openSet = new Map();
/** full: عرض كل الأقسام مفتوحة (للتصدير والطباعة). */
export const view = { full: false };
const locked = fn => { const lock = app.lock; return () => { const was = app.lock; app.lock = lock; try { return fn(); } finally { app.lock = was; } }; };
/** محتوى الأقسام المطوية يُبنى عند فتحها فقط. */
export const lazy = new Map();
export const fold = (id, title, body, open = false, extra = '') => { if (typeof body === 'function') lazy.set(id, locked(body)); const o = view.full || (openSet.has(id) ? openSet.get(id) : open); return `<details class="fold" data-d="${esc(id)}"${o ? ' open' : ''}><summary>${title}${extra ? `<span class="sx">${extra}</span>` : ''}</summary>${typeof body === 'function' ? (o ? `<div class="fb">${body()}</div>` : '<div class="fb" data-lazy></div>') : `<div class="fb">${body}</div>`}</details>`; };

/* ---------- المقاطع الحية: تُعاد حسابًا بعد كل تغيير بلا مساس ببقية الصفحة ---------- */
export const slots = new Map();
export const slot = (id, fn, tag = 'div', cls = '') => { slots.set(id, locked(fn)); return `<${tag} data-slot="${esc(id)}" class="${cls}">${fn()}</${tag}>`; };
export function refreshSlots() {
  for (const el of $$('[data-slot]')) {
    const fn = slots.get(el.dataset.slot); if (!fn || el.contains(document.activeElement)) continue;
    const h = fn(); if (el._h !== h) { el.innerHTML = h; el._h = h; }
  }
}

/* ---------- الرسائل والنوافذ ---------- */
export function toast(msg, tone = 'info', ms = 4500) {
  const box = $('#toasts'), t = document.createElement('div');
  t.className = 'toast ' + tone; t.setAttribute('role', tone === 'bad' ? 'alert' : 'status'); t.innerHTML = `${icon(tone === 'ok' ? 'check' : tone === 'info' ? 'eye' : 'alert')}<span>${esc(msg)}</span>`;
  box.append(t); const kill = () => t.remove(); t.onclick = kill; setTimeout(kill, tone === 'bad' ? ms * 2 : ms);
}
/** نافذة عامة. body نص HTML؛ buttons: [[القيمة، النص، النوع]]. تعيد {value, data(FormData)} أو null. */
export function dialog({ title, body, buttons = [['ok', L('حفظ', 'Save'), 'pri']], wide = false, onOpen }) {
  return new Promise(res => {
    const d = document.createElement('dialog'); d.className = 'dlg' + (wide ? ' wide' : '');
    d.innerHTML = `<form method="dialog"><header><h2>${esc(title)}</h2><button type="button" class="btn icon" data-x aria-label="${L('إغلاق', 'Close')}">${icon('x')}</button></header><div class="db">${body}</div><footer>${buttons.map(b => `<button class="btn ${b[2] || ''}" value="${b[0]}">${esc(b[1])}</button>`).join('')}<button type="button" class="btn" data-x>${L('إلغاء', 'Cancel')}</button></footer></form>`;
    document.body.append(d); let out = null; const f = $('form', d);
    f.addEventListener('submit', ev => { out = { value: ev.submitter?.value, data: Object.fromEntries(new FormData(f)), form: f }; });
    d.addEventListener('click', ev => { if (ev.target.closest('[data-x]')) d.close(); });
    d.addEventListener('close', () => { d.remove(); res(out); });
    d.showModal(); onOpen?.(d); ($('[autofocus]', d) || $('.db input,.db textarea,.db select', d))?.focus();
  });
}
/** نموذج سريع: fields: [{n, l, t:'text|area|select|date|number|password|check', v, o:[[v,l]], req, ph, hint}] */
export const formHtml = fields => `<div class="fgrid">${fields.map(f => `<label class="f${f.t === 'area' || f.wide ? ' wide' : ''}${f.t === 'check' ? ' ck' : ''}"><span>${esc(f.l)}${f.req ? ' *' : ''}</span>${f.t === 'area' ? `<textarea name="${f.n}" rows="3"${f.req ? ' required' : ''} placeholder="${esc(f.ph || '')}">${esc(f.v ?? '')}</textarea>` : f.t === 'select' ? `<select name="${f.n}">${f.o.map(o => `<option value="${esc(o[0])}"${String(o[0]) === String(f.v ?? '') ? ' selected' : ''}>${esc(o[1])}</option>`).join('')}</select>` : f.t === 'check' ? `<input type="checkbox" name="${f.n}" value="1"${f.v ? ' checked' : ''}>` : `<input name="${f.n}" type="${f.t === 'number' ? 'text' : f.t || 'text'}"${f.t === 'number' ? ' inputmode="decimal" dir="ltr"' : ''} value="${esc(f.v ?? '')}" placeholder="${esc(f.ph || '')}"${f.req ? ' required' : ''}${f.list ? ` list="${f.list}"` : ''} autocomplete="${f.ac || 'off'}">`}${f.hint ? `<small>${esc(f.hint)}</small>` : ''}</label>`).join('')}</div>`;
export async function ask(title, fields, { ok = L('حفظ', 'Save'), intro = '', wide } = {}) { const r = await dialog({ title, body: (intro ? `<p>${esc(intro)}</p>` : '') + formHtml(fields), buttons: [['ok', ok, 'pri']], wide }); return r?.value === 'ok' ? r.data : null; }
export async function confirm(title, text, { ok = L('متابعة', 'Continue'), danger = false } = {}) { const r = await dialog({ title, body: `<p>${esc(text)}</p>`, buttons: [['ok', ok, danger ? 'danger' : 'pri']] }); return r?.value === 'ok'; }

export function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); }
export function pickFile(accept, multiple = false) { return new Promise(res => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = multiple; i.onchange = () => res(multiple ? [...i.files] : i.files[0]); i.oncancel = () => res(multiple ? [] : null); i.click(); }); }
/** يفتح نافذة طباعة مستقلة للمحتوى. */
export function printHtml(title, body, dir) {
  const f = document.createElement('iframe'); f.className = 'pf'; document.body.append(f);
  const css = $$('style').map(s => s.textContent).join('\n');
  f.contentDocument.write(`<!doctype html><html lang="${dir === 'ltr' ? 'en' : 'ar'}" dir="${dir}" data-theme="light"><head><title>${esc(title)}</title><style>${css}</style></head><body class="printing">${app.settings.firm?.logo ? `<img class="flogo" alt="" src="${esc(app.settings.firm.logo)}">` : ''}${body}</body></html>`); f.contentDocument.close();
  const go = () => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 60000); };
  f.contentDocument.fonts.ready.then(() => setTimeout(go, 150));
}
