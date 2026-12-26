import { expect, test } from 'vitest';
import { explain } from '../src/app/logic/explain.ts';
import { chips, percent, prize } from '../src/app/logic/format.ts';
import { fakeSpot } from './helpers.ts';

test('numbers are written the Brazilian way, with a sign', () => {
  expect(prize(-0.21)).toBe('−0,21 buy-in');
  expect(prize(0.214)).toBe('+0,21 buy-in');
  expect(prize(2.5)).toBe('+2,50 buy-ins');
  expect(prize(0)).toBe('0');
  expect(prize(0.004)).toBe('+0,004 buy-in');
  expect(chips(0.4)).toBe('+0,4bb');
  expect(chips(-12.34)).toBe('−12,3bb');
  expect(chips(0.04)).toBe('+0,04bb');
  expect(percent(0.4512)).toBe('45%');
  expect(percent(0.004)).toBe('menos de 1%');
});

test('the example of the design explains why the bubble changes the play', () => {
  const text = explain(fakeSpot(), 'allin').join(' ');
  expect(text).toContain('+0,4bb');
  expect(text).toContain('−0,21 buy-in');
  expect(text).toContain('49%');
  expect(text).toContain('45%');
  expect(text).toMatch(/bolha/i);
});

test('opening all-in talks about how often everybody folds', () => {
  const s = fakeSpot({ stacks: [8, 6, 14], seat: 0, allIns: [], evChips: 1.2, evPrize: 0.3, equity: 0.38, spot: { needChips: NaN, needPrize: NaN } });
  const text = explain(s, 'fold').join(' ');
  expect(text).toContain('60%');
  expect(text).toContain('38%');
  expect(text).not.toMatch(/NaN|undefined/);
});

test('facing two all-ins never shows a missing number', () => {
  const s = fakeSpot({ allIns: [1, 3], spot: { needChips: NaN, needPrize: NaN } });
  const text = explain(s, 'fold').join(' ');
  expect(text).toContain('45%');
  expect(text).not.toMatch(/NaN|undefined/);
});

test('a close decision is described as close', () => {
  const text = explain(fakeSpot({ evPrize: 0.001, evChips: 0.02 }), 'fold').join(' ');
  expect(text).toMatch(/quase/i);
});

test('the last player to act is never told that others still have to', () => {
  // A tie is worth a little less than half a win in prize, so a call can lose by a hair with enough equity.
  const s = fakeSpot({ stacks: [8, 14], seat: 1, allIns: [0], evPrize: -0.001, evChips: 0.02, equity: 0.4312, spot: { needChips: 0.43, needPrize: 0.431 } });
  const text = explain(s, 'fold').join(' ');
  expect(text).not.toMatch(/falta gente/i);
  expect(text).toContain('43,1%');
  expect(text).toMatch(/quase/i);
});
