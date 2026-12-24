# Contrato técnico (v2)

Regras: `REGRAS.md`. Se este contrato e as regras divergirem, avise o gerente; não invente.

## 1. Arquivos e donos
| Arquivo | Dono | Conteúdo |
|---|---|---|
| `src/cards.js` | agente de cartas | `VPF.cards` (só dados) |
| `src/progress.js` | agente do mapa | `VPF.progress` (lógica + `render`) |
| `src/engine.js` | agente de interface | `VPF.engine` |
| `src/bots.js` | agente de interface | `VPF.bots` |
| `src/ui.js`, `index.html`, `style.css` | agente de interface | tela |
| `src/palco.js` | agente de interface | `VPF.palco`: histórico por turno e animações (só lê `state.eventos`) |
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
- Ordem em `index.html`: `src/cards.js`, `src/progress.js`, `src/engine.js`, `src/bots.js`, `src/palco.js`, `src/ui.js`, depois `<script>VPF.ui.start(document.getElementById('app'))</script>`.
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
  JANELA:  [ {id, qtd} ],
  VITRINES: [8 nomes],             // nome da estratégia de cada vaga da Janela
  LESOES:  { [id]: n }             // pilha do departamento médico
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
  resultado: { pontos, gp, gc, vitoria: boolean }, // só resultado
  vitrine: 1..8,                   // só cartas da Janela
  marcas: n, destino: 'banco',     // só lesão (marcas ao jogar; destino opcional)
  reacao: true                     // anula 1 ataque por rodada enquanto está na mão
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

**Janela:** cada vitrine com 12+ cartas, pelo menos 4 de custo até 4; `qtd` de 1 a 4; custos de 2 a 8; nada de resultado nem lesão.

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
| `{e:'queimar', v, filtro?, onde?, rende?}` | 0..v cartas (mão, descarte ou banco; `onde:'mao'` só mão) saem do jogo, nunca Resultado. `filtro`: `'lesao'` ou `'inicial'` (custo 0). `rende`: ganha torcida custo+1 (máx. 5). Lesão volta à pilha |
| `{e:'ganharLesao', id}` | a Lesão `id` da pilha vai ao seu descarte |
| `{e:'jogarTopo', v}` | joga na hora as v cartas do topo (Resultado vai para a mão) |
| `{e:'apostar'}` | escolhe um tipo e revela o topo: acertou, +3 torcida e vai à mão; errou, descarte |
| `{e:'ataqueTorcida'\|'ataqueDescarte'\|'ataquePreco', v}` | pendente para o próximo turno do alvo |
| `{e:'ataqueSuspende'}` | pendente: suspende o craque de maior custo, ou a formação |
| `{e:'ataqueTopo', v}` | imediato: olha v do topo do alvo e descarta a de maior custo (nunca Lesão) |
| `{e:'ataqueLesao', id}` | imediato: o alvo ganha a Lesão `id` |
| `{e:'emprestar'}` | escolhe (opcional) carta de custo 0 da mão e um rival; ela vai ao descarte dele |
| `{e:'escolha', opcoes:[{texto, efeitos}]}` | escolhe 1 opção (2 ou 3), sem aninhar |

`torcida` aceita `por:'jogadores'|'sofridos'|'blocoDe5'` e `max` (ganha `v` por unidade; `blocoDe5` = cada 4 cartas suas acima de 10).
`aoComprar` aceita só: `torcida`, `comprarCartas`, `paraBanco`, `curar`, `ponto`.

`Condicao` (uma chave): `setor`, `formacao`, `marcasMin`, `lesaoNaMao`, `cartasMin`, `cartasMax` (baralho+mão+mesa+descarte), `jogadoresMin`, `jogadasMin` (cartas jogadas no turno, contando esta), `sofridosMin`, `semResultado`.

**Passivos** (time, campo e formação; cumulativos; aceitam `se`): `torcidaTurno v`, `torcidaPorTipo tipo v`, `desconto tipo v`, `cartaExtra v`, `imune`, `curaTurno v`, `trocaGratis`, `vagaBanco v`, `pontoTurno v`, `compraPorSofrido v max`, `bonusTopo v`.

