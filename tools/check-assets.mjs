import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const manifest = JSON.parse(await readFile(new URL('../asset-manifest.json', import.meta.url), 'utf8'));
let missing = 0, mismatched = 0;
for (const entry of manifest.files) {
  const target = path.resolve(root, entry.path);
  if (!target.startsWith(root) || !entry.path.startsWith('public/')) throw new Error('Invalid resource path');
  try {
    const info = await stat(target);
    if (!info.isFile() || info.size !== entry.bytes) {
      if (mismatched < 15) console.error(`Size mismatch: ${entry.path} (expected ${entry.bytes}, got ${info.size})`);
      mismatched++;
    }
  } catch (error) {
    if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
    if (missing < 15) console.error(`Missing: ${entry.path}`);
    missing++;
  }
}
console.log(`Checked ${manifest.files.length} external files: ${missing} missing, ${mismatched} size mismatches.`);
process.exitCode = missing || mismatched ? 1 : 0;
