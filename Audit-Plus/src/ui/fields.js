/** الحقول المحفوظة تلقائيًا، الجداول، القوائم، والمرفقات. كل حقل يحمل مفتاحه في data-k. */
import { app, G, S, readOnly } from '../core/app.js';
import { L, T, isEn } from '../core/i18n.js';
import { fnv, fmt2, parseNum, uid, sanitizeName, fmtSize, localISO, fmtDT, words } from '../core/util.js';
import { retry } from '../core/data.js';
import { paperDir } from '../core/snapshot.js';
import { users } from '../core/auth.js';
import { procs } from '../content/index.js';
import { gridCell, gridRow, gridRowIds, gridRows, gridSum } from '../engine/grid.js';
import { $$, act, btn, confirm, download, esc, icon, pickFile, slot, toast } from './dom.js';

const ro = () => readOnly() ? ' readonly' : '', dis = () => readOnly() ? ' disabled' : '';
const showNum = v => { const n = parseNum(v); return v === '' || v == null || !Number.isFinite(n) ? v ?? '' : n.toLocaleString('en-US', { maximumFractionDigits: 6 }); };

/** o: {label, t:'text'|'n'|'date'|'area', ph, dv(قيمة ظاهرة إن لم يُكتب شيء), hint, wide} */
export function field(k, o = {}) {
  const v = G(k, null) ?? o.dv ?? '', a = `data-k="${esc(k)}" aria-label="${esc(o.label || o.al || '')}" placeholder="${esc(o.ph || '')}"${o.re ? ' data-re' : ''}${ro()}`;
  const el = o.t === 'area' ? `<textarea ${a} rows="${o.rows || 2}">${esc(v)}</textarea>` : `<input ${a} ${o.t === 'n' ? 'data-n inputmode="decimal" dir="ltr"' : ''} type="${o.t === 'date' ? 'date' : 'text'}" value="${esc(o.t === 'n' ? showNum(v) : v)}"${o.list ? ` list="${o.list}"` : ''}>`;
  return o.label ? `<label class="f${o.t === 'area' || o.wide ? ' wide' : ''}"><span>${esc(o.label)}</span>${el}${o.hint ? `<small>${esc(o.hint)}</small>` : ''}</label>` : el;
}
/** opts: [[القيمة، النص]]. re: إعادة رسم الصفحة بعد التغيير. */
export function select(k, opts, o = {}) {
  const v = String(G(k, null) ?? o.dv ?? '');
  const el = `<select data-k="${esc(k)}"${o.re ? ' data-re' : ''} aria-label="${esc(o.label || o.al || '')}"${dis()} class="${o.cls || ''}">${opts.some(x => String(x[0]) === v) ? '' : `<option value="${esc(v)}" selected>${esc(v || '—')}</option>`}${opts.map(x => `<option value="${esc(x[0])}"${String(x[0]) === v ? ' selected' : ''}>${esc(x[1])}</option>`).join('')}</select>`;
  return o.label ? `<label class="f"><span>${esc(o.label)}</span>${el}</label>` : el;
}
export const check = (k, label, o = {}) => `<label class="ck"><input type="checkbox" data-k="${esc(k)}"${o.re ? ' data-re' : ''}${(G(k, null) ?? o.dv) ? ' checked' : ''}${dis()}><span>${esc(label)}</span></label>`;
export const userSelect = (k, o = {}) => select(k, [['', '—'], ...users.active().map(u => [u.id, users.nameOf(u.id)])], o);

