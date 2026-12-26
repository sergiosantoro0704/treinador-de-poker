import { expect, test } from 'vitest';
import { runout } from '../src/app/logic/runout.ts';
import { classFromName, classOf } from '../src/shared/cards.ts';
import { rank7 } from '../src/shared/handrank.ts';
import { mulberry32 } from '../src/shared/rng.ts';
import { decisionNodes, findNode } from '../src/shared/tree.ts';
import { fakeSpot } from './helpers.ts';

test('no card appears twice, villains hold hands from their range, and the best hand wins', () => {
  const rnd = mulberry32(8);
  const s = fakeSpot(); // hero BB with A5s against a BTN all-in
  const btn = findNode(decisionNodes(6), 3, []);
  const range = new Set(['AA', 'KK', 'A5s', 'KQo'].map(classFromName));
  s.table.freq[btn.id] = Uint8Array.from({ length: 169 }, (_, h) => (range.has(h) ? 100 : 0));
  for (let i = 0; i < 5000; i++) {
    const r = runout(s, rnd);
    const cards = [...s.cards, ...r.board, ...r.villains.flatMap((v) => v.cards)];
    expect(new Set(cards).size).toBe(cards.length);
    expect(r.board.length).toBe(5);
    expect(r.villains.map((v) => v.seat)).toEqual([3]);
    expect(range.has(classOf(...r.villains[0].cards))).toBe(true);
    const mine = rank7([...s.cards, ...r.board]);
    const his = rank7([...r.villains[0].cards, ...r.board]);
    expect(r.winners).toEqual(mine > his ? [5] : mine < his ? [3] : [3, 5]);
  }
});

test('after an open all-in, everybody may fold: no board is dealt', () => {
  const s = fakeSpot({ stacks: [8, 6, 14], seat: 0, allIns: [] });
  s.table.freq.forEach((f) => f.fill(0));
  expect(runout(s, mulberry32(1))).toEqual({ villains: [], board: [], winners: [0] });
});

test('still deals when the cards on the table leave nothing of a villain range', () => {
  // Hero and the first villain hold three aces, and the second one only plays aces.
  const s = fakeSpot({ allIns: [1, 3], hand: 'AKs' });
  s.table.freq.forEach((f) => f.fill(0).fill(100, classFromName('AA'), classFromName('AA') + 1));
  const r = runout(s, mulberry32(1));
  expect(r.villains.map((v) => v.seat)).toEqual([1, 3]);
  expect(new Set([...s.cards, ...r.board, ...r.villains.flatMap((v) => v.cards)]).size).toBe(11);
});

test('players behind can call, up to three in the pot', () => {
  const s = fakeSpot({ stacks: [8, 6, 14, 9, 11], seat: 0, allIns: [] });
  s.table.freq.forEach((f) => f.fill(100));
  const r = runout(s, mulberry32(1));
  expect(r.villains.map((v) => v.seat)).toEqual([1, 2]);
});
