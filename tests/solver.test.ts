import { beforeAll, describe, expect, test } from 'vitest';
import { loadEquity, type EquityTables } from '../src/calc/equity.ts';
import { fastRank7, initFastEval } from '../src/calc/fastEval.ts';
import { makePayouts } from '../src/calc/payouts.ts';
import { settle } from '../src/calc/settle.ts';
import { solveTable, type Solution } from '../src/calc/solver.ts';
import { CLASS_COMBOS, classFromName, classOf, className, combosOf } from '../src/shared/cards.ts';
import { mulberry32 } from '../src/shared/rng.ts';
import type { TableSpec } from '../src/shared/table.ts';
import { decisionNodes, findNode } from '../src/shared/tree.ts';
import { BB_CALLS_UP_TO, SB_PUSHES_UP_TO } from './fixtures/huNash.ts';

let eq: EquityTables;
beforeAll(() => {
  initFastEval();
  eq = loadEquity();
});

const table = (o: Partial<TableSpec> & { stacks: number[] }): TableSpec => ({
  id: 't', moment: 'final', ante: 1, playersLeft: o.stacks.length, entrants: 45, prizes: [1], otherStacks: [], ...o,
});
const percent = (strategy: Float64Array) => {
  let n = 0;
  for (let h = 0; h < 169; h++) n += strategy[h] * CLASS_COMBOS[h];
  return (100 * n) / 1326;
};

describe.each([5, 8, 12, 16])('heads-up with %ibb, against the published tables', (stack) => {
  let sol: Solution;
  beforeAll(() => {
    sol = solveTable(table({ stacks: [stack, stack], ante: 0 }), eq);
  });
  // A hand worth within 0.02bb of a fold is played both ways at equilibrium: either side is right.
  const wrong = (limits: Record<string, number>, node: number) =>
    Object.entries(limits)
      .map(([hand, limit]) => ({ hand, limit, ev: sol.nodes[node].evChips[classFromName(hand)] }))
      .filter(({ limit, ev }) => Math.abs(limit - stack) > 0.08 * stack && Math.abs(ev) >= 0.02)
      .filter(({ limit, ev }) => ev > 0 !== stack < limit);

  test('small blind pushes the right hands', () => expect(wrong(SB_PUSHES_UP_TO, 0)).toEqual([]));
  test('big blind calls the right hands', () => expect(wrong(BB_CALLS_UP_TO, 1)).toEqual([]));
  test('aces and deuces are always pushed', () => {
    expect(sol.strategy[0][classFromName('AA')]).toBeGreaterThan(0.99);
    expect(sol.strategy[0][classFromName('22')]).toBeGreaterThan(0.99);
  });
});

const BUBBLE = table({
  moment: 'bolha', stacks: [21, 9, 34, 14, 6, 12], playersLeft: 28, entrants: 180, prizes: makePayouts(180),
  otherStacks: Array.from({ length: 22 }, (_, i) => 6 + 2 * i),
});

describe('tables with more players', () => {
  test.each([
    ['3 players', table({ stacks: [10, 6, 14], prizes: [22, 14, 9] })],
    ['6 players on the bubble', BUBBLE],
    ['9 players', table({ stacks: [12, 7, 25, 15, 9, 4, 18, 11, 13], prizes: makePayouts(60) })],
  ])('%s: nobody gains 0.1%% of the pot by changing strategy', (_, spec) => {
    const started = Date.now();
    const sol = solveTable(spec, eq);
    console.log(`${spec.stacks.length} seats: ${sol.iterations} iterations, ${Date.now() - started} ms, worst ${Math.max(...sol.gainPct).toFixed(4)}%`);
    expect(Math.max(...sol.gainPct)).toBeLessThan(0.1);
    expect(sol.nodes.length).toBe(decisionNodes(spec.stacks.length).length);
  });

  test('on the bubble the big blind calls the button with fewer hands than for chips alone', () => {
    const node = findNode(decisionNodes(6), 5, [3]).id;
    const icm = solveTable(BUBBLE, eq);
    const chips = solveTable({ ...BUBBLE, prizes: [1], otherStacks: [], playersLeft: 6 }, eq);
    expect(percent(icm.strategy[node])).toBeLessThan(0.7 * percent(chips.strategy[node]));
  });

  test('with a single prize, prize value is chip value in another unit', () => {
    const stacks = [10, 6, 14];
    const sol = solveTable(table({ stacks }), eq);
    for (const node of sol.nodes) {
      for (let h = 0; h < 169; h++) expect(node.evPrize[h] * 30).toBeCloseTo(node.evChips[h], 5);
    }
  });
});

