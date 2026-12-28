// Restore binary icons from .b64 files (GitHub snapshot push is UTF-8 only).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dir = path.join(root, 'icons');
for (const name of fs.readdirSync(dir)) {
  if (!name.endsWith('.b64')) continue;
  const out = path.join(dir, name.slice(0, -4));
  fs.writeFileSync(out, Buffer.from(fs.readFileSync(path.join(dir, name), 'utf8').trim(), 'base64'));
  console.log('restored', out);
}
