# v2: Lesões variadas e limpeza de baralho (proposta, números sem playtest)

## 1. Três destinos (o banco continua importando)
| Destino | Ocupa vaga? | Volta? | Quem alcança |
|---|---|---|---|
| **Banco** | sim (Lesão não) | sim, por troca | a maioria da limpeza |
| **Queima** (sai do jogo) | não | não | só Lesão, carta de custo 0 ou carta já no banco; única exceção: Venda pro Exterior (1 cópia) |
| Descarte | não | sim, no embaralhamento | ciclo normal |

As regras originais ficam: 5 marcas, banco de 4 vagas, Lesão no banco de graça, Resultado nunca sai, Lesão pode ficar na mão.

## 2. Tipos de Lesão (todas opcionais: jogar ou segurar)
| id | Nome | Torcida | Ao jogar | Segurar significa |
|---|---|---|---|---|
| `lesao` (atual) | Lesão | 1 | 1 marca, vai ao descarte | 1 vaga da mão presa |
| `fisgada` | Fisgada na Coxa | 2 | 2 marcas, descarte | dá para "apressar" a 5ª marca de propósito |
| `tornozelo` | Tornozelo Torcido | 0 | sem marca; troque 1 carta da mão; descarte | lixo puro, melhor jogar |
| `caibra` | Cãibra | 1 | sem marca; descarte 1 outra carta da mão (se houver); descarte | evita perder a outra carta |
| `joelho` | Cirurgia no Joelho | 0 | 2 marcas e **vai direto para o banco** (sem vaga) | some de vez se você aguentar as marcas |

- O baralho inicial não muda (2 `lesao`). As novas vêm de uma **pilha do departamento médico**: 4 de cada; acabou, não se ganha. Lesão queimada volta para a pilha.
- A 5ª marca sorteia como hoje; qualquer tipo de Lesão entra no banco sem ocupar vaga.

**De onde vêm** (ajuste em cartas existentes; alinhar com quem revisa os "Toma essa!"):
| Carta | Novo efeito |
|---|---|
| `carretilha` | troca "leve 1 marca" por "ganhe 1 Fisgada" (no descarte) |
| `no-sacrificio` | "ganhe 1 Cãibra. Compre 2 cartas." |
| `carrinho` | "um rival ganha 1 Tornozelo Torcido" |
| `entrada-criminosa` | "um rival ganha 1 Cirurgia no Joelho. Você leva 1 marca." |

## 3. Cartas de limpeza (10 ids, 15 cópias, todas na Janela)
| id / Nome | Tipo, custo, torcida, cópias | Texto | Efeito |
|---|---|---|---|
| `fisio` Sessão de Fisio | tecnico, 2, 1, x2 | Queime 1 Lesão. Cure 1 marca. | `queimar v:1 filtro:'lesao'`, `curar v:1` |
| `banho-gelo` Banho de Gelo | tecnico, 3, 1, x2 | Troque até 2 cartas. Lesão trocada vai ao banco. | `reciclar v:2 lesaoAoBanco:true` |
| `toque-primeira` Toque de Primeira | drible, 3, 2, x2 | Ao contratar: 1 carta ao banco. | `aoComprar: paraBanco v:1` (já existe) |
| `chapeu` Chapéu no Zagueiro | drible, 5, 2, x2 | Mande ao banco 1 carta de custo 0 do descarte. | `paraBanco v:1 filtro:'inicial' onde:'descarte'` |
| `rescisao` Rescisão Amigável | tecnico, 4, 2, x2 | Queime 1 carta do banco. Depois mande 1 ao banco. | `queimar v:1 onde:'banco'`, `paraBanco v:1` |
| `emprestimo` Empréstimo ao Rival | tecnico, 4, 1, x1 | Passe 1 carta de custo 0 da mão ao descarte de um rival. | `emprestar` |
| `barca` Barca de Dispensa | tecnico, 6, 1, x1 | Queime até 2 cartas de custo 0. | `queimar v:2 filtro:'inicial'` |
| `venda` Venda pro Exterior | tecnico, 4, 0, x1 | Queime 1 carta da mão. Ganhe torcida = custo + 1 (máx. 5). | `queimar v:1 onde:'mao' rende:true` |
| `dona-gesso` Dra. Nena Gesso | jogador (defesa), 4, 1, x1 | Ao entrar: até 2 Lesões ao banco. +1 torcida por turno com Lesão na mão. | `paraBanco v:2 filtro:'lesao'`; passivo `torcidaTurno v:1 se:{lesaoNaMao:true}` |
| `dm` Departamento Médico | formacao, 5, 1, x1 | Cure 1 por turno. No fim do turno, 1 Lesão retida vai ao banco. | `curaTurno v:1`, `limpaFim` |

