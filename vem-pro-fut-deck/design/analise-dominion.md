# Análise de mecânicas (referência: Dominion) para o Vem pro Fut

Todos os números são **valores de partida para teste**, não balanceamento validado. Nomes de cartas são novos.

## 1. O que já está no pedido

| Mecânica de origem | No Vem pro Fut |
|---|---|
| Deck inicial de 10 cartas, igual para todos | 2 Lesões, 3 Dribles Bonitos, 3 Dribles Enfeites, 2 "Toma essa!" (todas +1) |
| Dinheiro em cartas | Dribles que dão torcida |
| Cartas de pontuação compradas, que entopem o baralho | Cartas de Resultado (gols); não podem ir para o banco |
| Comprar vai para o descarte; fim do baralho reembaralha o descarte | Manter igual |
| Ações com efeito | Ação do Técnico, Formações, "Toma essa!" |
| Tirar cartas do baralho | Banco de reserva (com limite) |
| Ataque | "Toma essa!" |

Divergências assumidas: a mão é toda jogada (não há limite de ações por turno, então nada de "+1 ação"), e o mercado tem cartas diferentes, não pilhas iguais.

## 2. O que trazer

### 2.1 Turno
Jogar a mão → comprar → descartar tudo o que foi jogado → sacar **5**. Lesão retida continua na mão e conta entre as 5 (saca menos).

### 2.2 Dribles em 3 níveis (reserva comum, sempre à venda, fora das 8 do mercado)

| Carta | Torcida | Custo | Cópias (4 jogadores) |
|---|---|---|---|
| Drible Bonito / Enfeite (inicial) | 1 | não se compra | 12 + 12 |
| Pedalada | 2 | 3 | 24 |
| Lençol | 3 | 6 | 16 |

Garante que sempre há algo útil para comprar, mesmo com um mercado ruim.

Combo barato: "Aquecimento" (custo 3): +1 carta; o primeiro Drible Enfeite do turno vale +1.

### 2.3 Resultados (reserva comum, 0 torcida)

| Carta | Gols | Custo | Cópias |
|---|---|---|---|
| Vitória Magra (1x0) | 1 | 3 | 12 |
| Vitória Folgada (2x0) | 2 | 5 | 12 |
| Goleada (4x0) | 4 | 8 | 8 |

- Comprar um Resultado avança na hora os gols no mapa; a carta vai para o descarte.
- **Topo do mapa: 18 gols.** Meta de duração: 14 a 18 turnos por jogador.
- Carta alternativa no mercado: "Elenco Numeroso" (custo 4): 1 gol para cada 10 cartas que você tem, contado só no fim. Não avança no mapa; soma no desempate e na classificação.

### 2.4 Mercado por time
- 8 cartas abertas por jogador, vindas do baralho do próprio time (sugestão: 24 cartas, sem repetição); repõe assim que compra.
- Curva de custo do baralho: 6 cartas de custo 2-3, 10 de custo 4-5, 6 de custo 6, 2 de custo 7.
- Uma vez por turno, pagar 1 de torcida para mandar uma carta aberta ao fundo e revelar outra (evita mercado travado).
- Os 4 times devem ter a mesma curva e as mesmas funções, com texto e tema diferentes.

### 2.5 Compras
**1 compra por turno**; algumas cartas dão +1 compra. Torcida não gasta se perde. Máximo de **1 Resultado por turno**, mesmo com compra extra. Isso é mais contido que comprar à vontade e encurta a decisão.

### 2.6 Funções de Ação do Técnico e de cartas de efeito

| Carta | Custo | Efeito |
|---|---|---|
| Troca de Passes | 2 | Descarte até 3 cartas da mão ainda não jogadas e saque o mesmo número |
| Peneira | 2 | Mande até 2 cartas da mão para o banco (respeita o limite) |
| Treino Fechado | 4 | Mande 1 carta ao banco e ganhe uma que custe até 2 a mais (não Resultado) |
| Escolinha | 5 | Troque um drible da mão pelo nível acima; vale já neste turno |
| Olheiro | 3 | Ganhe de graça uma carta de custo até 4 |
| Tabela | 4 | +2 cartas, +1 compra |
| Bis da Galera | 4 | Outra Ação da mão resolve duas vezes |
| Departamento Médico | 3 | Tire 1 Lesão do jogo ou zere 2 do contador |

