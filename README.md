# Treinador de torneio

Treino de all-in ou fold para torneio de poker, com ICM. Mostra quanto cada jogada rende, em fichas e em prêmio.

**Abrir no computador:** dois cliques em `Abrir treinador.cmd`. Feche o PokerStars antes.

## Para quem mexe no código

| Comando | O que faz |
|---|---|
| `npm install` | instala as dependências |
| `npm run equity` | gera as tabelas de chance de ganhar em `data/` (uns 6 minutos, só uma vez) |
| `npm run pack` | resolve as 300 mesas e grava `public/packs/` (uns 12 minutos) |
| `npm run dev` | app em modo de desenvolvimento |
| `npm run build` e `npm run preview` | versão final, instalável e sem internet |
| `npm test` e `npm run types` | testes e checagem de tipos |

- `src/calc`: calculadora (Node). CFR+ sobre as 169 mãos, potes paralelos, ICM Malmuth-Harville exato.
- `src/shared`: cartas, mesa e formato do pacote. É tudo o que calculadora e app têm em comum.
- `src/app`: o app (React).

O desenho e o plano estão no Google Drive, em `Poker Solver/docs`.
