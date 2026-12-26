import { expect, test } from 'vitest';
import { PackError, decodePack, encodePack, type PackTable } from '../src/shared/pack.ts';
import { mulberry32 } from '../src/shared/rng.ts';
import { decisionNodes } from '../src/shared/tree.ts';

const rnd = mulberry32(4);
const vector = (scale: number) => Float32Array.from({ length: 169 }, () => (rnd() - 0.5) * 2 * scale);
const chance = () => Float32Array.from({ length: 169 }, () => rnd());

function sample(id: string, seats: number): PackTable {
  return {
    info: {
      id, moment: 'bolha', stacks: Array.from({ length: seats }, (_, i) => 5.5 + i), ante: 1,
      playersLeft: 28, entrants: 180, prizes: [37.5, 20.25, 12],
    },
    freq: decisionNodes(seats).map(() => Uint8Array.from({ length: 169 }, () => Math.floor(rnd() * 101))),
    spots: [
      { nodeId: 0, potChips: 2.5, potPrize: 0.31, needChips: NaN, needPrize: NaN, evChips: vector(20), evPrize: vector(3), equity: chance(), allFold: chance() },
      { nodeId: 2, potChips: 12, potPrize: 1.2, needChips: 0.45, needPrize: 0.52, evChips: vector(9), evPrize: vector(2), equity: chance(), allFold: chance() },
    ],
  };
}
const tables = [sample('bolha-001', 3), sample('bolha-002', 9)];
const bytes = encodePack(tables);
const toBuffer = (b: Uint8Array) => b.slice().buffer as ArrayBuffer;

test('what goes in comes out, within the promised precision', () => {
  const back = decodePack(toBuffer(bytes));
  expect(back.map((t) => t.info)).toEqual(tables.map((t) => t.info));
  back.forEach((t, i) => {
    expect(t.freq).toEqual(tables[i].freq);
    t.spots.forEach((s, j) => {
      const want = tables[i].spots[j];
      expect(s.nodeId).toBe(want.nodeId);
      expect(s.needChips).toEqual(want.needChips);
      expect(s.potPrize).toBeCloseTo(want.potPrize, 5);
      for (let h = 0; h < 169; h++) {
        expect(Math.abs(s.evChips[h] - want.evChips[h])).toBeLessThan(0.005);
        expect(Math.abs(s.evPrize[h] - want.evPrize[h]) / want.potPrize).toBeLessThan(0.0005);
        expect(Math.abs(s.equity[h] - want.equity[h])).toBeLessThan(0.001);
        expect(Math.abs(s.allFold[h] - want.allFold[h])).toBeLessThan(0.001);
      }
    });
  });
});

test('refuses a file cut short, and one that is not a pack', () => {
  expect(() => decodePack(toBuffer(bytes.slice(0, bytes.length - 10)))).toThrow(PackError);
  expect(() => decodePack(toBuffer(bytes.slice(0, 40)))).toThrow(PackError);
  expect(() => decodePack(new TextEncoder().encode('<!doctype html><p>not found</p>').buffer as ArrayBuffer)).toThrow(PackError);
});