"Saque N" deve ser raro em custo baixo, para não encadear turnos enormes.

Jogadores (passivas) e Formações não têm equivalente direto na base de referência. Sugestão de limite: até **3 Jogadores** em campo e **1 Formação**; o que está em campo sai do ciclo do baralho.

### 2.7 Banco de reserva
**4 vagas.** Lesão não ocupa vaga; Resultado não pode ir. Enxugar o baralho é muito forte, então o limite importa. Banco cheio: não pode usar efeitos que mandem cartas para lá (a Ação do Técnico pode trocar uma carta do banco por uma da mão).

### 2.8 Ataques e reações
"Toma essa!" inicial (+1): escolha **um** adversário; no próximo turno dele, o primeiro drible jogado vale 0.

Versões compradas:

| Carta | Custo | Efeito |
|---|---|---|
| Marcação Cerrada | 4 | +2 torcida; o alvo saca 4 em vez de 5 |
| Entrada Dura | 5 | +1 carta; o alvo recebe 1 Lesão no descarte |
| Catimba | 4 | +2 torcida; o alvo não tem compra extra no próximo turno |

Reações (reveladas da mão, voltam para a mão):

| Carta | Custo | Efeito |
|---|---|---|
| Caneleira | 2 | Jogada: +2 cartas. Reação: anula o ataque contra você |
| VAR | 4 | Jogada: +2 torcida. Reação: devolve o ataque a quem fez |

Como a mão é sacada no fim do turno, a reação fica disponível durante os turnos adversários. Nos bots, reagir automaticamente; para o humano, um botão "usar defesa?".

### 2.9 Fim de jogo e desempate
- Gatilho: alguém chega a 18 gols, **ou** acaba a pilha de Goleada, **ou** acabam 3 pilhas comuns.
- **Completa a rodada**, para todos terem o mesmo número de turnos.
- Classificação, no espírito do futebol brasileiro: 1) gols no mapa + bônus de fim; 2) número de vitórias (cartas de Resultado); 3) saldo (gols − Lesões que possui); 4) gols das cartas Goleada; 5) menos Lesões recebidas; 6) menos "Toma essa!" jogados; 7) sorteio.

## 3. Riscos e como evitar

| Risco | Prevenção |
|---|---|
| Turnos longos (compras de efeito em cadeia, 4 jogadores) | 1 compra base; no máximo 3 Jogadores; saque barato raro; turnos dos bots animados em 2-3 s, com botão de acelerar; registro do que fizeram |
| Líder dispara | Máx. 1 Resultado por turno; Resultados entopem o baralho (freio natural); vantagem de recuperação: quem está em último tem +1 torcida; ataques "no líder" custam 1 a menos |
| Prêmios do mapa reforçando quem lidera | Marcos em 5 / 10 / 14 gols dão bônus **de uso único** (1 compra extra; 1 vaga no banco; espiar e trocar 1 carta do mercado), nunca renda permanente |
| Ataque frustrante, 3 contra 1 | Cada jogador só aceita **1 ataque pendente**; ataque não empilha; nada de destruir cartas compradas ou roubar gols; bots escolhem o líder, não sempre o humano |
| Começo repetitivo (todas as cartas valem 1; mão sempre com 5) | Mercado com várias opções de custo 3-5 e Pedalada a 3; a variação inicial vem de Lesão e "Toma essa!" |
| Baralho entupido trava o fim | Cartas de "descartar e sacar"; queda para Vitória Magra sempre acessível; fim por pilhas vazias |
| Mercado próprio tira a disputa | A disputa fica nas pilhas de Resultado e nos ataques; alternativa a testar: 8 cartas comuns |
| Vantagem de quem começa | Completar a rodada; 2º, 3º e 4º começam o jogo com 1 ficha de +1 torcida de uso único |

## 4. Pontos a confirmar com o autor
1. As 8 cartas são **por jogador/time** (assumido) ou uma fileira comum?
2. Lesão: o que conta até 5 (cartas acumuladas ou marcador) e **qual** carta vai ao banco? Se ela enxugar uma carta fraca, a punição vira prêmio. Sugestão: ao juntar 5, o jogador perde a carta não-Resultado de maior custo do descarte (ocupa vaga) e zera o marcador.
3. Lesão vale +1: por que segurá-la? Sugestão: jogá-la dá +1 torcida e soma 1 no marcador; segurar não soma, mas ocupa espaço na mão.
