import { useCallback, useEffect, useMemo, useState } from 'react';
import type { PackTable } from '../shared/pack.ts';
import { drawSpot, type Filter } from './logic/draw.ts';
import { loadTables } from './logic/packs.ts';
import { loadProgress, mistakes } from './logic/progress.ts';
import type { Spot } from './logic/types.ts';
import { ChipStack } from './parts/Chips.tsx';
import { About } from './screens/About.tsx';
import { Gate } from './screens/Gate.tsx';
import { Home } from './screens/Home.tsx';
import { Play } from './screens/Play.tsx';
import { Progress } from './screens/Progress.tsx';
import { Streets } from './screens/Streets.tsx';

type Screen =
  | { name: 'home' }
  | { name: 'play'; next: () => Spot | null; whenEmpty: string }
  | { name: 'streets' }
  | { name: 'progress' }
  | { name: 'about' };

/** Mistakes in order, moving on to a different one while there is more than one left. */
function mistakeDealer(tables: PackTable[]): () => Spot | null {
  let turn = 0;
  return () => {
    const open = mistakes(loadProgress(), tables);
    return open.length > 0 ? open[turn++ % open.length] : null;
  };
}

export function App() {
  const [allowed, setAllowed] = useState(false);
  const [tables, setTables] = useState<PackTable[] | null>(null);
  const [loaded, setLoaded] = useState(0);
  const [failed, setFailed] = useState(false);
  const [screen, setScreen] = useState<Screen>({ name: 'home' });

  const load = useCallback(() => {
    setFailed(false);
    setLoaded(0);
    loadTables(setLoaded).then(setTables, () => setFailed(true));
  }, []);
  useEffect(load, [load]);

  // The phone's back gesture leaves the current screen instead of closing the app.
  const open = useCallback((s: Screen) => {
    history.pushState({ inside: true }, '');
    setScreen(s);
  }, []);
  const home = useCallback(() => {
    if (history.state?.inside) history.back();
    setScreen({ name: 'home' });
  }, []);
  useEffect(() => {
    const back = () => setScreen({ name: 'home' });
    addEventListener('popstate', back);
    return () => removeEventListener('popstate', back);
  }, []);

  const start = useMemo(
    () => ({
      random: (filter: Filter) =>
        open({ name: 'play', next: () => drawSpot(tables!, filter, Math.random), whenEmpty: 'Nenhum cenário com esses filtros. Marque mais opções e tente de novo.' }),
      mistakes: () =>
        open({ name: 'play', next: mistakeDealer(tables!), whenEmpty: 'Nenhum erro para repetir. Jogue mais mãos: as que você errar aparecem aqui até você acertar.' }),
    }),
    [tables, open],
  );

  if (!allowed) return <Gate onConfirm={() => setAllowed(true)} />;
  if (failed) {
    return (
      <main className="page center">
        <h1>Não consegui carregar os cenários</h1>
        <p>Na primeira vez o app precisa de internet. Depois ele funciona sem.</p>
        <button className="primary" onClick={load}>Tentar de novo</button>
      </main>
    );
  }
  if (!tables) {
    return (
      <main className="page center">
        <div className="loading" aria-hidden="true"><ChipStack cols={[Array(1 + Math.round(loaded * 11)).fill(1)]} /></div>
        <h1>Carregando os cenários</h1>
        <progress value={loaded} max={1} aria-label="Carregando" />
      </main>
    );
  }
  switch (screen.name) {
    case 'home':
      return (
        <Home
          tables={tables}
          onPlay={start.random}
          onStreets={() => open({ name: 'streets' })}
          onMistakes={start.mistakes}
          onProgress={() => open({ name: 'progress' })}
          onAbout={() => open({ name: 'about' })}
        />
      );
    case 'play':
      return <Play next={screen.next} whenEmpty={screen.whenEmpty} onExit={home} />;
    case 'streets':
      return <Streets onExit={home} />;
    case 'progress':
      return <Progress tables={tables} onExit={home} />;
    case 'about':
      return <About onExit={home} />;
  }
}
