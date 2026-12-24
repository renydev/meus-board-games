# Contrato técnico (v1)

Regras: `REGRAS.md`. Se este contrato e as regras divergirem, avise o gerente; não invente.

## 1. Arquivos e donos
| Arquivo | Dono | Conteúdo |
|---|---|---|
| `src/cards.js` | agente de cartas | `VPF.cards` (só dados) |
| `src/progress.js` | agente do mapa | `VPF.progress` (lógica + `render`) |
| `src/engine.js` | agente de interface | `VPF.engine` |
| `src/bots.js` | agente de interface | `VPF.bots` |
| `src/ui.js`, `index.html`, `style.css` | agente de interface | tela |
| `tests/{cards,progress,engine,bots}.test.js` | dono do módulo | `node --test` |

## 2. Convenções
- Scripts clássicos, sem `import`/`export`/`require` em `src`, sem build, sem rede, sem `fetch`; abre por duplo clique (`file://`).
- Cada arquivo de `src`:
  ```js
  (function (root) {
    const VPF = (root.VPF = root.VPF || {});
    // VPF.<modulo> = {...}
  })(globalThis);
  ```
- Ordem em `index.html`: `src/cards.js`, `src/progress.js`, `src/engine.js`, `src/bots.js`, `src/ui.js`, depois `<script>VPF.ui.start(document.getElementById('app'))</script>`.
- `cards`, `progress`, `engine`, `bots` rodam no Node: não tocam em `document`/`window` ao carregar. Nos testes: `require('../src/cards.js')` etc. na mesma ordem e usar `globalThis.VPF`.
- Aleatoriedade só pelo RNG com semente da engine/progress (nada de `Math.random` neles). Estado é JSON puro (serializável, sem funções).
- Textos em pt-BR.

## 3. `VPF.cards`
```js
VPF.cards = {
  DEFS:    { [id]: CardDef },
  TIMES:   [ { id, nome, cor, texto, passivo: [Passivo] } ],  // 7 times, cada um com cor, cor2 e passivo
  INICIAL: [ {id:'lesao',qtd:2}, {id:'drible-bonito',qtd:3}, {id:'drible-enfeite',qtd:3}, {id:'toma-essa',qtd:2} ],
  RESERVA: ['pedalada','lencol','empate','vitoria','goleada'],
  JANELA:  [ {id, qtd} ]
};

CardDef = {
  id, nome, texto,                 // texto: o que o jogador lê; deve bater com os efeitos
  tipo: 'drible'|'jogador'|'formacao'|'tecnico'|'ataque'|'resultado'|'lesao',
  custo: number,                   // 0 nas iniciais
  torcida: number,                 // somada ao jogar (>= 0)
  efeitos: [Efeito],               // ao jogar; [] se nenhum
  aoComprar: [Efeito],             // opcional
  passivo: [Passivo],              // só jogador e formacao
  setor: 'defesa'|'meio'|'ataque', // só jogador
  resultado: { pontos, gp, gc, vitoria: boolean }  // só resultado
}
```
Cartas fixas:

| id | tipo | custo | torcida | dados |
|---|---|---|---|---|
| lesao | lesao | 0 | 1 | marca é regra da engine |
| drible-bonito, drible-enfeite | drible | 0 | 1 | |
| toma-essa | ataque | 0 | 1 | `ataqueTorcida v:1` |
| pedalada | drible | 3 | 2 | |
| lencol | drible | 6 | 3 | |
| empate | resultado | 3 | 0 | pontos 1, gp 1, gc 1, vitoria false |
| vitoria | resultado | 6 | 0 | pontos 3, gp 2, gc 1, vitoria true |
| goleada | resultado | 9 | 0 | pontos 4, gp 4, gc 0, vitoria true |

