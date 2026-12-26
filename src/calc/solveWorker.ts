import { parentPort, workerData } from 'node:worker_threads';
import type { PackTable } from '../shared/pack.ts';
import type { TableSpec } from '../shared/table.ts';
import { decisionNodes, isAskable } from '../shared/tree.ts';
import type { EquityTables } from './equity.ts';
import { solveTable } from './solver.ts';

/** A table is only used if no player could gain this much (% of the pot) by changing strategy. */
const MAX_TABLE_GAIN = 0.1;
/** And a decision only if it really comes up and is itself well solved. */
const MIN_REACH = 0.0005;
const MAX_SPOT_GAIN = 0.5;

export interface Solved {
  id: string;
  table: PackTable | null;
  worstGain: number;
  spots: number;
  askable: number;
  ms: number;
}

function solve(spec: TableSpec, eq: EquityTables): Solved {
  const started = performance.now();
  const sol = solveTable(spec, eq, { maxIterations: 640 });
  const nodes = decisionNodes(spec.stacks.length);
  const askable = nodes.filter((d) => isAskable(spec.stacks, d));
  const good = askable.filter((d) => sol.nodes[d.id].reach >= MIN_REACH && sol.nodes[d.id].gainPct < MAX_SPOT_GAIN);
  const worstGain = Math.max(...sol.gainPct);
  const { otherStacks: _, ...info } = spec;
  const table: PackTable = {
    info: { ...info, prizes: info.prizes.map((p) => Math.round(p * 100) / 100) },
    freq: sol.strategy.map((s) => Uint8Array.from(s, (x) => Math.round(100 * x))),
    spots: good.map((d) => {
      const r = sol.nodes[d.id];
      return {
        nodeId: d.id, potChips: r.potChips, potPrize: r.potPrize, needChips: r.needChips, needPrize: r.needPrize,
        evChips: Float32Array.from(r.evChips), evPrize: Float32Array.from(r.evPrize),
        equity: Float32Array.from(r.equity), allFold: Float32Array.from(r.allFold),
      };
    }),
  };
  const accepted = worstGain < MAX_TABLE_GAIN && good.length > 0;
  return { id: spec.id, table: accepted ? table : null, worstGain, spots: good.length, askable: askable.length, ms: performance.now() - started };
}

parentPort!.on('message', (spec: TableSpec | null) => {
  if (spec) parentPort!.postMessage(solve(spec, workerData as EquityTables));
  else parentPort!.close();
});
