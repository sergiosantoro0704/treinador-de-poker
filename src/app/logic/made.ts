import { RANKS, type Card } from '../../shared/cards.ts';
import { rank7 } from '../../shared/handrank.ts';

export interface Made {
  name: string;
  /** The five cards that count. */
  five: Card[];
}

const NAMES: ((a: string, b: string) => string)[] = [
  (a) => `${a} de carta alta`,
  (a) => `par de ${a}`,
  (a, b) => `dois pares, ${a} e ${b}`,
  (a) => `trinca de ${a}`,
  (a) => `sequência até ${a}`,
  (a) => `flush de ${a}`,
  (a, b) => `full house, ${a} e ${b}`,
  (a) => `quadra de ${a}`,
  (a) => `straight flush até ${a}`,
];

/** What a hand makes on a full board, read from the same value that decides who wins. */
export function made(hole: readonly Card[], board: readonly Card[]): Made {
  const seven = [...hole, ...board];
  const best = rank7(seven);
  let five: Card[] = [];
  // Leaving out board cards first, so that the player's own cards count when either would do.
  for (let a = 6; a > 0 && five.length === 0; a--) {
    for (let b = a - 1; b >= 0 && five.length === 0; b--) {
      const rest = seven.filter((_, i) => i !== a && i !== b);
      if (rank7(rest) === best) five = rest;
    }
  }
  const digit = (i: number) => RANKS[Math.floor(best / 16 ** (4 - i)) % 16];
  return { name: NAMES[Math.floor(best / 16 ** 5)](digit(0), digit(1)), five };
}
