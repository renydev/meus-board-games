# v2: estratégias e combos

Proposta, sem playtest nem simulação: custos, cópias e limites são pontos de partida. ★ = efeito, condição ou passivo **novo**.

## 0. Janela: como garantir as 7 estratégias

Continua com 8 cartas, mas cada vaga tem **pilha própria**: 7 "vitrines" (uma por estratégia) + 1 vaga livre.

- Comprar ou trocar uma carta revela outra **da mesma pilha**; o descarte de cada pilha é reembaralhado nela.
- Assim há sempre 1 carta de cada estratégia à venda (100%, não só "frequente"). Com pilha única de ~120 cartas e ~12 por estratégia, uma estratégia ficaria sumida cerca de 40% do tempo.
- Cada vitrine: ~12 cópias, 6+ ids, pelo menos 4 cópias de custo ≤ 4. Na abertura, pelo menos 3 vagas de custo ≤ 4.
- Engine: `janelaBaralho` e `janelaDescarte` viram arrays por vaga. `CardDef` ganha `vitrine: 1..7` (sem o campo = livre). A UI escreve o nome da estratégia em cada vaga.

| Vaga | Vitrine | Cartas atuais que entram | Novas |
|---|---|---|---|
| 1 | Elenco Cheio | olheiro ×2, contratacao-bombastica | 9 |
| 2 | Enxuto | peneira ×2, poupar-titular + limpeza (agente de lesões) | 6 |
| 3 | Craques | nando, duda ×2, maestro, chico | 7 |
| 4 | Pontos Corridos | jogo-da-torcida ×2, bicicleta, toinho | 9 |
| 5 | Roda a Bola | corta-luz ×2, prelecao ×2, de-letra, leo, treino-fechado ×2 | 5 |
| 6 | No Escuro | ginga-de-varzea ×2, no-sacrificio | 9 |
| 7 | Casca-Grossa | as 12 "Toma essa!" atuais + as do agente de ataques | 7 |
| 8 | Livre | todo o resto | 0 |

## 1. Primitivas novas (todas as que este documento usa)

- ★ `Condicao`: `{cartasMin:n}` / `{cartasMax:n}` (suas cartas em baralho+mão+mesa+descarte), `{jogadoresMin:n}`, `{jogadasMin:n}` (cartas jogadas no turno, contando esta), `{sofridosMin:n}`, `{semResultado:true}` (nenhum Resultado em nenhuma zona).
- ★ Campo `por` em `torcida`: `{e:'torcida', v, por:'jogadores'|'sofridos'|'blocoDe5', max}`. `blocoDe5` = cada 5 cartas suas acima de 10.
- ★ `{e:'jogarTopo', v}`: revela o topo do baralho e joga na hora, v vezes. Lesão é jogada (leva a marca); Resultado vai para a mão. Cartas jogadas assim dão +1 torcida.
- ★ `{e:'apostar'}`: escolha um tipo (drible, técnico, ataque, outro) e revele o topo. Acertou: +3 torcida e a carta vai para a mão. Errou: vai ao descarte.
- ★ Passivos: `{p:'pontoTurno', v, se}` (começo do turno), `{p:'compraPorSofrido', v}`, `{p:'bonusTopo', v}` (torcida extra por carta vinda de `jogarTopo`).
- Teto global: **máximo 2 pontos avulsos por turno** (marcos e Resultados não contam).

Nas tabelas: "T" = torcida base; "c" = custo.

## 2. As estratégias

### 1. Elenco Cheio (baralho grande)
Comprar muito, barato ou de graça. Lesões e Resultados se diluem e os bônus crescem com o tamanho.

| Carta | c | ×  | T | Texto / efeito |
|---|---|---|---|---|
| Categoria de Base (técnico) | 3 | 3 | 1 | Carta de custo ≤3 de graça. `ganharCarta custoMax:3` |
| Grito da Massa (drible) | 4 | 3 | 1 | +1 torcida a cada 5 cartas acima de 10 (máx. 3). ★`torcida por:'blocoDe5'` |
| Elenco Numeroso (formação) | 5 | 1 | 1 | Com 18+ cartas, mão com 1 a mais. `cartaExtra` + ★`se cartasMin:18` |
| Rodízio (técnico) | 5 | 2 | 1 | Compre 1. Com 18+, compre mais 1. `comprarCartas` + ★`se cartasMin:18` |

