import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { encodePack, type Manifest, type PackTable } from '../shared/pack.ts';
import { MOMENTS } from '../shared/table.ts';
import { loadEquity } from './equity.ts';
import { makeScenarios } from './scenarios.ts';
import type { Solved } from './solveWorker.ts';

const SEED = 1;
const OUT = join(import.meta.dirname, '../../public/packs');

const started = Date.now();
const eq = loadEquity();
// Biggest tables first, so that no thread is left alone with a slow one at the end.
const queue = makeScenarios(SEED).sort((a, b) => b.stacks.length - a.stacks.length);
const total = queue.length;
const results: Solved[] = [];
const threads = Math.max(1, Math.min(total, availableParallelism() - 2));

await Promise.all(
  Array.from({ length: threads }, () => {
    const worker = new Worker(new URL('./solveWorker.ts', import.meta.url), { workerData: eq });
    return new Promise<void>((resolve, reject) => {
      const feed = () => worker.postMessage(queue.shift() ?? null);
      worker.on('message', (r: Solved) => {
        results.push(r);
        if (results.length % 25 === 0) console.log(`${results.length}/${total} (${Math.round((Date.now() - started) / 1000)}s)`);
        feed();
      });
      worker.on('error', reject);
      worker.on('exit', () => resolve());
      feed();
    });
  }),
);

results.sort((a, b) => a.id.localeCompare(b.id));
const accepted = results.flatMap((r) => (r.table ? [r.table] : []));
const files = MOMENTS.map((moment) => {
  const tables: PackTable[] = accepted.filter((t) => t.info.moment === moment);
  return { moment, tables: tables.length, bytes: encodePack(tables) };
});

mkdirSync(OUT, { recursive: true });
for (const old of readdirSync(OUT)) if (/\.bin$|^manifest\.json$/.test(old)) rmSync(join(OUT, old));
const hash = createHash('sha256');
files.forEach((f) => hash.update(f.bytes));
const manifest: Manifest = {
  version: hash.digest('hex').slice(0, 12),
  files: files.map((f) => ({ moment: f.moment, path: `${f.moment}.bin`, tables: f.tables, bytes: f.bytes.length })),
};
files.forEach((f) => writeFileSync(join(OUT, `${f.moment}.bin`), f.bytes));
writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2));

const spots = accepted.reduce((n, t) => n + t.spots.length, 0);
const askable = results.reduce((n, r) => n + r.askable, 0);
const rejected = results.filter((r) => !r.table);
console.log(`
Tables accepted:  ${accepted.length}/${total}
Decisions kept:   ${spots} of ${askable} short-stack ones (${spots * 169} questions)
Worst gain kept:  ${Math.max(...results.filter((r) => r.table).map((r) => r.worstGain)).toFixed(3)}% of the pot
Size:             ${(files.reduce((n, f) => n + f.bytes.length, 0) / 1e6).toFixed(1)} MB
Slowest table:    ${Math.round(Math.max(...results.map((r) => r.ms)) / 1000)}s
Time:             ${Math.round((Date.now() - started) / 1000)}s`);
for (const r of rejected) console.log(`Rejected ${r.id}: gain ${r.worstGain.toFixed(3)}%, ${r.spots} decisions`);
