export type Moment = 'inicio' | 'meio' | 'perto' | 'bolha' | 'itm' | 'final';
export const MOMENTS: Moment[] = ['inicio', 'meio', 'perto', 'bolha', 'itm', 'final'];

/** Everything the player is told about a table. Chips are in big blinds. */
export interface TableInfo {
  id: string;
  moment: Moment;
  /** Before posting, in the order players act. The last two are the small and big blinds. */
  stacks: number[];
  /** Paid by the big blind for the whole table. */
  ante: number;
  playersLeft: number;
  entrants: number;
  /** In buy-ins, first place first. */
  prizes: number[];
}

/** What the calculator needs on top of that. */
export interface TableSpec extends TableInfo {
  otherStacks: number[];
}

const ORDER = ['UTG', 'UTG+1', 'MP', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB'];
const EARLY: Record<number, string[]> = {
  6: ['UTG', 'HJ'],
  7: ['UTG', 'LJ', 'HJ'],
  8: ['UTG', 'UTG+1', 'LJ', 'HJ'],
  9: ['UTG', 'UTG+1', 'MP', 'LJ', 'HJ'],
};

export function seatNames(n: number): string[] {
  return n < 6 ? ORDER.slice(9 - n) : [...EARLY[n], ...ORDER.slice(5)];
}
