export function About({ onExit }: { onExit: () => void }) {
  return (
    <main className="page">
      <h1>Como calculamos</h1>
      <p>
        Cada mesa foi resolvida antes, num computador. O cálculo joga a mesma situação muitas vezes contra ele mesmo e
        ajusta a estratégia de todos até ninguém ganhar nada relevante mudando a sua. Isso é o equilíbrio de Nash.
      </p>
      <h2>Em fichas e em prêmio</h2>
      <p>
        O valor em fichas é o lucro médio em big blinds. O valor em prêmio usa o ICM (modelo Malmuth-Harville): transforma
        os stacks de todo o torneio em chance de terminar em cada posição e soma o que cada posição paga. O fold é sempre
        o zero. Quem decide se você acertou é o prêmio.
      </p>
      <h2>As notas</h2>
      <p>O custo do erro é comparado com o valor do pote:</p>
      <ul>
        <li>Certo: até 0,5% do pote</li>
        <li>Imprecisão: até 2%</li>
        <li>Erro: até 6%</li>
        <li>Erro grave: acima de 6%</li>
      </ul>
      <h2>O que foi conferido</h2>
      <ul>
        <li>Mano a mano, a estratégia bate com a tabela de Nash publicada pelo HoldemResources.</li>
        <li>O ICM bate com a conta clássica, posição por posição.</li>
        <li>Em toda mesa, nenhum jogador ganharia mais que 0,1% do pote mudando de estratégia.</li>
      </ul>
      <h2>O que o cálculo não vê</h2>
      <ul>
        <li>Só existem all-in e fold. Com mais de 10bb, o jogo real também tem o raise pequeno.</li>
        <li>No máximo três jogadores entram no pote. Os outros foldam.</li>
        <li>As cartas de quem foldou não entram na conta das mãos que sobraram.</li>
        <li>Com três ou mais jogadores, a matemática não garante que exista uma única resposta perfeita.</li>
        <li>Os torneios são modelos: cerca de 15% dos inscritos recebem, e as outras mesas têm stacks sorteados em torno da média.</li>
        <li>O ICM não considera habilidade, posição nas próximas mãos nem a subida dos blinds.</li>
      </ul>
      <h2>Flop, turn e river</h2>
      <p>
        Estas mãos foram resolvidas com o postflop-solver, um programa livre (licença AGPL-3.0), até sobrar no máximo
        cerca de 0,3% do pote para um lado ganhar mudando de estratégia.
      </p>
      <ul>
        <li>Os valores são em fichas, sem ICM.</li>
        <li>As mãos com que cada um chega ao flop são um modelo escrito à mão, não resultado de solver. Com outras mãos, as respostas mudam.</li>
        <li>Só existem os tamanhos de aposta que aparecem nos botões.</li>
        <li>Certo: até 1% do pote, ou uma jogada que o solver faz em pelo menos 15% das vezes. Imprecisão: até 3%. Erro: até 8%.</li>
      </ul>
      <button className="primary" onClick={onExit}>Voltar</button>
    </main>
  );
}
