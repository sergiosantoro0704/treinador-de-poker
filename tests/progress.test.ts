import { beforeEach, expect, test } from 'vitest';
import { ImportError, addAnswer, exportProgress, importProgress, loadProgress, mistakes, summarize } from '../src/app/logic/progress.ts';
import type { Answer } from '../src/app/logic/types.ts';
import { classFromName } from '../src/shared/cards.ts';
import { fakeTable } from './helpers.ts';

class MemoryStorage {
  data = new Map<string, string>();
  getItem = (k: string) => this.data.get(k) ?? null;
  setItem = (k: string, v: string) => void this.data.set(k, v);
  removeItem = (k: string) => void this.data.delete(k);
}
let store: MemoryStorage;
beforeEach(() => {
  store = new MemoryStorage();
  (globalThis as { localStorage?: unknown }).localStorage = store;
});

const table = fakeTable();
const nodeId = table.spots[0].nodeId;
const A5s = classFromName('A5s');
let clock = 1000;
const answer = (o: Partial<Answer> = {}): Answer => ({
  at: clock++, tableId: 'bolha-001', nodeId, hand: A5s, action: 'allin', grade: 'erro', costPrize: 0.05, costPct: 3.5, ...o,
});

test('answers survive a reload', () => {
  const a = answer();
  addAnswer(a);
  expect(loadProgress()).toEqual([a]);
});

test('starts empty, and a damaged save does not stop the app', () => {
  expect(loadProgress()).toEqual([]);
  store.setItem('treinador.v1', '{broken');
  expect(loadProgress()).toEqual([]);
  addAnswer(answer());
  expect(loadProgress().length).toBe(1);
  expect([...store.data.values()].some((v) => v.includes('{broken'))).toBe(true); // kept aside, not destroyed
});

test('importing the same file twice adds nothing the second time', () => {
  addAnswer(answer());
  addAnswer(answer());
  const file = exportProgress();
  store.data.clear();
  addAnswer(answer());
  expect(importProgress(file)).toEqual({ added: 2 });
  expect(importProgress(file)).toEqual({ added: 0 });
  const all = loadProgress();
  expect(all.length).toBe(3);
  expect(all.map((a) => a.at)).toEqual([...all.map((a) => a.at)].sort((x, y) => x - y));
});

test.each(['', 'not json', '{}', '[]', '{"app":"outro","answers":[]}', '{"app":"treinador-de-poker","version":1,"answers":[{"at":"x"}]}'])(
  'refuses the file %j and keeps what was there', (file) => {
    addAnswer(answer());
    const before = loadProgress();
    expect(() => importProgress(file)).toThrow(ImportError);
    expect(loadProgress()).toEqual(before);
  });

test('a mistake comes back until it is answered right', () => {
  const wrong = answer({ grade: 'grave' });
  expect(mistakes([wrong], [table]).map((s) => s.hand)).toEqual([A5s]);
  expect(mistakes([wrong, answer({ grade: 'erro' })], [table]).length).toBe(1);
  expect(mistakes([wrong, answer({ grade: 'certo', action: 'fold' })], [table])).toEqual([]);
  expect(mistakes([answer({ grade: 'imprecisao' })], [table])).toEqual([]);
});

test('a scenario that left the pack is skipped among mistakes but still counts', () => {
  const gone = answer({ tableId: 'bolha-999' });
  const goneNode = answer({ nodeId: 0 });
  expect(mistakes([gone, goneNode], [table])).toEqual([]);
  expect(summarize([gone, goneNode], [table]).total.hands).toBe(2);
});

test('summary: hands, share right and average cost, in total and by group', () => {
  const s = summarize([
    answer({ grade: 'certo', costPrize: 0 }),
    answer({ grade: 'imprecisao', costPrize: 0.02 }),
    answer({ grade: 'erro', costPrize: 0.1 }),
    answer({ grade: 'certo', costPrize: 0 }),
  ], [table]);
  expect(s.total.hands).toBe(4);
  expect(s.total.right).toBeCloseTo(0.5, 9);
  expect(s.total.averageCost).toBeCloseTo(0.03, 9);
  expect(s.byPosition.map((g) => [g.label, g.hands])).toEqual([['BB', 4]]);
  expect(s.byStack.map((g) => [g.label, g.hands])).toEqual([['10 a 15bb', 4]]);
  expect(s.byMoment.map((g) => [g.label, g.hands])).toEqual([['Bolha', 4]]);
  expect(summarize([], [table]).total).toEqual({ label: 'Total', hands: 0, right: 0, averageCost: 0 });
});
