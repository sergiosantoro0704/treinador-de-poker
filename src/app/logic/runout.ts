import { classOf, combosOf, type Card } from '../../shared/cards.ts';
import { rank7 } from '../../shared/handrank.ts';
import { MAX_ALL_INS, findNode } from '../../shared/tree.ts';
import { nodesFor } from './draw.ts';
import type { Spot } from './types.ts';

export interface Runout {
  villains: { seat: number; cards: [Card, Card] }[];
  /** Empty when nobody called. */
  board: Card[];
  winners: number[];
}

/** Plays the hand out after an all-in, just for fun: it never changes the grade. */
export function runout(s: Spot, rnd: () => number): Runout {
  const nodes = nodesFor(s.table);
  const { freq, info } = s.table;
  const used = new Set<Card>(s.cards);
  const free = (c: [Card, Card]) => !used.has(c[0]) && !used.has(c[1]);
  const take = (c: Card) => {
    used.add(c);
    return c;
  };

  const inPot = [...s.node.allIns];
  const villains: Runout['villains'] = s.node.allIns.map((seat, i) => {
    const range = freq[findNode(nodes, seat, s.node.allIns.slice(0, i)).id];
    const deal = (weight: (h: number) => number) =>
      Array.from(range, (_, h) => h).flatMap((h) =>
        weight(h) > 0 ? combosOf(h).filter(free).map((cards) => ({ cards, weight: weight(h) })) : [],
      );
    let options = deal((h) => range[h]);
    if (options.length === 0) options = deal(() => 1); // the cards already out leave nothing of the range
    let x = rnd() * options.reduce((sum, o) => sum + o.weight, 0);
    const { cards } = options.find((o) => (x -= o.weight) < 0) ?? options[options.length - 1];
    cards.forEach(take);
    return { seat, cards };
  });

  inPot.push(s.node.seat);
  for (let seat = s.node.seat + 1; seat < info.stacks.length && inPot.length < MAX_ALL_INS; seat++) {
    const deck = Array.from({ length: 52 }, (_, c) => c).filter((c) => !used.has(c));
    const a = deck.splice(Math.floor(rnd() * deck.length), 1)[0];
    const b = deck[Math.floor(rnd() * deck.length)];
    const hand = classOf(a, b);
    if (rnd() * 100 < freq[findNode(nodes, seat, inPot).id][hand]) {
      villains.push({ seat, cards: [take(a), take(b)] });
      inPot.push(seat);
    }
  }
  if (villains.length === 0) return { villains, board: [], winners: [s.node.seat] };

  const board: Card[] = [];
  while (board.length < 5) {
    const c = Math.floor(rnd() * 52);
    if (!used.has(c)) board.push(take(c));
  }
  const strength = new Map([[s.node.seat, rank7([...s.cards, ...board])], ...villains.map((v): [number, number] => [v.seat, rank7([...v.cards, ...board])])]);
  const best = Math.max(...strength.values());
  return { villains, board, winners: [...strength].filter(([, v]) => v === best).map(([seat]) => seat).sort((a, b) => a - b) };
}