/* ---------- الحفظ التلقائي ---------- */
const timers = new Map();
function commit(el) {
  clearTimeout(timers.get(el)); timers.delete(el);
  if (!el.dataset.k) return;
  const v = el.type === 'checkbox' ? (el.checked ? true : el.dataset.off === '0' ? false : null) : el.value;
  S(el.dataset.k, v === '' ? (G(el.dataset.k, null) == null ? null : '') : v);
}
export const commitAll = () => { for (const el of [...timers.keys()]) commit(el); };
export function wireFields(root, { changed, rerender }) {
  root.addEventListener('input', ev => {
    const el = ev.target; if (el.tagName === 'TEXTAREA') grow(el);
    if (!el.dataset?.k || el.type === 'checkbox' || el.tagName === 'SELECT') return;
    clearTimeout(timers.get(el)); timers.set(el, setTimeout(() => { commit(el); changed(); }, 450));
  });
  root.addEventListener('change', ev => { const el = ev.target; if (!el.dataset?.k) return; commit(el); if (el.dataset.re != null) rerender(); else changed(); });
  root.addEventListener('focusout', ev => { const el = ev.target; if (el.dataset?.n != null && el.value) { if (timers.has(el)) { commit(el); changed(); } const n = parseNum(el.value); el.classList.toggle('err', Number.isNaN(n)); el.value = showNum(el.value); } });
  /* تنقل بين خلايا الجداول بالأسهم و Enter */
  root.addEventListener('keydown', ev => {
    const el = ev.target; if (!el.closest?.('table.grid') || !['ArrowDown', 'ArrowUp', 'Enter'].includes(ev.key) || el.tagName === 'SELECT' || (el.tagName === 'TEXTAREA' && ev.key !== 'Enter') || ev.shiftKey) return;
    const td = el.closest('td'), tr = td.parentElement, to = ev.key === 'ArrowUp' ? tr.previousElementSibling : tr.nextElementSibling;
    const next = to?.children[[...tr.children].indexOf(td)]?.querySelector('input,textarea,select'); if (next) { ev.preventDefault(); next.focus(); next.select?.(); }
  });
  /* لصق نطاق من إكسل يبدأ من الخلية الحالية */
  root.addEventListener('paste', ev => {
    const el = ev.target, tb = el.closest?.('table.grid[data-grid]'), txt = ev.clipboardData?.getData('text/plain') || ''; if (!tb || !/[\t\n]/.test(txt.trim()) || readOnly()) return;
    ev.preventDefault(); const [key, gid] = [tb.dataset.key, tb.dataset.grid], spec = specs.get(gid), cols = spec.cols.filter(c => c.t !== 'f'), c0 = cols.findIndex(c => c.k === el.dataset.c), out = {}, ids = [...gridRowIds(G, key, spec)]; let r = ids.indexOf(el.dataset.r);
    for (const line of txt.replace(/\r/g, '').replace(/\n$/, '').split('\n')) { if (r >= ids.length) ids.push(uid('n')); line.split('\t').forEach((x, i) => { const c = cols[c0 + i]; if (c) out[`${key}.v.${ids[r]}.${c.k}`] = x.trim(); }); r++; }
    out[key + '.rows'] = ids; app.eng.setMany(out); rerender();
  });
}
export const grow = el => { if (CSS.supports('field-sizing', 'content')) return; el.style.height = 'auto'; el.style.height = el.scrollHeight + 2 + 'px'; };