A Janela passa de 60 para 75 cartas (atualizar CONTRATO e teste). Se o gerente quiser manter 60, cortar 1 cópia de cartas repetidas de outros tipos.

## 4. O que o motor precisa
**Base (antes de tudo):** criar `eLesao(c) = def(c).tipo === 'lesao'` e trocar todo `id === 'lesao'` / `!== 'lesao'`:
- `engine.js`: `condicao`, `vagasBanco`, `obrigatoria`, `lesaoGrave`, `paraBanco`, `resolver`, `trocaBanco`, `bancoSai`, `encerrar`.
- `bots.js`: `valor`, `paraBanco`, lista de jogáveis, escolha da Lesão. `ui.js`: jogáveis, "Jogar tudo", rodapé e dica.

**CardDef de Lesão:** `marcas` (padrão 1), `destino: 'descarte'|'banco'`, `efeitos` (hoje não rodam em Lesão: enfileirar depois de `marcar`).

| Novo | Semântica |
|---|---|
| `paraBanco` + `filtro:'lesao'\|'inicial'`, `onde:'mao'\|'descarte'` | restringe as opções; sem os campos, igual a hoje. `inicial` = custo 0 (inclui Lesões) |
| `reciclar` + `lesaoAoBanco` | Lesões escolhidas vão ao banco em vez do descarte |
| `{e:'queimar', v, filtro?, onde?, rende?}` | 0..v cartas (padrão: mão ou descarte) saem do jogo; nunca Resultado. `onde:'banco'` libera vaga. Pendente `motivo:'queimar'` |
| `{e:'emprestar'}` | escolhe carta e depois rival; conta como ataque (`imune` barra, vale no confronto direto), imediato |
| `{e:'darLesao', id, alvo:'eu'\|'rival'}` | pega da pilha para o descarte; em rival, mesmas regras de `emprestar` |
| `{e:'descartarOutra'}` | Cãibra: escolhe 1 carta não Lesão nem Resultado da mão para o descarte |
| `{p:'limpaFim'}` | em `encerrar`, antes de completar a mão: 1 Lesão da mão vai ao banco |

Estado novo: `lesoesPilha: {id: n}` e `queimadas: [Inst]`. Queima não chama `registrarGrave` (não pesa no desempate 6). `emprestar` e `queimar` ficam fora de `aoComprar`. Testes: ampliar `EFEITOS`/passivos; cobrir banco cheio aceitando qualquer Lesão, e queima liberando vaga.

## 5. Como os bots escolhem o que remover
Ordem de remoção (primeiro = sai antes): `tornozelo`, `caibra`, `lesao`, `fisgada`, `joelho`, `drible-enfeite`, `drible-bonito`, `toma-essa`, e depois as compradas por custo crescente.

1. **Lesões primeiro** no banco (não custam vaga). Cartas compradas só saem pela Venda.
2. **Piso do baralho:** parar de remover cartas não Lesão quando sobrarem 8 (perfil "baralho enxuto": 6).
3. **Vagas:** com 2+ livres, mandam custo 0; com 1 livre, guardam-na se têm carta de troca no baralho.
4. **Queima x banco:** se puder escolher, queimam a carta que gastaria vaga. Rescisão queima a pior do banco.
5. **Toma essa:** não remover se o baralho tiver cartas que premiam ataques (estratégia do v2).
6. **Empréstimo:** dá a pior carta de custo 0 ao líder. **Venda:** só com carta de valor até 1,5, ou se a torcida ganha alcança um Resultado neste turno.
7. **Jogar Lesão:** `tornozelo` sempre; `caibra` se a outra descartada for custo 0; `lesao`/`fisgada`/`joelho` se não fechar a 5ª marca, ou se o banco estiver cheio, ou se o baralho for fraco (regra atual de `qualidade < 0.4`).
8. **Compra de limpeza:** nota +2 com 4+ cartas fracas; -3 quando não houver alvo.
