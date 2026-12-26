const SMALL_BLIND = 0.5;
const BIG_BLIND = 1;

/**
 * Stacks after the hand. allIns are the seats in the pot and ranks[k] how allIns[k]
 * finished (0 = best, equal = tie). Everybody else folded and loses only their blind.
 */
export function settle(t: { stacks: number[]; ante: number }, allIns: number[], ranks: number[]): number[] {
  const { stacks, ante } = t;
  const n = stacks.length;
  const bb = n - 1;
  const bet = stacks.map((s, i) => {
    if (allIns.includes(i)) return i === bb ? s - ante : s;
    return i === bb ? BIG_BLIND : i === bb - 1 ? SMALL_BLIND : 0;
  });
  const out = stacks.map((s, i) => s - bet[i] - (i === bb ? ante : 0));
  if (allIns.length === 0) {
    out[bb] += SMALL_BLIND + BIG_BLIND + ante;
    return out;
  }

  // One pot per distinct all-in size; each is won by the best hand that covers it.
  const levels = [...new Set(allIns.map((s) => bet[s]))].sort((a, b) => a - b);
  let from = 0;
  levels.forEach((level, k) => {
    const cap = k === levels.length - 1 ? Infinity : level; // blinds above the last level stay in
    let pot = k === 0 ? ante : 0;
    for (const b of bet) pot += Math.max(0, Math.min(b, cap) - from);
    const covering = allIns.map((_, i) => i).filter((i) => bet[allIns[i]] >= level);
    const best = Math.min(...covering.map((i) => ranks[i]));
    const winners = covering.filter((i) => ranks[i] === best);
    for (const i of winners) out[allIns[i]] += pot / winners.length;
    from = level;
  });
  return out;
}
