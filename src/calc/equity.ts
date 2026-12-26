import { existsSync, mkdirSync, openSync, readSync, closeSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';
import { NUM_CLASSES } from '../shared/cards.ts';

const N = NUM_CLASSES;

/** Every finishing order of three players, ties included. 0 = best hand. */
export const OUTCOMES3: [number, number, number][] = [
  [0, 1, 2], [0, 2, 1], [1, 0, 2], [2, 0, 1], [1, 2, 0], [2, 1, 0],
  [0, 0, 1], [0, 1, 0], [1, 0, 0],
  [0, 1, 1], [1, 0, 1], [1, 1, 0],
  [0, 0, 0],
];

/**
 * Showdown odds between hand classes, with card removal built in.
 * - pairW[a*169+b]: chance that one opponent holds b, given a.
 * - pair[(a*169+b)*3+o]: the same, split by a winning (0), tying (1), losing (2).
 * - triple[((a*169+b)*169+c)*13+o]: chance that two opponents hold b and c,
 *   given a, split by the finishing order of (a, b, c) as in OUTCOMES3.
 */
export interface EquityTables {
  pairW: Float32Array;
  pair: Float32Array;
  triple: Float32Array;
}

export const DATA_DIR = join(import.meta.dirname, '../../data');
const FILES = { pairW: N * N, pair: N * N * 3, triple: N * N * N * 13 } as const;

export function emptyTables(): EquityTables {
  const make = (n: number) => new Float32Array(new SharedArrayBuffer(n * 4));
  return { pairW: make(FILES.pairW), pair: make(FILES.pair), triple: make(FILES.triple) };
}

export function loadEquity(dir = DATA_DIR): EquityTables {
  const tables = emptyTables();
  for (const key of ['pairW', 'pair', 'triple'] as const) {
    const path = join(dir, `${key}.bin`);
    if (!existsSync(path)) throw new Error(`Missing ${path}. Run "npm run equity" first.`);
    const bytes = new Uint8Array(tables[key].buffer);
    const fd = openSync(path, 'r');
    try {
      let at = 0;
      while (at < bytes.length) {
        const got = readSync(fd, bytes, at, Math.min(1 << 26, bytes.length - at), at);
        if (got === 0) throw new Error(`${path} is truncated. Run "npm run equity" again.`);
        at += got;
      }
    } finally {
      closeSync(fd);
    }
  }
  return tables;
}

async function generate(): Promise<void> {
  const started = Date.now();
  const tables = emptyTables();
  const threads = Math.max(1, availableParallelism() - 1);
  let next = 0; // first hand of the block to work on
  await Promise.all(
    Array.from({ length: threads }, () => {
      const worker = new Worker(new URL('./equityWorker.ts', import.meta.url), { workerData: tables });
      return new Promise<void>((resolve, reject) => {
        const feed = () => worker.postMessage(next < N ? next++ : null);
        worker.on('message', (a: number) => {
          process.stdout.write(`\r${a + 1}/${N} `);
          feed();
        });
        worker.on('error', reject);
        worker.on('exit', () => resolve());
        feed();
      });
    }),
  );
  mkdirSync(DATA_DIR, { recursive: true });
  for (const key of ['pairW', 'pair', 'triple'] as const) {
    writeFileSync(join(DATA_DIR, `${key}.bin`), new Uint8Array(tables[key].buffer));
  }
  console.log(`\nDone in ${Math.round((Date.now() - started) / 1000)}s`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await generate();
