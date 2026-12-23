/** معاينة المراجعة (ISA 530): أحجام العينات والاختيار القابل للتكرار والإسقاط. */

/** المقلوب الطبيعي لاحتمال الذيل الأعلى (Abramowitz & Stegun 26.2.23). */
export function zUpper(p) {
  if (p <= 0) return 8; if (p >= 1) return -8;
  const s = p > 0.5 ? -1 : 1, t = Math.sqrt(-2 * Math.log(p > 0.5 ? 1 - p : p));
  return s * (t - (2.515517 + 0.802853 * t + 0.010328 * t * t) / (1 + 1.432788 * t + 0.189269 * t * t + 0.001308 * t ** 3));
}
export function binomCdf(k, n, p) {
  if (p <= 0) return 1; if (p >= 1) return k >= n ? 1 : 0;
  /* لوغاريتمي لتفادي التلاشي عند العينات الكبيرة */
  let lt = n * Math.log1p(-p), s = 0; const r = Math.log(p) - Math.log1p(-p);
  for (let i = 0; i <= Math.min(k, n); i++) { s += Math.exp(lt); lt += Math.log(n - i) - Math.log(i + 1) + r; }
  return Math.min(1, s);
}
const bisect = (f, lo, hi) => { for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (f(m)) lo = m; else hi = m; } return (lo + hi) / 2; };

/** معامل الثقة لبواسون عند k أخطاء. */
export function reliability(conf, k = 0) {
  const cdf = l => { let s = 0, t = Math.exp(-l); for (let i = 0; i <= k; i++) { s += t; t *= l / (i + 1); } return s; };
  return bisect(l => cdf(l) > 1 - conf, 0, 60 + 3 * k);
}
/** معامل توسع التحريف المتوقع (AICPA). */
export function expansion(conf) {
  const T = [[0.8, 1.3], [0.85, 1.4], [0.9, 1.5], [0.95, 1.6], [0.99, 1.9]];
  return T.reduce((b, x) => Math.abs(x[0] - conf) < Math.abs(b[0] - conf) ? x : b)[1];
}
/** الحد الأعلى لمعدل الانحراف عند k انحرافات في n. */
export const upperRate = (k, n, conf) => n ? bisect(p => binomCdf(k, n, p) > 1 - conf, 0, 1) : 1;

export const METHODS = [
  ['mus', 'المعاينة بالوحدة النقدية (MUS)', 'Monetary unit sampling (MUS)'],
  ['attr', 'عينة السمات (اختبار الضوابط)', 'Attribute sampling (controls)'],
  ['classic', 'عينة المتغيرات الكلاسيكية', 'Classical variables sampling'],
  ['judg', 'عينة حكمية (عامل الاطمئنان)', 'Judgemental (assurance factor)'],
  ['full', 'فحص 100%', '100% examination'],
];

/**
 * حجم العينة. الوسائط: {method, pop, tm, emp(نسبة من tm), conf, tdr, edr, N, sd, af, minn}
 * تعيد {n, interval?, k?} أو {error}.
 */
export function sampleSize(v) {
  const em = v.tm * (v.emp || 0), bad = error => ({ error });
  if (v.method !== 'full' && v.method !== 'judg' && !(v.conf > 0 && v.conf < 1)) return bad('conf');
  switch (v.method) {
    case 'mus': {
      const den = v.tm - em * expansion(v.conf);
      if (!(v.pop > 0)) return bad('pop'); if (!(v.tm > 0)) return bad('tm'); if (!(den > 0)) return bad('em');
      const n = Math.ceil(v.pop * reliability(v.conf) / den - 1e-9);
      return { n, interval: v.pop / n };
    }
    case 'attr': {
      if (!(v.tdr > (v.edr || 0))) return bad('tdr');
      for (let n = 1; n <= 5000; n++) { const k = Math.ceil(n * (v.edr || 0) - 1e-9); if (binomCdf(k, n, v.tdr) <= 1 - v.conf + 1e-12) return { n: v.N ? Math.min(n, v.N) : n, k }; }
      return bad('tdr');
    }
    case 'classic': {
      if (!(v.N > 0)) return bad('N'); if (!(v.sd > 0)) return bad('sd'); if (!(v.tm - em > 0)) return bad('tm');
      const n0 = ((zUpper(0.2) + zUpper((1 - v.conf) / 2)) * v.sd * v.N / (v.tm - em)) ** 2;
      return { n: Math.min(v.N, Math.ceil(n0 / (1 + n0 / v.N))) };
    }
    case 'judg':
      if (!(v.pop > 0)) return bad('pop'); if (!(v.tm > 0)) return bad('tm');
      return { n: Math.max(Math.ceil(v.pop / v.tm * v.af), v.minn || 0) };
    default: return { n: v.N || 0 };
  }
}

