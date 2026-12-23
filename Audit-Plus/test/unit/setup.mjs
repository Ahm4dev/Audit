/** يحوّل وحدات المصدر (التي تستورد JSON) إلى حزمة تعمل في Node. */
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
const src = fileURLToPath(new URL('../../src/', import.meta.url));
export async function load(code) {
  const r = await build({ stdin: { contents: code, resolveDir: src }, bundle: true, format: 'esm', platform: 'node', write: false, logLevel: 'error' });
  return import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].text).toString('base64'));
}
