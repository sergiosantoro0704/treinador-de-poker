import { CLASS_COMBOS, combosOf } from '../../shared/cards.ts';
import type { PackSpot, PackTable } from '../../shared/pack.ts';
import { seatNames, type Moment } from '../../shared/table.ts';
import { decisionNodes, effectiveStack, type DecisionNode } from '../../shared/tree.ts';
import type { Spot } from './types.ts';

export interface Filter {
  moments?: Moment[];
  positions?: string[];
  /** Effective stack: more than the first, up to the second. */
  stack?: [number, number];
}

/** How often to ask about opening, facing one all-in, and facing two. */
const SITUATION_WEIGHT = [0.45, 0.4, 0.15];

const nodesBySeats = new Map<number, DecisionNode[]>();
export function nodesFor(table: PackTable): DecisionNode[] {
  const n = table.info.stacks.length;
  if (!nodesBySeats.has(n)) nodesBySeats.set(n, decisionNodes(n));
  return nodesBySeats.get(n)!;
}

function pickWeighted(weights: ArrayLike<number>, rnd: () => number): number {
  let total = 0;
  for (let i = 0; i < weights.length; i++) total += weights[i];
  let x = rnd() * total;
  for (let i = 0; i < weights.length; i++) {
    x -= weights[i];
    if (x < 0 && weights[i] > 0) return i;
  }
  return Array.from(weights).findLastIndex((w) => w > 0);
}
const pick = <T>(xs: T[], rnd: () => number): T => xs[Math.floor(rnd() * xs.length)];

export function toSpot(table: PackTable, spot: PackSpot, hand: number, rnd: () => number): Spot {
  return { table, spot, node: nodesFor(table)[spot.nodeId], hand, cards: pick(combosOf(hand), rnd) };
}

/** Deals a question, leaning away from hands that play themselves. Null if nothing matches. */
export function drawSpot(tables: PackTable[], filter: Filter, rnd: () => number): Spot | null {
  const { moments, positions, stack } = filter;
  // bySituation[k]: tables that have a matching decision with k players already all-in.
  const bySituation: { table: PackTable; spots: PackSpot[] }[][] = [[], [], []];
  for (const table of tables) {
    const { info } = table;
    if (moments && !moments.includes(info.moment)) continue;
    const names = seatNames(info.stacks.length);
    const nodes = nodesFor(table);
    const matching = table.spots.filter(({ nodeId }) => {
      const { seat, allIns } = nodes[nodeId];
      if (positions && !positions.includes(names[seat])) return false;
      const size = effectiveStack(info.stacks, seat, allIns);
      return !stack || (size > stack[0] && size <= stack[1]);
    });
    for (let k = 0; k < 3; k++) {
      const spots = matching.filter(({ nodeId }) => nodes[nodeId].allIns.length === k);
      if (spots.length > 0) bySituation[k].push({ table, spots });
    }
  }
  const weights = bySituation.map((options, k) => (options.length > 0 ? SITUATION_WEIGHT[k] : 0));
  if (weights.every((w) => w === 0)) return null;

  const { table, spots } = pick(bySituation[pickWeighted(weights, rnd)], rnd);
  const spot = pick(spots, rnd);
  const ev = spot.evPrize;
  const handWeights = Array.from(CLASS_COMBOS, (combos, h) => {
    const share = Math.abs(ev[h]) / spot.potPrize;
    return combos * (share <= 0.1 ? 1 : share <= 0.25 ? 0.5 : 0.1);
  });
  return toSpot(table, spot, pickWeighted(handWeights, rnd), rnd);
}
