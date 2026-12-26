import type { Action, Grade, Spot } from './types.ts';

/** Costs in % of the pot. Below the first limit, two plays are worth the same. */
const LIMITS: [number, Grade][] = [[0.5, 'certo'], [2, 'imprecisao'], [6, 'erro']];
export const NEGLIGIBLE_PCT = LIMITS[0][0];

export interface Verdict {
  grade: Grade;
  best: Action;
  /** In buy-ins. */
  costPrize: number;
  /** In % of the pot, also measured in prize. */
  costPct: number;
  /** Chips and prize point to different plays. */
  disagree: boolean;
}

// The pack stores 32-bit numbers: do not let the last digit decide a grade.
const clean = (x: number) => Math.round(x * 1e4) / 1e4;

export function gradeAction(s: Spot, action: Action): Verdict {
  const prize = s.spot.evPrize[s.hand];
  const chips = s.spot.evChips[s.hand];
  const best: Action = prize > 0 ? 'allin' : 'fold';
  const costPrize = action === best ? 0 : Math.abs(prize);
  const costPct = clean((100 * costPrize) / s.spot.potPrize);
  const matters = (ev: number, pot: number) => (100 * Math.abs(ev)) / pot > NEGLIGIBLE_PCT;
  return {
    grade: LIMITS.find(([limit]) => costPct <= limit)?.[1] ?? 'grave',
    best, costPrize, costPct,
    disagree: chips > 0 !== prize > 0 && matters(chips, s.spot.potChips) && matters(prize, s.spot.potPrize),
  };
}