**Janela:** 60 cartas no total (soma de `qtd`), pelo menos 28 ids diferentes, `qtd` de 1 a 3: cerca de 14 jogador, 6 formacao, 18 tecnico, 10 drible, 12 ataque; nada de resultado nem lesao. Custos de 2 a 8, a maioria entre 3 e 6. Pelo menos um terço com decisão (`escolha`, `paraBanco`, `reciclar`, `trocaBanco`, `marca`, ataque). No máximo 6 cópias ao todo com `ponto` (v 1). `comprarCartas` raro abaixo de custo 4. Nomes originais, de futebol; nenhum nome de carta de Dominion ou Clank.

## 4. Efeitos (lista FECHADA)
Qualquer `Efeito` pode ter `se: Condicao`. Efeito impossível é ignorado. Executados em ordem, depois de somar `torcida` da carta. "Você" = dono da carta.

| Formato | Semântica |
|---|---|
| `{e:'torcida', v}` | +v torcida |
| `{e:'comprarCartas', v}` | saca v cartas para a mão |
| `{e:'paraBanco', v}` | escolhe 0..v cartas da mão ou descarte (não resultado) para o banco, respeitando vagas |
| `{e:'reciclar', v}` | descarta 0..v cartas da mão (qualquer tipo; sem marca) e saca o mesmo número |
| `{e:'trocaBanco'}` | opcional: escolhe 1 do banco para a mão; se escolheu, escolhe 1 da mão que já estava lá (não resultado) para o banco, respeitando vagas. Só oferece do banco quem permite essa saída |
| `{e:'ganharCarta', custoMax}` | ganha grátis (ao descarte) 1 carta da Janela ou Reserva, não resultado, com `custo <= custoMax` (custo impresso) |
| `{e:'ponto', v}` | +v pontos no mapa (sem gols) |
| `{e:'marca', v}` | você recebe v marcas de lesão |
| `{e:'curar', v}` | remove até v marcas |
| `{e:'ataqueTorcida', v}` | escolhe adversário sem ataque pendente; no começo do turno dele, −v torcida (o saldo pode ficar negativo: é uma dívida paga pelas cartas jogadas no turno) |
| `{e:'ataqueDescarte', v}` | idem; no começo do turno dele, descarta v cartas aleatórias da mão (nem lesão nem resultado) |
| `{e:'ataqueMarca', v}` | escolhe qualquer adversário; ele recebe v marcas na hora (não fica pendente) |
| `{e:'escolha', opcoes:[{texto, efeitos:[Efeito]}]}` | escolhe 1 opção (2 ou 3); sem `escolha` aninhada |

`aoComprar` aceita só: `torcida`, `comprarCartas`, `paraBanco`, `curar`, `ponto`.

`Condicao` (uma chave só): `{setor:'defesa'|'meio'|'ataque'}` (há Jogador desse setor em campo), `{formacao:true}`, `{marcasMin:n}`, `{lesaoNaMao:true}`.

**Passivos** (de Jogadores, Formação e time; cumulativos; aceitam `se`):

| Formato | Semântica |
|---|---|
| `{p:'torcidaTurno', v}` | +v no começo de cada turno; também no turno em que entra em campo |
| `{p:'torcidaPorTipo', tipo, v}` | a primeira carta desse tipo jogada em cada turno dá +v |
| `{p:'desconto', tipo, v}` | contratar esse tipo custa v a menos (mínimo 1) |
| `{p:'cartaExtra', v}` | no fim do turno, completa a mão até 5+v |
| `{p:'imune'}` | anula o primeiro ataque recebido desde o seu último turno (o anulado não conta no confronto direto) |
| `{p:'curaTurno', v}` | remove até v marcas no começo do turno |
| `{p:'trocaGratis'}` | trocar a Janela custa 0 |
| `{p:'vagaBanco', v}` | +v vagas no banco |

Times (7, da página de ideia do autor): fornalha = `torcidaPorTipo tipo:'ataque' v:1 se:{marcasMin:3}`; gaviao = `desconto tipo:'formacao' v:1`; almirante = `trocaGratis`; hercules = `vagaBanco v:1`; javali = `desconto tipo:'jogador' v:1`; tita = `curaTurno v:1`; tubarao = `imune`. `cor` identifica o time no mapa (distinta entre os 7); `cor2` é a segunda cor. Os 3 bots pegam times diferentes do humano.

