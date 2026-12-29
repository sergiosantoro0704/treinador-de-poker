// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { loadStreetAnswers } from '../src/app/logic/coach.ts';
import { Streets } from '../src/app/screens/Streets.tsx';

const file = 'btn-bb-20-KcTs5c.json';
const numbers = (s: string) => Number(s.replace('bb', '').replace(',', '.'));

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('matchMedia', () => ({ matches: true })); // no animation: every step is at once
  vi.stubGlobal('fetch', async (url: string) =>
    new Response(String(url).endsWith('index.json') ? JSON.stringify({ files: [file] }) : readFileSync(`public/ruas/${file}`, 'utf8')));
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute('open'); this.dispatchEvent(new Event('close')); };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('hands can be played to the end, the pot is paid, and each street can be reviewed', async () => {
  let a = 3;
  vi.spyOn(Math, 'random').mockImplementation(() => (a = (a * 48271) % 2147483647) / 2147483647);
  render(<Streets onExit={() => {}} />);
  let paid = 0;
  for (let hand = 0; hand < 12; hand++) {
    let answers = 0;
    for (;;) {
      const go = (await screen.findAllByRole('button', { name: /^(continuar a mão|ver o fim da mão|próxima mão|fold|check|call|apostar|raise|all-in)/i })).at(hand % 2 ? -1 : 0)!;
      if (/próxima/i.test(go.textContent!)) break;
      if (!/mão/i.test(go.textContent!)) answers++;
      fireEvent.click(go);
    }
    const stacks = [...document.querySelectorAll('.plate span')].map((e) => numbers(e.textContent!));
    const result = document.querySelector('.result');
    if (result) {
      paid++;
      expect(result.textContent).toMatch(/levou [\d,]+bb|Empate/);
      expect(stacks[0] + stacks[1]).toBeCloseTo(5.9 + 2 * 17.8, 0);
    }
    const reviews = screen.getAllByRole('button', { name: /^rever/i });
    expect(reviews.length).toBe(answers);
    fireEvent.click(reviews[0]);
    const box = screen.getByRole('dialog');
    expect(within(box).getByRole('table')).toBeTruthy();
    fireEvent.click(within(box).getByRole('button', { name: /voltar para a mesa/i }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /próxima mão/i }));
    await screen.findByLabelText(/^sua mão/i);
  }
  expect(paid).toBeGreaterThan(6);
  expect(loadStreetAnswers().length).toBeGreaterThan(11);
});
