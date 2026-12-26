import type { Spot } from '../src/app/logic/types.ts';
import { classFromName, combosOf } from '../src/shared/cards.ts';
import type { PackSpot, PackTable } from '../src/shared/pack.ts';
import type { Moment } from '../src/shared/table.ts';
import { decisionNodes, findNode } from '../src/shared/tree.ts';

const fill = (x: number) => new Float32Array(169).fill(x);

export interface Fake {
  id?: string;
  moment?: Moment;
  stacks?: number[];
  seat?: number;
  allIns?: number[];
  hand?: string;
  evChips?: number;
  evPrize?: number;
  equity?: number;
  spot?: Partial<PackSpot>;
}

/** The example of the design document, section 5.1, unless told otherwise. */
export function fakeTable(o: Fake = {}): PackTable {
  const stacks = o.stacks ?? [21, 9, 34, 14, 6, 14];
  const nodes = decisionNodes(stacks.length);
  const node = findNode(nodes, o.seat ?? 5, o.allIns ?? [3]);
  return {
    info: {
      id: o.id ?? 'bolha-001', moment: o.moment ?? 'bolha', stacks, ante: 1, playersLeft: 28, entrants: 180,
      prizes: Array.from({ length: 27 }, (_, i) => 40 / (i + 1) + 1.5),
    },
    freq: nodes.map(() => new Uint8Array(169).fill(30)),
    spots: [{
      nodeId: node.id, potChips: 15.5, potPrize: 1.4, needChips: 0.44, needPrize: 0.49,
      evChips: fill(o.evChips ?? 0.4), evPrize: fill(o.evPrize ?? -0.21), equity: fill(o.equity ?? 0.45), allFold: fill(0.6),
      ...o.spot,
    }],
  };
}

export function fakeSpot(o: Fake = {}): Spot {
  const table = fakeTable(o);
  const hand = classFromName(o.hand ?? 'A5s');
  const spot = table.spots[0];
  return { table, spot, node: decisionNodes(table.info.stacks.length)[spot.nodeId], hand, cards: combosOf(hand)[0] };
}
