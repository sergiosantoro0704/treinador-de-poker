import { CLASS_COMBOS, NUM_CLASSES } from '../shared/cards.ts';
import type { TableSpec } from '../shared/table.ts';
import { decisionNodes, type DecisionNode } from '../shared/tree.ts';
import { OUTCOMES3, type EquityTables } from './equity.ts';
import { createIcm } from './icm.ts';
import { settle } from './settle.ts';

const N = NUM_CLASSES;
/** Hands played less often than this are rounded to never (and to always at the other end). */
const NEGLIGIBLE = 0.02;
/** Finishing orders for two players: first wins, tie, second wins. */
const OUTCOMES2: [number, number][] = [[0, 1], [0, 0], [1, 0]];

export interface NodeResult {
  id: number;
  /** Chance that the hand gets here, before looking at the player's cards. */
  reach: number;
  /** What the player could still gain here by deviating, in % of the pot. */
  gainPct: number;
  /** Value of winning everything already in the pot, compared with folding. */
  potChips: number;
  potPrize: number;
  /** Value of all-in minus value of fold, per hand. */
  evChips: Float64Array;
  evPrize: Float64Array;
  /** Chance of winning at showdown (a tie counts as its share). */
  equity: Float64Array;
  /** Chance of winning that makes a call break even. NaN unless facing exactly one all-in. */
  needChips: number;
  needPrize: number;
  /** Chance that everybody still to act folds after the all-in. */
  allFold: Float64Array;
}

export interface Solution {
  /** strategy[node.id][hand] = how often the hand goes all-in. */
  strategy: Float64Array[];
  iterations: number;
  /** Per player: gain available by changing strategy, in % of the starting pot. */
  gainPct: number[];
  nodes: NodeResult[];
}

/** A way the hand can end: who went all-in, and what each finishing order pays. */
interface Ending {
  seats: number[];
  /** nodeOf[seat] = the decision that seat faced on the way, or -1 if it had none. */
  nodeOf: number[];
  orders: number[][];
  chips: number[][]; // [order][seat]
  prize: number[][];
  /** odds[m][h*orders+o]: chance of each order when seats[m] holds h. Three-way: conditional. */
  odds: Float64Array[];
  /** Chance of each order, not knowing any card. */
  overall: Float64Array;
}

const key = (seats: number[]) => seats.join();

const sums = new Float64Array(13);
interface Range {
  hands: Int32Array;
  weights: Float64Array;
}
/**
 * Adds up the 13 finishing orders over two opponents' ranges, into sums.
 * This is where nearly all the time goes, hence the thirteen plain variables.
 */
function sumOrders(triple: Float32Array, h: number, r1: Range, r2: Range): void {
  let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0, s5 = 0, s6 = 0, s7 = 0, s8 = 0, s9 = 0, s10 = 0, s11 = 0, s12 = 0;
  for (let i = 0; i < r1.hands.length; i++) {
    const row = (h * N + r1.hands[i]) * N;
    const w1 = r1.weights[i];
    for (let j = 0; j < r2.hands.length; j++) {
      const at = (row + r2.hands[j]) * 13;
      const w = w1 * r2.weights[j];
      s0 += w * triple[at + 0];
      s1 += w * triple[at + 1];
      s2 += w * triple[at + 2];
      s3 += w * triple[at + 3];
      s4 += w * triple[at + 4];
      s5 += w * triple[at + 5];
      s6 += w * triple[at + 6];
      s7 += w * triple[at + 7];
      s8 += w * triple[at + 8];
      s9 += w * triple[at + 9];
      s10 += w * triple[at + 10];
      s11 += w * triple[at + 11];
      s12 += w * triple[at + 12];
    }
  }
  sums.set([s0, s1, s2, s3, s4, s5, s6, s7, s8, s9, s10, s11, s12]);
}

