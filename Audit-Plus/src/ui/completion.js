/** إقفال الارتباط: فحوص الجاهزية، قوائم الإقفال والإفصاح، الأرشفة. */
import { app, can, G, S } from '../core/app.js';
import { users } from '../core/auth.js';
import { audit, saver } from '../core/data.js';
import { L } from '../core/i18n.js';
import { addDays, daysBetween, fmtDT, fnv, today } from '../core/util.js';
import { areas, items, library } from '../content/index.js';
import { assemblyDays, listState, readiness } from '../engine/completion.js';
import { option } from '../engine/docs.js';
import { summary } from '../engine/pbc.js';
import { act, ask, badge, bar, btn, card, confirm, esc, fold, note, toast, icon } from './dom.js';
import { check, checklist, field } from './fields.js';
import { page } from './shell.js';
import { cosoState, fs, href, isOn, ledger, liveRefs, mat, mis, openTies, paperState, tbReady } from './model.js';
import { sampleStale } from './area.js';
import { riskRegister } from './risk.js';
import { pbcData } from './client.js';
import { head } from './records.js';
import { cov, highUntested } from './coverage.js';

export const ready = () => app.eng.cached('ready', () => readiness({
  get: G, refs: liveRefs(), state: paperState, tb: tbReady(), unclassified: ledger()?.unclassified.filter(x => Math.abs(x.cy) > 0.5).length || 0, sfpDiff: fs()?.difference().cy || 0, m: mat(), mis: mis(), records: k => app.eng.records(k), ties: openTies(),
  staleSamples: areas.filter(a => isOn(a.main)).flatMap(a => a.items).filter(r => items[r].kind === 'tod' && sampleStale(r)), sigNoResponse: riskRegister().filter(x => x.sg && !x.rs && !x.lib).length, pbc: summary(pbcData(), today()), coso: cosoState(), opinion: option(G, 'audrep', 'op'), jetRuns: [...app.eng.entries('jet.')].length > 0, gaps: cov().total.gap, untested: highUntested(),
}));
const row = x => `<li>${icon(x.ok ? 'check' : 'alert', x.ok ? 'ok' : x.tone)}<span class="g">${esc(x.t)} <small>${esc(x.grp)}</small></span>${x.n && !x.ok ? `<b>${x.n}</b>` : ''}${x.ok ? '' : `<a class="btn sm" href="${href(x.page, x.arg || '')}">${L('فتح', 'Open')}</a>`}</li>`;
export function completionBody() {
  const r = ready(), done = r.list.filter(x => x.ok), left = r.list.filter(x => !x.ok), need = left.filter(x => x.tone === 'bad'), dec = left.filter(x => x.tone !== 'bad'), ul = l => `<ul class="list">${l.map(row).join('')}</ul>`;
  return `<p>${L('مكتمل', 'Done')} ${done.length}/${r.list.length}</p>${bar(done.length / r.list.length * 100)}${r.blocking.length ? '' : note(L('لا توجد موانع آلية للإصدار. القرار النهائي للشريك.', 'No automatic blocks to issue. The final decision is the partner’s.'), 'ok')}${need.length ? `<h3>${L('يلزم قبل إصدار التقرير', 'Required before issue')} (${need.length})</h3>${ul(need)}` : ''}${dec.length ? `<h3>${L('يحتاج قرارًا', 'Needs a decision')} (${dec.length})</h3>${ul(dec)}` : ''}${done.length ? fold('cmp:done', L('البنود المكتملة', 'Completed items'), () => ul(done), !left.length, badge(done.length, 'ok')) : ''}`;
}
const lists = (kind, src) => src.map(c => { const s = listState(G, kind, c); return fold(kind + ':' + c.id, esc(L(c.n, c.en)), () => checklist(c.it, q => `ck.${kind}:${c.id}:${fnv(q)}`, q => `ckc.${kind}:${c.id}:${fnv(q)}`) + field(`cc.${kind}:${c.id}`, { label: L('الخلاصة', 'Conclusion'), t: 'area', rows: 1 }), false, badge(`${s.n}/${s.total}`, s.no ? 'warn' : s.done ? 'ok' : '')); }).join('');
function archive() {
  const st = G('eng.status', 'active'), rd = G('eng.rdate', ''), dl = rd ? addDays(rd, assemblyDays) : '', left = dl ? daysBetween(today(), dl) : null, q = G('eng.eqr', null);
  return card(L('مراجعة جودة الارتباط', 'Engagement quality review'), (q?.t ? `<p>${L('اعتمدها', 'Completed by')} ${esc(users.nameOf(q.u))} · ${fmtDT(q.t)}</p>` : check('eng.eqreq', L('هذا الارتباط يحتاج مراجعة جودة قبل الإصدار (ISQM 2)', 'This engagement needs a quality review before issue (ISQM 2)'), { re: 1 })) + (can('eqr') && st !== 'archived' && G('eng.eqreq', false) && !q?.t ? btn(L('اعتماد مراجعة الجودة', 'Complete quality review'), 'cmp.eqr', { kind: 'pri' }) : ''))
    + card(L('تجميع الملف وأرشفته', 'File assembly and archive'), `<div class="fgrid">${field('eng.rdate', { label: L('تاريخ تقرير المراجع', "Date of auditor's report"), t: 'date' })}</div>${dl ? note(st === 'archived' ? L('الملف مؤرشف.', 'The file is archived.') : left < 0 ? L(`انقضت مهلة تجميع الملف (${dl}).`, `The file assembly deadline has passed (${dl}).`) : L(`آخر موعد لتجميع الملف ${dl} (متبقٍ ${left} يومًا، ISA 230).`, `File assembly deadline ${dl} (${left} days left, ISA 230).`), left < 0 && st !== 'archived' ? 'bad' : 'info') : ''}
      <p class="hint">${L('الأرشفة تقفل الارتباط أمام أي تعديل. إعادة الفتح تحتاج صلاحية وسببًا، وتُسجل.', 'Archiving locks the engagement. Reopening needs permission and a reason, and is recorded.')}</p>${st === 'archived' ? can('reopen') ? btn(L('إعادة فتح', 'Reopen'), 'cmp.open') : '' : can('archive') ? btn(L('أرشفة الارتباط', 'Archive engagement'), 'cmp.arch', { ic: 'box' }) : ''}`);
}
page('completion', {
  needs: 'eng', title: () => L('إقفال الارتباط', 'Completion'),
  html(arg) {
    const t = [['', L('الجاهزية', 'Readiness')], ['lists', L('قوائم الإقفال', 'Completion lists')], ['disclosure', L('الإفصاحات', 'Disclosures')], ['archive', L('الجودة والأرشفة', 'Quality and archive')]];
    return head(L('إقفال الارتباط', 'Completion'), L('ما تبقى قبل إصدار التقرير، محسوبًا من حالة الملف الفعلية.', 'What remains before the report is issued, computed from the actual file.')) + `<nav class="tabs">${t.map(x => `<a href="${href('completion', x[0])}"${x[0] === arg ? ' aria-current="page"' : ''}>${x[1]}</a>`).join('')}</nav>` + (arg === 'lists' ? card('', lists('comp', library.completion)) : arg === 'disclosure' ? card('', lists('disc', library.disclosures)) : arg === 'archive' ? archive() : card('', completionBody()));
  },
});
act({
  'cmp.eqr': () => { S('eng.eqr', { u: app.session.id, t: Date.now() }, { sys: true }); app.redraw(); },
  'cmp.arch': async () => { const r = ready(); if (!await confirm(L('أرشفة الارتباط', 'Archive engagement'), r.blocking.length ? L(`ما زال هناك ${r.blocking.length} بند لازم قبل الإصدار. هل تؤرشف رغم ذلك؟`, `${r.blocking.length} required item(s) are still open. Archive anyway?`) : L('سيُقفل الارتباط أمام التعديل.', 'The engagement will be locked.'), { danger: r.blocking.length > 0, ok: L('أرشفة', 'Archive') })) return; app.eng.setMany({ 'eng.archivedAt': Date.now(), 'eng.archivedV': 4, 'eng.archivedOpen': r.blocking.map(x => x.id).join(',') }, { sys: true }); S('eng.status', 'archived', { sys: true, noUndo: true }); await saver.flush(); audit('engagement.archive', { path: app.eng.path }); toast(L('أُرشف الارتباط.', 'Engagement archived.'), 'ok'); app.redraw(); },
  'cmp.open': async () => { const d = await ask(L('إعادة فتح الارتباط', 'Reopen engagement'), [{ n: 'why', l: L('السبب (ISA 230.16)', 'Reason (ISA 230.16)'), t: 'area', req: 1 }]); if (!d) return; app.eng.setMany({ 'eng.status': 'active', 'eng.reopened': [...(G('eng.reopened', []) || []), { by: app.session.id, t: Date.now(), why: d.why }] }, { sys: true }); audit('engagement.reopen', { path: app.eng.path, why: d.why }); app.redraw(); },
});
