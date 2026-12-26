const STEP = 0.05;
const BUSTED = 1e-9;

export interface IcmInput {
  /** Stacks at the other tables, fixed during the hand. */
  otherStacks: number[];
  /** prizes[0] = first place. Places beyond the end pay nothing. */
  prizes: number[];
  /** Stacks at this table before the hand; decides who places higher if two bust together. */
  startStacks: number[];
}

/**
 * Malmuth-Harville prize value of each stack at the table.
 *
 * The model is the same as giving every player an exponential clock whose rate is
 * the stack, with the first clock to ring finishing 1st, and so on. Given that a
 * player's clock rings at time t, the others rang before independently, so the place
 * follows from adding up independent yes/no events. That leaves one integral over t,
 * computed on a grid in ln(t): no simulation noise, for any number of players.
 */
export function createIcm({ otherStacks, prizes, startStacks }: IcmInput): (finalStacks: number[]) => number[] {
  const n = startStacks.length;
  const totalPlayers = n + otherStacks.length;
  const chips = [...startStacks, ...otherStacks].reduce((a, b) => a + b, 0);
  const tMin = 1e-5 / chips;
  const tMax = 900;
  const steps = Math.ceil(Math.log(tMax / tMin) / STEP) + 1;
  const times = Float64Array.from({ length: steps }, (_, i) => tMin * Math.exp(i * STEP));

  // expected[i*n + k]: average prize when k players of this table are already ahead at
  // times[i], over how many of the other tables' players are ahead too.
  const expected = new Float64Array(steps * n);
  const paid = prizes.length;
  const dist = new Float64Array(paid + 1);
  for (let i = 0; i < steps; i++) {
    dist.fill(0);
    dist[0] = 1;
    let top = 0;
    for (const s of otherStacks) {
      const p = -Math.expm1(-s * times[i]);
      top = Math.min(top + 1, paid);
      for (let k = top; k > 0; k--) dist[k] = dist[k] * (1 - p) + dist[k - 1] * p;
      dist[0] *= 1 - p;
    }
    // dist[paid] only collects "too many ahead to be paid", so it is never read.
    for (let k = 0; k < n; k++) {
      let e = 0;
      for (let m = 0; m + k < paid && m < paid; m++) e += dist[m] * prizes[m + k];
      expected[i * n + k] = e;
    }
  }

  const ahead = new Float64Array(n);
  const p = new Float64Array(n);
  return (finalStacks) => {
    const values = new Array<number>(n).fill(0);
    const alive: number[] = [];
    const busted: number[] = [];
    finalStacks.forEach((s, i) => (s > BUSTED ? alive : busted).push(i));

    // Busted players take the last places, the shortest starting stack the very last.
    busted.sort((a, b) => startStacks[a] - startStacks[b]);
    for (let i = 0; i < busted.length; ) {
      let j = i;
      while (j < busted.length && startStacks[busted[j]] === startStacks[busted[i]]) j++;
      let pot = 0;
      for (let k = i; k < j; k++) pot += prizes[totalPlayers - 1 - k] ?? 0;
      for (let k = i; k < j; k++) values[busted[k]] = pot / (j - i);
      i = j;
    }

    // Before the grid starts nobody has rung yet: ringing there means 1st place.
    for (const i of alive) values[i] = finalStacks[i] * tMin * prizes[0];
    for (let q = 0; q < steps; q++) {
      const t = times[q];
      for (const i of alive) p[i] = -Math.expm1(-finalStacks[i] * t);
      const w = t * STEP * (q === 0 ? 0.5 : 1);
      for (const i of alive) {
        const density = finalStacks[i] * (1 - p[i]) * w;
        if (density < 1e-18) continue;
        ahead.fill(0);
        ahead[0] = 1;
        let top = 0;
        for (const j of alive) {
          if (j === i) continue;
          top++;
          for (let k = top; k > 0; k--) ahead[k] = ahead[k] * (1 - p[j]) + ahead[k - 1] * p[j];
          ahead[0] *= 1 - p[j];
        }
        let e = 0;
        for (let k = 0; k <= top; k++) e += ahead[k] * expected[q * n + k];
        values[i] += density * e;
      }
    }
    return values;
  };
}