/** مولّد عشوائي قابل للتكرار (mulberry32 على بصمة FNV للبذرة). */
export function seeded(seed) {
  let h = 2166136261;
  for (const c of String(seed)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

/** اختيار البنود. MUS: كل بند يبلغ الفترة رئيسي ويُفحص كاملًا، والباقي اختيار منتظم ببداية عشوائية. */
export function selectSample(list, method, n, seed) {
  const rnd = seeded(seed), abs = x => Math.abs(x.amt);
  if (method === 'full') return { items: list.map(x => ({ ...x })), interval: 0 };
  if (method === 'mus') {
    let keys = [], rest = list.filter(abs), interval = 0;
    /* إخراج البنود الرئيسية يغيّر الفترة، فنكرر حتى تستقر */
    for (;;) {
      const left = Math.max(1, n - keys.length);
      interval = rest.reduce((s, x) => s + abs(x), 0) / left;
      const big = rest.filter(x => abs(x) >= interval && interval > 0);
      if (!big.length || keys.length + big.length >= n) { if (big.length) { keys = keys.concat(big); rest = rest.filter(x => !big.includes(x)); interval = rest.length ? rest.reduce((s, x) => s + abs(x), 0) / Math.max(1, n - keys.length) : 0; } break; }
      keys = keys.concat(big); rest = rest.filter(x => !big.includes(x));
    }
    const picked = [];
    if (rest.length && interval > 0) {
      let at = rnd() * interval, cum = 0;
      for (const x of rest) { cum += abs(x); if (at < cum) { picked.push(x); while (at < cum) at += interval; } }
    }
    return { items: [...keys.map(x => ({ ...x, key: 1 })), ...picked.map(x => ({ ...x }))], interval };
  }
  const idx = list.map((_, i) => i);
  for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  return { items: idx.slice(0, n).sort((a, b) => a - b).map(i => ({ ...list[i] })), interval: 0 };
}

/**
 * تقييم النتائج. items: البنود المختارة، errors: مبلغ الخطأ لكل بند (+ تضخيم)، deviated: هل البند استثناء.
 * تُستخدم ثقة الاختيار نفسها، لا ثقة افتراضية.
 */
export function evaluateSample({ method, interval, conf, tm, tdr, N, items, errors, deviated }) {
  const count = items.filter((_, i) => deviated[i] || errors[i]).length;
  if (method === 'attr') { const n = items.length, upper = upperRate(count, n, conf); return { count, n, rate: n ? count / n : 0, upper, ok: n > 0 && upper <= tdr + 1e-9 }; }
  if (method === 'mus') {
    let key = 0; const taints = [];
    items.forEach((x, i) => { const e = errors[i] || 0; if (!e) return; if (x.key || !interval || Math.abs(x.amt) >= interval) key += e; else taints.push(Math.max(-1, Math.min(1, e / Math.abs(x.amt)))); });
    const projected = key + taints.reduce((s, t) => s + t * interval, 0);
    const bound = sign => {
      const base = reliability(conf); let b = interval * base, prev = base;
      taints.map(t => t * sign).filter(t => t > 0).sort((a, b_) => b_ - a).forEach((t, j) => { const r = reliability(conf, j + 1); b += interval * (r - prev) * t; prev = r; });
      return b + Math.max(0, key * sign);
    };
    const upper = bound(1), lower = bound(-1);
    return { count, projected, upper, lower, ok: tm > 0 && Math.max(upper, lower) <= tm };
  }
  const total = errors.reduce((s, e) => s + (e || 0), 0);
  const projected = method === 'full' || !items.length ? total : total / items.length * (N || items.length);
  let upper = Math.abs(projected);
  if (method === 'classic' && items.length > 1 && N) {
    const m = total / items.length, sd = Math.sqrt(items.reduce((s, _, i) => s + ((errors[i] || 0) - m) ** 2, 0) / (items.length - 1));
    upper += zUpper((1 - conf) / 2) * N * sd / Math.sqrt(items.length) * Math.sqrt(Math.max(0, 1 - items.length / N));
  }
  return { count, total, projected, upper, ok: tm > 0 && upper <= tm };
}

/** حجم عينة اختبار الضوابط حسب التكرار: [التكرار، منخفض، متوسط، مرتفع]. */
export const CONTROL_FREQ = [['سنوي (1)', 1, 1, 1], ['ربع سنوي (4)', 2, 2, 2], ['شهري (12)', 2, 3, 5], ['أسبوعي (52)', 5, 10, 15], ['يومي (250+)', 20, 30, 40], ['عدة مرات يوميًا (متكرر)', 25, 40, 60]];
export const RMM_DEFAULTS = { L: { conf: 0.8, af: 1.6 }, M: { conf: 0.9, af: 2.3 }, H: { conf: 0.95, af: 3 } };
