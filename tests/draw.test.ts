import { expect, test } from 'vitest';
import { drawSpot } from '../src/app/logic/draw.ts';
import { classFromName, classOf } from '../src/shared/cards.ts';
import { mulberry32 } from '../src/shared/rng.ts';
import { effectiveStack } from '../src/shared/tree.ts';
import { fakeTable } from './helpers.ts';

const junk = classFromName('72o');
const evPrize = new Float32Array(169);
evPrize[junk] = -0.9; // 72o is an obvious fold, everything else is close

test('obvious hands come up less than half as often as they would be dealt', () => {
  const tables = [fakeTable({ spot: { evPrize, potPrize: 1 } })];
  const rnd = mulberry32(1);
  let seen = 0;
  for (let i = 0; i < 20_000; i++) if (drawSpot(tables, {}, rnd)!.hand === junk) seen++;
  expect(seen).toBeGreaterThan(0);
  expect(seen / 20_000).toBeLessThan(0.5 * (12 / 1326));
});

test('the cards match the hand', () => {
  const rnd = mulberry32(2);
  for (let i = 0; i < 500; i++) {
    const s = drawSpot([fakeTable()], {}, rnd)!;
    expect(classOf(...s.cards)).toBe(s.hand);
  }
});

const tables = [
  fakeTable({ id: 'bolha-001', moment: 'bolha' }), // BB, 14bb
  fakeTable({ id: 'final-001', moment: 'final', stacks: [8, 6, 14], seat: 0, allIns: [] }), // BTN, 8bb
  fakeTable({ id: 'itm-001', moment: 'itm', stacks: [30, 4, 25], seat: 1, allIns: [] }), // SB, 4bb
];
const drawnIds = (f: Parameters<typeof drawSpot>[1]) => {
  const rnd = mulberry32(3);
  return new Set(Array.from({ length: 200 }, () => drawSpot(tables, f, rnd)?.table.info.id));
};

test('filters by moment, position and stack', () => {
  expect(drawnIds({})).toEqual(new Set(['bolha-001', 'final-001', 'itm-001']));
  expect(drawnIds({ moments: ['final', 'itm'] })).toEqual(new Set(['final-001', 'itm-001']));
  expect(drawnIds({ positions: ['BB'] })).toEqual(new Set(['bolha-001']));
  expect(drawnIds({ stack: [0, 5] })).toEqual(new Set(['itm-001']));
  const rnd = mulberry32(4);
  const s = drawSpot(tables, { stack: [5, 10] }, rnd)!;
  expect(effectiveStack(s.table.info.stacks, s.node.seat, s.node.allIns)).toBe(8);
});

test('nothing matches: says so instead of failing', () => {
  expect(drawSpot(tables, { moments: ['inicio'] }, Math.random)).toBeNull();
  expect(drawSpot(tables, { moments: ['final'], positions: ['UTG'] }, Math.random)).toBeNull();
  expect(drawSpot([], {}, Math.random)).toBeNull();
});
