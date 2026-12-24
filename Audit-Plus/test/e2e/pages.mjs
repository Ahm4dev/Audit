/** كل الصفحات وكل أوراق العمل بكل أقسامها، بلا أخطاء ولا نصوص معطوبة ولا عربية متبقية في الواجهة الإنجليزية. */
import { content, open } from './lib.mjs';
export const PAGES = ['home', 'setup', 'tb', 'tb/import', 'tb/classify', 'tb/accounts', 'tb/prior', 'fs/sfp', 'fs/pl', 'fs/oci', 'fs/soce', 'fs/cf', 'fs/notes', 'analytics', 'materiality', 'risks', 'risks/detail', 'risks/inherent', 'risks/entity', 'risks/register', 'risks/response', 'risks/coverage', 'sampling', 'controls', 'programme', 'papers', 'findings', 'adjustments', 'requests', 'inquiries', 'jet', 'documents', 'documents/points', 'documents/prior', 'coverage', 'coverage/ISQM2', 'completion', 'completion/lists', 'completion/disclosure', 'completion/archive', 'review', 'exports', 'activity', '#/', '#/library', '#/library/procedures', '#/library/risks', '#/library/controls', '#/library/guides', '#/users', '#/backup', '#/settings', '#/help'];
export default async function ({ lang = 'ar', part = 0, of = 1, w, theme, papers = true } = {}) {
  const t = await open({ lang, w, theme, demo: true }), out = [], list = papers ? Object.keys(content('catalog').items).map(r => 'paper/' + r) : [...PAGES, ...content('templates').items.map(x => 'document/' + x.id)], mine = list.filter((_, i) => i % of === part);
  for (const r of mine) {
    const n = t.errs.length; await t.go(r, papers ? 50 : 160); await t.unfold(); const bad = await t.bad(), ar = lang === 'en' && !r.startsWith('document/') ? (await t.text()).split('\n').filter(x => /[\u0600-\u06FF]{2,}/.test(x.replace('العربية', ''))).slice(0, 2).join(' || ') : ''; if (bad || ar || t.errs.length > n) out.push(`${r}: ${bad} ${ar && 'ARABIC ' + ar} ${t.errs.slice(n).join(' | ')}`);
  }
  await t.b.close(); if (out.length) throw new Error(`${out.length} صفحة بها مشكلة:\n` + out.slice(0, 40).join('\n')); return `${mine.length} ${papers ? 'ورقة' : 'صفحة'} (${lang}${w ? ' ' + w : ''}${theme ? ' ' + theme : ''})`;
}
