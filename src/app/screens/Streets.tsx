import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { addStreetAnswer, optionName, review, total, value, type Review } from '../logic/coach.ts';
import { stack } from '../logic/format.ts';
import {
  SCENARIOS, act, begin, forced, handDealer, winners,
  type Code, type Deal, type Decision, type Option, type Seat, type Solved, type State,
} from '../logic/hand.ts';
import type { Grade } from '../logic/types.ts';
import { Felt, type FeltPile } from '../parts/Felt.tsx';

const TITLE: Record<Grade, string> = { certo: 'Certo', imprecisao: 'Imprecisão', erro: 'Erro', grave: 'Erro grave' };
const STREET = { 3: 'Flop', 4: 'Turn', 5: 'River' } as const;
const DONE: Record<Code, string> = { F: 'fold', X: 'check', C: 'call', B: 'aposta', R: 'raise', A: 'all-in' };
const PAUSE = 1000;
const still = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** A decision already taken, with the table as it was. */
interface Played { before: State; decision: Decision; r: Review }

function Coach({ p, hero }: { p: Played; hero: Seat }) {
  return (
    <>
      <table className="options">
        <thead><tr><th scope="col">Jogada</th><th scope="col">Rende</th><th scope="col">O solver faz</th></tr></thead>
        <tbody>
          {p.decision.o.map((o, i) => (
            <tr key={i} className={`${o === p.r.best ? 'top' : ''} ${o === p.r.chosen ? 'yours' : ''}`}>
              <th scope="row">{optionName(o, p.before, hero)}{o === p.r.chosen && <small>sua jogada</small>}</th>
              <td>{value(o[2])}</td>
              <td><span className="often" style={{ '--w': `${o[3]}%` } as CSSProperties}>{o[3]}%</span></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="coach">
        {p.r.lines.map((l) => <p key={l.title}><b>{l.title}</b>{l.text}</p>)}
        <details>
          <summary>Como ler a tabela</summary>
          <p>
            “Rende” é o lucro médio daqui até o fim da mão. O fold vale sempre zero, porque o que já está no pote não é
            mais seu. “O solver faz” é a frequência de cada jogada com esta mão exata.
          </p>
        </details>
      </div>
    </>
  );
}

export function Streets({ onExit }: { onExit: () => void }) {
  const dealer = useRef<Awaited<ReturnType<typeof handDealer>> | null>(null);
  const [hand, setHand] = useState<{ n: number; solved: Solved; deal: Deal } | null>(null);
  const [state, setState] = useState<State | null>(null);
  const [played, setPlayed] = useState<Played[]>([]);
  const [reading, setReading] = useState(false); // the hand waits while the player reads about a decision
  const [failed, setFailed] = useState(false);
  const [unsaved, setUnsaved] = useState(false);
  const busy = useRef(false); // set at once: a second tap may come before the screen changes
  const next = useRef<HTMLButtonElement>(null);

  const deal = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setFailed(false);
    try {
      dealer.current ??= await handDealer(Math.random);
      const h = await dealer.current();
      setHand((old) => ({ n: (old?.n ?? 0) + 1, ...h }));
      setState(begin(SCENARIOS[h.solved.spot], h.deal));
      setPlayed([]);
    } catch {
      setFailed(true);
    }
    busy.current = false;
  }, []);
  useEffect(() => void deal(), [deal]);

  useEffect(() => {
    const after = state && hand && !reading ? forced(state, hand.deal.h) : null;
    if (!after) return;
    const t = setTimeout(() => setState(after), still() ? 0 : PAUSE);
    return () => clearTimeout(t);
  }, [state, hand, reading]);
  useEffect(() => next.current?.focus({ preventScroll: true }), [reading, state?.end]);

  if (failed) {
    return (
      <main className="page center">
        <h1>Não consegui carregar a mão</h1>
        <p>Na primeira vez este modo precisa de internet.</p>
        <button className="primary" onClick={() => void deal()}>Tentar de novo</button>
        <button className="secondary" onClick={onExit}>Voltar</button>
      </main>
    );
  }
  if (!hand || !state) return <main className="page center"><p>Embaralhando.</p></main>;

  const { solved, deal: cards } = hand;
  const scenario = SCENARIOS[solved.spot];
  const hero = cards.h, foe = (1 - hero) as Seat;
  const over = state.end !== null && !reading;
  const won = over ? winners(state, cards, solved.flop) : null;
  const latest = played.at(-1);
  // The next card waits until the player has read about the decision that brought it.
  const street = reading && latest ? latest.before.street : state.street;
  const board = [...solved.flop, ...cards.r].slice(0, over && state.end === 'showdown' ? 5 : street);
  const decision = !state.end && !reading && state.tree && !Array.isArray(state.tree) && state.tree.o.length > 1 ? state.tree : null;
  const place = (seat: Seat) => (seat === hero ? 0 : 1);

  const decide = (o: Option) => {
    if (!decision || busy.current) return;
    busy.current = true;
    const r = review(state, decision, hero, o);
    setUnsaved(!addStreetAnswer({ at: Date.now(), spot: solved.spot, street: state.street, grade: r.grade, cost: r.cost }));
    setPlayed((p) => [...p, { before: state, decision, r }]);
    setState(act(state, hero, o[0], o[1], o[5]));
    setReading(true);
  };
  const resume = () => {
    busy.current = false;
    setReading(false);
  };

  const piles = ([0, 1] as Seat[]).flatMap((s): FeltPile[] => {
    const wonBy = won ? place(won[s % won.length]) : undefined;
    const pile = (key: string, amount: number, spot: FeltPile['spot'], more: Partial<FeltPile> = {}): FeltPile[] =>
      amount > 0 ? [{ key: `${key}-${s}`, place: place(s), amount: amount / 100, spot, ...more }] : [];
    return [
      ...pile('home', state.behind[s], 'home'),
      ...pile(`bet-${state.street}-${state.bets[s]}`, state.bets[s], 'bet', { pushed: true, wonBy }),
      ...pile('pot', state.pot / 2, 'pot', { wonBy }),
    ];
  });
  const stateOf = (s: Seat): string => {
    const last = state.last[s];
    if (last) return DONE[last];
    return s === hero && decision ? 'sua vez' : 'esperando';
  };

  return (
    <main className="play streets">
      <section className="table-area" aria-label="Mesa">
        <header>
          <div className="situation">
            <h1>{over ? 'Fim da mão' : STREET[street]}</h1>
            <p><strong>{scenario.name}</strong><br />{scenario.story}</p>
          </div>
          <button className="link" onClick={onExit}>Sair</button>
        </header>
        <p className="facts">Você é o {scenario.seats[hero]} e fala {hero === 0 ? 'primeiro' : 'por último'}. Valores em fichas, sem ICM.</p>
        <Felt
          hand={String(hand.n)}
          phase={reading || over}
          button={scenario.button === null ? null : place(scenario.button)}
          seats={[hero, foe].map((s) => ({
            place: place(s), name: scenario.seats[s], stack: stack(state.behind[s] / 100), state: stateOf(s),
            look: state.folded === s ? 'folded' : state.last[s] === 'A' ? 'in' : 'waiting',
            winner: won?.includes(s), cards: s === hero ? cards.c : over ? cards.v : 'back',
          }))}
          piles={piles}
          board={board}
          slots
          label={`Pote ${stack(total(state) / 100)}`}
        />
      </section>

      {reading && latest ? (
        <section key={played.length} className={`verdict ${latest.r.grade}`} aria-label="Resultado">
          <h2>{TITLE[latest.r.grade]}{latest.r.grade !== 'certo' && <small> custou {value(latest.r.cost).slice(1)}</small>}</h2>
          <p className="best">Rende mais: <strong>{optionName(latest.r.best, latest.before, hero)}</strong></p>
          <Coach p={latest} hero={hero} />
          {unsaved && <p className="notice">O aparelho não deixou salvar esta resposta. Libere espaço para o progresso continuar.</p>}
          <div className="actions one"><button className="primary" ref={next} onClick={resume}>{state.end ? 'Ver o fim da mão' : 'Continuar a mão'}</button></div>
        </section>
      ) : over ? (
        <section className="verdict summary" aria-label="Resumo da mão">
          <h2>{won === null ? 'A mão para aqui' : won.length > 1 ? 'Empate' : won[0] === hero ? 'Você levou o pote' : `${scenario.seats[foe]} levou o pote`}</h2>
          {won === null && <p>O solver quase nunca escolhe essa jogada, então daqui para a frente os números dele não seriam confiáveis.</p>}
          <p>Quem leva o pote não muda as notas. Toque numa street para rever.</p>
          {played.map((p, i) => (
            <details key={i} className={`step ${p.r.grade}`}>
              <summary><b>{STREET[p.before.street]}</b> {optionName(p.r.chosen, p.before, hero)} <span>{TITLE[p.r.grade]}</span></summary>
              <Coach p={p} hero={hero} />
            </details>
          ))}
          <div className="actions one"><button className="primary" ref={next} onClick={() => void deal()}>Próxima mão</button></div>
        </section>
      ) : decision ? (
        <section className="decide" aria-label="Sua decisão">
          <div className={`actions many n${decision.o.length}`}>
            {decision.o.map((o, i) => (
              <button key={i} className={o[0] === 'F' || o[0] === 'X' ? 'fold' : 'allin'} onClick={() => decide(o)}>
                {optionName(o, state, hero)}
                {o[0] === 'B' && <small>{Math.round((100 * o[1]) / total(state))}% do pote</small>}
              </button>
            ))}
          </div>
        </section>
      ) : (
        <section className="decide" aria-label="Andamento">
          <p className="hint" role="status">{Array.isArray(state.tree) ? `Vez do ${scenario.seats[foe]}.` : 'Aqui o BB sempre dá check.'}</p>
        </section>
      )}
    </main>
  );
}
