import { useMemo, useState, type ChangeEvent } from 'react';
import type { PackTable } from '../../shared/pack.ts';
import { loadStreetAnswers } from '../logic/coach.ts';
import { percent } from '../logic/format.ts';
import { ImportError, exportProgress, importProgress, loadProgress, summarize, type Group } from '../logic/progress.ts';

const cost = (x: number) => x.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });

function Groups({ title, groups }: { title: string; groups: Group[] }) {
  if (groups.length === 0) return null;
  return (
    <table className="groups">
      <caption>{title}</caption>
      <thead>
        <tr><th scope="col">Situação</th><th scope="col">Mãos</th><th scope="col">Certas</th><th scope="col">Custo por mão</th></tr>
      </thead>
      <tbody>
        {groups.map((g) => (
          <tr key={g.label}><th scope="row">{g.label}</th><td>{g.hands}</td><td>{percent(g.right)}</td><td>{cost(g.averageCost)}</td></tr>
        ))}
      </tbody>
    </table>
  );
}

function ByStreet() {
  const answers = useMemo(loadStreetAnswers, []);
  if (answers.length === 0) return null;
  return (
    <table className="groups">
      <caption>Flop, turn e river</caption>
      <thead><tr><th scope="col">Street</th><th scope="col">Decisões</th><th scope="col">Certas</th><th scope="col">Custo médio</th></tr></thead>
      <tbody>
        {([[3, 'Flop'], [4, 'Turn'], [5, 'River']] as const).map(([street, name]) => {
          const mine = answers.filter((a) => a.street === street);
          if (mine.length === 0) return null;
          const mean = mine.reduce((n, a) => n + a.cost, 0) / mine.length / 100;
          return (
            <tr key={street}>
              <th scope="row">{name}</th><td>{mine.length}</td>
              <td>{percent(mine.filter((a) => a.grade === 'certo').length / mine.length)}</td>
              <td>{mean.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}bb</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function Progress({ tables, onExit }: { tables: PackTable[]; onExit: () => void }) {
  const [version, setVersion] = useState(0);
  const [message, setMessage] = useState('');
  const s = useMemo(() => summarize(loadProgress(), tables), [tables, version]);

  const save = () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([exportProgress()], { type: 'application/json' }));
    link.download = `treinador-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  };
  const bring = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const { added } = importProgress(await file.text());
      setMessage(added > 0 ? `${added} ${added === 1 ? 'mão importada' : 'mãos importadas'}.` : 'Essas mãos já estavam aqui. Nada mudou.');
      setVersion((v) => v + 1);
    } catch (error) {
      setMessage(error instanceof ImportError ? error.message : 'Não consegui ler esse arquivo.');
    }
    input.value = ''; // so that the same file can be chosen again
  };

  return (
    <main className="page">
      <h1>Progresso</h1>
      {s.total.hands === 0 ? (
        <p>Você ainda não jogou nenhuma mão de all-in ou fold neste aparelho.</p>
      ) : (
        <>
          <p>
            {s.total.hands} {s.total.hands === 1 ? 'mão' : 'mãos'}, {percent(s.total.right)} certas. Cada mão custou em média{' '}
            {cost(s.total.averageCost)} buy-in em erros.
          </p>
          <Groups title="Por momento" groups={s.byMoment} />
          <Groups title="Por stack efetivo" groups={s.byStack} />
          <Groups title="Por posição" groups={s.byPosition} />
        </>
      )}
      <ByStreet />
      <section className="panel" aria-label="Levar o progresso para outro aparelho">
        <p>O progresso fica só neste aparelho. Para juntar celular e computador, exporte em um e importe no outro. Por enquanto vão só as mãos de all-in ou fold.</p>
        <button className="secondary" onClick={save} disabled={s.total.hands === 0}>Exportar progresso</button>
        <label className="secondary file">
          Importar progresso
          <input type="file" accept="application/json,.json" onChange={bring} />
        </label>
        <p role="status">{message}</p>
      </section>
      <button className="primary" onClick={onExit}>Voltar</button>
    </main>
  );
}
