import { expect, test } from 'vitest';
import { gradeAction } from '../src/app/logic/grade.ts';
import { fakeSpot } from './helpers.ts';

// Folding a hand worth x% of the pot costs exactly x% of the pot.
const folding = (pct: number) =>
  gradeAction(fakeSpot({ spot: { potPrize: 100 }, evPrize: pct, evChips: 1 }), 'fold');

test.each([[0, 'certo'], [0.5, 'certo'], [0.51, 'imprecisao'], [2, 'imprecisao'], [2.01, 'erro'], [6, 'erro'], [6.01, 'grave'], [80, 'grave']])(
  'a mistake costing %d%% of the pot is "%s"', (pct, grade) => expect(folding(pct).grade).toBe(grade));

test('the best action costs nothing', () => {
  const g = gradeAction(fakeSpot({ evPrize: -0.21 }), 'fold');
  expect(g).toMatchObject({ grade: 'certo', best: 'fold', costPrize: 0, costPct: 0 });
});

test('the example of the design: calling on the bubble costs 0.21 buy-ins', () => {
  const g = gradeAction(fakeSpot(), 'allin');
  expect(g.best).toBe('fold');
  expect(g.costPrize).toBeCloseTo(0.21, 5);
  expect(g.grade).toBe('grave'); // 0.21 of a 1.4 pot
});

test('when two actions are worth about the same, both are right', () => {
  const close = fakeSpot({ evPrize: 0.004, spot: { potPrize: 1 } });
  expect(gradeAction(close, 'fold').grade).toBe('certo');
  expect(gradeAction(close, 'allin').grade).toBe('certo');
});

test('warns when chips and prize point to different plays, but not over crumbs', () => {
  expect(gradeAction(fakeSpot({ evChips: 0.4, evPrize: -0.21 }), 'fold').disagree).toBe(true);
  expect(gradeAction(fakeSpot({ evChips: -0.4, evPrize: -0.21 }), 'fold').disagree).toBe(false);
  expect(gradeAction(fakeSpot({ evChips: 0.05, evPrize: -0.21 }), 'fold').disagree).toBe(false);
  expect(gradeAction(fakeSpot({ evChips: 0.4, evPrize: -0.001 }), 'fold').disagree).toBe(false);
});
