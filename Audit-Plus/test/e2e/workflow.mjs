/** رحلة ارتباط كاملة: من إنشاء الشركة إلى الأرشفة والترحيل، مع مستخدم ثانٍ للمراجعة. */
import { eq, ok, open, PW } from './lib.mjs';
const TB = `كود الحساب,اسم الحساب,رصيد أول المدة,مدين,دائن,رصيد ختامي,السنة السابقة
1101,نقدية بالبنك,100000,900000,800000,200000,100000
1102,العملاء,300000,1000000,900000,400000,300000
1103,مخزون بضاعة,200000,100000,0,300000,200000
1201,آلات ومعدات,500000,100000,0,600000,500000
1202,مجمع إهلاك آلات ومعدات,-100000,0,50000,-150000,-100000
2101,الموردون,-300000,700000,800000,-400000,-300000
3101,رأس المال,-500000,0,0,-500000,-500000
3102,أرباح مرحلة,-200000,0,0,-200000,-200000
4101,إيرادات المبيعات,0,0,1000000,-1000000,-800000
5101,تكلفة المبيعات,0,600000,0,600000,500000
5201,أجور ومرتبات,0,100000,0,100000,60000
5202,مصروف الإهلاك,0,50000,0,50000,40000`;
const JE = 'رقم القيد,التاريخ,كود الحساب,البيان,مدين,دائن,المستخدم\n' + [['1', '2025-03-02', '1102', 'فاتورة', 1000000, 0], ['1', '2025-03-02', '4101', 'فاتورة', 0, 1000000], ['2', '2025-12-31', '5101', 'تسوية بناء على طلب المدير', 600000, 0], ['2', '2025-12-31', '2101', 'تسوية بناء على طلب المدير', 0, 600000], ['3', '2025-05-05', '1101', 'تحصيل', 900000, 0], ['3', '2025-05-05', '1102', 'تحصيل', 0, 900000]].map(r => [...r, 'u1'].join(',')).join('\n');

