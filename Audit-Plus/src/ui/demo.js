/** شركة نموذجية خيالية بميزانين متوازنين لتجربة البرنامج. */
import { app } from '../core/app.js';
import { companies, createEngagement, writeJSON } from '../core/data.js';
import { L } from '../core/i18n.js';
import { codeKey } from '../core/util.js';
import { chartFollowsConvention, suggest } from '../engine/classify.js';
import { packRow } from './model.js';

/* [الكود، عربي، إنجليزي، رصيد السنة، رصيد السابقة] مدين موجب */
const D = [
  ['110101', 'أراضي', 'Land', 6000000, 6000000], ['110102', 'مباني وإنشاءات', 'Buildings', 14500000, 14500000], ['110103', 'آلات ومعدات', 'Machinery and equipment', 21800000, 18400000], ['110104', 'سيارات ووسائل نقل', 'Vehicles', 3900000, 3500000],
  ['110201', 'مجمع إهلاك مباني', 'Accumulated depreciation - buildings', -3625000, -2900000], ['110202', 'مجمع إهلاك آلات ومعدات', 'Accumulated depreciation - machinery', -8260000, -6080000], ['110203', 'مجمع إهلاك سيارات', 'Accumulated depreciation - vehicles', -2140000, -1400000],
  ['120101', 'مخزون مواد خام', 'Raw materials', 7350000, 6100000], ['120102', 'مخزون إنتاج تام', 'Finished goods', 9240000, 7050000], ['120201', 'العملاء', 'Trade receivables', 18650000, 13900000], ['120202', 'مخصص خسائر ائتمانية متوقعة عملاء', 'Expected credit loss allowance - receivables', -740000, -690000],
  ['120301', 'مصروفات مدفوعة مقدمًا', 'Prepaid expenses', 620000, 540000], ['120302', 'أوراق قبض', 'Notes receivable', 2100000, 1850000], ['120401', 'نقدية بالصندوق', 'Cash on hand', 85000, 92000], ['120402', 'حسابات جارية لدى البنوك', 'Current accounts at banks', 3265000, 4798000],
  ['210101', 'رأس المال المدفوع', 'Paid-up share capital', -20000000, -20000000], ['210201', 'احتياطي قانوني', 'Legal reserve', -2150000, -1800000], ['210301', 'أرباح مرحلة', 'Retained earnings', -16210000, -11660000],
  ['220101', 'قروض طويلة الأجل', 'Long-term loans', -9000000, -11000000], ['230101', 'الموردون', 'Trade payables', -11420000, -9150000], ['230102', 'أوراق دفع', 'Notes payable', -2300000, -1900000], ['230201', 'مصروفات مستحقة', 'Accrued expenses', -1180000, -960000], ['230301', 'ضريبة القيمة المضافة المستحقة', 'VAT payable', -865000, -720000], ['230302', 'ضريبة الدخل المستحقة', 'Income tax payable', -1755000, -1400000], ['230401', 'قرض قصير الأجل', 'Short-term loan', -3500000, -2500000],
  ['310101', 'إيرادات المبيعات', 'Sales revenue', -78400000, -66200000], ['310102', 'مردودات ومسموحات المبيعات', 'Sales returns and allowances', 1250000, 900000], ['410101', 'تكلفة المبيعات', 'Cost of sales', 55300000, 45900000],
  ['420101', 'أجور ومرتبات', 'Salaries and wages', 7200000, 6300000], ['420102', 'إيجارات', 'Rent expense', 960000, 900000], ['420103', 'مصروف الإهلاك', 'Depreciation expense', 3645000, 3100000], ['420104', 'أتعاب مهنية', 'Professional fees', 410000, 350000], ['420105', 'مصروفات بيع وتسويق', 'Selling and marketing expenses', 2380000, 1850000], ['420106', 'خسائر ائتمانية متوقعة', 'Expected credit losses', 50000, 120000], ['430101', 'فوائد مدينة', 'Interest expense', 1540000, 1720000], ['440101', 'إيرادات أخرى', 'Other income', -455000, -310000], ['450101', 'مصروف ضريبة الدخل', 'Income tax expense', 1755000, 1400000],
];
export async function createDemo() {
  const c = await companies.save({ id: companies.nextId(), name: L('شركة نموذجية للصناعات الغذائية', 'Sample Food Industries'), industry: 'manufacturing' }), y = new Date().getFullYear() - 1;
  const fix = i => -D.reduce((s, r) => s + r[i], 0), plug = [fix(3), fix(4)], rows = D.map(r => r[0] === '120402' ? [...r.slice(0, 3), r[3] + plug[0], r[4] + plug[1]] : r);
  const acc = rows.map(([code, name, nameEn, cb, py]) => { const pl = code[0] >= '3', ob = pl ? 0 : py, m = cb - ob; return { code, name, nameEn, ob, mvDr: m > 0 ? m : 0, mvCr: m < 0 ? -m : 0, cb, py }; }), conv = chartFollowsConvention(acc), seed = { 'tbv.active': 1, 'tbv.1.at': Date.now(), 'tbv.1.hasob': 1, 'eng.partner': L('الشريك المسؤول', 'Engagement partner'), 'eng.city': L('القاهرة', 'Cairo') };
  for (const a of acc) { const g = suggest(a, conv); if (g) { seed['tbc.' + codeKey(a.code)] = [g.c.st, g.c.g, g.c.u, g.c.n]; if (g.score < 5) seed['tbq.' + codeKey(a.code)] = Math.round(g.score); } }
  const path = await createEngagement(c, { year: String(y), period: `${y}-12-31`, fw: 'IFRS', ind: 'manufacturing', jur: 'EG' }, seed), dir = path + '/tb/v1';
  await writeJSON(dir + '/rows-0001.json', { format: 'MEAP-tb-rows', version: 1, v: 1, chunk: 1, rows: acc.map(packRow) }); await writeJSON(dir + '/meta.json', { format: 'MEAP-tb', version: 1, v: 1, chunks: 1, accounts: acc.length, file: L('بيانات نموذجية', 'Sample data'), createdAt: new Date().toISOString(), by: app.session.id });
  return `#/e/${encodeURIComponent(c.id)}/${encodeURIComponent(path.split('/').pop())}`;
}
