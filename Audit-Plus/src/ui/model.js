/** قراءات مشتبكة بين المحركات والارتباط المفتوح، محفوظة مؤقتًا حتى يتغير شيء. */
import { app, G } from '../core/app.js';
import { companies, engagementAt, readJSON } from '../core/data.js';
import { natCmp, num, round2 } from '../core/util.js';
import { L, T } from '../core/i18n.js';
import { areaBy, areas, extras, items, order, resolveRef } from '../content/index.js';
import { buildLedger, entryLines, isBooked } from '../engine/ledger.js';
import { buildStatements } from '../engine/statements.js';
import { materiality } from '../engine/materiality.js';
import { evaluateMisstatements, entrySize } from '../engine/misstatements.js';
import { areaRisk, paperApplies } from '../engine/risk.js';
import { worksheetResults, worksheetStarted, familyOf } from '../engine/worksheets.js';
import { letterPoints } from '../engine/docs.js';
import { assess } from '../engine/coso.js';
import { paperTitle } from '../core/snapshot.js';

const memo = (n, f) => app.eng.cached(n + ':' + (app.tb?.id || 0), f);
export const tbReady = () => !!app.tb?.rows.length;

/* ---------- الميزان ---------- */
const COLS = ['code', 'name', 'nameEn', 'ob', 'mvDr', 'mvCr', 'cb', 'py', 'branch', 'bud', 'stmt', 'grp', 'sub', 'note'];
export const packRow = r => COLS.map(c => r[c] ?? null);
export const TB_CHUNK = 5000;
export async function readRows(path, v) {
  const dir = `${path}/tb/v${v}`, meta = await readJSON(dir + '/meta.json'); if (!meta) return null;
  const rows = [];
  for (let i = 1; i <= (meta.chunks || 1); i++) { const c = await readJSON(`${dir}/rows-${String(i).padStart(4, '0')}.json`); if (!c) throw new Error(L('ملف من ملفات الميزان مفقود أو تالف.', 'A trial balance file is missing or damaged.')); for (const r of c.rows) { const o = {}; COLS.forEach((k, j) => { o[k] = r[j]; }); o.code = String(o.code); for (const k of ['ob', 'mvDr', 'mvCr', 'cb']) o[k] = +o[k] || 0; rows.push(o); } }
  return { meta, rows };
}
export async function loadTb(st = app.eng) {
  const v = st.get('tbv.active', null), d = v ? await readRows(st.path, v) : null;
  const tb = d ? { v, id: v + ':' + Date.now(), rows: d.rows, meta: d.meta } : { v: null, id: '0:' + Date.now(), rows: [] };
  tb.prior = await priorBalances(st, tb.rows);
  if (st === app.eng) app.tb = tb;
  return tb;
}
/** أولوية المقارنة: ملف مرفوع، ثم عمود بالميزان، ثم ارتباط السنة السابقة، ثم أرصدة أول المدة (مركز مالي فقط). */
async function priorBalances(st, rows) {
  const up = await readJSON(st.path + '/tb/prior/y1.json');
  if (up?.rows?.length) return { src: 'file', label: up.file, map: new Map(up.rows.map(r => [String(r[0]), +r[2] || 0])), names: new Map(up.rows.map(r => [String(r[0]), r[1]])) };
  if (rows.some(r => r.py != null && r.py !== 0)) return { src: 'col', map: new Map(rows.map(r => [r.code, +r.py || 0])) };
  const co = app.company, y = String(st.get('eng.year', ''));
  if (co) {
    const older = (await companies.engagements(co)).filter(e => e._path !== st.path && natCmp(e.year, y) < 0)[0];
    if (older) {
      const p = await engagementAt(older._path), v = p.get('tbv.active', null), d = v ? await readRows(older._path, v) : null;
      if (d) { const m = new Map(d.rows.map(r => [r.code, r.cb])); for (const a of p.records('a')) if (isBooked(a)) for (const l of entryLines(a)) if (l.code) m.set(l.code, round2((m.get(l.code) || 0) + l.amt)); return { src: 'eng', label: older.year, map: m, names: new Map(d.rows.map(r => [r.code, r.name])) }; }
    }
  }
  if (rows.some(r => Math.abs(r.ob) > 0.005)) return { src: 'ob', partial: true, map: new Map(rows.map(r => [r.code, r.ob])) };
  return null;
}
export const priorLabel = () => { const p = app.tb?.prior; return !p ? '' : { file: L('ملف السنة السابقة', 'Prior-year file'), col: L('عمود السنة السابقة في الميزان', 'Prior-year column'), eng: L('ارتباط ', 'Engagement ') + p.label, ob: L('أرصدة أول المدة (المركز المالي فقط)', 'Opening balances (SFP only)') }[p.src]; };

