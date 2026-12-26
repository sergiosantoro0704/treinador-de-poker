import { expect, test } from 'vitest';
import { createIcm } from '../src/calc/icm.ts';
import { makePayouts } from '../src/calc/payouts.ts';
import { mulberry32 } from '../src/shared/rng.ts';

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const close = (got: number[], want: number[], tol = 1e-6) => {
  expect(got.length).toBe(want.length);
  got.forEach((g, i) => expect(Math.abs(g - want[i])).toBeLessThan(tol));
};

/** Textbook Malmuth-Harville: walk over who finishes 1st, 2nd, 3rd... */
function classic(stacks: number[], prizes: number[]): number[] {
  const n = stacks.length;
  const value = new Array(n).fill(0);
  const prob = new Float64Array(1 << n);
  prob[0] = 1;
  for (let done = 0; done < 1 << n; done++) {
    if (prob[done] === 0) continue;
    let place = 0;
    let left = 0;
    for (let i = 0; i < n; i++) if (done & (1 << i)) place++; else left += stacks[i];
    for (let i = 0; i < n; i++) {
      if (done & (1 << i)) continue;
      const p = (prob[done] * stacks[i]) / left;
      prob[done | (1 << i)] += p;
      value[i] += p * (prizes[place] ?? 0);
    }
  }
  return value;
}

test('three players, worked by hand', () => {
  const icm = createIcm({ otherStacks: [], prizes: [50, 30, 20], startStacks: [50, 30, 20] });
  close(icm([50, 30, 20]), [38.392857, 32.75, 28.857143], 1e-5);
});

test('winner takes all is just the share of the chips', () => {
  const icm = createIcm({ otherStacks: [], prizes: [100], startStacks: [10, 20, 30, 40] });
  close(icm([10, 20, 30, 40]), [10, 20, 30, 40]);
});

test('matches the textbook recursion at a final table', () => {
  const rnd = mulberry32(3);
  for (let n = 0; n < 5; n++) {
    const stacks = Array.from({ length: 7 }, () => 1 + 60 * rnd());
    const prizes = [30, 20, 14, 10, 8];
    close(createIcm({ otherStacks: [], prizes, startStacks: stacks })(stacks), classic(stacks, prizes));
  }
});

test('matches the textbook recursion with players at other tables', () => {
  const mine = [3, 14, 22, 9, 40];
  const others = [18, 5, 33, 27, 11, 60];
  const prizes = [30, 20, 14, 10, 8, 6, 5];
  const icm = createIcm({ otherStacks: others, prizes, startStacks: mine });
  close(icm(mine), classic([...mine, ...others], prizes).slice(0, 5));
});

test('eighteen tables together are worth exactly the prize pool', () => {
  const rnd = mulberry32(5);
  const all = Array.from({ length: 162 }, () => 2 + 60 * rnd());
  const prizes = makePayouts(180);
  let total = 0;
  for (let i = 0; i < 162; i += 9) {
    const table = all.slice(i, i + 9);
    const rest = [...all.slice(0, i), ...all.slice(i + 9)];
    total += sum(createIcm({ otherStacks: rest, prizes, startStacks: table })(table));
  }
  expect(Math.abs(total - 180)).toBeLessThan(1e-5);
});

test('two players out in the same hand: the bigger starting stack places higher', () => {
  const icm = createIcm({ otherStacks: [], prizes: [50, 30, 20], startStacks: [10, 5, 20, 25] });
  const v = icm([0, 0, 25, 35]);
  expect(v[0]).toBe(20);
  expect(v[1]).toBe(0);
  expect(sum(v)).toBeCloseTo(100, 6);
});

test('two players out with equal stacks split the two places', () => {
  const icm = createIcm({ otherStacks: [], prizes: [50, 30, 20], startStacks: [5, 5, 25, 25] });
  close(icm([0, 0, 25, 35]).slice(0, 2), [10, 10]);
});

test('on the bubble, busting pays nothing and in the money it pays the last prize', () => {
  const others = new Array(22).fill(20);
  const start = [5, 20, 20, 20, 20, 15];
  const prizes = makePayouts(180);
  expect(prizes.length).toBe(27);
  expect(createIcm({ otherStacks: others, prizes, startStacks: start })([0, 25, 20, 20, 20, 15])[0]).toBe(0);
  const itm = createIcm({ otherStacks: others.slice(1), prizes, startStacks: start });
  expect(itm([0, 25, 20, 20, 20, 15])[0]).toBeCloseTo(prizes[26], 9);
});

test.each([45, 90, 180, 360, 1000])('payouts for %i entrants', (entrants) => {
  const p = makePayouts(entrants);
  expect(p.length).toBe(Math.round(0.15 * entrants));
  expect(sum(p)).toBeCloseTo(entrants, 6);
  for (let i = 1; i < p.length; i++) expect(p[i]).toBeLessThan(p[i - 1]);
  expect(p.at(-1)).toBeGreaterThan(1.5);
});
