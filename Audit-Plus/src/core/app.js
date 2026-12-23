/** الحالة المشتركة للتطبيق. وحدات الحساب لا تستوردها: تأخذ ما تحتاجه كوسائط. */
export const app = {
  fs: null, storeId: 'idb:local', settings: null,
  session: null, company: null, eng: null, tb: null,
  route: { page: '', arg: '', sub: '' },
  lock: false,
  hooks: { saveState() {}, remote() {}, undo() {}, sessionEnded() {}, notify() {} },
};

/** قراءة قيمة من الارتباط المفتوح. */
export const G = (k, d) => app.eng ? app.eng.get(k, d) : d;
export const S = (k, v, o) => app.eng.set(k, v, o);

const PERM = {
  admin: ['edit', 'review', 'create', 'archive', 'del', 'users', 'settings', 'partner', 'eqr', 'reopen', 'comment'],
  partner: ['edit', 'review', 'create', 'archive', 'partner', 'reopen', 'comment'],
  eqr: ['review', 'eqr', 'comment'],
  reviewer: ['edit', 'review', 'create', 'reopen', 'comment'],
  assistant: ['edit', 'comment'],
  viewer: [],
};
export const ROLES = Object.keys(PERM);
export const can = a => !!app.session && (PERM[app.session.role] || []).includes(a);
/** للقراءة فقط: دور بلا تعديل، أو ارتباط مؤرشف، أو ورقة أقفلها توقيع الشريك (lock أثناء الرسم). */
export const readOnly = () => app.lock || !can('edit') || G('eng.status') === 'archived';