export const entries = () => app.eng.records('a');
export const ledger = () => !tbReady() ? null : memo('ledger', () => buildLedger({ rows: app.tb.rows, get: (k, d) => { const v = G(k, null); return v ?? (k.startsWith('tbn.') ? app.tb.prior?.names?.get(decodeURIComponent(k.slice(4).replace(/%2E/g, '.'))) : null) ?? d; }, entries: entries(), prior: app.tb.prior?.map, priorPartial: app.tb.prior?.partial }));
export const fs = () => !tbReady() ? null : memo('fs', () => buildStatements(ledger()));
export const mat = () => memo('mat', () => materiality(G));
export const mis = () => memo('mis', () => evaluateMisstatements({ entries: entries(), findings: app.eng.records('f'), ledger: ledger(), m: mat() }));
/** اسم الحساب بلغة الواجهة. */
export const nameL = x => L(x.name || x.nameEn || x.code, x.nameEn || T(x.name || '') || x.code);
export const accountName = c => { const x = ledger()?.by.get(c); return x ? nameL(x) : ''; };

/* ---------- الأوراق ---------- */
export const flags = extras.appFlags;
export const applies = ref => memo('ap:' + ref, () => paperApplies(G, ref, flags, ledger()));
export const isOn = ref => applies(ref).on;
export const customPapers = () => memo('cwp', () => [...app.eng.entries('cwp.')].filter(([k]) => k.split('.').length === 2 && G('rb.' + k.slice(4), null) == null).map(([k, v]) => ({ ref: k.slice(4), disp: k.slice(4), custom: true, sec: v.sec || 'CU', isa: [], ty: [], ...v })));
export const allRefs = () => memo('refs', () => [...order, ...customPapers().map(c => c.ref)]);
/** وحدة التوقيع والتقدم: أقسام المجال (التقديرات، التحليلية، العينات) تتبع ورقة المجال الرئيسية. */
export const unitOf = ref => { const r = items[ref] ? ref : resolveRef(ref) || ref, it = items[r]; return it?.area ? areaBy[it.area].main : r; };
export const liveRefs = () => memo('live', () => allRefs().filter(r => unitOf(r) === r && isOn(r)));
export const paper = ref => items[ref] || customPapers().find(c => c.ref === ref) || null;
export const dispOf = ref => paper(ref)?.disp || ref;
export const titleOf = ref => { const t = paper(ref) || paperTitle(app.eng, ref); return L(t.ar || t.en, t.en || t.ar); };

