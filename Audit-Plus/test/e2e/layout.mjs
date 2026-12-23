/** تنظيم الواجهة: القائمة الجانبية، قائمة الإجراءات، وبحث أوراق العمل، على الجوال والشاشة العريضة. */
import { eq, ok, open } from './lib.mjs';
export default async function (w) {
  const t = await open({ demo: true, w, h: w < 600 ? 844 : 860 }), { p } = t, small = w < 1000;
  try {
    const nav = async () => { if (small) { await p.click('.menu-b'); await p.waitForTimeout(300); } };
    for (const [g, id] of [['work', 'jet'], ['close', 'completion'], ['num', 'fs'], ['firm', 'settings']]) {
      await nav(); await p.click(`.ng[data-g=${g}]`); await p.click(`.gs a[href$="/${id}"]`); await p.waitForTimeout(300); ok(p.url().endsWith('/' + id), 'فتح ' + id);
      if (id !== 'settings') { eq(await p.locator('.nav [aria-current=page]').count(), 1, 'الصفحة الحالية مميزة'); eq(await p.locator('.gs').count(), 1, 'مجموعة واحدة مفتوحة'); }
    }
    await t.go('paper/130-101', 400); await p.click('.menu>summary'); const b = await p.locator('.menu>div').boundingBox(); ok(b.x >= 0 && b.x + b.width <= w, 'قائمة الإجراءات داخل الشاشة'); eq(await p.locator('.menu>div .btn:visible').count(), 3, 'ثلاثة إجراءات');
    await p.click('#main h1'); eq(await p.locator('.menu[open]').count(), 0, 'تُغلق بالنقر خارجها');
    await t.go('papers', 400); eq(await p.locator('#plist [data-sec]:visible').count(), 1, 'قسم واحد ظاهر'); const q = p.locator('[data-act-in="papers.q"]');
    await q.fill('مخزون'); ok(await p.locator('#plist [data-sec]:visible').count() > 1, 'البحث يشمل كل الأقسام'); eq(await p.evaluate(() => [...document.querySelectorAll('#plist h3,#plist details')].filter(e => e.checkVisibility() && e.matches('details') && !e.querySelector('li:not([hidden])')).length), 0, 'لا عناوين بلا نتائج');
    await q.fill('zzzz'); ok(await p.locator('#pnone').isVisible(), 'رسالة عدم وجود نتائج'); await q.fill(''); await t.go('papers/all', 400); ok(await p.locator('#plist [data-sec]:visible').count() > 5, 'كل الأقسام');
    ok(!t.errs.length, t.errs.join(' | '));
  } finally { await t.b.close(); }
  return `تنظيم الواجهة (${w})`;
}
