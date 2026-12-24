/** رسوم SVG بسيطة: لونان ثابتان (الحالي/السابق)، قيم مكتوبة، وتلميح عند المرور. */
import { esc } from './dom.js';
import { fmt0 } from '../core/util.js';
import { L, SEP } from '../core/i18n.js';

const short = v => { const a = Math.abs(v), s = a >= 1e9 ? (a / 1e9).toFixed(1) + 'B' : a >= 1e6 ? (a / 1e6).toFixed(1) + 'M' : a >= 1e3 ? Math.round(a / 1e3) + 'K' : String(Math.round(a)); return v < 0 ? `(${s})` : s; };
export const legend = (a, b) => `<div class="lg"><span><i style="background:var(--s1)"></i>${esc(a)}</span>${b ? `<span><i style="background:var(--s2)"></i>${esc(b)}</span>` : ''}</div>`;
const rrect = (x, y, w, h, up) => { const r = Math.min(4, h, w / 2); return up ? `M${x} ${y + h}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h}Z` : `M${x} ${y}V${y + h - r}Q${x} ${y + h} ${x + r} ${y + h}H${x + w - r}Q${x + w} ${y + h} ${x + w} ${y + h - r}V${y}Z`; };

/** أعمدة مجمعة. data: [{label, a, b|null}]؛ fmt تنسيق التلميح. */
export function columns(data, { nameA = L('الحالي', 'Current'), nameB = L('السابق', 'Prior'), fmt = fmt0, label = short, h = 210 } = {}) {
  const two = data.some(d => d.b != null), W = 640, top = 22, bot = 34, vals = data.flatMap(d => [d.a, d.b ?? 0]), max = Math.max(0, ...vals), min = Math.min(0, ...vals), span = max - min || 1, y = v => top + (max - v) / span * (h - top - bot), step = W / data.length, bw = Math.min(34, step * 0.3);
  const one = (v, x, c, n, l) => { if (v == null) return ''; const y0 = y(0), y1 = y(v), up = v >= 0; return `<path class="${c}" d="${rrect(x, Math.min(y0, y1), bw, Math.max(1, Math.abs(y1 - y0)), up)}"/><rect x="${x - 4}" y="${top}" width="${bw + 8}" height="${h - top - bot}" fill="transparent" data-tip="${esc(`${l} — ${n}: ${fmt(v)}`)}"/>${c === 'a' ? `<text class="v" x="${x + bw / 2}" y="${up ? y1 - 6 : y1 + 14}" text-anchor="middle" direction="ltr">${esc(label(v))}</text>` : ''}`; };
  return `${two ? legend(nameA, nameB) : ''}<svg class="viz" viewBox="0 0 ${W} ${h}" role="img" aria-label="${esc(data.map(d => `${d.label}: ${fmt(d.a)}`).join(SEP()))}"><line class="ax" x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}"/>${data.map((d, i) => { const cx = document.dir === 'rtl' ? W - (i + 0.5) * step : (i + 0.5) * step, s = document.dir === 'rtl' ? -1 : 1; return one(d.a, two ? cx + (s > 0 ? -bw - 1 : 1) : cx - bw / 2, 'a', nameA, d.label) + (two ? one(d.b, cx + (s > 0 ? 1 : -bw - 1), 'b', nameB, d.label) : '') + `<text x="${cx}" y="${h - 10}" text-anchor="middle">${esc(d.label)}</text>`; }).join('')}</svg>`;
}
/** شريط مجزأ بالحالات، مع قائمة أعداد مكتوبة. seg: [{k, n, l}] */
export function segbar(seg, { mini = false } = {}) {
  const l = seg.filter(s => s.n > 0), t = l.reduce((a, s) => a + s.n, 0);
  return `<div class="sbar${mini ? ' mini' : ''}" role="img" aria-label="${esc(l.map(s => `${s.l}: ${s.n}`).join(SEP()))}">${l.map(s => `<i class="s-${s.k}" style="flex:${s.n}" data-tip="${esc(`${s.l}: ${s.n}/${t}`)}"></i>`).join('')}</div>${mini ? '' : `<ul class="sleg">${l.map(s => `<li><i class="s-${s.k}"></i>${esc(s.l)} <b>${s.n}</b></li>`).join('')}</ul>`}`;
}
/** حلقة تقدم برقم في الوسط. */
export const ring = (pct, label) => { const r = 42, c = 2 * Math.PI * r, v = Math.max(0, Math.min(100, pct)); return `<svg class="ring" viewBox="0 0 100 100" role="img" aria-label="${esc(label)}: ${v}%"><circle cx="50" cy="50" r="${r}"/>${v ? `<circle class="v" cx="50" cy="50" r="${r}" stroke-dasharray="${v / 100 * c} ${c}" transform="rotate(-90 50 50)"/>` : ''}<text x="50" y="50" dy=".36em" text-anchor="middle" direction="ltr">${v}%</text></svg>`; };
export function wireTips() {
  let t; document.addEventListener('pointermove', ev => {
    const el = ev.target.closest?.('[data-tip]'); if (!el) { t?.remove(); t = null; return; }
    if (!t) { t = document.createElement('div'); t.id = 'tip'; document.body.append(t); }
    t.textContent = el.dataset.tip; t.style.left = Math.max(6, Math.min(innerWidth - t.offsetWidth - 8, ev.clientX + 12)) + 'px'; t.style.top = ev.clientY + 16 + 'px';
  });
}
