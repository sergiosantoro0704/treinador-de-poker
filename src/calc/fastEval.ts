import type { Card } from '../shared/cards.ts';
import { countsValue, flushValue } from '../shared/handrank.ts';

// One key per rank, chosen so that every multiset of seven ranks has its own sum.
const RANK_KEY = [0, 1, 5, 22, 98, 453, 2031, 8698, 22854, 83661, 262349, 636345, 1479181];
const MAX_SUM = 4 * 1479181 + 3 * 636345;

const cardKey = new Int32Array(52);
const cardSuit = new Int32Array(52); // three bits per suit counter
const cardBit = new Int32Array(52);
const flushSuit = new Int8Array(4096);
const flushRank = new Uint16Array(8192);
let noFlush: Uint16Array | null = null;

/** Builds the lookup tables. Values are compressed to 16 bits, keeping their order. */
export function initFastEval(): void {
  if (noFlush) return;
  for (let c = 0; c < 52; c++) {
    cardKey[c] = RANK_KEY[c >> 2];
    cardSuit[c] = 1 << (3 * (c & 3));
    cardBit[c] = 1 << (c >> 2);
  }
  for (let i = 0; i < 4096; i++) {
    flushSuit[i] = [0, 1, 2, 3].findIndex((s) => ((i >> (3 * s)) & 7) >= 5);
  }

  const sums: number[] = [];
  const values: number[] = [];
  const counts = new Uint8Array(13);
  const walk = (rank: number, left: number, sum: number) => {
    if (left === 0) {
      sums.push(sum);
      values.push(countsValue(counts));
      return;
    }
    if (rank === 13) return;
    for (let k = Math.min(4, left); k >= 0; k--) {
      counts[rank] = k;
      walk(rank + 1, left - k, sum + k * RANK_KEY[rank]);
    }
    counts[rank] = 0;
  };
  walk(0, 7, 0);

  const flushMasks: number[] = [];
  for (let m = 0; m < 8192; m++) {
    let bits = 0;
    for (let b = m; b; b &= b - 1) bits++;
    if (bits >= 5 && bits <= 7) flushMasks.push(m);
  }
  const order = [...new Set([...values, ...flushMasks.map(flushValue)])].sort((a, b) => a - b);
  const compact = new Map(order.map((v, i) => [v, i + 1]));

  const table = new Uint16Array(MAX_SUM + 1);
  sums.forEach((s, i) => {
    if (table[s] !== 0) throw new Error('Rank keys collide');
    table[s] = compact.get(values[i])!;
  });
  for (const m of flushMasks) flushRank[m] = compact.get(flushValue(m))!;
  noFlush = table;
}

/** Same order as rank7, by table lookup. Call initFastEval first. */
export function fastRank7(a: Card, b: Card, c: Card, d: Card, e: Card, f: Card, g: Card): number {
  const s = flushSuit[cardSuit[a] + cardSuit[b] + cardSuit[c] + cardSuit[d] + cardSuit[e] + cardSuit[f] + cardSuit[g]];
  if (s < 0) {
    return noFlush![cardKey[a] + cardKey[b] + cardKey[c] + cardKey[d] + cardKey[e] + cardKey[f] + cardKey[g]];
  }
  let m = 0;
  if ((a & 3) === s) m |= cardBit[a];
  if ((b & 3) === s) m |= cardBit[b];
  if ((c & 3) === s) m |= cardBit[c];
  if ((d & 3) === s) m |= cardBit[d];
  if ((e & 3) === s) m |= cardBit[e];
  if ((f & 3) === s) m |= cardBit[f];
  if ((g & 3) === s) m |= cardBit[g];
  return flushRank[m];
}
