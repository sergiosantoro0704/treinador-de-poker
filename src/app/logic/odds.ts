import type { Card } from '../../shared/cards.ts';
import { rank7 } from '../../shared/handrank.ts';

const SAMPLES = 12_000; // before the flop: about half a point of noise, and the screen shows whole points

/** Share of the pot each hand expects to win from here, all cards face up. Exact from the flop on. */
export function odds(hands: Card[][], board: Card[], rnd: () => number): number[] {
  const out = new Set([...hands.flat(), ...board]);
  const deck = Array.from({ length: 52 }, (_, c) => c).filter((c) => !out.has(c));
  const share = hands.map(() => 0);
  let runs = 0;
  const count = (full: Card[]) => {
    const rank = hands.map((h) => rank7([...h, ...full]));
    const best = Math.max(...rank);
    const winners = rank.filter((r) => r === best).length;
    rank.forEach((r, i) => { if (r === best) share[i] += 1 / winners; });
    runs++;
  };
  const missing = 5 - board.length;
  if (missing === 0) count(board);
  else if (missing === 1) for (const c of deck) count([...board, c]);
  else if (missing === 2) for (let i = 0; i < deck.length; i++) for (let j = 0; j < i; j++) count([...board, deck[i], deck[j]]);
  else {
    for (let s = 0; s < SAMPLES; s++) {
      for (let k = 0; k < missing; k++) {
        const j = k + Math.floor(rnd() * (deck.length - k));
        [deck[k], deck[j]] = [deck[j], deck[k]];
      }
      count([...board, ...deck.slice(0, missing)]);
    }
  }
  return share.map((x) => x / runs);
}
