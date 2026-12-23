/** قراءة وكتابة ZIP بلا مكتبات. */
const CRC = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; } return t; })();
export function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
const through = async (u8, stream) => new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(stream)).arrayBuffer());
export const inflate = (u8, fmt = 'deflate-raw') => through(u8, new DecompressionStream(fmt));
const deflate = u8 => through(u8, new CompressionStream('deflate-raw'));

/** entries: [{name, data: string|Uint8Array|Blob}] ← Blob */
export async function writeZip(entries, type = 'application/zip') {
  const parts = [], dir = [], enc = new TextEncoder(); let at = 0;
  const d = new Date(), time = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, date = (d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate();
  for (const e of entries) {
    const name = enc.encode(e.name), raw = typeof e.data === 'string' ? enc.encode(e.data) : e.data instanceof Blob ? new Uint8Array(await e.data.arrayBuffer()) : e.data;
    const packed = raw.length > 200 ? await deflate(raw) : raw, use = packed.length < raw.length, body = use ? packed : raw, crc = crc32(raw);
    const head = (sig, extra) => { const b = new DataView(new ArrayBuffer(sig === 0x04034b50 ? 30 : 46)); let o = 0; const w16 = v => { b.setUint16(o, v, true); o += 2; }, w32 = v => { b.setUint32(o, v, true); o += 4; }; w32(sig); if (extra) w16(20); w16(20); w16(0x0800); w16(use ? 8 : 0); w16(time); w16(date); w32(crc); w32(body.length); w32(raw.length); w16(name.length); w16(0); if (extra) { w16(0); w16(0); w16(0); w32(0); w32(at); } return new Uint8Array(b.buffer); };
    dir.push(head(0x02014b50, true), name); const h = head(0x04034b50, false); parts.push(h, name, body); at += h.length + name.length + body.length;
  }
  const size = dir.reduce((s, x) => s + x.length, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true); end.setUint32(12, size, true); end.setUint32(16, at, true);
  return new Blob([...parts, ...dir, new Uint8Array(end.buffer)], { type });
}

/** يعيد Map: الاسم ← دالة غير متزامنة تعيد Uint8Array. */
export function readZip(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf), v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), dec = new TextDecoder(), out = new Map();
  let e = u8.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('ZIP: not a valid archive');
  let p = v.getUint32(e + 16, true);
  for (let i = v.getUint16(e + 10, true); i > 0; i--) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error('ZIP: damaged directory');
    const m = v.getUint16(p + 10, true), cs = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), at = v.getUint32(p + 42, true), crc = v.getUint32(p + 16, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
    if (!name.endsWith('/')) out.set(name, async () => {
      const s = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), raw = u8.subarray(s, s + cs);
      const r = m === 0 ? raw : m === 8 ? await inflate(raw) : null;
      if (!r) throw new Error('ZIP: unsupported compression');
      if (crc32(r) !== crc) throw new Error('ZIP: checksum error in ' + name);
      return r;
    });
    p += 46 + nl + xl + cl;
  }
  return out;
}