const SKIP = /^(so|cm|wf|lk|as|due|excluded)(\.|$)/;
const PREP = ['PR', 'SR', 'RE', 'RV', 'CL', 'FN'], REV = ['RV', 'CL', 'FN'];
/** آخر تعديل في محتوى كل ورقة، مع نماذج المجال ومفاتيحها المرتبطة. */
const edits = () => memo('edits', () => {
  const m = new Map(), put = (r, t) => { if (t > (m.get(r) || 0)) m.set(r, t); };
  for (const [k, e] of app.eng.map) {
    const t = /^(wp|wt|rmm|inh)\.([^.]+)\.(.+)$/.exec(k); if (!t) continue;
    if (t[1] === 'rmm' || t[1] === 'inh') { if (areaBy[t[2]]) put(areaBy[t[2]].main, e.t); } else if (t[1] === 'wt' || !SKIP.test(t[3])) put(unitOf(t[2]), e.t);
  }
  const top = (re, r) => { for (const [k, e] of app.eng.map) if (re.test(k)) put(r, e.t); };
  top(/^eng\.(mat|pm|ct|bm|bv|mp|sm|matlog)$/, 'A500'); top(/^coso\./, 'B340'); top(/^tzk\./, '1900-110'); top(/^pbx\./, 'A355Q');
  return m;
});
export function paperState(ref0) {
  const ref = unitOf(ref0);
  return memo('ps:' + ref, () => {
    const so = r => G(`wp.${ref}.so.${r}`, null), wf = G(`wp.${ref}.wf`, 'NS'), prep = so('prep'), rev = so('rev'), part = so('part'), edited = edits().get(ref) || 0;
    const due = G(`wp.${ref}.due`, ''), as = G(`wp.${ref}.as`, ''), prepared = !!prep || PREP.includes(wf), reviewed = !!rev || !!part || REV.includes(wf), lastSign = Math.max(prep?.t || 0, rev?.t || 0, part?.t || 0);
    const stale = lastSign > 0 && edited > lastSign + 1000, returned = wf === 'RN';
    const st = returned ? 'back' : reviewed ? 'reviewed' : prepared ? 'prepared' : edited ? 'started' : 'new';
    return { st, prep, rev, part, prepared: prepared && !returned, reviewed: reviewed && !returned, stale, edited, due, as, self: !!(prep && rev && prep.u === rev.u) };
  });
}
export const STATE = { new: ['لم تبدأ', 'Not started', ''], started: ['قيد العمل', 'In progress', 'info'], prepared: ['أُعدت', 'Prepared', 'warn'], back: ['أُعيدت للتعديل', 'Returned', 'bad'], reviewed: ['روجعت', 'Reviewed', 'ok'] };
export const progress = (refs = liveRefs()) => { let prepared = 0, reviewed = 0, started = 0; for (const r of refs) { const s = paperState(r); if (s.prepared) prepared++; if (s.reviewed) reviewed++; if (s.st !== 'new') started++; } return { total: refs.length, prepared, reviewed, started, pct: refs.length ? Math.round(prepared / refs.length * 100) : 0 }; };

/* ---------- المخاطر والنماذج ---------- */
export const riskOf = id => memo('rk:' + id, () => areaRisk(G, areaBy[id]));
export const liveAreas = () => memo('areas', () => areas.filter(a => isOn(a.main)));
export const wsResults = ref => memo('ws:' + ref, () => worksheetResults({ ref, area: areaBy[items[ref].area], get: G, ledger: ledger(), fs: fs(), m: mat() }));
export const openTies = () => memo('ties', () => areas.filter(a => familyOf(a.id) && isOn(a.main) && worksheetStarted(app.eng, a.main, a.id)).flatMap(a => wsResults(a.main).filter(r => r.t === 'tie' && ['warn', 'bad'].includes(r.status)).slice(0, 1).map(r => ({ ...r, ref: a.main, name: a.ar }))));
export const cosoState = () => memo('coso', () => assess(G));
export const points = () => memo('points', () => letterPoints({ get: G, st: app.eng, ties: openTies(), cosoWeak: cosoState().rows.filter(r => r.weak) }));

export const accountsText = a => entryLines(a).map(l => `${l.amt < 0 ? L('دائن', 'Cr') : L('مدين', 'Dr')} ${[l.code, l.name || accountName(l.code)].filter(Boolean).join(' ')}`).join(' / ');
/** بيانات المكتب من الإعدادات، ثم من ملف الارتباط في الإصدارات السابقة. */
export const firm = () => { const f = app.settings.firm || {}, o = (app.eng && G('firm.p', null)) || {}; return { name: app.settings.firmName || o.name || '', addr: f.addr || o.addr || '', lic: f.lic || o.lic || '', logo: f.logo || o.logo || '' }; };
export const docCtx = () => ({ get: G, st: app.eng, company: app.company?.name || '', firm: firm().name, firmaddr: firm().addr, m: mat(), ledger: ledger(), fs: fs(), mis: mis(), points, progress, accountsText, size: entrySize });

/* ---------- الروابط ---------- */
export const paperLink = (ref, label) => { const r = resolveRef(ref) || (paper(ref) ? ref : null); return r ? `<a class="ref" href="${href('paper', r)}">${label || dispOf(r)}</a>` : `<span class="ref">${ref}</span>`; };
export const href = (page = 'home', arg = '') => app.eng ? `#/e/${encodeURIComponent(app.company.id)}/${encodeURIComponent(app.eng.path.split('/').pop())}/${page}${arg !== '' ? '/' + encodeURIComponent(arg) : ''}` : '#/';
export const numOf = k => num(G(k, 0));
