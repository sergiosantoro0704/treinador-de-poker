/** 0..51. Rank = card >> 2 (0 = deuce, 12 = ace), suit = card & 3. */
export type Card = number;

export const RANKS = '23456789TJQKA';
export const SUITS = 'cdhs';
export const NUM_CLASSES = 169;

export function parseCard(s: string): Card {
  const r = RANKS.indexOf(s[0]);
  const u = SUITS.indexOf(s[1]);
  if (s.length !== 2 || r < 0 || u < 0) throw new Error(`Invalid card: ${s}`);
  return r * 4 + u;
}

export const cardName = (c: Card): string => RANKS[c >> 2] + SUITS[c & 3];

/**
 * Hand classes live on the usual 13x13 grid: row 0 / column 0 = ace,
 * pairs on the diagonal, suited above it, offsuit below it.
 */
export function classOf(a: Card, b: Card): number {
  const hi = 12 - Math.max(a >> 2, b >> 2);
  const lo = 12 - Math.min(a >> 2, b >> 2);
  return (a & 3) === (b & 3) ? hi * 13 + lo : lo * 13 + hi;
}

export function className(i: number): string {
  const row = Math.floor(i / 13);
  const col = i % 13;
  if (row === col) return RANKS[12 - row] + RANKS[12 - row];
  return row < col ? `${RANKS[12 - row]}${RANKS[12 - col]}s` : `${RANKS[12 - col]}${RANKS[12 - row]}o`;
}

const BY_NAME = new Map(Array.from({ length: NUM_CLASSES }, (_, i) => [className(i), i]));

export function classFromName(name: string): number {
  const i = BY_NAME.get(name);
  if (i === undefined) throw new Error(`Invalid hand: ${name}`);
  return i;
}

const COMBOS: [Card, Card][][] = Array.from({ length: NUM_CLASSES }, () => []);
for (let a = 51; a > 0; a--) for (let b = a - 1; b >= 0; b--) COMBOS[classOf(a, b)].push([a, b]);

export const combosOf = (i: number): [Card, Card][] => COMBOS[i];
export const CLASS_COMBOS = Uint8Array.from(COMBOS, (c) => c.length);
