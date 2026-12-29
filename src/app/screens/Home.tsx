import { useMemo, useState } from 'react';
import type { PackTable } from '../../shared/pack.ts';
import { MOMENTS, seatNames, type Moment } from '../../shared/table.ts';
import type { Filter } from '../logic/draw.ts';
import { percent } from '../logic/format.ts';
import { useOfflineReady } from '../logic/offline.ts';
import { MOMENT_NAMES, STACK_RANGES, loadProgress, mistakes, summarize } from '../logic/progress.ts';
import { Card } from '../parts/Cards.tsx';
import { ChipStack } from '../parts/Chips.tsx';

interface Props {
  tables: PackTable[];
  onPlay: (f: Filter) => void;
  onStreets: () => void;
  onMistakes: () => void;
  onProgress: () => void;
  onAbout: () => void;
}

const SCENE = [Array(9).fill(25), Array(12).fill(5), Array(6).fill(1)];

function Choices({ title, options, chosen, onToggle }: { title: string; options: string[]; chosen: string[]; onToggle: (x: string) => void }) {
  return (
    <fieldset>
      <legend>{title}</legend>
      <div className="choices">
        {options.map((o) => (
          <label key={o}>
            <input type="checkbox" checked={chosen.includes(o)} onChange={() => onToggle(o)} />
            <span>{o}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Home({ tables, onPlay, onStreets, onMistakes, onProgress, onAbout }: Props) {
  const offline = useOfflineReady();
  const [choosing, setChoosing] = useState(false);
  const [moments, setMoments] = useState<string[]>([]);
  const [positions, setPositions] = useState<string[]>([]);
  const [stack, setStack] = useState<string>('');
  const { total, open } = useMemo(() => {
    const answers = loadProgress();
    return { total: summarize(answers, tables).total, open: mistakes(answers, tables).length };
  }, [tables]);

  const toggle = (set: typeof setMoments) => (x: string) => set((old) => (old.includes(x) ? old.filter((o) => o !== x) : [...old, x]));
  const filter = (): Filter => ({
    moments: moments.length ? MOMENTS.filter((m: Moment) => moments.includes(MOMENT_NAMES[m])) : undefined,
    positions: positions.length ? positions : undefined,
    stack: STACK_RANGES.find((r) => r.label === stack)?.range,
  });

  return (
    <main className="page home">
      <div className="scene" aria-hidden="true">
        <div className="far-rail"><div className="baize" /></div>
        <ChipStack cols={SCENE} />
        <div className="fan">
          <Card card={51} />
          <Card card={46} />
        </div>
      </div>
      <h1>Qual é a sua jogada?</h1>
      <p>Você vê a mesa e decide. O treinador mostra quanto cada opção rende e explica os números.</p>

      <button className="primary" onClick={onStreets}>Flop, turn e river<small>Decida em cada street, contra um adversário</small></button>
      <button className="primary light" onClick={() => onPlay({})}>Jogar all-in ou fold<small>Stacks curtos, com ICM</small></button>
      <button className="secondary" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>Escolher situação de all-in</button>
      {choosing && (
        <section className="panel" aria-label="Escolher situação">
          <Choices title="Momento do torneio" options={MOMENTS.map((m) => MOMENT_NAMES[m])} chosen={moments} onToggle={toggle(setMoments)} />
          <Choices title="Sua posição" options={seatNames(9)} chosen={positions} onToggle={toggle(setPositions)} />
          <fieldset>
            <legend>Stack efetivo</legend>
            <div className="choices">
              {['Qualquer', ...STACK_RANGES.map((r) => r.label)].map((label) => (
                <label key={label}>
                  <input type="radio" name="stack" checked={(stack || 'Qualquer') === label} onChange={() => setStack(label)} />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <p className="hint">Sem marcar nada, vale tudo.</p>
          <button className="primary" onClick={() => onPlay(filter())}>Treinar essa situação</button>
        </section>
      )}
      <button className="secondary" onClick={onMistakes}>Meus erros de all-in ou fold{open > 0 && ` (${open})`}</button>

      <nav>
        <button className="link" onClick={onProgress}>
          {total.hands > 0 ? `Progresso: ${total.hands} ${total.hands === 1 ? 'mão' : 'mãos'}, ${percent(total.right)} certas` : 'Progresso'}
        </button>
        <button className="link" onClick={onAbout}>Como calculamos</button>
      </nav>
      {offline && <p className="hint">Pronto para usar sem internet.</p>}
    </main>
  );
}
