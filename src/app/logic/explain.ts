import type { Moment } from '../../shared/table.ts';
import { chips, percent, prize, stack } from './format.ts';
import { NEGLIGIBLE_PCT, gradeAction } from './grade.ts';
import type { Action, Spot } from './types.ts';

/** Why losing chips hurts more than winning them helps, at each moment. */
const PRESSURE: Record<Moment, string> = {
  inicio: 'Em torneio, as fichas que você perde valem um pouco mais do que as que você ganha.',
  meio: 'Em torneio, as fichas que você perde valem mais do que as que você ganha.',
  perto: 'Perto da bolha, cair agora custa mais do que dobrar te dá.',
  bolha: 'Na bolha, cair agora custa mais do que dobrar te dá.',
  itm: 'Dentro do ITM, cada jogador que cai antes de você vale dinheiro, então arriscar tudo sai mais caro.',
  final: 'Na mesa final, cada posição paga mais, então cair agora custa mais do que dobrar te dá.',
};

/** Two chances side by side, with one decimal when they would look the same. */
function pair(a: number, b: number): [string, string] {
  const digits = percent(a) === percent(b) ? 1 : 0;
  return [percent(a, digits), percent(b, digits)];
}

/** Ready-made sentences filled with the numbers of the calculation. */
export function explain(s: Spot, action: Action): string[] {
  const { spot, hand, node } = s;
  const ev = spot.evPrize[hand];
  const evChips = spot.evChips[hand];
  const equity = spot.equity[hand];
  const { disagree } = gradeAction(s, action);
  const play = node.allIns.length > 0 ? 'call' : 'all-in';
  const out: string[] = [];

  if (disagree && ev < 0) {
    out.push(`Em fichas o ${play} daria lucro (${chips(evChips)}), mas em prêmio ele perde (${prize(ev)}).`, PRESSURE[s.table.info.moment]);
  } else if (disagree) {
    out.push(`Em fichas o ${play} perderia (${chips(evChips)}), mas em prêmio ele compensa (${prize(ev)}).`);
  }

  if (node.allIns.length === 0) {
    out.push(
      `Todos foldam ${percent(spot.allFold[hand])} das vezes, e você leva os ${stack(spot.potChips)} do pote sem disputa.`,
      `Quando alguém paga, você ganha ${percent(equity)} das vezes.`,
    );
  } else if (node.allIns.length === 1) {
    const [need, have] = pair(spot.needPrize, equity);
    const last = node.seat === s.table.info.stacks.length - 1;
    if (last || equity > spot.needPrize === ev > 0) {
      out.push(
        ev > 0
          ? `Você precisa de ${need} de chance de ganhar e tem ${have} contra as mãos dele.`
          : `Você precisava de ${need} de chance de ganhar e tem ${have} contra as mãos dele.`,
      );
    } else {
      out.push(`Você tem ${have} de chance contra as mãos dele e precisaria de ${need}, mas ainda falta gente para falar, e isso muda a conta.`);
    }
  } else {
    out.push(`Contra os dois all-ins, sua chance de ganhar é de ${percent(equity)}.`);
  }

  if ((100 * Math.abs(ev)) / spot.potPrize <= NEGLIGIBLE_PCT) {
    out.push('As duas jogadas rendem quase a mesma coisa aqui, então as duas valem como certas.');
  } else if (!disagree && node.allIns.length !== 1) {
    out.push(ev > 0 ? `Somando tudo, o ${play} rende ${prize(ev)} a mais que o fold.` : `Isso não paga o risco: o ${play} rende ${prize(ev)} em relação ao fold.`);
  }
  return out;
}
