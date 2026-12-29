import { useCallback, useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { addStreetAnswer, optionName, review, total, value, type Review } from '../logic/coach.ts';
import {
  SCENARIOS, act, begin, forced, handDealer, winners,
  type Deal, type Decision, type Option, type Seat, type Solved, type State,
} from '../logic/hand.ts';
import type { Grade } from '../logic/types.ts';
import { HandTable, still } from '../parts/HandTable.tsx';

const TITLE: Record<Grade, string> = { certo: 'Certo', imprecisao: 'Imprecisão', erro: 'Erro', grave: 'Erro grave' };
const STREET = { 3: 'Flop', 4: 'Turn', 5: 'River' } as const;
const PAUSE = 1000;

/** A decision already taken, with the table as it was. */
interface Played { before: State; decision: Decision; r: Review }

function Coach({ p, hero }: { p: Played; hero: Seat }) {
  return (
    <>
      <table className="options">
        <thead><tr><th scope="col">Jogada</th><th scope="col">Rende</th><th scope="col">Solver faz</th></tr></thead>
        <tbody>
          {p.decision.o.map((o, i) => (
            <tr key={i} className={`${o === p.r.best ? 'top' : ''} ${o === p.r.chosen ? 'yours' : ''}`}>
              <th scope="row">{optionName(o, p.before, hero)}{o === p.r.chosen && <small>você</small>}</th>
              <td>{value(o[2])}</td>
              <td><span className="often" style={{ '--w': `${o[3]}%` } as CSSProperties}>{o[3]}%</span></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="coach">
        {p.r.lines.map((l) => <p key={l.title}><b>{l.title}</b> {l.text}</p>)}
        <details>
          <summary>Como ler a tabela</summary>
          <p>
            “Rende” é o lucro médio daqui até o fim da mão. O fold vale sempre zero, porque o que já está no pote não é
            mais seu. “Solver faz” é a frequência de cada jogada com esta mão exata.
          </p>
        </details>
      </div>
    </>
  );
}

function Heading({ p, street }: { p: Played; street?: string }) {
  return (
    <h2>
      {street ? `${street}: ${TITLE[p.r.grade].toLowerCase()}` : TITLE[p.r.grade]}
      {p.r.grade !== 'certo' && <small> custou {value(p.r.cost).slice(1)}</small>}
    </h2>
  );
}

/** A decision of the hand that just ended, over the table. */
function Replay({ p, hero, onClose }: { p: Played; hero: Seat; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!box.current!.open) box.current!.showModal();
    // Reading starts at the top, not at the first thing that takes focus.
    back.current!.focus({ preventScroll: true });
    box.current!.scrollTop = 0;
  }, []);
  const close = () => box.current!.close();
  return (
    <dialog ref={box} className={`verdict ${p.r.grade}`} aria-label={`Revisão do ${STREET[p.before.street].toLowerCase()}`} onClose={onClose} onClick={(e: MouseEvent) => e.target === box.current && close()}>
      <Heading p={p} street={STREET[p.before.street]} />
      <Coach p={p} hero={hero} />
      <div className="actions one"><button className="primary" ref={back} onClick={close}>Voltar para a mesa</button></div>
    </dialog>
  );
}

/** "Apostar 2bb": the verb big, the amount under it. */
function OptionButton({ o, state, hero, onClick }: { o: Option; state: State; hero: Seat; onClick: () => void }) {
  const name = optionName(o, state, hero);
  const [verb, ...rest] = name.replace(' para ', ' ').split(' ');
  const share = o[0] === 'B' ? `, ${Math.round((100 * o[1]) / total(state))}%` : '';
  return (
    <button className={o[0] === 'F' || o[0] === 'X' ? 'fold' : 'allin'} aria-label={name + (share && `${share} do pote`)} onClick={onClick}>
      {verb}{rest.length > 0 && <small>{rest.join(' ')}{share}</small>}
    </button>
  );
}

export function Streets({ onExit }: { onExit: () => void }) {
  const dealer = useRef<Awaited<ReturnType<typeof handDealer>> | null>(null);
  const [hand, setHand] = useState<{ n: number; solved: Solved; deal: Deal } | null>(null);
  const [state, setState] = useState<State | null>(null);
  const [played, setPlayed] = useState<Played[]>([]);
  const [replay, setReplay] = useState<Played | null>(null);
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
  const street = reading && latest ? latest.before.street : over && state.end === 'showdown' ? 5 : state.street;
  const board = [...solved.flop, ...cards.r].slice(0, street);
  const decision = !state.end && !reading && state.tree && !Array.isArray(state.tree) && state.tree.o.length > 1 ? state.tree : null;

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

  return (
    <main className={`street-play ${reading ? 'reading' : over ? 'over' : ''}`}>
      <section className="room" aria-label="Mesa">
        <header>
          <h1 className="sr">{over ? 'Fim da mão' : STREET[street]}</h1>
          <p className="streets-row" aria-hidden="true">{([3, 4, 5] as const).map((s) => <span key={s} className={s === street ? 'now' : ''}>{STREET[s]}</span>)}</p>
          <button className="link" onClick={onExit}>Sair</button>
          <p className="story"><strong>{scenario.name}</strong> {scenario.story} Valores em fichas, sem ICM.</p>
        </header>
        <HandTable key={hand.n} scenario={scenario} state={state} deal={cards} board={board} turn={decision !== null} over={over} won={won} />
      </section>

      {reading && latest ? (
        <section key={played.length} className={`verdict ${latest.r.grade}`} aria-label="Resultado">
          <Heading p={latest} />
          <Coach p={latest} hero={hero} />
          {unsaved && <p className="notice">O aparelho não deixou salvar esta resposta. Libere espaço para o progresso continuar.</p>}
          <div className="actions one"><button className="primary" ref={next} onClick={resume}>{state.end ? 'Ver o fim da mão' : 'Continuar a mão'}</button></div>
        </section>
      ) : over ? (
        <section className="decide" aria-label="Resumo da mão">
          {won === null && <p><b>A mão para aqui.</b> O solver quase nunca joga assim, então daqui para a frente os números não seriam confiáveis.</p>}
          <div className="grades">
            {played.map((p, i) => (
              <button key={i} className={p.r.grade} aria-label={`Rever ${STREET[p.before.street].toLowerCase()}: ${optionName(p.r.chosen, p.before, hero)}, ${TITLE[p.r.grade].toLowerCase()}`} onClick={() => setReplay(p)}>
                {STREET[p.before.street]}<small>{TITLE[p.r.grade]}</small>
              </button>
            ))}
          </div>
          <button className="primary" ref={next} onClick={() => void deal()}>Próxima mão</button>
        </section>
      ) : decision ? (
        <section className="decide" aria-label="Sua decisão">
          <div className={`actions n${decision.o.length}`}>
            {decision.o.map((o, i) => <OptionButton key={i} o={o} state={state} hero={hero} onClick={() => decide(o)} />)}
          </div>
        </section>
      ) : (
        <section className="decide" aria-label="Andamento">
          <p className="waiting" role="status">{Array.isArray(state.tree) ? `Vez do ${scenario.seats[foe]}` : 'Aqui o BB sempre dá check'}</p>
        </section>
      )}
      {replay && <Replay p={replay} hero={hero} onClose={() => setReplay(null)} />}
    </main>
  );
}