describe('expected value against an independent simulation, 3 players', () => {
  const spec = table({ stacks: [10, 6, 14], prizes: [22, 14, 9] });
  const nodes = decisionNodes(3);
  let sol: Solution;
  beforeAll(() => {
    sol = solveTable(spec, eq);
  });
  const rnd = mulberry32(2026);
  const take = (used: Set<number>) => {
    for (;;) {
      const c = Math.floor(rnd() * 52);
      if (!used.has(c)) {
        used.add(c);
        return c;
      }
    }
  };
  const showdown = (hands: [number, number][], used: Set<number>) => {
    const b = [take(used), take(used), take(used), take(used), take(used)];
    const v = hands.map(([x, y]) => fastRank7(b[0], b[1], b[2], b[3], b[4], x, y));
    const order = [...new Set(v)].sort((x, y) => y - x);
    return v.map((x) => order.indexOf(x));
  };

  test.each(['99', 'A9s', 'KQo'])('button opens all-in with %s', (name) => {
    const hand = classFromName(name);
    const [sbNode, bbVsBtn, bbVsBoth] = [findNode(nodes, 1, [0]), findNode(nodes, 2, [0]), findNode(nodes, 2, [0, 1])];
    const own = combosOf(hand)[0];
    const deals = 1_000_000;
    let total = 0;
    for (let n = 0; n < deals; n++) {
      const used = new Set<number>(own);
      const sb: [number, number] = [take(used), take(used)];
      const bb: [number, number] = [take(used), take(used)];
      const seats = [0];
      const hands = [own];
      if (rnd() < sol.strategy[sbNode.id][classOf(...sb)]) {
        seats.push(1);
        hands.push(sb);
      }
      if (rnd() < sol.strategy[(seats.length === 2 ? bbVsBoth : bbVsBtn).id][classOf(...bb)]) {
        seats.push(2);
        hands.push(bb);
      }
      total += settle(spec, seats, seats.length === 1 ? [0] : showdown(hands, used))[0] - spec.stacks[0];
    }
    expect(Math.abs(total / deals - sol.nodes[findNode(nodes, 0, []).id].evChips[hand])).toBeLessThan(0.03);
  });

  test.each(['99', 'AKo', 'JTs'])('big blind calls two all-ins with %s', (name) => {
    const hand = classFromName(name);
    const own = combosOf(hand)[0];
    const node = findNode(nodes, 2, [0, 1]);
    const range = (id: number) =>
      Array.from({ length: 169 }, (_, h) => combosOf(h).map((c) => ({ c, w: sol.strategy[id][h] }))).flat();
    const btn = range(findNode(nodes, 0, []).id);
    const sb = range(findNode(nodes, 1, [0]).id);
    const draw = (r: typeof btn) => {
      for (;;) {
        const x = r[Math.floor(rnd() * r.length)];
        if (rnd() < x.w) return x.c;
      }
    };
    let total = 0;
    let n = 0;
    while (n < 1_000_000) {
      const a = draw(btn);
      const b = draw(sb);
      const used = new Set<number>([...own, ...a, ...b]);
      if (used.size < 6) continue;
      total += settle(spec, [0, 1, 2], showdown([a, b, own], used))[2] - (spec.stacks[2] - 2);
      n++;
    }
    expect(Math.abs(total / n - sol.nodes[node.id].evChips[hand])).toBeLessThan(0.05);
  });
});

test('explains the numbers behind a call', () => {
  const sol = solveTable(table({ stacks: [10, 10], ante: 0 }), eq);
  const bb = sol.nodes[1];
  // 1bb to win what is there: call 9 to win 11, so 45% is needed.
  expect(bb.needChips).toBeCloseTo(9 / 20, 6);
  expect(bb.potChips).toBeCloseTo(11, 6);
  const aces = classFromName('AA');
  expect(bb.equity[aces]).toBeGreaterThan(0.8);
  for (let h = 0; h < 169; h++) {
    // A call is worth it exactly when the chance of winning beats what is needed.
    if (Math.abs(bb.evChips[h]) > 0.01) expect(bb.equity[h] > bb.needChips, className(h)).toBe(bb.evChips[h] > 0);
  }
  expect(sol.nodes[0].potChips).toBeCloseTo(1.5, 6);
  expect(sol.nodes[0].allFold[aces]).toBeGreaterThan(0.4);
  expect(sol.nodes[0].reach).toBeCloseTo(1, 9);
});
