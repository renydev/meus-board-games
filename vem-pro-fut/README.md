# Vem pro Fut: protótipo 2D

Deckbuilding de futebol com cabo de guerra, jogável contra a máquina. Serve para testar as Regras v0 com o "Baralho mínimo para playtest".

## Jogar

Abra `index.html` no navegador. Não precisa instalar nada.

## Estrutura

| Arquivo | O que tem |
| --- | --- |
| `src/cards.js` | Cartas, formações, times e quantidades. **Para balancear, mexa só aqui.** |
| `src/engine.js` | Regras, sem tela |
| `src/ai.js` | Adversário (normal e fácil). Usa só informação pública |
| `src/ui.js`, `style.css`, `index.html` | Interface |
| `tests/` | Testes das regras: `node --test tests/engine.test.js` |
| `tools/simulate.js` | Simula partidas máquina × máquina: `node tools/simulate.js 5000` |

## Suposições onde a regra não fecha

1. Depois do gol, quem sofreu dá a saída.
2. Impedimento mantém a posse com o atacante, e a bola fica onde estava antes do puxão. "Ataque" e "Grande área" são vistos por quem ataca.
3. Só entram na jogada cartas com valor no papel da vez. Cartas sem uso, como a Contusão, ficam presas na mão até serem queimadas. A opção "Blefe" permite jogá-las valendo 0.
4. Substituição e Carta de Gol são ações imediatas: não contam na quantidade mostrada ao rival e só vão para o descarte no fim da rodada.
5. Formação comprada entra em campo na hora e substitui a anterior. O bônus de contra-ataque do 4-5-1 vale +2 de Ataque.
6. Dá para comprar no próprio turno e também entre as rodadas. Entre as rodadas, quem atacou compra primeiro.
7. Carta queimada pela Substituição fica fora até o fim da partida.

A Corrida Lateral não está no baralho mínimo. Entra por padrão, como opção, porque é a única carta que testa a fadiga.

## Fora deste protótipo

Torneio, as outras formações (4-2-3-1, 3-5-2, 3-4-3, 4-1-4-1, 5-3-2) e as cartas de craques.
