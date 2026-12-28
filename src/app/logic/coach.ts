import { percent, stack } from './format.ts';
import type { Decision, Option, Seat, State } from './hand.ts';
import type { Grade } from './types.ts';

/** Cost in % of the pot. Wider than in all-in or fold: these values carry the solver's own small error. */
export const LIMITS: [number, Grade][] = [[1, 'certo'], [3, 'imprecisao'], [8, 'erro']];
/** A play the solver itself makes this often (%) with the hand is right. */
export const MIXED = 15;

const bb = (x: number) => stack(x / 100);
/** With sign and two decimals: the options are often close. */
export function value(x: number): string {
  const n = Math.abs(x) / 100;
  if (n < 0.005) return '0bb';
  return `${x > 0 ? '+' : '−'}${n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}bb`;
}

export const total = (s: State): number => s.pot + s.bets[0] + s.bets[1];

export function optionName([code, amount]: Option, s: State, hero: Seat): string {
  switch (code) {
    case 'F': return 'Fold';
    case 'X': return 'Check';
    case 'C': return `Call ${bb(s.bets[1 - hero] - s.bets[hero])}`;
    case 'B': return `Apostar ${bb(amount)}`;
    case 'R': return `Raise para ${bb(amount)}`;
    case 'A': return `All-in ${bb(amount)}`;
  }
}

export interface Line { title: string; text: string }
export interface Review {
  grade: Grade;
  best: Option;
  chosen: Option;
  /** In 1/100 bb. */
  cost: number;
  lines: Line[];
}

export function review(s: State, d: Decision, hero: Seat, chosen: Option): Review {
  const best = d.o.reduce((a, b) => (b[2] > a[2] ? b : a));
  const cost = best[2] - chosen[2];
  const pct = (100 * cost) / total(s);
  const grade = chosen[3] >= MIXED ? 'certo' : (LIMITS.find(([limit]) => pct <= limit)?.[1] ?? 'grave');
  return { grade, best, chosen, cost, lines: coach(s, d, hero, best, chosen) };
}

const isBet = (o: Option) => o[0] === 'B' || o[0] === 'R' || o[0] === 'A';

