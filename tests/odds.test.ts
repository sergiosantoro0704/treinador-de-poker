import { expect, test } from 'vitest';
import { odds } from '../src/app/logic/odds.ts';
import { RANKS, type Card } from '../src/shared/cards.ts';

const c = (s: string): Card => RANKS.indexOf(s[0]) * 4 + 'cdhs'.indexOf(s[1]);
const cs = (s: string) => s.split(' ').map(c);
let seed = 7;
const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;

test('before the flop: aces against kings, the textbook 82%', () => {
  const [aces, kings] = odds([cs('As Ah'), cs('Kd Kc')], [], rnd);
  expect(aces).toBeGreaterThan(0.805);
  expect(aces).toBeLessThan(0.835);
  expect(aces + kings).toBeCloseTo(1);
});

test('on the turn: kings have two outs in 44 cards', () => {
  const [, kings] = odds([cs('As Ah'), cs('Kd Kc')], cs('2c 7d 9h Js'), rnd);
  expect(kings).toBeCloseTo(2 / 44);
});

test('on the river there is a winner, or the pot is split', () => {
  expect(odds([cs('As Ah'), cs('Kd Kc')], cs('2c 7d 9h Js Kh'), rnd)).toEqual([0, 1]);
  expect(odds([cs('2s 3h'), cs('2d 3c')], cs('Tc Jd Qh Ks Ah'), rnd)).toEqual([0.5, 0.5]);
});
