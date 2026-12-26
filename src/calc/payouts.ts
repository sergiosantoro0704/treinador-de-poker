const PAID_SHARE = 0.15;
const MIN_CASH = 1.5;

/**
 * Model payouts, in buy-ins: about 15% of the field is paid, everyone paid gets
 * at least 1.5 buy-ins, and the rest is split in proportion to 1 / finishing place.
 */
export function makePayouts(entrants: number): number[] {
  const paid = Math.round(PAID_SHARE * entrants);
  let weights = 0;
  for (let k = 1; k <= paid; k++) weights += 1 / k;
  const rest = entrants - MIN_CASH * paid;
  return Array.from({ length: paid }, (_, i) => MIN_CASH + rest / (i + 1) / weights);
}
