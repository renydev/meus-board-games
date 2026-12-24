# Vem pro Fut (deckbuilding)

Jogo de cartas de futebol: você contra 3 bots, subindo o mapa do campeonato até 24 pontos.

## Como abrir
Dê duplo clique em `index.html`. Funciona no computador e no celular, sem internet, sem instalar nada.

## Como jogar
1. Escolha um dos 7 times (cada um tem uma vantagem). Os 3 rivais usam outros times.
2. No seu turno, jogue a mão inteira (**Jogar tudo** faz isso e para quando há uma escolha). Só a **Lesão** pode ficar.
3. Use a torcida para contratar na **Janela de Transferências** (8 cartas, comuns aos 4) ou no **Mercado fixo**. A Janela pode ter 1 carta trocada por turno.
4. **Resultados** (Empate, Vitória, Goleada) sobem você no mapa; no máximo 1 por turno. Depois sujam a mão e não vão ao banco.
5. **Encerrar turno**. A torcida que sobrar se perde.

Jogadores ficam em campo (até 3), a Formação é trocada pela próxima, a Ação do Técnico tem efeito imediato e "Toma essa!" atrapalha um rival. Na 5ª marca de lesão, uma carta sorteada vai para o banco de reserva (4 vagas; Lesão não ocupa vaga).

Os turnos dos rivais podem ser vistos no ritmo, rápidos ou instantâneos (menu **Rivais**), ou pulados com **Pular rivais**.

Regras completas: `design/REGRAS.md`. Contrato técnico: `design/CONTRATO.md`.

## Para quem mexe no código
```
node --test                  # testes
node tools/simulate.js 1000  # partidas bot x bot: duração, fim, equilíbrio
```
No navegador, `VPF.debug.state` mostra o estado e `VPF.debug.auto()` joga o campeonato até o fim.
