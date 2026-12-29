import { expect, test } from 'vitest';
import { made } from '../src/app/logic/made.ts';
import { cardName, parseCard } from '../src/shared/cards.ts';
import { rank7 } from '../src/shared/handrank.ts';

const cards = (s: string) => s.split(' ').map(parseCard);

test.each([
  ['Ah 3c', '9d 7s 5h Kd 2c', 'A de carta alta', 'Ah 9d 7s 5h Kd'],
  ['7d 9h', '3d 7h Tc Kh Qd', 'par de 7', '7d 7h Tc Kh Qd'],
  ['Jc Kh', '5c Ts Kc 7h 7s', 'dois pares, K e 7', 'Jc Kh Kc 7h 7s'],
  ['Td Ts', '2d 9s Qs 4s Tc', 'trinca de T', 'Td Ts 9s Qs Tc'],
  ['Ah 2c', '3d 4s 5h Kd Kc', 'sequência até 5', 'Ah 2c 3d 4s 5h'],
  ['Ah 2h', '9h 5h Kh Kd Kc', 'flush de A', 'Ah 2h 9h 5h Kh'],
  ['8h 8c', '8d Ks Kh 2d 3c', 'full house, 8 e K', '8h 8c 8d Ks Kh'],
  ['8h 8c', '8d 8s Kh 2d 3c', 'quadra de 8', '8h 8c 8d 8s Kh'],
  ['9h 8h', '7h 6h 5h Kd Kc', 'straight flush até 9', '9h 8h 7h 6h 5h'],
])('%s on %s: %s', (hole, board, name, five) => {
  const m = made(cards(hole), cards(board));
  expect(m.name).toBe(name);
  expect(m.five.map(cardName).sort()).toEqual(five.split(' ').sort());
});

test('the five cards are always worth as much as the seven', () => {
  let a = 7;
  const rnd = () => (a = (a * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 3000; i++) {
    const deck = Array.from({ length: 52 }, (_, c) => c);
    const seven = Array.from({ length: 7 }, () => deck.splice(Math.floor(rnd() * deck.length), 1)[0]);
    const { five } = made(seven.slice(0, 2), seven.slice(2));
    expect(five.length).toBe(5);
    expect(rank7(five)).toBe(rank7(seven));
  }
});
