// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { App } from '../src/app/App.tsx';
import { loadProgress } from '../src/app/logic/progress.ts';
import { encodePack, type PackTable } from '../src/shared/pack.ts';
import { fakeTable } from './helpers.ts';

function serve(tables: PackTable[]) {
  const bytes = encodePack(tables);
  vi.stubGlobal('fetch', async (url: string) =>
    String(url).endsWith('manifest.json')
      ? new Response(JSON.stringify({ version: 'x', files: [{ moment: 'bolha', path: 'bolha.bin', tables: tables.length, bytes: bytes.length }] }))
      : new Response(bytes.slice()),
  );
}
beforeEach(() => {
  localStorage.clear();
  serve([fakeTable()]);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const button = (name: RegExp) => screen.findByRole('button', { name });
async function enter() {
  render(<App />);
  fireEvent.click(await button(/está fechado/i));
}
async function play() {
  await enter();
  fireEvent.click(await button(/^jogar/i));
  await button(/^fold$/i);
}
const text = () => document.body.textContent!;

test('asks about PokerStars first, and only then lets the player in', async () => {
  render(<App />);
  expect(await screen.findByText(/pokerstars está fechado\?/i)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^jogar/i })).toBeNull();
  fireEvent.click(await button(/está fechado/i));
  expect(await button(/^jogar/i)).toBeTruthy();
});

test('the question shows everything needed to decide', async () => {
  await play();
  const t = text();
  expect(t).toMatch(/bolha/i);
  expect(t).toContain('28 vivos');
  expect(t).toContain('27 pagos');
  expect(t).toMatch(/blinds/i);
  for (const s of ['21bb', '9bb', '34bb', '14bb', '6bb']) expect(t).toContain(s);
  for (const s of ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB']) expect(t).toContain(s);
  expect(screen.getByLabelText(/sua mão/i)).toBeTruthy();
  expect(screen.getByLabelText(/BTN.*all-in/i)).toBeTruthy();
  expect(await button(/^call/i)).toBeTruthy();
});

test('the verdict shows chips, prize and the reason, and warns when they disagree', async () => {
  await play();
  fireEvent.click(await button(/^call/i));
  const verdict = await screen.findByRole('region', { name: /resultado/i });
  const t = verdict.textContent!;
  expect(t).toMatch(/erro grave/i);
  expect(t).toContain('0,21 buy-in');
  expect(t).toContain('+0,4bb');
  expect(t).toContain('49%');
  expect(t).toMatch(/fichas e prêmio discordam/i);
  expect(within(verdict).getByRole('button', { name: /próxima mão/i })).toBeTruthy();
});

test('a double tap counts as one answer', async () => {
  await play();
  const fold = await button(/^fold$/i);
  fireEvent.click(fold);
  fireEvent.click(fold);
  await screen.findByRole('region', { name: /resultado/i });
  expect(loadProgress().length).toBe(1);
  expect(loadProgress()[0]).toMatchObject({ tableId: 'bolha-001', action: 'fold', grade: 'certo' });
});

test('next hand asks again', async () => {
  await play();
  fireEvent.click(await button(/^fold$/i));
  fireEvent.click(await button(/próxima mão/i));
  expect(await button(/^fold$/i)).toBeTruthy();
  expect(screen.queryByRole('region', { name: /resultado/i })).toBeNull();
});

test('above 10bb it says the answer is an approximation; below, it does not', async () => {
  await play();
  expect(text()).toMatch(/aproximação/i);
  cleanup();
  serve([fakeTable({ stacks: [21, 9, 34, 8, 6, 8] })]);
  await play();
  expect(text()).not.toMatch(/aproximação/i);
});

test('the range view marks the right play for all 169 hands', async () => {
  await play();
  fireEvent.click(await button(/^fold$/i));
  fireEvent.click(await button(/ver range/i));
  const grid = await screen.findByRole('table', { name: /range/i });
  expect(within(grid).getAllByRole('cell').length).toBe(169);
  expect(within(grid).getByLabelText(/^AA: fold/i)).toBeTruthy();
});

test('"my mistakes" is empty at first, and says what to do', async () => {
  await enter();
  fireEvent.click(await button(/meus erros/i));
  expect(await screen.findByText(/nenhum erro para repetir/i)).toBeTruthy();
  fireEvent.click(await button(/voltar/i));
  expect(await button(/^jogar/i)).toBeTruthy();
});

test('a mistake comes back in "my mistakes" and leaves once answered right', async () => {
  await play();
  fireEvent.click(await button(/^call/i));
  fireEvent.click(await button(/^sair/i));
  fireEvent.click(await button(/meus erros/i));
  fireEvent.click(await button(/^fold$/i));
  fireEvent.click(await button(/próxima mão/i));
  expect(await screen.findByText(/nenhum erro para repetir/i)).toBeTruthy();
});

test('a filter without scenarios explains itself', async () => {
  await enter();
  fireEvent.click(await button(/escolher situação/i));
  fireEvent.click(await screen.findByRole('checkbox', { name: 'Início' }));
  fireEvent.click(await button(/^treinar/i));
  expect(await screen.findByText(/nenhum cenário com esses filtros/i)).toBeTruthy();
  expect(await button(/voltar/i)).toBeTruthy();
});

test('progress: numbers, and a bad file does not erase them', async () => {
  await play();
  fireEvent.click(await button(/^fold$/i));
  fireEvent.click(await button(/^sair/i));
  fireEvent.click(await button(/progresso/i));
  await waitFor(() => expect(text()).toMatch(/100%/));
  const input = screen.getByLabelText(/importar/i);
  fireEvent.change(input, { target: { files: [new File(['nada'], 'x.json')] } });
  expect(await screen.findByText(/não é um progresso do treinador/i)).toBeTruthy();
  expect(loadProgress().length).toBe(1);
});

test('when the scenarios cannot be loaded, it says so and offers another try', async () => {
  vi.stubGlobal('fetch', async () => new Response('', { status: 404 }));
  await enter();
  expect(await screen.findByText(/não consegui carregar os cenários/i)).toBeTruthy();
  serve([fakeTable()]);
  fireEvent.click(await button(/tentar de novo/i));
  expect(await button(/^jogar/i)).toBeTruthy();
});

test('tells the player once the app can be used without internet', async () => {
  await enter();
  await button(/^jogar/i);
  expect(text()).not.toMatch(/sem internet/i);
  cleanup();
  vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { serviceWorker: { ready: Promise.resolve({}) } }));
  await enter();
  expect(await screen.findByText(/pronto para usar sem internet/i)).toBeTruthy();
});
