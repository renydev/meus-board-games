# v2: "Toma essa!" (proposta, sem playtest)

## 1. Regra nova de acúmulo (substitui REGRAS §7)
- A vítima acumula vários ataques: `j.ataques: [{cardId, e, v, de, imediato}]` (sai `ataquePendente`).
- No máximo **1 de cada adversário** e **nunca duas cartas iguais** (mesmo `cardId`) na mesma vítima.
- Ataques imediatos também entram na lista (já resolvidos, `imediato:true`) e contam no limite. Muda a regra atual das marcas.
- A lista esvazia depois de sofrida, no começo do turno da vítima.
- Teto por turno sofrido: **−4 de torcida** e **2 cartas descartadas**. O excedente se perde.
- Alvo só é válido se o limite permitir e o efeito puder acontecer. Sem alvo, o ataque se perde e a torcida da carta vale.
- Defesa, nesta ordem: `imune` (1º ataque), depois reação da mão. Anulado não entra na lista nem no confronto direto.

## 2. Ataques
"Pendente" = vale no começo ou durante o próximo turno da vítima.

| id / nome | custo | torc. | cópias | texto | efeito exato |
|---|---|---|---|---|---|
| `vaia` Vaia Ensaiada (mantida) | 2 | 1 | 2 (era 3) | Rival começa com −2 torcida. | `ataqueTorcida v:2` |
| `cambista` Cambista | 3 | 1 | 2 | Rival −1 torcida; você +1. | `ataqueTorcida v:1`, `torcida v:1` |
| `cai-cai` Cai-Cai (mantida) | 4 | 2 | 2 | Rival descarta 1 carta. | `ataqueDescarte v:1` |
| `gandula` Gandula Malandro | 3 | 1 | 2 | Some com a boa jogada do rival. | **Imediato** `ataqueTopo v:2`: olha as 2 do topo do baralho dele (embaralha o descarte se faltar); descarta a de maior custo se custo ≥ 3; a outra volta ao topo |
| `bola-murcha` Bola Murcha | 4 | 1 | 2 | Rival ganha uma Bola Murcha. | **Imediato** `ataqueEntulho`: cria `murcha` no descarte dele |
| `atravessador` Atravessador | 3 | 2 | 1 | Na Janela, o rival paga +2 na 1ª compra. | Pendente `ataquePreco v:2`; some na 1ª compra da Janela ou no fim do turno. Mercado fixo não muda |
| `cartao-amarelo` Cartão Amarelo | 4 | 1 | 2 | Um craque do rival fica suspenso. | Pendente `ataqueSuspende alvo:'jogador'`: o Jogador de maior custo em campo (empate: menor uid) fica sem passivos e não satisfaz `setor` até o fim do turno. Exige Jogador em campo |
| `grampo` Grampo na Prancheta | 3 | 2 | 1 | A formação do rival não funciona. | Pendente `ataqueSuspende alvo:'formacao'`. Exige formação |
| `alta-forcada` Alta Antes da Hora | 4 | 2 | 1 | Devolve um perna de pau ao rival. | **Imediato** `ataqueBanco`: a carta não Lesão de menor custo do banco dele vai ao descarte (só Lesões: volta 1 Lesão). Exige banco ocupado |
| `tapetao` Tapetão | 6 | 1 | 1 | Rival à sua frente perde 1 ponto. | **Imediato** `ataquePontos v:1`: só quem tem mais pontos que você; nunca cai abaixo do último marco alcançado (no piso, não é alvo). Não mexe em V, gols |
| `entrada-criminosa` Sola na Canela (mantida) | 6 | 2 | 1 | Rival leva 2 marcas, você 1. | `ataqueMarca v:2`, `marca v:1` |
| `apagao` Apagão (mantida) | 7 | 2 | 1 | Rival descarta 2 cartas. | `ataqueDescarte v:2` |

`murcha` (fora da Janela): tipo `entulho`, custo 0, torcida 0. Obrigatória como as demais; **ao ser jogada sai do jogo**. Suja uma compra e não trava. Não vai ao banco nem ao sorteio da 5ª marca.

Saem `catimba`, `carrinho` e `cera`. `toma-essa` inicial continua −1: como as duas cópias são iguais, só uma fica em cada vítima.