**Regras de ataque:** 1 pendente por adversário e nunca o mesmo `cardId` na mesma vítima; `imune` e depois `reacao` anulam (não entram na lista nem no confronto); teto por turno −4 torcida, sobretaxa 4, 2 descartes. Pontos avulsos (`ponto`, `pontoTurno`): máximo 3 por turno.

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
  custo(state, cardId, jogadorIndex, origem?) -> number,  // origem 'janela' soma a sobretaxa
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
    torcida, marcas, ataques:[{cardId,e,v,de}], sofridos, suspensos:[uid], sobretaxa, pontosTurno, jogadas,
    imuneUsado, varUsado, comprouResultado, trocouJanela, retaFinal }],
  janela: [Inst|null] /* 8 */, janelaBaralho:[[Inst]] /* por vaga */, janelaDescarte:[[Inst]],
  lesoesPilha:{[id]:n}, queimadas:[Inst],
  prog,                       // de VPF.progress
  pendente: null | { jogador, tipo:'alvo'|'cartas'|'opcao'|'ganhar', motivo, texto,
                     opcoes:[{id, rotulo, uid?, cardId?}], min, max },
  fim: boolean,
  log: [{ rodada, jogador, texto }],     // frases para o "lance a lance"
  eventos: [Evento]                      // registro estruturado para a tela
}
// Evento = { n, rodada, jogador /* índice */, tipo, cardId?, alvo? /* índice */, v?, ... }  (n cresce de 1 em 1)
//   turno                      começo do turno de `jogador`
//   jogou {cardId}             carta jogada (inclui as viradas do topo)
//   comprou {cardId, v:preço, origem} | ganhou {cardId} | trocouJanela {cardId: a que saiu}
//   ataque {cardId, alvo} | anulado {cardId, alvo, var?}      jogador = atacante
//   sofreu {v: quantos ataques} | descartou {cardId}          jogador = vítima
//   lesao {cardId}             ganhou uma Lesão          | marca {v} | grave {cardId: foi ao banco pela 5ª marca}
//   banco {cardId} | queimou {cardId} | topo {cardId} | aposta {cardId, acertou}
//   embaralhou {v: cartas} | semCartas | ponto {v} | marco {marco}
// Só carrega informação pública: compras do baralho para a mão não geram evento.
Inst = { uid: number, id: cardId }
```
- `pendente.jogador` é sempre o ativo. `ids` são `opcoes[].id`; a engine valida `min`/`max`.
- `motivo`: `queimar`, `emprestar` (tipo `cartas`), `apostar` (tipo `opcao`), `paraBanco`, `reciclar`, `bancoEntra`, `bancoSai`, `escolha`, `ataque`, `ganhar`, `substituirCampo` (4º jogador em campo), e nos marcos `paraBanco` (Estadual) e `ganhar` (Libertadores).
- Efeitos e marcos restantes ficam numa fila interna em `state` e continuam após a escolha. Não abrir pendente sem opções.

**Ordens e detalhes obrigatórios:**
- `createGame` sorteia `primeiro`; `jogadores` mantém a ordem recebida e o turno segue o índice. A rodada vira ao voltar ao `primeiro`.
- Começo do turno: ataque pendente, `curaTurno`, `torcidaTurno`, lanterna +1, reta +1, bônus inicial (só rodada 1); somar os ganhos e subtrair o ataque (pode ficar negativo).
- 5ª marca: resolve na hora para qualquer jogador; sorteia entre baralho+descarte+mão sem resultados (lesão = qualquer carta de tipo `lesao`); se a carta não é lesão e o banco está cheio, nada se move; marcas voltam a 0 (excedentes se perdem). `registrarGrave` só se moveu carta não lesão.
- Compra: desconta `custo()`, move para o descarte, executa `aoComprar`, e para resultado chama `addResultado`. A vaga da Janela fica `null` até o fim do turno. Janela: cada vaga usa a própria pilha; vazia, embaralha o próprio descarte; sem nada, fica `null` e o log avisa. Baralho do jogador vazio: embaralha o descarte (log "embaralhou o descarte"); sem os dois, log "sem cartas para comprar".
- Jogar: a carta vai para `mesa` (jogador para `campo`, formação para `formacao`, a anterior ao `descarte`). Jogar lesão: torcida, vai ao `descarte` (ou ao banco, `destino`), recebe `marcas`.
- Fim do turno: `mesa` e toda a mão exceto lesões (todos os tipos) vão ao descarte; completa a mão; zera torcida e flags; repõe a Janela; passa a vez.
- Fim do jogo: assim que `campeao()` existir, `fim=true`, limpar pendente e fila. Sem campeão, `fim=true` ao terminar a rodada 30.

## 7. `VPF.bots`
```js
VPF.bots = { escolher(state) -> action };  // para o jogador ativo, inclusive pendentes
```
Perfis: `ofensivo`, `equilibrado`, `sabotador` e um por estratégia: `elenco`, `enxuto`, `craques`, `pontos` (nunca compra Resultado, salvo para fechar 24), `roda`, `escuro`, `cascagrossa`. Determinístico, sem mutar `state`, sempre ação válida, sem olhar mão alheia nem ordem de baralho.

## 8. Interface
`VPF.ui.start(rootEl)`: escolha de time; mão, torcida, marcas, banco, campo e formação; Janela e Reserva com custo real; mapa (`VPF.progress.render`); pendentes resolvidos clicando; botão "Jogar tudo" (para nas escolhas; não joga Lesão); botão "Encerrar turno"; registro do que os bots fizeram; turno de cada bot em até 3 s, com opção de acelerar; tabela final.

## 9. Testes mínimos
- cards: ids, contagens da seção 3, só efeitos/passivos/condições da lista.
- progress: marcos, teto, cada critério de desempate, lanterna.
- engine: baralho inicial, mão retida, 5ª marca, banco cheio, limite de 1 resultado, limites de ataque, VAR, queima, topo, baralho vazio, fim imediato.
- bots: 100 partidas de 4 bots terminam sem ação inválida; informar a mediana de rodadas (meta 12 a 18).
