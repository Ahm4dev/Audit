/** مقيّم صيغ آمن (بلا eval) لأعمدة الجداول المحسوبة: عمليات حسابية ومقارنات ودوال محدودة. */
const FN = {
  min: a => Math.min(...a), max: a => Math.max(...a), abs: a => Math.abs(a[0]), sqrt: a => Math.sqrt(a[0]),
  round: a => { const p = 10 ** (a[1] || 0); return Math.round(a[0] * p) / p; }, if: a => a[0] ? a[1] : a[2],
  sum: a => a.reduce((s, x) => s + x, 0), ceil: a => Math.ceil(a[0]), floor: a => Math.floor(a[0]),
};
const parsed = new Map();
function tokenize(src) {
  if (parsed.has(src)) return parsed.get(src);
  const out = [], re = /\s*(?:(\d+\.?\d*|\.\d+)|([A-Za-z_]\w*)|(<>|<=|>=|[-+*/^(),<>=%]))/gy;
  while (re.lastIndex < src.length) {
    const m = re.exec(src);
    if (!m) throw new Error('bad formula: ' + src);
    out.push(m[1] != null ? { n: +m[1] } : m[2] ? { id: m[2] } : { op: m[3] });
  }
  parsed.set(src, out);
  return out;
}
export function evaluate(src, vars) {
  let t, i = 0;
  const is = o => t[i]?.op === o, eat = o => { if (!is(o)) throw new Error('expected ' + o); i++; };
  function atom() {
    const x = t[i++];
    if (!x) throw new Error('eof');
    if (x.n != null) return x.n;
    if (x.id) {
      if (!is('(')) return +vars[x.id] || 0;
      const a = []; eat('(');
      if (!is(')')) do { a.push(cmp()); } while (is(',') && ++i);
      eat(')');
      const f = FN[x.id.toLowerCase()]; if (!f) throw new Error('fn ' + x.id);
      return f(a);
    }
    if (x.op === '(') { const v = cmp(); eat(')'); return v; }
    if (x.op === '-') return -pow();
    if (x.op === '+') return pow();
    throw new Error('unexpected ' + x.op);
  }
  const pct = () => { let v = atom(); while (is('%')) { i++; v /= 100; } return v; };
  function pow() { const b = pct(); if (is('^')) { i++; return b ** pow(); } return b; }
  function mul() { let v = pow(); while (is('*') || is('/')) { const o = t[i++].op, b = pow(); v = o === '*' ? v * b : b === 0 ? 0 : v / b; } return v; }
  function add() { let v = mul(); while (is('+') || is('-')) { const o = t[i++].op, b = mul(); v = o === '+' ? v + b : v - b; } return v; }
  const CMP = { '<': (a, b) => a < b, '>': (a, b) => a > b, '<=': (a, b) => a <= b, '>=': (a, b) => a >= b, '=': (a, b) => a === b, '<>': (a, b) => a !== b };
  function cmp() { let v = add(); while (CMP[t[i]?.op]) { const f = CMP[t[i++].op]; v = +f(+v, add()); } return v; }
  try { t = tokenize(src); const v = cmp(); return i < t.length ? NaN : +v; } catch { return NaN; }
}
