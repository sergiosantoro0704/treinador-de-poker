import { beforeAll, expect, test } from 'vitest';
import { fastRank7, initFastEval } from '../src/calc/fastEval.ts';
import { parseCard } from '../src/shared/cards.ts';
import { rank7 } from '../src/shared/handrank.ts';
import { mulberry32 } from '../src/shared/rng.ts';

const r = (s: string) => rank7(s.split(' ').map(parseCard));

test('orders the nine categories', () => {
  const hands = [
    'As Kd 9c 7h 5s 3d 2c', // high card
    'As Ad 9c 7h 5s 3d 2c', // pair
    'As Ad 9c 9h 5s 3d 2c', // two pair
    'As Ad Ac 9h 5s 3d 2c', // trips
    '9s 8d 7c 6h 5s Kd 2c', // straight
    'As Js 9s 7s 5s 3d 2c', // flush
    'As Ad Ac 9h 9s 3d 2c', // full house
    'As Ad Ac Ah 9s 3d 2c', // quads
    '9s 8s 7s 6s 5s Kd 2c', // straight flush
  ].map(r);
  for (let i = 1; i < hands.length; i++) expect(hands[i]).toBeGreaterThan(hands[i - 1]);
});

test('the wheel is the lowest straight', () => {
  expect(r('As 2d 3c 4h 5s Kd Qc')).toBeLessThan(r('2s 3d 4c 5h 6s Kd Qc'));
  expect(r('As 2d 3c 4h 5s Kd Qc')).toBeGreaterThan(r('As Ad Ac 9h 5s 3d 2c'));
});

test('kickers decide, and only five cards count', () => {
  expect(r('As Kd Ac 9h 7s 3d 2c')).toBeGreaterThan(r('As Qd Ac 9h 7s 3d 2c'));
  expect(r('As Kd Qc Jh Ts 3d 2c')).toBe(r('As Kd Qc Jh Ts 4d 4c')); // board plays
  expect(r('As Ad Kc Kh Qs Qd 2c')).toBe(r('As Ad Kc Kh Qs Jd 2c')); // third pair is just a kicker
  expect(r('As Ad Ac Kh Ks Kd 2c')).toBe(r('As Ad Ac Kh Ks Qd 2c')); // two trips = full house
});

beforeAll(() => initFastEval());

test('fast evaluator agrees with the reference on 200k random pairs', () => {
  const rnd = mulberry32(7);
  const deck = Array.from({ length: 52 }, (_, i) => i);
  let mismatches = 0;
  for (let n = 0; n < 200_000; n++) {
    for (let i = 0; i < 9; i++) {
      const j = i + Math.floor(rnd() * (52 - i));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const [a, b, c, d, e, h1, h2, v1, v2] = deck;
    const slow = Math.sign(rank7([a, b, c, d, e, h1, h2]) - rank7([a, b, c, d, e, v1, v2]));
    const fast = Math.sign(fastRank7(a, b, c, d, e, h1, h2) - fastRank7(a, b, c, d, e, v1, v2));
    if (slow !== fast) mismatches++;
  }
  expect(mismatches).toBe(0);
});
