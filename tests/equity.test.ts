import { beforeAll, expect, test } from 'vitest';
import { OUTCOMES3, loadEquity, type EquityTables } from '../src/calc/equity.ts';
import { fastRank7, initFastEval } from '../src/calc/fastEval.ts';
import { CLASS_COMBOS, classFromName, combosOf } from '../src/shared/cards.ts';
import { mulberry32 } from '../src/shared/rng.ts';

let eq: EquityTables;
beforeAll(() => {
  initFastEval();
  eq = loadEquity();
});

/**
 * Win and tie chance by walking every possible board. One combo of the first hand is
 * enough: its other combos are the same matchup with the suits relabelled.
 */
function enumerate(nameA: string, nameB: string): { win: number; tie: number } {
  let win = 0;
  let tie = 0;
  let total = 0;
  for (const [a1, a2] of combosOf(classFromName(nameA)).slice(0, 1)) {
    for (const [b1, b2] of combosOf(classFromName(nameB))) {
      if (a1 === b1 || a1 === b2 || a2 === b1 || a2 === b2) continue;
      const deck: number[] = [];
      for (let c = 0; c < 52; c++) if (c !== a1 && c !== a2 && c !== b1 && c !== b2) deck.push(c);
      for (let i = 0; i < 44; i++)
        for (let j = i + 1; j < 45; j++)
          for (let k = j + 1; k < 46; k++)
            for (let l = k + 1; l < 47; l++)
              for (let m = l + 1; m < 48; m++) {
                const a = fastRank7(deck[i], deck[j], deck[k], deck[l], deck[m], a1, a2);
                const b = fastRank7(deck[i], deck[j], deck[k], deck[l], deck[m], b1, b2);
                if (a > b) win++;
                else if (a === b) tie++;
                total++;
              }
    }
  }
  return { win: win / total, tie: tie / total };
}

test('pair weights of each hand add up to 1', () => {
  for (let a = 0; a < 169; a++) {
    let sum = 0;
    for (let b = 0; b < 169; b++) sum += eq.pairW[a * 169 + b];
    expect(sum).toBeCloseTo(1, 5);
  }
});

test('a win for one hand is a loss for the other', () => {
  for (let a = 0; a < 169; a += 7) {
    for (let b = 0; b < 169; b++) {
      const ab = eq.pair[(a * 169 + b) * 3] * CLASS_COMBOS[a];
      const ba = eq.pair[(b * 169 + a) * 3 + 2] * CLASS_COMBOS[b];
      expect(ab).toBeCloseTo(ba, 4);
    }
  }
});

test.each([['AA', 'KK'], ['QQ', 'AKo'], ['22', 'AKo'], ['JTs', 'A5o'], ['77', '22'], ['32s', '22'], ['76o', 'A2o']])('%s x %s matches full enumeration', (x, y) => {
  const i = classFromName(x) * 169 + classFromName(y);
  const exact = enumerate(x, y);
  expect(Math.abs(eq.pair[i * 3] / eq.pairW[i] - exact.win)).toBeLessThan(0.003);
  expect(Math.abs(eq.pair[i * 3 + 1] / eq.pairW[i] - exact.tie)).toBeLessThan(0.003);
});

test.each([['AA', 85.2], ['AKs', 67.04], ['JTs', 57.53], ['22', 50.33], ['72o', 34.58], ['32o', 32.3]])(
  '%s against a random hand wins its well-known %d%%',
  (name, known) => {
    const a = classFromName(name) * 169;
    let chance = 0;
    for (let b = 0; b < 169; b++) chance += eq.pair[(a + b) * 3] + eq.pair[(a + b) * 3 + 1] / 2;
    expect(Math.abs(100 * chance - known)).toBeLessThan(0.1);
  },
);

test('there are 13 finishing orders for three players', () => {
  expect(OUTCOMES3.length).toBe(13);
  expect(new Set(OUTCOMES3.map(String)).size).toBe(13);
});

test('triple weights of each hand add up to 1', () => {
  for (let a = 0; a < 169; a += 12) {
    let sum = 0;
    const from = a * 169 * 169 * 13;
    for (let i = from; i < from + 169 * 169 * 13; i++) sum += eq.triple[i];
    expect(Math.abs(sum - 1)).toBeLessThan(1e-3);
  }
});

test.each([['AA', 'KK', 'QQ'], ['A9s', 'KQo', '77'], ['QQ', 'AA', 'KK'], ['22', '76s', 'A3o'], ['43o', '22', '66']])('%s x %s x %s matches a simulation', (x, y, z) => {
  const ids = [x, y, z].map(classFromName);
  const rnd = mulberry32(99);
  const count = new Array(13).fill(0);
  let n = 0;
  while (n < 300_000) {
    const used = new Set<number>();
    const hands = ids.map((i) => {
      const c = combosOf(i)[Math.floor(rnd() * CLASS_COMBOS[i])];
      used.add(c[0]).add(c[1]);
      return c;
    });
    if (used.size < 6) continue;
    const board: number[] = [];
    while (board.length < 5) {
      const c = Math.floor(rnd() * 52);
      if (!used.has(c)) {
        used.add(c);
        board.push(c);
      }
    }
    const v = hands.map(([a, b]) => fastRank7(board[0], board[1], board[2], board[3], board[4], a, b));
    const order = [...new Set(v)].sort((a, b) => b - a);
    const key = String(v.map((q) => order.indexOf(q)));
    count[OUTCOMES3.findIndex((o) => String(o) === key)]++;
    n++;
  }
  const base = ((ids[0] * 169 + ids[1]) * 169 + ids[2]) * 13;
  let weight = 0;
  for (let o = 0; o < 13; o++) weight += eq.triple[base + o];
  for (let o = 0; o < 13; o++) expect(Math.abs(eq.triple[base + o] / weight - count[o] / n)).toBeLessThan(0.02);
});
