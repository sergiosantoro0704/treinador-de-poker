import type { Runout } from './runout.ts';
import type { Action, Spot } from './types.ts';

/** One colour each, as in a tournament where the big blind is 1,000. In big blinds. */
export const CHIP_VALUES = [100, 25, 5, 1, 0.5] as const;

/** Columns of chips, biggest value first, each from bottom to top. Always adds up to the amount. */
export function columns(amount: number): number[][] {
  let halves = Math.max(Math.round(amount * 2), amount > 0 ? 1 : 0);
  const count = CHIP_VALUES.map((v) => {
    const k = Math.floor(halves / (v * 2));
    halves -= k * v * 2;
    return k;
  });
  // Change a big chip when there are too few small ones: a stack of two chips looks like nothing.
  if (count[1] > 0 && count[2] < 2) { count[1]--; count[2] += 5; }
  if (count[2] > 0 && count[3] < 3) { count[2]--; count[3] += 5; }
  const cols = CHIP_VALUES.slice(0, 4).map((v, i) => Array<number>(count[i]).fill(v)).filter((c) => c.length > 0);
  if (count[4] > 0) {
    if (cols.length > 0) cols[cols.length - 1].push(0.5);
    else cols.push([0.5]);
  }
  return cols;
}

export interface Pile {
  key: string;
  seat: number;
  amount: number;
  /** Beside the player, or pushed towards the middle. */
  place: 'home' | 'bet';
  /** Went in with an all-in or a call, not just a blind. */
  pushed: boolean;
  /** Where it was when the player answered. */
  start: 'home' | 'bet';
  /** Who takes it at the end of the hand. */
  to: number | null;
}

/** Every pile of chips on the table. Only for the eyes: the grade never looks at this. */
export function piles(spot: Spot, action: Action | null, runout: Runout | null): Pile[] {
  const { stacks, ante } = spot.table.info;
  const { seat: hero, allIns } = spot.node;
  const n = stacks.length;
  const inPot = new Set([...allIns, ...(action === 'allin' ? [hero] : []), ...(runout?.villains.map((v) => v.seat) ?? [])]);

  return stacks.flatMap((stack, seat) => {
    const posted = Math.min(stack, seat === n - 1 ? 1 + ante : seat === n - 2 ? 0.5 : 0);
    const others = [...inPot].filter((s) => s !== seat).map((s) => stacks[s]);
    const pushed = inPot.has(seat);
    // Once the hand is over, whatever nobody could match goes back to its owner.
    const matched = runout && others.length > 0 ? Math.min(stack, Math.max(...others)) : stack;
    const bet = pushed ? Math.max(posted, matched) : posted;
    const out: Pile[] = [];
    if (stack > bet) out.push({ key: `${seat}-home`, seat, amount: stack - bet, place: 'home', pushed: false, start: 'home', to: null });
    if (bet > 0) {
      out.push({
        key: `${seat}-bet`, seat, amount: bet, place: 'bet', pushed,
        start: pushed && !allIns.includes(seat) ? 'home' : 'bet',
        to: runout ? runout.winners[seat % runout.winners.length] : null,
      });
    }
    return out;
  });
}
