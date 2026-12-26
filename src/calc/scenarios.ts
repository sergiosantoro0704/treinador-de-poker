import { mulberry32 } from '../shared/rng.ts';
import type { Moment, TableSpec } from '../shared/table.ts';
import { decisionNodes, isAskable } from '../shared/tree.ts';
import { makePayouts } from './payouts.ts';

interface Recipe {
  count: number;
  seats: number[];
  entrants: number[];
  /** Players left, from the number of entrants and of paid places. */
  left: [(entrants: number, paid: number) => number, (entrants: number, paid: number) => number];
  /** Average stack, in big blinds. */
  average: [number, number];
  /** How often a seat gets a short stack instead of one around the average. */
  short: number;
}

const BIG = [90, 180, 360, 1000];
const ALL = [45, ...BIG];
const FULL = [9, 8, 6, 9, 7, 8];

const RECIPES: Record<Moment, Recipe> = {
  inicio: { count: 40, seats: FULL, entrants: ALL, left: [(e) => 0.8 * e, (e) => 0.95 * e], average: [35, 60], short: 0.4 },
  meio: { count: 50, seats: FULL, entrants: ALL, left: [(e) => 0.35 * e, (e) => 0.6 * e], average: [25, 40], short: 0.45 },
  perto: { count: 50, seats: FULL, entrants: BIG, left: [(_, p) => 1.12 * p + 1, (_, p) => 1.4 * p], average: [18, 30], short: 0.5 },
  bolha: { count: 50, seats: FULL, entrants: BIG, left: [(_, p) => p + 1, (_, p) => p + 1], average: [15, 28], short: 0.5 },
  itm: { count: 50, seats: FULL, entrants: BIG, left: [(_, p) => 0.35 * p, (_, p) => p], average: [14, 25], short: 0.5 },
  final: { count: 60, seats: [2, 3, 4, 5, 6, 7, 8, 9], entrants: ALL, left: [() => 0, () => 0], average: [10, 25], short: 0.55 },
};

const half = (x: number) => Math.round(2 * x) / 2;

/** The first batch of 300 tables, the same for the same seed. */
export function makeScenarios(seed: number): TableSpec[] {
  const rnd = mulberry32(seed);
  const between = (a: number, b: number) => a + (b - a) * rnd();
  // Stacks in a tournament are lopsided: many below the average, a few far above.
  const spread = () => Math.exp(0.6 * Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd()));
  const seen = new Set<string>();
  const out: TableSpec[] = [];

  for (const [moment, r] of Object.entries(RECIPES) as [Moment, Recipe][]) {
    for (let i = 0; i < r.count; i++) {
      const seats = r.seats[i % r.seats.length];
      const entrants = r.entrants[Math.floor(i / r.seats.length + i) % r.entrants.length];
      const prizes = makePayouts(entrants);
      const average = between(...r.average);
      const wanted = Math.floor(between(r.left[0](entrants, prizes.length), r.left[1](entrants, prizes.length)));
      const playersLeft = moment === 'final' ? seats : Math.max(wanted, seats + 2);

      let stacks: number[];
      do {
        stacks = Array.from({ length: seats }, () =>
          rnd() < r.short ? half(between(2.5, 15)) : half(Math.min(100, Math.max(8, average * spread()))),
        );
      } while (seen.has(String(stacks)) || askableShare(stacks) < 0.2);
      seen.add(String(stacks));

      const raw = Array.from({ length: playersLeft - seats }, spread);
      const scale = (average * raw.length) / raw.reduce((a, b) => a + b, 0);
      out.push({
        id: `${moment}-${String(i + 1).padStart(3, '0')}`,
        moment, stacks, ante: 1, playersLeft, entrants, prizes,
        otherStacks: raw.map((x) => Math.max(1, x * scale)),
      });
    }
  }
  return out;
}

function askableShare(stacks: number[]): number {
  const nodes = decisionNodes(stacks.length);
  return nodes.filter((d) => isAskable(stacks, d)).length / nodes.length;
}