**Decisões sobre ambiguidades:**
- `imune` também barra `ataqueMarca`; o ataque é anulado na hora (não fica pendente).
- Dois `imune` não acumulam.
- `torcidaPorTipo` não é retroativo: vale a partir da próxima primeira carta do tipo.
- `efeitos` de Jogador rodam ao entrar em campo, depois de `substituirCampo` (se o próprio recém-chegado sair, não rodam).
- A condição `se` de um passivo é reavaliada no começo de cada turno (e na entrada em campo).
- Prêmios dos marcos quem executa é a engine, a partir do retorno `marcos`.
- Na tela, a pilha de compra fixa (`Reserva`) se chama "Mercado fixo", para não confundir com o banco de reserva.

## 5. `VPF.progress`
```js
VPF.progress = {
  TOPO: 24,
  MARCOS: [ {pontos:4,id:'estadual',nome}, {pontos:8,id:'copa',nome}, {pontos:12,id:'libertadores',nome}, {pontos:16,id:'reta',nome}, {pontos:24,id:'campeao',nome} ],
  create(playerIds, seed) -> prog,
     // prog = { jogadores: { [id]: {pontos,vitorias,empates,gp,gc,graves,marcasTotal,sorteio} },
     //          ordem: playerIds, ataques: { [atacanteId]: { [alvoId]: n } } }
  addResultado(prog, id, resultado) -> { pontos, marcos: [ids novos, em ordem] },  // soma V/E, gp, gc
  addPontos(prog, id, v)            -> { pontos, marcos },
  registrarAtaque(prog, atacanteId, alvoId),
  registrarMarcas(prog, id, v),      // marcas recebidas (acumulado)
  registrarGrave(prog, id),          // carta perdida na 5ª marca
  tabela(prog) -> [ {id,posicao,pontos,vitorias,empates,gp,gc,saldo} ],  // critérios 1..8 das regras
  lanterna(prog) -> id | null,       // único com menos pontos
  campeao(prog)  -> id | null,       // quem tem pontos >= TOPO
  render(containerEl, prog, jogadores /* [{id,nome,cor}] */)
};
```
- Pontos param em `TOPO`. `marcos` só traz os cruzados nesta chamada.
- Confronto direto (critério 5): entre o grupo empatado em 1 a 4, soma dos ataques feitos contra os outros do grupo.
- `render` desenha o mapa vertical (0 embaixo, TOPO no topo, marcos rotulados, um peão por jogador) substituindo o conteúdo de `containerEl`; pode ser chamado a cada mudança. CSS com prefixo `.vpf-mapa`, injetado pelo próprio módulo num `<style>` (uma vez).

## 6. `VPF.engine`
```js
VPF.engine = {
  createGame({ jogadores:[{nome, timeId, bot:boolean, perfil}], seed }) -> state,
  apply(state, action) -> { ok:true } | { ok:false, erro },   // muta state; inválida não altera nada
  legalActions(state) -> [action],   // do jogador ativo; [] se há pendente ou fim
  custo(state, cardId, jogadorIndex) -> number,
  vagasBanco(state, jogadorIndex) -> {usadas, total},
  custoTroca(state, jogadorIndex) -> 0 | 1
};
```
**Ações:**
- `{type:'jogar', uid}`
- `{type:'comprar', origem:'janela', index}` / `{type:'comprar', origem:'reserva', cardId}`
- `{type:'trocarJanela', index}`
- `{type:'escolher', ids:[...]}` (responde `state.pendente`)
- `{type:'encerrar'}`: só é legal sem pendente e sem carta obrigatória na mão (tudo que não é lesão nem resultado).

