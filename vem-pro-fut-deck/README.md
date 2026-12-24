# Vem pro Fut (deckbuilding)

Jogo de cartas de futebol: você contra 3 bots, subindo o mapa do campeonato até 24 pontos.

## Como abrir
Dê duplo clique em `index.html`. Funciona no computador e no celular, sem internet, sem instalar nada.

## Como jogar
1. Escolha um dos 7 times (cada um tem uma vantagem). Os 3 rivais usam outros times.
2. No seu turno, jogue a mão inteira (**Jogar tudo** faz isso e para quando há uma escolha). Só as **Lesões** podem ficar.
3. Use a torcida para contratar na **Janela de Transferências** (8 vagas, uma por estratégia, comuns aos 4) ou no **Mercado fixo**. A Janela pode ter 1 carta trocada por turno.
4. **Resultados** (Empate, Vitória, Goleada) sobem você no mapa; no máximo 1 por turno. Depois sujam a mão e não vão ao banco.
5. **Encerrar turno**. A torcida que sobrar se perde.

Jogadores ficam em campo (até 3), a Formação é trocada pela próxima, a Ação do Técnico tem efeito imediato e "Toma essa!" atrapalha um rival (torcida, descarte, preço, suspensão ou Lesão; 1 pendente por adversário). Na 5ª marca de lesão, uma carta sorteada vai para o banco de reserva (4 vagas; Lesão não ocupa vaga). Algumas cartas **queimam** (tiram do jogo) o entulho. Baralho vazio: o descarte é embaralhado e volta.

Dá para vencer de vários jeitos: elenco cheio, baralho enxuto, só craques, pontos sem Resultado, rodar o baralho, jogar no escuro ou casca-grossa.

O turno de cada rival aparece como uma jogada: a mesa dele, as cartas entrando, a torcida subindo, as contratações e os "Toma essa!" voando até o alvo. Dá para ver no ritmo, rápido ou instantâneo (menu **Rivais**), usar **Acelerar** ou **Pular**, e depois **Rever jogada dos rivais**.

Toque no nome de um jogador (no placar do topo) para ver o jogo dele: campo, formação, banco, ataques pendentes, todas as cartas do clube e o que fez em cada turno, com **Rever**. Só aparece informação pública (nunca a mão nem a ordem do baralho).

Com "reduzir movimento" ligado no sistema, nada voa: as cartas só aparecem na ordem.

Regras completas: `design/REGRAS.md`. Contrato técnico: `design/CONTRATO.md`.

## Para quem mexe no código
```
node --test                  # testes
node tools/simulate.js 800 misto   # 4 perfis sorteados
node tools/simulate.js 800 alvo    # cada estratégia contra 3 equilibrados
node tools/simulate.js 800 casca   # casca-grossa contra 3 sabotadores
```
No navegador, `VPF.debug.state` mostra o estado e `VPF.debug.auto()` joga o campeonato até o fim.
