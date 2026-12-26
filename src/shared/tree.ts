export const MAX_ALL_INS = 3;
export const MAX_ASKED_STACK = 15;

/** A player who still has a choice, and who went all-in before them. */
export interface DecisionNode {
  id: number;
  seat: number;
  allIns: number[];
}

/**
 * Every decision at a table of n players. Each player acts once, so a decision is
 * just a seat plus the players already all-in (at most two; with three, the rest fold).
 */
export function decisionNodes(n: number): DecisionNode[] {
  const nodes: DecisionNode[] = [];
  const add = (seat: number, allIns: number[]) => nodes.push({ id: nodes.length, seat, allIns });
  for (let seat = 0; seat < n; seat++) {
    if (seat < n - 1) add(seat, []); // the big blind wins if everybody folds
    for (let a = 0; a < seat; a++) add(seat, [a]);
    for (let a = 0; a < seat; a++) for (let b = a + 1; b < seat; b++) add(seat, [a, b]);
  }
  return nodes;
}

export function findNode(nodes: DecisionNode[], seat: number, allIns: number[]): DecisionNode {
  const node = nodes.find((d) => d.seat === seat && String(d.allIns) === String(allIns));
  if (!node) throw new Error(`No decision for seat ${seat} after [${allIns}]`);
  return node;
}

/** Most chips the player can lose: capped by the biggest stack already in or still to act. */
export function effectiveStack(stacks: number[], seat: number, allIns: number[]): number {
  const rivals = [...allIns.map((s) => stacks[s]), ...stacks.slice(seat + 1)];
  return Math.min(stacks[seat], Math.max(...rivals));
}

/** Push/fold is only a fair question when this decision and the all-ins before it are short. */
export function isAskable(stacks: number[], node: DecisionNode): boolean {
  const short = (seat: number, before: number[]) => effectiveStack(stacks, seat, before) <= MAX_ASKED_STACK;
  return short(node.seat, node.allIns) && node.allIns.every((s, i) => short(s, node.allIns.slice(0, i)));
}
