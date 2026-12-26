import { RANKS, type Card as CardId } from '../../shared/cards.ts';

const GLYPH = ['♣', '♦', '♥', '♠'];
const SUIT = ['paus', 'ouros', 'copas', 'espadas'];
const RANK_NAME: Record<string, string> = { T: '10', J: 'valete', Q: 'dama', K: 'rei', A: 'ás' };

export function cardLabel(c: CardId): string {
  const r = RANKS[c >> 2];
  return `${RANK_NAME[r] ?? r} de ${SUIT[c & 3]}`;
}

export function Card({ card }: { card: CardId }) {
  return (
    <span className={`card ${SUIT[card & 3]}`}>
      <b>{RANKS[card >> 2]}</b>
      <i>{GLYPH[card & 3]}</i>
    </span>
  );
}

export function Cards({ cards, label }: { cards: CardId[]; label: string }) {
  return (
    <span className="cards" role="img" aria-label={`${label}: ${cards.map(cardLabel).join(', ')}`}>
      {cards.map((c) => <Card key={c} card={c} />)}
    </span>
  );
}