const randomOpponents = new WeakMap<EquityTables, Float64Array>();
/** Chance of each three-way order (hand first) against two random hands: the starting guess. */
function againstRandom(eq: EquityTables): Float64Array {
  let odds = randomOpponents.get(eq);
  if (!odds) {
    odds = new Float64Array(N * 13);
    for (let h = 0; h < N; h++) {
      for (let i = 0; i < N * N * 13; i++) odds[h * 13 + (i % 13)] += eq.triple[h * N * N * 13 + i];
    }
    randomOpponents.set(eq, odds);
  }
  return odds;
}

export function solveTable(
  spec: TableSpec,
  eq: EquityTables,
  { maxIterations = 2000, target = 0.05 }: { maxIterations?: number; target?: number } = {},
): Solution {
  const n = spec.stacks.length;
  const nodes = decisionNodes(n);
  const nodeId = new Map(nodes.map((d) => [`${d.seat}|${key(d.allIns)}`, d.id]));
  const icm = createIcm({ otherStacks: spec.otherStacks, prizes: spec.prizes, startStacks: spec.stacks });

  // ---- every way the hand can end
  const endings = new Map<string, Ending>();
  const addEnding = (seats: number[]) => {
    const orders: number[][] = seats.length === 3 ? OUTCOMES3 : seats.length === 2 ? OUTCOMES2 : [seats.map(() => 0)];
    const chips = orders.map((o) => settle(spec, seats, o));
    const nodeOf = spec.stacks.map((_, j) => nodeId.get(`${j}|${key(seats.filter((s) => s < j))}`) ?? -1);
    endings.set(key(seats), {
      seats, nodeOf, orders, chips,
      prize: chips.map(icm),
      odds: seats.length < 2 ? [] : seats.map(() => new Float64Array(N * orders.length)),
      overall: new Float64Array(orders.length).fill(1 / orders.length),
    });
  };
  addEnding([]);
  for (let a = 0; a < n - 1; a++) { // the big blind never opens: it wins if everybody folds
    addEnding([a]);
    for (let b = a + 1; b < n; b++) {
      addEnding([a, b]);
      for (let c = b + 1; c < n; c++) addEnding([a, b, c]);
    }
  }

  // For each decision: how the hand can end after a fold and after an all-in.
  const later = nodes.map((d) => {
    const fold: Ending[] = [];
    const push: Ending[] = [];
    for (const e of endings.values()) {
      if (key(e.seats.filter((s) => s < d.seat)) !== key(d.allIns)) continue;
      (e.seats.includes(d.seat) ? push : fold).push(e);
    }
    return { fold, push };
  });
  const using = nodes.map((d) =>
    [...endings.values()].filter((e) => e.seats.includes(d.seat) && e.nodeOf[d.seat] === d.id),
  );

  // ---- state: current strategies and what follows directly from them
  const current = nodes.map(() => new Float64Array(N).fill(0.5));
  const average = nodes.map(() => new Float64Array(N));
  const regretPush = nodes.map(() => new Float64Array(N));
  const regretFold = nodes.map(() => new Float64Array(N));
  /** pushes[node][h]: chance that this decision ends in all-in, as seen by someone holding h. */
  const pushes = nodes.map(() => new Float64Array(N));

  const refreshPushes = (id: number, s: Float64Array) => {
    const out = pushes[id].fill(0);
    for (let v = 0; v < N; v++) {
      if (s[v] === 0) continue;
      for (let h = 0; h < N; h++) out[h] += eq.pairW[h * N + v] * s[v];
    }
  };

  const refreshOverall = (e: Ending, first: Float64Array) => {
    const k = e.orders.length;
    const odds = e.odds[0];
    let total = 0;
    e.overall.fill(0);
    for (let h = 0; h < N; h++) {
      const w = first[h] * CLASS_COMBOS[h];
      if (w === 0) continue;
      for (let o = 0; o < k; o++) {
        e.overall[o] += w * odds[h * k + o];
        total += w * odds[h * k + o];
      }
    }
    if (total > 0) for (let o = 0; o < k; o++) e.overall[o] /= total;
    else e.overall.fill(1 / k);
  };

  const hands = new Int32Array(N);
  const refreshTwoWay = (e: Ending, s: Float64Array[]) => {
    for (let m = 0; m < 2; m++) {
      const odds = e.odds[m];
      const rival = s[e.nodeOf[e.seats[1 - m]]];
      let played = 0;
      for (let v = 0; v < N; v++) if (rival[v] > 0) hands[played++] = v;
      for (let h = 0; h < N; h++) {
        let win = 0;
        let tie = 0;
        let lose = 0;
        for (let i = 0; i < played; i++) {
          const at = (h * N + hands[i]) * 3;
          const w = rival[hands[i]];
          win += w * eq.pair[at];
          tie += w * eq.pair[at + 1];
          lose += w * eq.pair[at + 2];
        }
        // pair[] is written from the point of view of the hand in front.
        odds[h * 3] = m === 0 ? win : lose;
        odds[h * 3 + 1] = tie;
        odds[h * 3 + 2] = m === 0 ? lose : win;
      }
    }
    refreshOverall(e, s[e.nodeOf[e.seats[0]]]);
  };

  // triple[] lists the hand in front first; put its orders back in seat order.
  const seatOrder = [0, 1, 2].map((m) => {
    const listed = [m, ...[0, 1, 2].filter((x) => x !== m)];
    return OUTCOMES3.map((o) => OUTCOMES3.findIndex((q) => listed.every((seat, i) => q[seat] === o[i])));
  });
  const refreshThreeWay = (e: Ending, s: Float64Array[]) => {
    const ranges = e.seats.map((seat) => {
      const strategy = s[e.nodeOf[seat]];
      const hands = Int32Array.from({ length: N }, (_, h) => h).filter((h) => strategy[h] > 0);
      return { hands, weights: Float64Array.from(hands, (h) => strategy[h]), strategy };
    });
    for (let m = 0; m < 3; m++) {
      const [r1, r2] = ranges.filter((_, i) => i !== m);
      const odds = e.odds[m];
      for (let h = 0; h < N; h++) {
        sumOrders(eq.triple, h, r1, r2);
        for (let o = 0; o < 13; o++) odds[h * 13 + seatOrder[m][o]] = sums[o];
      }
    }
    refreshOverall(e, ranges[0].strategy);
    for (const odds of e.odds) {
      for (let h = 0; h < N; h++) {
        let total = 0;
        for (let o = 0; o < 13; o++) total += odds[h * 13 + o];
        for (let o = 0; o < 13; o++) odds[h * 13 + o] = total > 0 ? odds[h * 13 + o] / total : e.overall[o];
      }
    }
  };

  const refreshCheap = (s: Float64Array[]) => {
    nodes.forEach((d) => refreshPushes(d.id, s[d.id]));
    for (const e of endings.values()) if (e.seats.length === 2) refreshTwoWay(e, s);
  };

  // ---- value of each action, given that the player got to decide
  const chance = new Float64Array(N);
  /** Chance that the players still to act do what this ending needs, for each hand held. */
  const chanceOf = (e: Ending, seat: number) => {
    chance.fill(1);
    for (let j = seat + 1; j < n; j++) {
      const id = e.nodeOf[j];
      if (id < 0) continue;
      const p = pushes[id];
      if (e.seats.includes(j)) for (let h = 0; h < N; h++) chance[h] *= p[h];
      else for (let h = 0; h < N; h++) chance[h] *= 1 - p[h];
    }
    return chance;
  };

  /** Chance of order o when the player holds h and is one of the all-ins. */
  const orderOdds = (e: Ending, seat: number, h: number, o: number): number => {
    if (e.seats.length === 1) return 1;
    const m = e.seats.indexOf(seat);
    if (e.seats.length === 3) return e.odds[m][h * 13 + o];
    const seen = pushes[e.nodeOf[e.seats[1 - m]]][h];
    return seen > 0 ? e.odds[m][h * 3 + o] / seen : e.overall[o];
  };

  const actionValues = (d: DecisionNode, unit: 'chips' | 'prize', push: Float64Array, fold: Float64Array) => {
    push.fill(0);
    fold.fill(0);
    for (const e of later[d.id].fold) {
      let value = 0;
      for (let o = 0; o < e.orders.length; o++) value += e.overall[o] * e[unit][o][d.seat];
      const c = chanceOf(e, d.seat);
      for (let h = 0; h < N; h++) fold[h] += c[h] * value;
    }
    for (const e of later[d.id].push) {
      const c = chanceOf(e, d.seat);
      const k = e.orders.length;
      for (let h = 0; h < N; h++) {
        if (c[h] === 0) continue;
        let value = 0;
        for (let o = 0; o < k; o++) value += orderOdds(e, d.seat, h, o) * e[unit][o][d.seat];
        push[h] += c[h] * value;
      }
    }
  };

  // ---- how good is a set of strategies
  /** Prize value of the blinds and the ante, for each player. */
  const startingPot = spec.stacks.map((_, i) => {
    const walk = endings.get('')!.prize[0];
    if (i < n - 1) return endings.get(key([i]))!.prize[0][i] - walk[i];
    return walk[i] - endings.get(key([n - 2]))!.prize[0][i];
  });
  const evPush = new Float64Array(N);
  const evFold = new Float64Array(N);

  /** Chance that everybody before this decision acted as needed, for each hand held. */
  const reachOf = (d: DecisionNode): Float64Array => {
    const reach = new Float64Array(N).fill(1);
    for (let j = 0; j < d.seat; j++) {
      const id = nodeId.get(`${j}|${key(d.allIns.filter((s) => s < j))}`);
      if (id === undefined) continue;
      const pushed = d.allIns.includes(j);
      for (let h = 0; h < N; h++) reach[h] *= pushed ? pushes[id][h] : 1 - pushes[id][h];
    }
    return reach;
  };

  const deviationGains = (s: Float64Array[]) => {
    const perNode = new Float64Array(nodes.length);
    const perPlayer = new Array<number>(n).fill(0);
    for (const d of nodes) {
      actionValues(d, 'prize', evPush, evFold);
      const reach = reachOf(d);
      let here = 0;
      let weight = 0;
      for (let h = 0; h < N; h++) {
        const w = (reach[h] * CLASS_COMBOS[h]) / 1326;
        const diff = evPush[h] - evFold[h];
        here += w * (diff > 0 ? diff * (1 - s[d.id][h]) : -diff * s[d.id][h]);
        weight += w;
      }
      perPlayer[d.seat] += here;
      perNode[d.id] = weight > 0 ? here / weight : 0;
    }
    return { perNode, gainPct: perPlayer.map((g, i) => (100 * g) / startingPot[i]) };
  };

  // ---- CFR+, one player at a time, averaging with weight t.
  // Three-way pots are by far the slowest part and the rarest, so they are only
  // recomputed when the average is judged, and always from that same average.
  const settled = (weight: number) =>
    average.map((a) => a.map((x) => (x / weight < NEGLIGIBLE ? 0 : x / weight > 1 - NEGLIGIBLE ? 1 : x / weight)));
  let weight = 0;
  let iterations = 0;
  let nextCheck = 10;
  let strategy = current;
  let gains = { perNode: new Float64Array(nodes.length), gainPct: [Infinity] };
  const guess = againstRandom(eq);
  for (const e of endings.values()) {
    if (e.seats.length < 3) continue;
    e.odds.forEach((odds, m) => guess.forEach((p, i) => (odds[i - (i % 13) + seatOrder[m][i % 13]] = p)));
  }
  refreshCheap(current);
  for (;;) {
    iterations++;
    for (let seat = 0; seat < n; seat++) {
      const own = nodes.filter((d) => d.seat === seat);
      for (const d of own) {
        actionValues(d, 'prize', evPush, evFold);
        const rp = regretPush[d.id];
        const rf = regretFold[d.id];
        const s = current[d.id];
        for (let h = 0; h < N; h++) {
          const ev = s[h] * evPush[h] + (1 - s[h]) * evFold[h];
          rp[h] = Math.max(0, rp[h] + evPush[h] - ev);
          rf[h] = Math.max(0, rf[h] + evFold[h] - ev);
        }
      }
      for (const d of own) {
        const s = current[d.id];
        for (let h = 0; h < N; h++) {
          const total = regretPush[d.id][h] + regretFold[d.id][h];
          s[h] = total > 0 ? regretPush[d.id][h] / total : 0.5;
          average[d.id][h] += iterations * s[h];
        }
        refreshPushes(d.id, s);
        for (const e of using[d.id]) if (e.seats.length === 2) refreshTwoWay(e, current);
      }
    }
    weight += iterations;

    if (iterations < nextCheck && iterations < maxIterations) continue;
    nextCheck = iterations * 2;
    strategy = settled(weight);
    refreshCheap(strategy);
    for (const e of endings.values()) if (e.seats.length === 3) refreshThreeWay(e, strategy);
    gains = deviationGains(strategy);
    if (Math.max(...gains.gainPct) < target || iterations >= maxIterations) break;
    refreshCheap(current);
  }

  // Everything refreshed above still matches `strategy`, so these numbers leave nothing out.
  const { perNode, gainPct } = gains;
  const results = nodes.map((d): NodeResult => {
    const reach = reachOf(d);
    let total = 0;
    for (let h = 0; h < N; h++) total += (reach[h] * CLASS_COMBOS[h]) / 1326;

    const measure = (unit: 'chips' | 'prize') => {
      actionValues(d, unit, evPush, evFold);
      let fold = 0;
      for (let h = 0; h < N; h++) fold += total > 0 ? (reach[h] * CLASS_COMBOS[h] * evFold[h]) / 1326 / total : evFold[h] / N;
      // Taking the pot as it stands: the player beats everyone already in, nobody else joins.
      const e = endings.get(key([...d.allIns, d.seat]))!;
      const wins = e.orders.flatMap((o, i) => (o.at(-1) === 0 && o.filter((r) => r === 0).length === 1 ? [i] : []));
      const pot = wins.reduce((sum, o) => sum + e[unit][o][d.seat], 0) / wins.length - fold;
      let need = NaN;
      if (d.allIns.length === 1) {
        const lose = e[unit][0][d.seat];
        const win = e[unit][2][d.seat];
        need = (fold - lose) / (win - lose);
      }
      return { ev: evPush.map((v, h) => v - evFold[h]), pot, need };
    };
    const chips = measure('chips');
    const prize = measure('prize');

    const equity = new Float64Array(N);
    const seen = new Float64Array(N);
    const allFold = new Float64Array(N);
    const facing = d.allIns.length > 0;
    for (const e of later[d.id].push) {
      const c = chanceOf(e, d.seat);
      const nobodyJoined = e.seats.length === d.allIns.length + 1;
      if (nobodyJoined) allFold.set(c);
      // Facing all-ins: against the hands already in. Opening: against whoever calls.
      if (facing !== nobodyJoined) continue;
      const m = e.seats.indexOf(d.seat);
      e.orders.forEach((order, o) => {
        if (order[m] !== 0) return;
        const share = 1 / order.filter((r) => r === 0).length;
        for (let h = 0; h < N; h++) equity[h] += (facing ? 1 : c[h]) * share * orderOdds(e, d.seat, h, o);
      });
      for (let h = 0; h < N; h++) seen[h] += facing ? 1 : c[h];
    }
    for (let h = 0; h < N; h++) equity[h] = seen[h] > 0 ? equity[h] / seen[h] : 0;

    return {
      id: d.id, reach: total, gainPct: (100 * perNode[d.id]) / prize.pot,
      potChips: chips.pot, potPrize: prize.pot, evChips: chips.ev, evPrize: prize.ev,
      equity, needChips: chips.need, needPrize: prize.need, allFold,
    };
  });
  return { strategy, iterations, gainPct, nodes: results };
}