/** What the numbers of this decision mean. Every figure is the solver's, or plain arithmetic on the pot. */
function coach(s: State, d: Decision, hero: Seat, best: Option, chosen: Option): Line[] {
  const out: Line[] = [];
  const pot = total(s);
  const toCall = s.bets[1 - hero] - s.bets[hero];
  const call = d.o.find((o) => o[0] === 'C');
  const fold = d.o.find((o) => o[0] === 'F');

  if (call && toCall > 0) {
    const need = toCall / (pot + toCall);
    const moreBets = s.street < 5 && s.behind[hero] > toCall && s.behind[1 - hero] > 0;
    const enough = d.q / 100 >= need, pays = call[2] > 0;
    const verdict =
      enough === pays ? (pays ? `Passa do preço, e o call dá lucro: ${value(call[2])}.` : `Não chega no preço, e o call não dá lucro: ${value(call[2])}.`)
      : !moreBets ? `Fica em cima do preço, e o call quase empata: ${value(call[2])}.`
      : pays ? `Fica abaixo do preço, mas ainda há apostas pela frente: quando a mão melhora, você ganha mais do que está no pote agora. O call rende ${value(call[2])}.`
      : `Passa do preço, mas ele ainda pode apostar nas próximas cartas e te tirar do pote antes do fim. O call rende ${value(call[2])}.`;
    out.push(
      { title: `Preço do call: ${percent(need)}`, text: `Você paga ${bb(toCall)} por um pote que fica com ${bb(pot + toCall)}. Para empatar, precisa ganhar ${percent(need)} das vezes. Isso é o pot odds.` },
      { title: `Sua chance: ${d.q}%`, text: `É quanto esta mão ganha contra tudo que ele ainda pode ter. ${verdict}` },
    );
    if (fold && s.bets[hero] === 0) {
      out.push({
        title: `Fold com ${fold[4]}% das mãos`,
        text: `É quanto se folda aqui, somando todas as mãos que você teria. A regra simples para não ser explorado é não passar de ${percent(toCall / pot)}. ${fold[4] / 100 > toCall / pot ? 'Aqui o solver passa: a regra é só um ponto de partida, porque não olha a força das mãos dele.' : 'Aqui o solver fica dentro dela.'}`,
      });
    }
  } else {
    const side = d.r >= 55 ? 'no geral, a vantagem é sua' : d.r <= 45 ? 'no geral, a vantagem é dele' : 'no geral, está equilibrado';
    out.push({
      title: `Sua chance: ${d.q}%`,
      text: `É quanto esta mão ganha contra tudo que ele ainda pode ter. Somando todas as mãos que você teria aqui, a chance é de ${d.r}%: ${side}.`,
    });
  }

  const bet = [chosen, best].find((o) => isBet(o) && o[6] !== undefined);
  if (bet) {
    const risk = bet[1] - s.bets[hero];
    const need = risk / (pot + risk), folds = bet[6]!;
    out.push({
      title: `Ele folda ${folds}%`,
      text: `Contra ${bet[0] === 'A' ? 'o all-in' : bet[0] === 'R' ? 'o raise' : 'a aposta'} de ${bb(bet[1])}, você arrisca ${bb(risk)} para levar ${bb(pot)}. Um blefe sem chance nenhuma se paga com ${percent(need)} de fold. ${
        folds / 100 > need ? 'Ele folda mais do que isso, então só o fold já dá lucro.' : 'Ele não folda mais do que isso, então você também precisa ganhar algumas vezes quando ele paga.'
      }`,
    });
  }

  const often = d.o.filter((o) => o[3] >= MIXED).sort((a, b) => b[3] - a[3]);
  if (often.length > 1) {
    out.push({
      title: 'Aqui o solver mistura',
      text: `Com esta mão ele alterna: ${often.map((o) => `${optionName(o, s, hero)} em ${o[3]}%`).join(', ')}. Elas rendem quase o mesmo, e alternar deixa você mais difícil de ler.`,
    });
  } else if (best[0] === 'X') {
    out.push({
      title: 'Por que check',
      text: d.q >= 65
        ? 'Sua mão está na frente, mas aqui apostar rende menos. O check mantém no pote as mãos piores dele.'
        : 'Apostar aqui põe mais fichas no pote e rende menos. O check mantém o pote pequeno.',
    });
  } else if (isBet(best)) {
    out.push(
      d.q >= 60 ? { title: 'Aposta por valor', text: 'Você está na frente na maior parte das vezes. O lucro vem de mãos piores que pagam.' }
      : d.q <= 35 ? { title: 'Aposta como blefe', text: 'Você ganha pouco se a mão for até o fim. O lucro vem principalmente das vezes em que ele folda.' }
      : { title: 'Aposta com mão média', text: 'Parte do lucro vem dos folds dele, e parte das vezes em que ele paga e você ganha.' },
    );
  }
  return out;
}

const KEY = 'treinador.ruas.v1';
const GRADES: Grade[] = ['certo', 'imprecisao', 'erro', 'grave'];
export interface StreetAnswer { at: number; spot: string; street: 3 | 4 | 5; grade: Grade; cost: number }

export function loadStreetAnswers(): StreetAnswer[] {
  try {
    const x: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(x) ? x.filter((a) => a && [3, 4, 5].includes(a.street) && GRADES.includes(a.grade) && Number.isFinite(a.cost)) : [];
  } catch {
    return [];
  }
}

/** False when the device refused to save. */
export function addStreetAnswer(a: StreetAnswer): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify([...loadStreetAnswers(), a]));
    return true;
  } catch {
    return false;
  }
}
