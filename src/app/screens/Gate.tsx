export function Gate({ onConfirm }: { onConfirm: () => void }) {
  return (
    <main className="page center">
      <h1>O PokerStars está fechado?</h1>
      <p>
        As regras do PokerStars proíbem usar solver, GTO ou ICM com o programa aberto, mesmo sem nenhuma mesa. Feche ele
        antes de treinar, no computador e no celular.
      </p>
      <button className="primary" onClick={onConfirm}>Está fechado, vamos treinar</button>
    </main>
  );
}