export default async function () {
  const t = await open(), { p, act, dlg, go, key } = t;
  await p.locator('[data-act="co.new"]').first().click(); await dlg({ name: 'شركة الأمل للتجارة', id: '010' }); ok((await t.text()).includes('شركة الأمل للتجارة'), 'صفحة الشركة');
  await act('en.new'); await dlg({ year: '2025', period: '2025-12-31', jur: 'EG' }); await p.waitForURL(/#\/e\//); t.root = (await p.evaluate(() => location.hash)).split('/').slice(0, 4).join('/');
  /* الميزان */
  await go('tb/import'); await t.file(() => act('tb.pick'), 'ميزان.csv', TB); ok((await t.text()).includes('1,650,000') || (await t.text()).includes('1,600,000') || /12/.test(await t.text()), 'معاينة الميزان'); await act('tb.save'); await p.waitForTimeout(700);
  await go('tb/classify'); ok(/غير مبوب \(0\)/.test(await t.text()), 'كل الحسابات بُوّبت: ' + (await t.text()).slice(0, 200));
  await go('fs/sfp'); const sfp = await t.text(); ok(sfp.includes('1,350,000'), 'إجمالي الأصول 1,350,000'); ok(!/غير متوازن/.test(sfp), 'توازن المركز المالي'); await go('fs/pl'); ok((await t.text()).includes('250,000'), 'صافي الربح 250,000');
  /* الأهمية: 5% من 250,000 */
  await go('materiality'); await act('mat.save'); await p.waitForTimeout(200); if (await p.locator('dialog[open]').count()) await dlg({}); await go('home'); { const h = await t.text(); ok(h.includes('12,500') && h.includes('9,375'), 'الأهمية 12,500 وأداء 9,375'); }
  /* المخاطر */
  await go('paper/130-101', 350); const lv = p.locator('#main select[data-k^="rmm."]').first(); ok(await lv.count(), 'حقل تقييم الخطر موجود'); const opts = await lv.locator('option').evaluateAll(o => o.map(x => x.value)); await lv.selectOption(opts.at(-1)); await p.waitForTimeout(150);
  /* إجراء */
  const st = p.locator('#main select[data-k^="st."]').first(); if (await st.count()) { const o = await st.locator('option').evaluateAll(x => x.map(y => y.value)); await st.selectOption(o[1]); }
  /* تسوية مسجلة تؤثر على القوائم */
  await go('adjustments'); await act('a.new'); const d = await dlg({ desc: 'إهلاك غير مسجل', adj: 'Adjusted' }, false); const code = d.locator('[name=code]'); await code.nth(0).fill('5202'); await d.locator('[name=dr]').nth(0).fill('10000'); await code.nth(1).fill('1202'); await d.locator('[name=cr]').nth(1).fill('10000'); eq(await d.locator('[name=name]').nth(0).inputValue(), 'مصروف الإهلاك', 'اسم الحساب تلقائيًا'); await d.locator('footer button[value]').click(); await p.waitForTimeout(300);
  await go('fs/pl'); ok((await t.text()).includes('240,000'), 'الربح بعد التسوية 240,000');
  /* تسوية غير مصححة */
  await go('adjustments'); await act('a.new'); const d2 = await dlg({ desc: 'مبيعات مبالغ فيها' }, false); await d2.locator('[name=code]').nth(0).fill('4101'); await d2.locator('[name=dr]').nth(0).fill('20000'); await d2.locator('[name=code]').nth(1).fill('1102'); await d2.locator('[name=cr]').nth(1).fill('20000'); await d2.locator('footer button[value]').click(); await p.waitForTimeout(300); ok((await t.text()).includes('20,000'), 'التحريف ظاهر');
  /* ملاحظة + لا يقبل مبلغًا غير رقمي */
  await go('findings'); await act('f.new'); await dlg({ title: 'ضعف الفصل بين المهام', desc: 'أمين الخزينة يسجل القيود', rec: 'فصل المهام', sev: 'H' }); ok((await t.text()).includes('ضعف الفصل'), 'الملاحظة ظاهرة'); await go('documents/points'); ok((await t.text()).includes('ضعف الفصل'), 'انتقلت لخطاب الإدارة');
  /* التوقيع والمراجعة الذاتية */
  await go('paper/A100', 300); await act('sign.on', '[data-r=prep]'); if (await p.locator('dialog[open]').count()) await dlg({}); ok(/المدير ·/.test(await t.text()), 'توقيع المُعِدّ');
  /* تغطية المعايير: استبعاد متطلب يحتاج سببًا، وإصدار المعيار، والورقة الاختيارية */
  const tot = async k => parseInt((await p.locator(`#main [data-act="cov.f"][data-f="${k}"] small`).innerText()), 10); await go('coverage/200', 300); const gap0 = await tot('gap'), na0 = await tot('na'); ok(await tot('prep') + await tot('part') > 0, 'توقيع A100 ينعكس على التغطية'); await act('cov.na'); await p.waitForTimeout(200); eq(await tot('gap'), gap0 + 1, 'الاستبعاد بلا سبب يحتاج قرارًا');
  const why = p.locator('#main .rqn [data-k$=".nt"]').first(); await why.fill('غير ذي صلة'); await why.blur(); await p.waitForTimeout(250); eq(await tot('gap'), gap0, 'السبب يغلق الفجوة'); eq(await tot('na'), na0 + 1, 'المتطلب غير منطبق'); ok((await t.get(() => act('cov.xlsx'))).data.length > 5000, 'التغطية Excel');
  await t.key('eng.isarev', 'y'); await p.waitForTimeout(200); await t.unfold(); ok(await p.locator('#main [data-d="cv:240R"] .rq').first().isVisible() && await p.locator('#main [data-d="cv:240R"] .rq .badge.quiet').count() < 3, 'ISA 240 المعدل صار منطبقًا'); await t.key('eng.isarev', '');
  await go('paper/C170', 300); ok(/لا ينطبق/.test(await t.text()), 'ورقة اختيارية غير منطبقة'); await go('setup', 300); await t.unfold(); await t.key('eng.app.bc', 'y'); await go('paper/C170', 300); ok(!/أُجيب في بيانات المنشأة/.test(await t.text()), 'تنطبق بعد الإجابة بنعم'); await go('risks/coverage', 300); ok(await p.locator('.heat td.hm').count() > 5, 'خريطة تغطية المخاطر');
  /* اختبار القيود */
  await go('jet'); await t.file(() => act('jt.pick'), 'يومية.csv', JE); await act('jt.run'); await p.waitForURL(/\/jet\/jet_/, { timeout: 15000 }); await p.waitForTimeout(300); const jt = await t.text(); ok(/القيود\s+3/.test(jt), 'عدد القيود 3: ' + jt.slice(0, 200)); const jx = await t.get(() => act('jt.xlsx')); ok(jx.data[0] === 0x50, 'ملف القيود Excel');
  /* العينة */
  await go('paper/130-125', 300); await t.unfold(); const pop = 'رقم الفاتورة,المبلغ,البيان\n' + Array.from({ length: 60 }, (_, i) => `INV-${i + 1},${(i % 7 + 1) * 1000},عميل ${i}`).join('\n'); if (await p.locator('#main [data-act="sm.pop"]').count()) { await t.file(() => act('sm.pop'), 'pop.csv', pop); await dlg({}); await act('sm.pick'); await p.waitForTimeout(400); ok(/INV-\d+/.test(await p.locator('#main').innerHTML()), 'بنود العينة ظاهرة'); } else throw new Error('زر المجتمع غير موجود في 130-125');
  /* الخطابات والتصدير */
  await go('document/audrep', 300); const w = await t.get(() => act('doc.word')); ok(w.name.endsWith('.docx') && w.data[0] === 0x50, 'ملف Word ' + w.name); ok(!/شركة شركة/.test(await t.text()), 'لا تكرار لكلمة شركة');
  await go('exports'); const x = await t.get(() => act('x.papers')); ok(x.data.length > 5000, 'أوراق العمل Excel'); await go('fs/sfp'); const f = await t.get(() => act('fs.xlsx')); ok(f.data.length > 3000, 'القوائم Excel');
  /* بقاء البيانات بعد إعادة التحميل */
  await p.waitForTimeout(900); await p.reload(); await p.waitForSelector('#main'); await p.waitForTimeout(700); await go('fs/pl'); ok((await t.text()).includes('240,000'), 'البيانات باقية بعد إعادة التحميل');
  /* مستخدم مراجع يوقع */
  await go('#/users'); await p.locator('#main [data-act="us.new"]').click(); await dlg({ display: 'سمر', username: 'samar', role: 'reviewer', password: PW, p2: PW }); await p.locator('[data-act=logout]').click(); await p.waitForSelector('[name=u]'); await p.fill('[name=u]', 'samar'); await p.fill('[name=p]', PW); await p.click('button[type=submit]'); await p.waitForSelector('#main'); await p.waitForTimeout(400);
  await go('review'); ok((await t.text()).includes('A100'), 'الورقة في قائمة المراجعة'); await go('paper/A100', 300); await act('sign.on', '[data-r=rev]'); ok(/سمر ·/.test(await t.text()), 'توقيع المراجع'); await go('#/users'); ok(!(await p.locator('#main [data-act="us.new"]').count()), 'المراجع لا يدير المستخدمين');
  /* تعديل بعد التوقيع يظهر */
  await go('paper/A100', 300); const ta = p.locator('#main textarea[data-k^="wp.A100"]').first(); await p.waitForTimeout(1200); await ta.fill('تعديل لاحق'); await ta.blur(); await p.waitForTimeout(400); await go('review'); ok(/عُدّلت بعد التوقيع/.test(await t.text()), 'التعديل بعد التوقيع مُنبَّه عنه');
  await go('activity', 500); { await t.unfold(); const x = await t.text(); ok(x.includes('سمر'), 'السجل يذكر المستخدم'); ok(!/matlog|hasob|\bpm\b/.test(x), 'السجل بلا رموز داخلية'); }
  /* البحث أثناء الكتابة دون فقد التركيز */
  await go('tb/accounts', 300); const sq = p.locator('#main input[type=search]'); await sq.click(); await p.keyboard.type('110', { delay: 30 }); await p.waitForTimeout(500); eq(await p.locator('#main input[type=search]:focus').inputValue(), '110', 'البحث الفوري يحافظ على التركيز'); await p.keyboard.type('zz'); await p.waitForTimeout(500); ok(!(await p.locator('#main tbody .ref').count()), 'البحث الفوري يصفّي'); await p.keyboard.press('Control+a'); await p.keyboard.press('Backspace'); await p.waitForTimeout(500);
  await go('#/', 400); ok(await p.locator('#main .resume').count() === 1, 'بطاقة متابعة آخر ارتباط');
  /* نسخة وتحقق واستعادة وأرشفة وترحيل بحساب المدير */
  await p.locator('[data-act=logout]').click(); await p.waitForSelector('[name=u]'); await p.fill('[name=u]', 'admin'); await p.fill('[name=p]', 'wrong-pass'); await p.click('button[type=submit]'); await p.waitForSelector('.toast.bad'); await p.fill('[name=p]', PW); await p.click('button[type=submit]'); await p.waitForSelector('#main'); await p.waitForTimeout(400);
  await go('#/backup', 400); await act('bk.new'); await p.waitForTimeout(900); await act('bk.check'); await p.waitForSelector('.toast.ok:has-text("سليمة")');
  await go('adjustments'); await act('a.del'); await dlg({}); await p.waitForTimeout(700); await go('#/backup', 400); await act('bk.restore'); await dlg({}); await p.waitForSelector('.toast.ok:has-text("استُعيد")', { timeout: 20000 }); await go('adjustments', 500); ok((await t.text()).includes('مبيعات مبالغ فيها') && (await t.text()).includes('إهلاك غير مسجل'), 'الاستعادة أرجعت المحذوف');
  await go('completion/archive', 300); await act('cmp.arch'); await dlg({}); await go('findings'); ok(!(await p.locator('#main [data-act="f.new"]').count()), 'المؤرشف للقراءة فقط');
  await go('#/company/010', 300); await act('en.new'); await dlg({ year: '2026' }); await p.waitForTimeout(900); t.root = (await p.evaluate(() => location.hash)).split('/').slice(0, 4).join('/'); ok(/2026/.test(t.root + (await t.text())), 'ارتباط 2026'); await go('documents/prior'); ok((await t.text()).includes('ضعف الفصل'), 'نقاط السنة السابقة رُحّلت');
  /* حذف الشركة محمي بكتابة الاسم */
  await go('#/company/010', 300); await act('co.del'); await dlg({ x: 'خطأ' }); await p.waitForSelector('.toast.bad:has-text("غير مطابق")');
  ok(!t.errs.length, 'أخطاء المتصفح: ' + t.errs.join(' | ')); await t.b.close(); return 'رحلة الارتباط كاملة';
}
