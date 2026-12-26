import { expect, test } from 'vitest';
import { CLASS_COMBOS, NUM_CLASSES, cardName, classFromName, className, classOf, combosOf, parseCard } from '../src/shared/cards.ts';

test('names the corners of the 13x13 grid', () => {
  expect(className(0)).toBe('AA');
  expect(className(1)).toBe('AKs');
  expect(className(13)).toBe('AKo');
  expect(className(168)).toBe('22');
});

test('class names round-trip', () => {
  for (let i = 0; i < NUM_CLASSES; i++) expect(classFromName(className(i))).toBe(i);
});

test('rejects an unknown class name', () => {
  expect(() => classFromName('A1s')).toThrow();
});

test('the 169 classes cover the 1326 combos exactly once', () => {
  const seen = new Set<string>();
  for (let i = 0; i < NUM_CLASSES; i++) {
    const combos = combosOf(i);
    expect(combos.length).toBe(CLASS_COMBOS[i]);
    for (const [a, b] of combos) {
      expect(classOf(a, b)).toBe(i);
      expect(classOf(b, a)).toBe(i);
      seen.add([a, b].sort((x, y) => x - y).join());
    }
  }
  expect(seen.size).toBe(1326);
});

test('parses and prints cards', () => {
  expect(parseCard('2c')).toBe(0);
  expect(parseCard('As') >> 2).toBe(12);
  for (let c = 0; c < 52; c++) expect(parseCard(cardName(c))).toBe(c);
});
