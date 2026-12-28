// node street/pack.mjs <folder written by the solver>
// Copies the solved flops into the app and lists them.
import { copyFileSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const from = process.argv[2];
const to = fileURLToPath(new URL('../public/ruas/', import.meta.url));
const files = readdirSync(from).filter((f) => f.endsWith('.json')).sort();
if (files.length === 0) throw new Error(`Nothing solved in ${from}`);
mkdirSync(to, { recursive: true });
for (const f of files) copyFileSync(join(from, f), join(to, f));
writeFileSync(join(to, 'index.json'), JSON.stringify({ files }));
console.log(`${files.length} flops`);
