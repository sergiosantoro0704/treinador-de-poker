import type { Card } from './cards.ts';

/** Highest straight inside a 13-bit rank mask, as the rank of its top card, or -1. */
export function straightTop(mask: number): number {
  for (let top = 12; top >= 4; top--) {
    const need = 0b11111 << (top - 4);
    if ((mask & need) === need) return top;
  }
  const wheel = (1 << 12) | 0b1111;
  return (mask & wheel) === wheel ? 3 : -1;
}

function pack(category: number, ranks: number[]): number {
  let v = category;
  for (let i = 0; i < 5; i++) v = v * 16 + (ranks[i] ?? 0);
  return v;
}

const topBits = (mask: number, n: number): number[] => {
  const out: number[] = [];
  for (let r = 12; r >= 0 && out.length < n; r--) if (mask & (1 << r)) out.push(r);
  return out;
};

/** Value of a flush (or straight flush) given the ranks held in that suit. */
export function flushValue(mask: number): number {
  const top = straightTop(mask);
  return top >= 0 ? pack(8, [top]) : pack(5, topBits(mask, 5));
}

/** Value of seven cards when no flush is possible, from how many of each rank there are. */
export function countsValue(counts: ArrayLike<number>): number {
  let mask = 0;
  let quad = -1;
  const trips: number[] = [];
  const pairs: number[] = [];
  for (let r = 12; r >= 0; r--) {
    if (counts[r] > 0) mask |= 1 << r;
    if (counts[r] === 4) quad = r;
    else if (counts[r] === 3) trips.push(r);
    else if (counts[r] === 2) pairs.push(r);
  }
  const kickers = (n: number, ...used: number[]) => topBits(used.reduce((m, r) => m & ~(1 << r), mask), n);
  if (quad >= 0) return pack(7, [quad, ...kickers(1, quad)]);
  if (trips.length > 0 && trips.length + pairs.length > 1) {
    return pack(6, [trips[0], Math.max(trips[1] ?? -1, pairs[0] ?? -1)]);
  }
  const top = straightTop(mask);
  if (top >= 0) return pack(4, [top]);
  if (trips.length > 0) return pack(3, [trips[0], ...kickers(2, trips[0])]);
  if (pairs.length > 1) return pack(2, [pairs[0], pairs[1], ...kickers(1, pairs[0], pairs[1])]);
  if (pairs.length === 1) return pack(1, [pairs[0], ...kickers(3, pairs[0])]);
  return pack(0, topBits(mask, 5));
}

/** Strength of the best five out of seven cards. Higher wins, equal ties. */
export function rank7(cards: readonly Card[]): number {
  const counts = new Uint8Array(13);
  const suitMask = [0, 0, 0, 0];
  const suitCount = [0, 0, 0, 0];
  for (const c of cards) {
    counts[c >> 2]++;
    suitMask[c & 3] |= 1 << (c >> 2);
    suitCount[c & 3]++;
  }
  const flush = suitCount.findIndex((n) => n >= 5);
  return flush >= 0 ? flushValue(suitMask[flush]) : countsValue(counts);
}