**Combo:** Base → Base de novo (baralho chega a 18 cedo) → Elenco Numeroso + Grito da Massa (+3).
**Fraco:** demora a ligar; craques e peças boas reaparecem pouco.

### 2. Enxuto (baralho pequeno)
Tirar o entulho e ver as mesmas cartas boas todo turno. Jogadores em campo também saem do baralho.

| Carta | c | × | T | Texto / efeito |
|---|---|---|---|---|
| Time Entrosado (drible) | 4 | 3 | 2 | Com até 9 cartas, +2 torcida. ★`se cartasMax:9` |
| Onze Ideal (formação) | 5 | 1 | 1 | Com até 9 cartas, +2 torcida por turno. `torcidaTurno` + ★`cartasMax:9` |
| Jogo de Memória (técnico) | 3 | 2 | 1 | Compre 1. Com até 9, cure 2. `comprarCartas` + `curar` ★`se` |

**Precisa do agente de limpeza:** remover carta **sem ocupar banco** (o banco de 4 não chega para ir de 10 a 9 e ainda absorver compras e lesões), custo 2–4, pelo menos 4 cópias nesta vitrine.
**Combo:** limpar Lesões e iniciais → Onze Ideal + 2 Time Entrosado: mão quase repetida com +6.
**Fraco:** comprar Resultado suja e estoura o limite de 9; descarte forçado dói mais.

### 3. Craques (só jogadores-chave)
3 jogadores em campo que se multiplicam; quase nada além deles.

| Carta | c | × | T | Texto / efeito |
|---|---|---|---|---|
| Capitã Braçadeira (jogador, meio) | 5 | 1 | 1 | Ao entrar com 3 em campo, compre 2. `comprarCartas v:2` ★`se jogadoresMin:3` |
| Panelinha (drible) | 3 | 3 | 1 | +1 torcida por jogador em campo. ★`torcida por:'jogadores'` |
| Juninho Decisivo (jogador, ataque) | 6 | 1 | 2 | Com 3 em campo, +1 ponto por turno. ★`pontoTurno se jogadoresMin:3` |
| Coletiva do Craque (técnico) | 4 | 2 | 1 | Ganhe de graça carta de custo ≤5; com 3 em campo, +1 ponto. `ganharCarta`, `ponto` ★`se` |

**Combo:** Javali/Chico + Duda + Capitã + Juninho → Panelinha vale +4, e 1 ponto por turno.
**Fraco:** caro no começo; ataques de marca e a 5ª marca podem tirar peça antes de entrar.

### 4. Pontos Corridos (subir sem comprar Resultado)
Só pontos avulsos. Alvo: 24 perto da rodada 15, igual a quem compra Resultado.

| Carta | c | × | T | Texto / efeito |
|---|---|---|---|---|
| Fair Play (técnico) | 4 | 4 | 1 | Sem Resultado no seu baralho: +1 ponto. ★`se semResultado` |
| Show de Bola (drible) | 5 | 3 | 1 | Se for a 5ª carta ou mais do turno: +1 ponto. ★`se jogadasMin:5` |
| Projeto de Longo Prazo (formação) | 6 | 2 | 1 | Sem Resultado: +1 ponto por turno. ★`pontoTurno se semResultado` |

**Combo:** Projeto + Fair Play na mão = 2 pontos (o teto) todo turno; o resto do baralho vira compra de cartas para achar Fair Play.
**Fraco:** 0 vitórias e 0 gols, perde todo empate na tabela; um Resultado ganho sem querer desliga tudo; trocar a formação apaga o motor.

### 5. Roda a Bola (compra muito, gira o baralho)
Encadear compras até jogar quase o baralho inteiro no turno.

| Carta | c | × | T | Texto / efeito |
|---|---|---|---|---|
| Tabelinha (drible) | 3 | 3 | 1 | Compre 1. `comprarCartas v:1` |
| Olé! (drible) | 5 | 2 | 1 | Com 7+ cartas jogadas, +3 torcida. ★`se jogadasMin:7` |

**Combo:** Tabelinha ×3 + Preleção + Corta-Luz → Olé! e Show de Bola por último (a ordem de jogar é a decisão).
**Fraco:** reembaralha e reencontra o que sujou; marca e descarte atrapalham pouco, mas "−torcida" corta a compra grande.

### 6. No Escuro (joga sem ver)
Apostar no topo do baralho: mais valor por carta, menos controle.