**Estado:**
```js
state = {
  seed, rng, rodada /* 1.. */, ativo /* índice */, primeiro,
  jogadores: [{ id:'p0', nome, timeId, bot, perfil,
    baralho:[Inst], mao:[Inst], mesa:[Inst], descarte:[Inst], banco:[Inst],
    campo:[Inst] /* <=3 */, formacao: Inst|null,
    torcida, marcas, ataquePendente: null|{e,v,de}, comprouResultado, trocouJanela, retaFinal }],
  janela: [Inst|null] /* 8 */, janelaBaralho:[Inst], janelaDescarte:[Inst],
  prog,                       // de VPF.progress
  pendente: null | { jogador, tipo:'alvo'|'cartas'|'opcao'|'ganhar', motivo, texto,
                     opcoes:[{id, rotulo, uid?, cardId?}], min, max },
  fim: boolean,
  log: [{ rodada, jogador, texto }]
}
Inst = { uid: number, id: cardId }
```
- `pendente.jogador` é sempre o ativo. `ids` são `opcoes[].id`; a engine valida `min`/`max`.
- `motivo`: `paraBanco`, `reciclar`, `bancoEntra`, `bancoSai`, `escolha`, `ataque`, `ganhar`, `substituirCampo` (4º jogador em campo), e nos marcos `paraBanco` (Estadual) e `ganhar` (Libertadores).
- Efeitos e marcos restantes ficam numa fila interna em `state` e continuam após a escolha. Não abrir pendente sem opções.

**Ordens e detalhes obrigatórios:**
- `createGame` sorteia `primeiro`; `jogadores` mantém a ordem recebida e o turno segue o índice. A rodada vira ao voltar ao `primeiro`.
- Começo do turno: ataque pendente, `curaTurno`, `torcidaTurno`, lanterna +1, reta +1, bônus inicial (só rodada 1); somar os ganhos e subtrair o ataque (pode ficar negativo).
- 5ª marca: resolve na hora para qualquer jogador; sorteia entre baralho+descarte+mão sem resultados; se a carta não é lesão e o banco está cheio, nada se move; marcas voltam a 0 (excedentes se perdem). `registrarGrave` só se moveu carta não lesão.
- Compra: desconta `custo()`, move para o descarte, executa `aoComprar`, e para resultado chama `addResultado`. A vaga da Janela fica `null` até o fim do turno. Janela: sem baralho, embaralhar `janelaDescarte`; sem nada, fica `null`.
- Jogar: a carta vai para `mesa` (jogador para `campo`, formação para `formacao`, a anterior ao `descarte`). Jogar lesão: torcida, vai ao `descarte`, +1 marca.
- Fim do turno: `mesa` e toda a mão exceto lesões vão ao descarte; completa a mão; zera torcida e flags; repõe a Janela; passa a vez.
- Fim do jogo: assim que `campeao()` existir, `fim=true`, limpar pendente e fila. Sem campeão, `fim=true` ao terminar a rodada 30.

## 7. `VPF.bots`
```js
VPF.bots = { escolher(state) -> action };  // para o jogador ativo, inclusive pendentes
```
Perfis: `'ofensivo'` (corre para Resultados), `'equilibrado'`, `'sabotador'` (prioriza ataques no líder). Determinístico para o mesmo estado, sem mutar `state`, sempre retorna ação válida. Devem decidir segurar ou jogar a Lesão conforme as marcas.

## 8. Interface
`VPF.ui.start(rootEl)`: escolha de time; mão, torcida, marcas, banco, campo e formação; Janela e Reserva com custo real; mapa (`VPF.progress.render`); pendentes resolvidos clicando; botão "Jogar tudo" (para nas escolhas; não joga Lesão); botão "Encerrar turno"; registro do que os bots fizeram; turno de cada bot em até 3 s, com opção de acelerar; tabela final.

## 9. Testes mínimos
- cards: ids, contagens da seção 3, só efeitos/passivos/condições da lista.
- progress: marcos, teto, cada critério de desempate, lanterna.
- engine: baralho inicial, mão retida, 5ª marca, banco cheio, limite de 1 resultado, ataque pendente único, fim imediato.
- bots: 100 partidas de 4 bots terminam sem ação inválida; informar a mediana de rodadas (meta 12 a 18).
