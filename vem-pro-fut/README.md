# Vem pro Fut: protótipo

Deckbuilding de futebol com cabo de guerra, jogável contra a máquina.

## Jogar

Abra `index.html` no navegador. Não precisa instalar nada, nem internet. Sem WebGL, a partida segue em texto.

## Regras v1: disputa lance a lance

A v0 (cartas viradas para baixo, comparar somas) quase não tinha decisão: era jogar cartas e ver o que acontecia. Na v1:

1. **Abrir.** Quem tem a bola escolhe a jogada e joga uma ou mais cartas abertas:
   - **Passe:** avança 1 casa.
   - **Lançamento:** avança 2, mas a defesa começa com 2.
   - **Chute:** vale gol. Só do Ataque (goleiro começa com 3) ou da Grande área (começa com 1).
2. **Cobrir ou desistir.** O rival supera o total ou desiste. A vez alterna até alguém desistir. Toda carta jogada é gasta.
3. **Resultado.** O ataque vence: avança e compra 1 carta a mais (embalo), ou faz o gol. A defesa vence: rouba a bola, ganha 1 de Torcida e +2 no lance seguinte (contra-ataque).

Toda carta tem Ataque e Defesa, e a mão é uma só: gastar atacando enfraquece a defesa.

Outras decisões:

- **Falta:** a defesa para um passe ou lançamento. O rival mantém a bola e ganha +2. São 2 por time, e a segunda expulsa (compra 1 carta a menos por lance).
- **Impedimento:** rouba a bola de um passe ou lançamento que entraria na área.
- **Segurar a bola:** compra 2 cartas a mais e gasta 5 minutos. Não vale duas vezes seguidas.
- **Mercado:** abre entre os lances. A carta comprada vai para o topo do monte. A Contusão vai para o topo do monte do rival.
- **Tempo:** 18 lances de 5 minutos, com 2 cartas por lance e limite de 7 na mão. A saída do segundo tempo troca de time. No empate, até 6 lances de gol de ouro, depois Torcida, depois moeda.

## O que a simulação mostra

| Medida | v0 | v1 |
| --- | --- | --- |
| Gols por partida | 1,7 | 3,1 |
| Coberturas por partida | não existiam | 36 |
| Vitória de quem começa | 74% | 54% |
| Partidas sem gol decisivo | 45% | 5% |
| "Jogar tudo" contra a máquina | 47% de vitórias | perde 100% |

São partidas máquina × máquina: indicam equilíbrio, não diversão. Repita com `node tools/simulate.js 1000`, ou um cenário só: `node tools/simulate.js 1000 normal`.

## Estrutura

| Arquivo | O que tem |
| --- | --- |
| `src/cards.js` | Cartas, formações, jogadas e números. **Para balancear, mexa só aqui.** |
| `src/engine.js` | Regras, sem tela |
| `src/ai.js` | Adversário (normal e fácil). Usa só informação pública |
| `src/world.js` | Mundo 3D: fila de animações, câmera, luz, estádio, torcida e partículas |
| `src/match3d.js` | Jogadores, bola, cartas na mesa e a coreografia de cada desfecho |
| `src/ui.js`, `style.css`, `index.html` | Interface sobre a cena |
| `vendor/three.js` | Three.js r180 (MIT) num arquivo só. Gerado a partir de `tools/three-entry.mjs` |
| `tests/` | `node --test tests/engine.test.js` |
| `tools/simulate.js` | Simulador |

## Animações

O campo é uma maquete 3D em tempo real: sombreamento toon em degraus, contorno de tinta, bloom e câmera que muda de enquadramento.

- **Tudo passa por `tween()`**, em `world.js`: a fila anda com o quadro da cena, na velocidade escolhida (1× ou 2×). "Pular animação" leva tudo ao fim.
- **O motor não sabe da cena.** `ui.js` compara o estado antes e depois de cada ação e chama a coreografia: `pass`, `steal`, `shoot`, `foul`, `offside`, `hold` ou `clear`.
- **Movimento reduzido:** se o sistema pede, as animações vão direto ao fim.
- **Qualidade:** cai sozinha (resolução, bloom, sombra) quando a máquina não acompanha.

## Fora deste protótipo

Torneio, as formações 4-2-3-1, 3-4-3 e 4-1-4-1, e as cartas de craques.
