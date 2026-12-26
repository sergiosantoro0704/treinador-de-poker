import { parentPort, workerData } from 'node:worker_threads';
import { CLASS_COMBOS, NUM_CLASSES, combosOf } from '../shared/cards.ts';
import { OUTCOMES3, type EquityTables } from './equity.ts';
import { fastRank7, initFastEval } from './fastEval.ts';

const N = NUM_CLASSES;
const PAIR_SAMPLES = 1_000_000;
const TRIPLE_SAMPLES = 10_000;
const { pairW, pair, triple } = workerData as EquityTables;

initFastEval();

// Combos as flat arrays: hand h owns first/second[h*12 .. h*12+count).
const first = new Int32Array(N * 12);
const second = new Int32Array(N * 12);
for (let h = 0; h < N; h++) {
  combosOf(h).forEach(([a, b], i) => {
    first[h * 12 + i] = a;
    second[h * 12 + i] = b;
  });
}

let state = 1;
/** Random integer in [0, n), xorshift32. */
function pick(n: number): number {
  state ^= state << 13;
  state ^= state >>> 17;
  state ^= state << 5;
  return ((state >>> 0) * n * 2.3283064365386963e-10) | 0;
}

const used = new Int32Array(52); // stamp of the deal that last used each card
let stamp = 0;
const board = new Int32Array(5);
function dealBoard(): void {
  for (let i = 0; i < 5; ) {
    const c = pick(52);
    if (used[c] !== stamp) {
      used[c] = stamp;
      board[i++] = c;
    }
  }
}
const value = (h1: number, h2: number) => fastRank7(board[0], board[1], board[2], board[3], board[4], h1, h2);

function solvePair(a: number, b: number): void {
  const na = CLASS_COMBOS[a];
  const nb = CLASS_COMBOS[b];
  let compatible = 0;
  for (let i = 0; i < na; i++) {
    for (let j = 0; j < nb; j++) {
      const x1 = first[a * 12 + i], x2 = second[a * 12 + i], y1 = first[b * 12 + j], y2 = second[b * 12 + j];
      if (x1 !== y1 && x1 !== y2 && x2 !== y1 && x2 !== y2) compatible++;
    }
  }
  let win = 0;
  let tie = 0;
  for (let n = 0; n < PAIR_SAMPLES; ) {
    const i = a * 12 + pick(na);
    const j = b * 12 + pick(nb);
    stamp++;
    used[first[i]] = stamp;
    used[second[i]] = stamp;
    if (used[first[j]] === stamp || used[second[j]] === stamp) continue;
    used[first[j]] = stamp;
    used[second[j]] = stamp;
    dealBoard();
    const va = value(first[i], second[i]);
    const vb = value(first[j], second[j]);
    if (va > vb) win++;
    else if (va === vb) tie++;
    n++;
  }
  let pWin = win / PAIR_SAMPLES;
  const pTie = tie / PAIR_SAMPLES;
  if (a === b) pWin = (1 - pTie) / 2;
  const write = (x: number, y: number, w: number) => {
    const weight = compatible / CLASS_COMBOS[x] / 1225;
    pairW[x * N + y] = weight;
    pair[(x * N + y) * 3] = weight * w;
    pair[(x * N + y) * 3 + 1] = weight * pTie;
    pair[(x * N + y) * 3 + 2] = weight * (1 - w - pTie);
  };
  write(a, b, pWin);
  write(b, a, 1 - pWin - pTie);
}

// How each finishing order reads when the three players are listed differently.
const PERMS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
const PERM_OUTCOME = PERMS.map((p) =>
  OUTCOMES3.map((o) => OUTCOMES3.findIndex((q) => q[0] === o[p[0]] && q[1] === o[p[1]] && q[2] === o[p[2]])),
);
// Outcome from the signs of (a-b), (a-c), (b-c).
const BY_SIGNS = new Int32Array(27).fill(-1);
OUTCOMES3.forEach(([a, b, c], i) => {
  BY_SIGNS[(Math.sign(b - a) + 1) * 9 + (Math.sign(c - a) + 1) * 3 + Math.sign(c - b) + 1] = i;
});

const counts = new Float64Array(13);
function solveTriple(a: number, b: number, c: number): void {
  const na = CLASS_COMBOS[a], nb = CLASS_COMBOS[b], nc = CLASS_COMBOS[c];
  let compatible = 0;
  for (let i = a * 12; i < a * 12 + na; i++) {
    const a1 = first[i], a2 = second[i];
    for (let j = b * 12; j < b * 12 + nb; j++) {
      const b1 = first[j], b2 = second[j];
      if (a1 === b1 || a1 === b2 || a2 === b1 || a2 === b2) continue;
      for (let k = c * 12; k < c * 12 + nc; k++) {
        const c1 = first[k], c2 = second[k];
        if (c1 !== a1 && c1 !== a2 && c1 !== b1 && c1 !== b2 && c2 !== a1 && c2 !== a2 && c2 !== b1 && c2 !== b2) compatible++;
      }
    }
  }
  if (compatible === 0) return; // e.g. three players with aces
  counts.fill(0);
  for (let n = 0; n < TRIPLE_SAMPLES; ) {
    const i = a * 12 + pick(na), j = b * 12 + pick(nb), k = c * 12 + pick(nc);
    stamp++;
    used[first[i]] = stamp;
    used[second[i]] = stamp;
    if (used[first[j]] === stamp || used[second[j]] === stamp) continue;
    used[first[j]] = stamp;
    used[second[j]] = stamp;
    if (used[first[k]] === stamp || used[second[k]] === stamp) continue;
    used[first[k]] = stamp;
    used[second[k]] = stamp;
    dealBoard();
    const va = value(first[i], second[i]), vb = value(first[j], second[j]), vc = value(first[k], second[k]);
    const s1 = va > vb ? 2 : va === vb ? 1 : 0;
    const s2 = va > vc ? 2 : va === vc ? 1 : 0;
    const s3 = vb > vc ? 2 : vb === vc ? 1 : 0;
    counts[BY_SIGNS[s1 * 9 + s2 * 3 + s3]]++;
    n++;
  }
  const ids = [a, b, c];
  for (let p = 0; p < 6; p++) {
    const x = ids[PERMS[p][0]], y = ids[PERMS[p][1]], z = ids[PERMS[p][2]];
    const weight = compatible / CLASS_COMBOS[x] / (1225 * 1128) / TRIPLE_SAMPLES;
    const base = ((x * N + y) * N + z) * 13;
    for (let o = 0; o < 13; o++) triple[base + PERM_OUTCOME[p][o]] = weight * counts[o];
  }
}

parentPort!.on('message', (a: number | null) => {
  if (a === null) {
    parentPort!.close();
    return;
  }
  state = (a + 1) * 0x9e3779b1 | 1; // each block has its own fixed seed
  // used[] holds 32-bit numbers: without this the stamp would outgrow them after a few
  // billion deals and cards would silently repeat.
  used.fill(0);
  stamp = 0;
  for (let b = a; b < N; b++) {
    solvePair(a, b);
    for (let c = b; c < N; c++) solveTriple(a, b, c);
  }
  parentPort!.postMessage(a);
});