| Carta | c | × | T | Texto / efeito |
|---|---|---|---|---|
| Chute de Olhos Fechados (drible) | 3 | 3 | 1 | Jogue o topo do baralho. ★`jogarTopo v:1` |
| Palpite da Rodada (técnico) | 2 | 3 | 1 | Aposte no tipo do topo. ★`apostar` |
| Vai que é Tua (técnico) | 5 | 2 | 1 | Jogue 2 cartas do topo. ★`jogarTopo v:2` |
| Raça Cega (formação) | 4 | 1 | 1 | Cartas do topo dão +1 torcida a mais. ★`bonusTopo` |

**Combo:** Raça Cega + Vai que é Tua puxando outro Chute: cada carta do escuro rende +2. Baralho limpo melhora as apostas.
**Fraco:** pode puxar Lesão (marca obrigatória) ou Resultado; depende da composição do baralho.

### 7. Casca-Grossa (aproveita os "Toma essa!")
Quanto mais apanha, mais rende. Sem apanhar, as cartas ainda são medianas.

| Carta | c | × | T | Texto / efeito |
|---|---|---|---|---|
| Sangue Quente (drible) | 3 | 3 | 1 | +2 torcida por "Toma essa!" sofrido. ★`torcida por:'sofridos'` v:2 |
| Couro Grosso (jogador, defesa) | 4 | 2 | 1 | No começo do turno, compre 1 por ataque sofrido (máx. 2). ★`compraPorSofrido` |
| Volta por Cima (técnico) | 5 | 2 | 2 | Com 2+ sofridos, +1 ponto. ★`se sofridosMin:2` |

**Precisa do agente de ataques:** até 3 pendentes por alvo, no máximo 1 por adversário e nunca o mesmo repetido; `j.sofridos` = ataques que acertaram desde o seu último turno (0 a 3, inclui marca; imunidade não conta); ataques baratos para os rivais quererem usar.
**Combo:** 2 sofridos → Couro Grosso compra 2, Sangue Quente +4, Volta por Cima +1 ponto.
**Fraco:** depende dos outros. Se ninguém ataca, é um baralho médio; os rivais podem escolher outro alvo.

## 3. Perfis de bot para simular

`bots.js` passa a somar `perfil.gosto` na `notaCompra` conforme a vitrine da carta (+4 da própria, +1 da livre, −1 das demais).

| Perfil | Compra Resultado | Regras próprias |
|---|---|---|
| `elenco` | da rodada 8 | compra sempre que pagar; Base antes de tudo; sem teto de cartas |
| `enxuto` | da rodada 9, só Vitória/Goleada | limpa primeiro; não passa de 11 cartas; troca a Janela em vez de comprar fraca |
| `craques` | da rodada 7 | jogadores +6 até ter 3; não substitui craque da vitrine 3 |
| `pontos` | **nunca** (só se fechar os 24) | na `escolha`, sempre `ponto`; recusa Resultado de graça |
| `roda` | da rodada 8 | joga primeiro quem compra cartas, deixa `jogadasMin` por último |
| `escuro` | da rodada 6 | em `apostar`, escolhe o tipo mais comum do próprio baralho (sem olhar a ordem) |
| `cascagrossa` | da rodada 6 | ataca quem tem menos pendentes, para provocar resposta; defesa só se `sofridos` 0 |
| `equilibrado` | como hoje | controle da comparação |

Os bots precisam tratar o pendente novo de `apostar` (motivo `apostar`, tipo `opcao`) e jogar em ordem: compras → topo → dribles → condicionais.

## 4. Como validar (`tools/simulate.js`)
- Duas baterias, 2000 partidas cada: (a) 1 perfil novo contra 3 `equilibrado`; (b) 4 perfis sorteados entre os 7.
- Meta: cada perfil vence 18% a 32%; mediana de 12 a 18 rodadas; combo principal ativado em 60%+ das partidas do perfil.
- Caso especial `cascagrossa`: medir também contra 3 bots que atacam muito (meta até 40%).
- Primeiros ajustes se desequilibrar: teto de pontos avulsos, limites 9 e 18 cartas, custo de Projeto de Longo Prazo, T das cartas de `jogarTopo`.
- Contrato v1 a atualizar: hoje limita cartas com `ponto` a 6 cópias e a lista de efeitos é fechada; as duas regras precisam mudar.
