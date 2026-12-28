import { expect, test } from 'vitest';
import { columns, piles } from '../src/app/logic/pile.ts';
import type { Runout } from '../src/app/logic/runout.ts';
import { fakeSpot } from './helpers.ts';

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const total = (ps: { amount: number }[]) => sum(ps.map((p) => p.amount));

test('the chips always add up to the stack', () => {
  for (let bb = 0.5; bb <= 400; bb += 0.5) {
    const cols = columns(bb);
    expect(sum(cols.flat()), `${bb}bb`).toBe(bb);
    expect(cols.length).toBeLessThanOrEqual(4);
  }
  expect(columns(0)).toEqual([]);
});

test('before the answer: blinds and all-ins are in front, the rest stays with its owner', () => {
  const ps = piles(fakeSpot(), null, null); // stacks 21 9 34 14 6 14, all-in from seat 3, hero in the big blind
  const bets = Object.fromEntries(ps.filter((p) => p.place === 'bet').map((p) => [p.seat, p.amount]));
  expect(bets).toEqual({ 3: 14, 4: 0.5, 5: 2 });
  expect(total(ps)).toBe(98);
  expect(ps.every((p) => p.to === null)).toBe(true);
});

test('after a call: nothing appears or vanishes, and the winner takes every bet', () => {
  const s = fakeSpot({ stacks: [21, 9, 34, 14, 6, 20] });
  const r: Runout = { villains: [{ seat: 3, cards: [0, 1] }], board: [2, 3, 4, 5, 6], winners: [3] };
  const ps = piles(s, 'allin', r);
  expect(total(ps)).toBe(104);
  const mine = ps.filter((p) => p.seat === 5);
  expect(mine.map((p) => [p.place, p.amount])).toEqual([['home', 6], ['bet', 14]]);
  expect(ps.filter((p) => p.place === 'bet').every((p) => p.to === 3)).toBe(true);
});

test('a split pot goes to everybody who won', () => {
  const r: Runout = { villains: [{ seat: 3, cards: [0, 1] }], board: [2, 3, 4, 5, 6], winners: [3, 5] };
  const to = new Set(piles(fakeSpot(), 'allin', r).filter((p) => p.place === 'bet').map((p) => p.to));
  expect(to).toEqual(new Set([3, 5]));
});
