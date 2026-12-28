import { RANKS, type Card as CardId } from '../../shared/cards.ts';

const SUIT = ['paus', 'ouros', 'copas', 'espadas'];
const RANK_NAME: Record<string, string> = { T: '10', J: 'valete', Q: 'dama', K: 'rei', A: 'ás' };
// Drawn, not typed: some phones turn the suit characters into emoji.
const SHAPE = [
  'M50 7a20 20 0 0 1 17 31 21 21 0 1 1-12 32c1 12 4 19 11 25H34c7-6 10-13 11-25a21 21 0 1 1-12-32A20 20 0 0 1 50 7z',
  'M50 4c9 17 21 32 35 46-14 14-26 29-35 46-9-17-21-32-35-46C29 36 41 21 50 4z',
  'M50 93C22 68 7 50 7 31 7 17 17 8 29 8c9 0 17 5 21 14 4-9 12-14 21-14 12 0 22 9 22 23 0 19-15 37-43 62z',
  'M50 4c9 17 42 35 42 58 0 13-9 21-20 21-8 0-14-4-17-10 1 10 4 17 11 22H34c7-5 10-12 11-22-3 6-9 10-17 10C17 83 8 75 8 62 8 39 41 21 50 4z',
];

export function cardLabel(c: CardId): string {
  const r = RANKS[c >> 2];
  return `${RANK_NAME[r] ?? r} de ${SUIT[c & 3]}`;
}

export function Card({ card }: { card: CardId }) {
  const suit = <path d={SHAPE[card & 3]} />;
  return (
    <span className={`card ${SUIT[card & 3]}`}>
      <b>{RANKS[card >> 2]}</b>
      <svg viewBox="0 0 100 100">{suit}</svg>
      <svg className="pip" viewBox="0 0 100 100">{suit}</svg>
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

/** The hand of somebody still in, face down. */
export function CardBacks() {
  return (
    <span className="cards backs" aria-hidden="true">
      <span className="card back" />
      <span className="card back" />
    </span>
  );
}
