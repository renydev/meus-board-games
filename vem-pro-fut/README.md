# Vem pro Fut: protótipo

Deckbuilding de futebol com cabo de guerra, jogável contra a máquina.

## Jogar

Abra `index.html` no navegador. Não precisa instalar nada, nem internet. Sem WebGL, a partida segue em texto.

## Regras v2: construir a jogada

Na v0 comparavam-se somas fechadas; na v1, somas abertas. Nas duas, as cartas eram só números. Na v2 não há soma: **cada carta é um movimento**, e o campo tem 5 zonas e 3 corredores.

1. **Marcar.** A defesa põe até 3 cartas viradas em casas ao lado da bola ou até 2 zonas à frente. Qualquer carta serve de blefe.
2. **Mover.** O ataque joga uma carta por vez e leva a bola de casa em casa. Ao entrar numa casa marcada, a carta é revelada:

   | Movimento | Alcance | Quem barra |
   | --- | --- | --- |
   | Toque | 1 casa para a frente ou para o lado | Carrinho |
   | Drible | 1 casa para a frente | Marcação |
   | Lançamento | 2 casas para a frente, por cima da do meio | Impedimento |

   Se for a carta certa, a defesa rouba a bola ali. Se não for, a jogada segue.
3. **Parar ou arriscar.** Parar garante o terreno. Quem perde a bola não compra cartas e defende com o que sobrou na mão. Dois lances seguidos sem avançar de zona também entregam a bola.
4. **Chutar.** O ataque escolhe um canto e o goleiro escolhe quais cobre, os dois em segredo.

   | De onde | Com a carta Chute | Sem carta |
   | --- | --- | --- |
   | Área, pelo meio | cobre 1 de 3 | cobre 2 de 3 |
   | Área, pelos lados | cobre 1 de 2 | não dá |
   | Ataque, pelo meio | cobre 2 de 3 | não dá |

Outras regras:

- **Marcações:** a revelada é descartada; a que ficou fechada volta para a mão sem ser mostrada.
- **Informação:** o descarte é aberto. A tela mostra o que o rival ainda pode ter.
- **Falta:** quando a bola entra na zona antes da área, a defesa pode parar o lance. O ataque mantém a bola e compra 1 carta a mais. A segunda falta expulsa: 1 marcação a menos.
- **Mercado:** abre entre os lances e vende movimentos e marcações novas, não números maiores. A carta comprada vai para o topo do monte. A Contusão vai para o do rival.
- **Torcida:** +1 por drible jogado, +1 por bola roubada, +3 por gol sofrido.
- **Tempo:** 18 lances, 2 cartas por lance e limite de 7 na mão. A saída do segundo tempo troca de time. No empate, até 6 lances de gol de ouro, depois Torcida, depois moeda.

## O que a simulação mostra

Em 1.000 partidas máquina × máquina por linha:

| Medida | v2 |
| --- | --- |
| Gols por partida | 3,9 |
| Vitória de quem começa | 51% |
| Partidas sem gol decisivo | 7% |
| Vitória de cada formação contra o 4-4-2 | 46% a 55% |

A máquina contra estratégias automáticas:

| Rival | A máquina vence |
| --- | --- |
| Sempre avança, sem olhar a marcação | 85% |
| Só entra em casa livre | 85% |
| Um movimento por lance | 87% |
| Nunca marca | 73% |
| Marca ao acaso | 67% |

Isso indica equilíbrio e que as decisões pesam, não que o jogo é divertido. Repita com `node tools/simulate.js 1000`, ou um cenário só: `node tools/simulate.js 1000 corre`.

## Estrutura

| Arquivo | O que tem |
| --- | --- |
| `src/cards.js` | Cartas, movimentos, formações e números. **Para balancear, mexa só aqui.** |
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
- **O motor não sabe da cena.** `ui.js` compara o estado antes e depois de cada ação e chama a coreografia: `setMarks`, `move`, `steal`, `shoot`, `foul`, `hold` ou `clear`.
- **Movimento reduzido:** se o sistema pede, as animações vão direto ao fim.
- **Qualidade:** cai sozinha (resolução, bloom, sombra) quando a máquina não acompanha.

## Fora deste protótipo

Torneio, as formações 4-2-3-1, 3-4-3 e 4-1-4-1, e as cartas de craques.