## 3. Defesas e cartas que lucram

| id / nome | tipo | custo | torc. | cópias | efeito exato |
|---|---|---|---|---|---|
| `var` Chama o VAR | tecnico | 3 | 1 | 2 | `reacao:{anula:true}`: na mão, anula o ataque sozinho; a carta fica na mão. Máx. 1 anulação por ciclo |
| `fair-play` Fair Play | drible | 3 | 2 | 2 | `reacao:{comprar:1}`: atacado com ela na mão, compre 1 (o ataque vale). 1 vez por ciclo |
| `contra-ataque` Contra-Ataque | drible | 4 | 1 | 2 | `torcida v:3, se:{sofreuAtaque:true}` |
| `capitao-casca` Capitão Casca Grossa | jogador (defesa) | 4 | 1 | 1 | passivo `revide v:1`: +1 torcida por ataque sofrido neste começo de turno (máx. 3) |
| `resenha` Rei da Resenha | jogador (ataque) | 5 | 1 | 1 | passivo `torcidaPorAlvo v:1`: no começo do turno, +1 por rival com ataque na lista (máx. 3) |
| `provocacao` Volta Olímpica na Cara | tecnico | 4 | 1 | 1 | `porAtacado`: compre 1 carta por rival com ataque na lista (máx. 3) |

Estratégia 7 (lucrar quando os rivais têm muitos ataques): `contra-ataque` + `capitao-casca` + `fair-play`. Ao contrário das anulações, eles **querem** ser atacados; `var` não combina (anulado não conta como sofrido).

## 4. O que o motor precisa
- `ataques[]` no lugar de `ataquePendente` (`engine.js`: `atacar`, filtro de alvos, `iniciarTurno`; `ui.js` mostra a lista com autor e efeito).
- Efeitos novos: `ataqueTopo`, `ataqueEntulho`, `ataquePreco`, `ataqueSuspende`, `ataqueBanco`, `ataquePontos`, `porAtacado`.
- Passivos `revide`, `torcidaPorAlvo`; condição `sofreuAtaque`; campo `reacao` na CardDef; tipo `entulho`.
- `iniciarTurno`: primeiro marca suspensões e conta `sofridos`, depois calcula passivos, teto e descarte.
- `j.suspensos:[uid]` e `j.sobretaxa` (lido por `custo` quando a origem é a Janela), zerados no fim do turno.
- `progress.removerPontos(prog, id, v)` com o piso de marco (não repete prêmio).
- `passivos()` e `condicao()` ignoram os suspensos. A compra inicial de `reacao` não pede escolha: é automática.
- Testes: limite por autor e por carta, tetos, reação + imune, murcha saindo do jogo, piso do Tapetão.
- Contagem: ataques vão de 12 para 18 cópias e entram 9 de defesa/lucro. A Janela passa de 60; o gerente corta de outros tipos ou ajusta o contrato junto com as cartas de lesão.

## 5. Bots: compra e alvo
- **Alvo:** entre os válidos, `nota = utilidade + peso × ameaça − 1,5 × ataques já na lista`.
  - `ameaça` = 3 para o 1º da tabela, 2 para o 2º, 1 para o 3º, 0 para o 4º.
  - `peso`: sabotador 1,5; equilibrado 1; ofensivo 0,5.
  - `utilidade` 0 a 3: torcida = v; descarte = 2v; topo = 2; entulho = 2 (+1 se o baralho dele ≤ 8); preço = 2 se ele joga com ≥ 4 de torcida média, senão 1; suspender = custo do alvo ÷ 3; banco = 2; pontos = 3; marcas = v (+2 se completar 5 com banco vazio; 0 se a 5ª marca só limparia carta fraca).
  - Empate: índice menor a partir do atacante (`(i − atacante + 4) % 4`). Humano não recebe preferência.
- A penalidade por acúmulo espalha os ataques e evita três bots no mesmo jogador.
- **Compra:** `tapetao` só vale se alguém está à frente; `var` +1 se há muitos ataques nos baralhos rivais; `contra-ataque`, `fair-play`, `capitao-casca` +2 com 4 ou mais cartas de ataque compradas pelos rivais.
- **Jogo:** `porAtacado` é jogada depois dos ataques.
