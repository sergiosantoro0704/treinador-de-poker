import { expect, test } from 'vitest';
import { settle } from '../src/calc/settle.ts';
import { mulberry32 } from '../src/shared/rng.ts';

const t = { stacks: [10, 6, 14], ante: 1 }; // BTN, SB, BB
const close = (got: number[], want: number[]) => got.forEach((g, i) => expect(g).toBeCloseTo(want[i], 9));

test('everybody folds: the big blind takes the small blind', () => close(settle(t, [], []), [10, 5.5, 14.5]));
test('button steals the blinds and the ante', () => close(settle(t, [0], [0]), [12.5, 5.5, 12]));
test('big blind calls the button and wins', () => close(settle(t, [0, 2], [1, 0]), [0, 5.5, 24.5]));
test('big blind calls the button and loses only what was at stake', () => close(settle(t, [0, 2], [0, 1]), [21.5, 5.5, 3]));
test('three all-in with a side pot', () => close(settle(t, [0, 1, 2], [1, 0, 2]), [8, 19, 3]));
test('three-way tie splits each pot separately', () =>
  close(settle(t, [0, 1, 2], [0, 0, 0]), [10 + 1 / 3, 6 + 1 / 3, 13 + 1 / 3]));
test('a loser is left with exactly zero', () => expect(settle(t, [0, 2], [1, 0])[0]).toBe(0));
test('works without an ante', () => close(settle({ stacks: [8, 8], ante: 0 }, [0], [0]), [9, 7]));

test('chips are never created or destroyed', () => {
  const rnd = mulberry32(11);
  for (let n = 0; n < 1000; n++) {
    const seats = 2 + Math.floor(rnd() * 8);
    const stacks = Array.from({ length: seats }, () => 2 + 40 * rnd());
    const allIns = stacks.map((_, i) => i).filter(() => rnd() < 0.4).slice(0, 3);
    const ranks = allIns.map(() => Math.floor(rnd() * 3));
    const out = settle({ stacks, ante: 1 }, allIns, ranks);
    const total = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
    expect(total(out)).toBeCloseTo(total(stacks), 8);
    expect(Math.min(...out)).toBeGreaterThanOrEqual(0);
  }
});