/* ---------- الجداول بمعادلات ---------- */
const specs = new Map();
const cellOut = (c, v) => c.fmt === 'pct' ? (v * 100).toFixed(1) + '%' : c.fmt === 'days' ? Math.round(v) : fmt2(v) || '0.00';
export function grid(key, spec, { title = '', hint = '' } = {}) {
  specs.set(key, spec); const rows = gridRowIds(G, key, spec), hasSum = spec.cols.some(c => c.sum), edit = !readOnly();
  const cell = (rid, c) => {
    if (c.t === 'f') return `<td class="num"><output data-calc="${esc(rid)}|${c.k}"></output></td>`;
    const v = gridCell(G, key, spec, rid, c.k), a = `data-k="${esc(`${key}.v.${rid}.${c.k}`)}" data-r="${esc(rid)}" data-c="${c.k}" aria-label="${esc(T(c.h))}"`;
    if (c.t === 's') return `<td><select ${a}${dis()}><option value=""></option>${c.opts.map(o => { const [x, y] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(x)}"${x === v ? ' selected' : ''}>${esc(T(y))}</option>`; }).join('')}${v && !c.opts.some(o => (Array.isArray(o) ? o[0] : o) === v) ? `<option selected>${esc(v)}</option>` : ''}</select></td>`;
    return c.t === 'n' ? `<td class="num"><input ${a} data-n inputmode="decimal" dir="ltr" value="${esc(showNum(v))}"${ro()}></td>` : `<td><textarea ${a} rows="1"${ro()}>${esc(isEn() && G(`${key}.v.${rid}.${c.k}`, null) == null ? T(v) : v)}</textarea></td>`;
  };
  return `${title ? `<h3>${esc(T(title))}</h3>` : ''}${hint ? `<p class="hint">${esc(T(hint))}</p>` : ''}<div class="tw"><table class="grid" data-grid="${esc(key)}" data-key="${esc(key)}"><thead><tr>${spec.cols.map(c => `<th class="${c.t === 'n' || c.t === 'f' ? 'num' : c.t === 't' ? 'txt' : ''}">${esc(T(c.h))}</th>`).join('')}${edit ? '<th class="tl"></th>' : ''}</tr></thead><tbody>${rows.map(r => `<tr>${spec.cols.map(c => cell(r, c)).join('')}${edit ? `<td class="tl">${btn('', 'grid.del', { ic: 'x', title: L('حذف الصف', 'Delete row'), data: { key, r }, sm: 1 })}</td>` : ''}</tr>`).join('')}</tbody>${hasSum ? `<tfoot><tr>${spec.cols.map((c, i) => `<td class="${c.sum ? 'num' : ''}">${c.sum ? `<output data-sum="${c.k}"></output>` : i ? '' : L('الإجمالي', 'Total')}</td>`).join('')}${edit ? '<td></td>' : ''}</tr></tfoot>` : ''}</table></div>${edit ? `<div class="row">${btn(L('صف جديد', 'Add row'), 'grid.add', { ic: 'plus', data: { key }, sm: 1 })}</div>` : ''}`;
}
export function refreshGrids(root = document) {
  for (const t of $$('table.grid[data-grid]', root)) {
    const key = t.dataset.key, spec = specs.get(key); if (!spec) continue;
    for (const o of $$('[data-calc]', t)) { const [r, c] = o.dataset.calc.split('|'), col = spec.cols.find(x => x.k === c); o.textContent = cellOut(col, gridRow(G, key, spec, r)[c]); }
    const sums = $$('[data-sum]', t); if (sums.length) { const rows = gridRows(G, key, spec); for (const o of sums) o.textContent = fmt2(gridSum(rows, o.dataset.sum)) || '0.00'; }
  }
}
act({
  'grid.add': el => { const k = el.dataset.key, s = specs.get(k); S(k + '.rows', [...gridRowIds(G, k, s), uid('n')]); app.redraw(); },
  'grid.del': el => { const k = el.dataset.key, s = specs.get(k), l = gridRowIds(G, k, s).filter(r => r !== el.dataset.r); S(k + '.rows', l); app.redraw(); },
});

/** جدول الأوراق المرجعية (صيغة المفاتيح السابقة: g.<m|x|a>.r و .v). */
export function legacyGrid(ref, g, cols, pre) {
  const base = `wp.${ref}.g.${g}`, n = g === 'm' ? pre.length || 8 : g === 'x' ? 3 : 2, rows = [];
  for (let i = 0; i < n; i++) if (!G(`${base}.r.d${i}`, null)?.del) rows.push({ id: 'd' + i, o: i });
  for (const [k, v] of app.eng.entries(base + '.r.')) { const id = k.slice(base.length + 3); if (id[0] !== 'd' && !v.del) rows.push({ id, o: v.o || 0 }); }
  rows.sort((a, b) => a.o - b.o);
  const isNum = c => /amount|balance|total|per gl|difference|variance|cost|value|نسبة|مبلغ|رصيد|فرق/i.test(c) && !/explan|%|nature/i.test(c), edit = !readOnly();
  return `<div class="tw"><table class="grid"><thead><tr>${cols.map(c => `<th class="${isNum(c) ? 'num' : 'txt'}">${esc(isEn() ? T(c) : c)}</th>`).join('')}${edit ? '<th class="tl"></th>' : ''}</tr></thead><tbody>${rows.map((r, ri) => `<tr>${cols.map((c, ci) => { const k = `${base}.v.${r.id}.${fnv(c)}`, i = r.id[0] === 'd' ? +r.id.slice(1) : -1, v = G(k, null) ?? (c === '#' ? String(ri + 1) : i >= 0 && pre[i]?.[ci] != null ? T(String(pre[i][ci])) : ''); return isNum(c) ? `<td class="num"><input data-k="${esc(k)}" data-n dir="ltr" value="${esc(showNum(v))}" aria-label="${esc(c)}"${ro()}></td>` : `<td><textarea data-k="${esc(k)}" rows="1" aria-label="${esc(c)}"${ro()}>${esc(v)}</textarea></td>`; }).join('')}${edit ? `<td class="tl">${btn('', 'lg.del', { ic: 'x', title: L('حذف الصف', 'Delete row'), data: { base, r: r.id, o: r.o }, sm: 1 })}</td>` : ''}</tr>`).join('')}</tbody></table></div>${edit ? `<div class="row">${btn(L('صف جديد', 'Add row'), 'lg.add', { ic: 'plus', sm: 1, data: { base, o: (rows.at(-1)?.o ?? 0) + 1 } })}</div>` : ''}`;
}
act({
  'lg.add': el => { S(`${el.dataset.base}.r.${uid('n')}`, { o: +el.dataset.o }); app.redraw(); },
  'lg.del': el => { S(`${el.dataset.base}.r.${el.dataset.r}`, { o: +el.dataset.o, del: 1 }); app.redraw(); },
});

/* ---------- قوائم الفحص ---------- */
/** kp: بادئة المفتاح، والإجابة في kp.ck.<بصمة> والتعليق في kp.ckc.<بصمة>. sep للقوائم العامة (ck.disc:…). */
export function checklist(list, keyOf, noteOf) {
  const done = () => list.filter(q => G(keyOf(q), null)).length;
  return `<div class="cl">${slot('cl:' + keyOf(list[0] || ''), () => `<div class="clh">${L('أُجيب', 'Answered')} ${done()}/${list.length}</div>`)}${list.map((q, i) => {
    const k = keyOf(q), v = G(k, ''), n = noteOf(q), has = G(n, '');
    return `<div class="q${v ? ' v' + v : ''}" data-q><span class="qn">${i + 1}</span><p>${esc(T(q))}</p><div class="yn" role="group">${[['Y', L('نعم', 'Yes')], ['N', L('لا', 'No')], ['NA', L('لا ينطبق', 'N/A')]].map(([x, l]) => `<button type="button" data-act="ck.set" data-key="${esc(k)}" data-v="${x}" aria-pressed="${v === x}"${dis()}>${l}</button>`).join('')}</div><textarea data-k="${esc(n)}" rows="1" placeholder="${L('تعليق أو مرجع…', 'Comment or reference…')}"${ro()} class="${has ? '' : 'mt'}">${esc(has)}</textarea></div>`;
  }).join('')}</div>`;
}
act({ 'ck.set': el => { const k = el.dataset.key, v = G(k, '') === el.dataset.v ? '' : el.dataset.v; if (!S(k, v || null)) return; const q = el.closest('[data-q]'); q.className = 'q' + (v ? ' v' + v : ''); $$('.yn button', q).forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); app.changed(); } });

/* ---------- المرفقات ---------- */
const PREVIEW = /^(image\/(png|jpe?g|gif|webp|bmp|svg)|application\/pdf|text\/)/;
function ownerInfo(owner) {
  if (owner.startsWith('pp!')) { const id = owner.slice(3), p = procs[id]; return { base: `pp.${id}.att.`, dir: `${app.eng.path}/procedures/${sanitizeName(id, 48)}__${sanitizeName(p?.tx || '', 48)}/attachments` }; }
  if (owner.startsWith('pbc!')) return { base: `pbx.${owner.slice(4)}.att.`, dir: `${app.eng.path}/pbc/files/${sanitizeName(owner.slice(4), 40)}` };
  if (owner.startsWith('iq!')) return { base: `iq.${owner.slice(3)}.att.`, dir: `${app.eng.path}/inquiries/${sanitizeName(owner.slice(3), 40)}/attachments` };
  return { base: `wp.${owner}.att.`, dir: paperDir(app.eng, owner) + '/attachments' };
}
export function attachments(owner) { const { base } = ownerInfo(owner), out = []; for (const [k, v] of app.eng.entries(base)) { const id = k.slice(base.length); if (!id.includes('.') && v?.name) out.push({ id, ...v, d: G(k + '.d', '') }); } return out.sort((a, b) => a.t - b.t); }
export function attachBox(owner) {
  const l = attachments(owner);
  return `<div class="att" data-drop="att" data-owner="${esc(owner)}">${l.length ? `<ul class="files">${l.map(a => `<li>${icon('clip')}<div><button type="button" class="lnk" data-act="att.open" data-owner="${esc(owner)}" data-id="${a.id}">${esc(a.name)}</button><small>${fmtSize(a.size || 0)} · ${esc(users.nameOf(a.by))} · ${fmtDT(a.t)}</small>${field(`${ownerInfo(owner).base}${a.id}.d`, { ph: L('وصف المستند ومصدره', 'What it is and where it came from'), al: L('وصف', 'Description') })}</div>${btn('', 'att.save', { ic: 'down', title: L('تنزيل', 'Download'), data: { owner, id: a.id }, sm: 1 })}${readOnly() ? '' : btn('', 'att.del', { ic: 'trash', title: L('حذف', 'Delete'), data: { owner, id: a.id }, sm: 1 })}</li>`).join('')}</ul>` : ''}${readOnly() ? (l.length ? '' : `<p class="hint">${L('لا مرفقات.', 'No attachments.')}</p>`) : `<div class="drop">${icon('up')}<span>${L('اسحب الملفات إلى هنا أو', 'Drag files here or')}</span>${btn(L('اختر ملفات', 'Choose files'), 'att.add', { data: { owner }, sm: 1 })}</div>`}</div>`;
}
export async function addFiles(owner, files) {
  const c = app.settings.attach, types = new Set(words(c.types).map(x => x.toLowerCase())), { base, dir } = ownerInfo(owner); let n = 0;
  if (attachments(owner).length + files.length > c.maxFiles) throw new Error(L(`الحد الأقصى ${c.maxFiles} ملف لكل ورقة.`, `Maximum ${c.maxFiles} files per paper.`));
  for (const f of files) {
    const ext = f.name.split('.').pop().toLowerCase();
    if (!types.has(ext)) { toast(L(`نوع الملف .${ext} غير مسموح.`, `File type .${ext} is not allowed.`), 'bad'); continue; }
    if (f.size > c.maxMB * 1048576) { toast(L(`«${f.name}» أكبر من ${c.maxMB} م.ب.`, `"${f.name}" exceeds ${c.maxMB} MB.`), 'bad'); continue; }
    const id = uid('at_'), path = `${dir}/${id}__${sanitizeName(f.name, 100)}`;
    await retry(() => app.fs.writeBlob(path, f));
    if ((await app.fs.stat(path))?.size !== f.size) throw new Error(L('لم يُحفظ الملف كاملًا.', 'The file was not fully saved.'));
    S(base + id, { name: f.name, size: f.size, type: f.type, file: path.slice(app.eng.path.length + 1), by: app.session.id, t: Date.now() }); n++;
  }
  if (n) { toast(L(`أُضيف ${n} ملف.`, `${n} file(s) added.`), 'ok'); app.redraw(); }
}
async function attBlob(owner, id) {
  const { base, dir } = ownerInfo(owner), a = G(base + id, null); let b = null;
  for (const p of [a.file && `${app.eng.path}/${a.file}`, a.file, `${dir}/${id}__${sanitizeName(a.name, 100)}`]) if (p && !b) b = await app.fs.readBlob(p);
  if (!b) for (const f of await app.fs.list(dir)) if (f.name.startsWith(id + '__')) b = await app.fs.readBlob(dir + '/' + f.name);
  if (!b) throw new Error(L('ملف المرفق غير موجود في مجلد الحفظ.', 'The attachment file is missing from storage.'));
  return [new Blob([b], { type: a.type || b.type }), a];
}
act({
  'att.add': async el => { const f = await pickFile('', true); if (f.length) await addFiles(el.dataset.owner, f); },
  'att.save': async el => { const [b, a] = await attBlob(el.dataset.owner, el.dataset.id); download(b, a.name); },
  'att.open': async el => { const [b, a] = await attBlob(el.dataset.owner, el.dataset.id); if (!PREVIEW.test(b.type) || /svg/.test(b.type)) return download(b, a.name); window.open(URL.createObjectURL(b), '_blank'); },
  'att.del': async el => {
    const { owner, id } = el.dataset, { base } = ownerInfo(owner), a = G(base + id, null); if (!await confirm(L('حذف المرفق', 'Delete attachment'), L(`سيُنقل «${a.name}» إلى سلة المحذوفات.`, `"${a.name}" will be moved to trash.`), { danger: true, ok: L('حذف', 'Delete') })) return;
    const [b] = await attBlob(owner, id).catch(() => [null]); if (b) await app.fs.writeBlob(`${app.eng.path}/_trash/${localISO().slice(0, 10)}__${id}__${sanitizeName(a.name, 80)}`, b);
    S(base + id, null); if (b && a.file) { await app.fs.remove(`${app.eng.path}/${a.file}`); }
    app.redraw();
  },
});
