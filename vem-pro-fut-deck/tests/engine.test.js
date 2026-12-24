const test = require('node:test');
const assert = require('node:assert/strict');
require('../src/cards.js');
require('../src/progress.js');
require('../src/engine.js');
require('../src/bots.js');
const { engine: E, bots, progress: P } = globalThis.VPF;

const TIMES = ['gaviao', 'almirante', 'javali', 'tita'];
function jogo(seed = 7, times = TIMES) {
  return E.createGame({ jogadores: times.map((timeId, i) => ({ nome: 'J' + i, timeId, bot: i > 0 })), seed });
}
let uid = 10000;
const c = (id) => ({ uid: ++uid, id });
const eu = (s) => s.jogadores[s.ativo];
const ok = (r) => assert.equal(r.ok, true, r.erro);
const jogar = (s, id) => {
  const carta = c(id);
  eu(s).mao.push(carta);
  ok(E.apply(s, { type: 'jogar', uid: carta.uid }));
  return carta;
};
const limpar = (s) => { eu(s).mao = []; };
const reserva = (cardId) => ({ type: 'comprar', origem: 'reserva', cardId });

test('preparação: 10 cartas, 5 na mão, Janela de 8 com 3 baratas, JSON puro', () => {
  const s = jogo();
  s.jogadores.forEach((j) => {
    assert.equal(j.baralho.length + j.mao.length, 10);
    assert.equal(j.mao.length, 5);
  });
  assert.equal(s.janela.length, 8);
  assert.ok(s.janela.filter((x) => globalThis.VPF.cards.DEFS[x.id].custo <= 4).length >= 3);
  assert.deepEqual(s, JSON.parse(JSON.stringify(s)));
  assert.deepEqual(s, jogo());
});

test('lesão pode ficar na mão; o resto é obrigatório', () => {
  const s = jogo();
  const j = eu(s);
  j.mao = [c('drible-bonito'), c('lesao')];
  assert.equal(E.apply(s, { type: 'encerrar' }).ok, false);
  ok(E.apply(s, { type: 'jogar', uid: j.mao[0].uid }));
  const lesao = j.mao[0].uid;
  ok(E.apply(s, { type: 'encerrar' }));
  assert.equal(j.mao.length, 5);
  assert.ok(j.mao.some((x) => x.uid === lesao));
});

test('5ª marca manda carta ao banco e zera as marcas', () => {
  const s = jogo();
  const j = eu(s);
  j.marcas = 4;
  limpar(s);
  jogar(s, 'lesao');
  assert.equal(j.marcas, 0);
  assert.equal(j.banco.length, 1);
});

test('banco cheio: só lesão entra, e lesão não ocupa vaga', () => {
  const s = jogo();
  const j = eu(s);
  j.banco = [c('lencol'), c('lencol'), c('lencol'), c('lencol'), c('lesao')];
  assert.deepEqual(E.vagasBanco(s, s.ativo), { usadas: 4, total: 4 });
  j.baralho = [c('caneta')];
  j.descarte = [];
  limpar(s);
  j.marcas = 4;
  j.mao = [c('massagem')];
  jogar(s, 'peneira');
  assert.equal(s.pendente, null, 'sem carta que caiba, não pergunta');
  jogar(s, 'lesao');
  assert.equal(j.banco.length, 5);
});

test('no máximo 1 Resultado por turno; Resultado não se joga nem vai ao banco', () => {
  const s = jogo();
  const j = eu(s);
  j.torcida = 20;
  ok(E.apply(s, reserva('empate')));
  assert.equal(E.apply(s, reserva('vitoria')).ok, false);
  assert.equal(s.prog.jogadores[j.id].pontos, 1);
  const res = c('empate');
  j.mao = [res];
  assert.equal(E.apply(s, { type: 'jogar', uid: res.uid }).ok, false);
  j.mao.push(c('peneira'));
  j.descarte = [c('vitoria')];
  ok(E.apply(s, { type: 'jogar', uid: j.mao[1].uid }));
  assert.equal(s.pendente, null);
  ok(E.apply(s, { type: 'encerrar' }));
});

test('1 "Toma essa!" pendente por adversário; ele tira torcida no começo do turno', () => {
  const s = jogo(7, ['gaviao', 'almirante', 'javali', 'hercules']);
  limpar(s);
  const alvo = s.jogadores[(s.ativo + 1) % 4];
  jogar(s, 'vaia');
  ok(E.apply(s, { type: 'escolher', ids: [alvo.id] }));
  jogar(s, 'vaia');
  assert.ok(!s.pendente.opcoes.some((o) => o.id === alvo.id));
  ok(E.apply(s, { type: 'escolher', ids: [s.pendente.opcoes[0].id] }));
  ok(E.apply(s, { type: 'encerrar' }));
  assert.deepEqual(alvo.ataques, []);
  assert.ok(s.log.some((l) => l.texto.includes(`${alvo.nome} começa com −2`)));
});

test('imune barra o primeiro ataque, inclusive marca, e não conta no confronto', () => {
  const s = jogo(7, ['gaviao', 'tubarao', 'javali', 'almirante']);
  s.ativo = 0;
  limpar(s);
  s.jogadores[1].mao = [];
  jogar(s, 'carrinho');
  ok(E.apply(s, { type: 'escolher', ids: ['p1'] }));
  assert.deepEqual(s.jogadores[1].ataques, []);
  assert.deepEqual(s.prog.ataques, {});
  jogar(s, 'carrinho');
  ok(E.apply(s, { type: 'escolher', ids: ['p1'] }));
  assert.ok(s.jogadores[1].descarte.some((x) => x.id === 'tornozelo'));
  assert.equal(s.lesoesPilha.tornozelo, 5);
});

test('4º jogador: escolhe quem sai antes de o efeito de entrada rodar', () => {
  const s = jogo();
  const j = eu(s);
  limpar(s);
  j.campo = [c('tonho-paredao'), c('bira-cadeado'), c('cida-folego')];
  const antes = j.torcida;
  jogar(s, 'leo-foguete');
  assert.equal(s.pendente.motivo, 'substituirCampo');
  assert.equal(j.mao.length, 0);
  ok(E.apply(s, { type: 'escolher', ids: [String(j.campo[0].uid)] }));
  assert.equal(j.campo.length, 3);
  assert.equal(j.mao.length, 1);
  assert.equal(j.torcida, antes + 2);
});

test('formação é substituída pela próxima; torcidaTurno vale ao entrar', () => {
  const s = jogo();
  const j = eu(s);
  limpar(s);
  j.torcida = 0;
  jogar(s, 'tres-cinco-dois');
  assert.equal(j.torcida, 2);
  jogar(s, 'retranca');
  assert.equal(j.formacao.id, 'retranca');
  assert.ok(j.descarte.some((x) => x.id === 'tres-cinco-dois'));
});

test('troca com o banco: a que entra não pode voltar na mesma ação', () => {
  const s = jogo();
  const j = eu(s);
  limpar(s);
  const craque = c('lencol');
  j.banco = [craque];
  const fraca = c('lesao');
  j.mao = [fraca];
  jogar(s, 'mexida');
  ok(E.apply(s, { type: 'escolher', ids: [String(craque.uid)] }));
  assert.deepEqual(s.pendente.opcoes.map((o) => o.uid), [fraca.uid]);
  ok(E.apply(s, { type: 'escolher', ids: [String(fraca.uid)] }));
  assert.equal(j.mao[0].uid, craque.uid);
  assert.equal(j.banco[0].uid, fraca.uid);
});

test('marcos dão prêmio e o fim é imediato', () => {
  const s = jogo();
  const j = eu(s);
  limpar(s);
  P.addPontos(s.prog, j.id, 3);
  j.torcida = 30;
  j.mao = [c('lesao')];
  ok(E.apply(s, reserva('empate')));
  assert.equal(s.pendente.motivo, 'paraBanco');
  ok(E.apply(s, { type: 'escolher', ids: [] }));
  P.addPontos(s.prog, j.id, P.TOPO - 8);
  j.comprouResultado = false;
  ok(E.apply(s, reserva('goleada')));
  assert.equal(s.fim, true);
  assert.equal(s.pendente, null);
  assert.equal(E.apply(s, { type: 'encerrar' }).ok, false);
  assert.deepEqual(E.legalActions(s), []);
});

test('ação inválida não altera o estado', () => {
  const s = jogo();
  const antes = JSON.stringify(s);
  [{ type: 'jogar', uid: -1 }, reserva('goleada'), { type: 'escolher', ids: [] }, { type: 'comprar', origem: 'janela', index: 99 }]
    .forEach((a) => assert.equal(E.apply(s, a).ok, false));
  assert.equal(JSON.stringify(s), antes);
});

test('100 partidas de 4 bots terminam sem ação inválida; o bot não muta o estado', (t) => {
  const rodadas = [];
  const times = globalThis.VPF.cards.TIMES.map((x) => x.id);
  for (let seed = 1; seed <= 100; seed++) {
    const s = E.createGame({
      jogadores: [0, 1, 2, 3].map((i) => ({
        nome: 'B' + i, bot: true, timeId: times[(seed + i) % 7], perfil: bots.PERFIS[(seed + i) % bots.PERFIS.length]
      })),
      seed
    });
    for (let n = 0; !s.fim; n++) {
      assert.ok(n < 20000);
      const antes = seed === 1 ? JSON.stringify(s) : null;
      const acao = bots.escolher(s);
      if (antes) assert.equal(JSON.stringify(s), antes);
      ok(E.apply(s, acao));
    }
    rodadas.push(s.rodada);
  }
  rodadas.sort((a, b) => a - b);
  t.diagnostic('mediana de rodadas: ' + rodadas[50]);
  assert.ok(rodadas[50] >= 12 && rodadas[50] <= 18);
});

test('"Toma essa!" pesa mesmo sem bônus de começo: a torcida fica devendo', () => {
  const s = jogo(7, ['gaviao', 'almirante', 'javali', 'hercules']);
  s.rodada = 2;
  const alvo = s.jogadores[(s.ativo + 1) % 4];
  limpar(s);
  jogar(s, 'toma-essa');
  ok(E.apply(s, { type: 'escolher', ids: [alvo.id] }));
  ok(E.apply(s, { type: 'encerrar' }));
  assert.equal(alvo.torcida, -1);
  limpar(s);
  jogar(s, 'drible-bonito');
  assert.equal(alvo.torcida, 0);
});

test('troca com o banco não vira resgate de graça com a mão vazia', () => {
  const s = jogo();
  const j = eu(s);
  j.banco = [c('lencol')];
  limpar(s);
  jogar(s, 'mexida');
  assert.equal(s.pendente, null);
  assert.equal(j.banco.length, 1);
});

const TRES = ['gaviao', 'almirante', 'javali', 'hercules'];

test('baralho vazio: embaralha o descarte, registra no log; sem nada, avisa', () => {
  const s = jogo();
  const j = eu(s);
  limpar(s);
  j.baralho = [];
  j.descarte = [c('lencol')];
  jogar(s, 'corta-luz');
  assert.equal(j.mao[0].id, 'lencol');
  assert.ok(s.log.some((l) => l.texto === `${j.nome} embaralhou o descarte.`));
  jogar(s, 'corta-luz');
  assert.ok(s.log.some((l) => l.texto === `${j.nome}: sem cartas para comprar.`));
  assert.ok(s.eventos.some((e) => e.tipo === 'embaralhou') && s.eventos.some((e) => e.tipo === 'semCartas'));
  ok(E.apply(s, { type: 'jogar', uid: j.mao[0].uid }));
  // no fim do turno o que estava na mesa volta a circular
  ok(E.apply(s, { type: 'encerrar' }));
  assert.equal(j.mao.length, 3);
});

test('vitrine vazia reembaralha o próprio descarte', () => {
  const s = jogo();
  const velha = s.janela[0];
  s.janelaBaralho[0] = [];
  s.janelaDescarte[0] = [c('olheiro')];
  eu(s).torcida = 5;
  ok(E.apply(s, { type: 'trocarJanela', index: 0 }));
  assert.equal(s.janela[0].id, 'olheiro');
  assert.equal(s.janelaDescarte[0][0].uid, velha.uid);
});

test('mesmo adversário e carta igual não se repetem na mesma vítima', () => {
  const s = jogo(7, TRES);
  s.ativo = 0;
  limpar(s);
  const alvo = s.jogadores[1];
  alvo.mao = [];
  jogar(s, 'vaia');
  ok(E.apply(s, { type: 'escolher', ids: ['p1'] }));
  jogar(s, 'cai-cai');
  assert.ok(!s.pendente.opcoes.some((o) => o.id === 'p1'), 'já tem um meu');
  ok(E.apply(s, { type: 'escolher', ids: ['p2'] }));
  s.ativo = 3;
  limpar(s);
  jogar(s, 'vaia');
  assert.ok(!s.pendente.opcoes.some((o) => o.id === 'p1'), 'carta igual');
  ok(E.apply(s, { type: 'escolher', ids: ['p0'] }));
  jogar(s, 'cai-cai');
  ok(E.apply(s, { type: 'escolher', ids: ['p1'] }));
  assert.deepEqual(alvo.ataques.map((a) => a.de), [0, 3]);
});

test('VAR na mão anula o ataque e fica na mão', () => {
  const s = jogo(7, TRES);
  s.ativo = 0;
  limpar(s);
  s.jogadores[1].mao = [c('var')];
  jogar(s, 'vaia');
  ok(E.apply(s, { type: 'escolher', ids: ['p1'] }));
  assert.deepEqual(s.jogadores[1].ataques, []);
  assert.equal(s.jogadores[1].mao.length, 1);
});

test('atravessador encarece só a 1ª compra da Janela; cartão suspende o craque', () => {
  const s = jogo(7, TRES);
  s.ativo = 0;
  s.rodada = 2;
  limpar(s);
  const alvo = s.jogadores[1];
  alvo.mao = [];
  alvo.campo = [c('duda-motorzinho')];
  jogar(s, 'atravessador');
  ok(E.apply(s, { type: 'escolher', ids: ['p1'] }));
  s.ativo = 3;
  limpar(s);
  jogar(s, 'cartao-amarelo');
  ok(E.apply(s, { type: 'escolher', ids: ['p1'] }));
  s.ativo = 0;
  limpar(s);
  ok(E.apply(s, { type: 'encerrar' }));
  assert.equal(alvo.torcida, 0, 'Duda suspenso');
  const id = s.janela[0].id;
  assert.equal(E.custo(s, id, 1, 'janela'), E.custo(s, id, 1) + 2);
  alvo.torcida = 20;
  ok(E.apply(s, { type: 'comprar', origem: 'janela', index: 0 }));
  assert.equal(alvo.sobretaxa, 0);
});

test('queimar tira do jogo, libera vaga do banco e devolve a Lesão à pilha', () => {
  const s = jogo();
  const j = eu(s);
  limpar(s);
  const velho = c('drible-enfeite');
  const dor = c('tornozelo');
  j.banco = [velho];
  j.mao = [dor];
  j.descarte = [];
  j.baralho = [];
  jogar(s, 'barca');
  assert.ok(s.pendente.opcoes.some((o) => o.uid === velho.uid));
  ok(E.apply(s, { type: 'escolher', ids: [String(velho.uid), String(dor.uid)] }));
  assert.equal(j.banco.length, 0);
  assert.equal(s.queimadas.length, 1);
  assert.equal(s.lesoesPilha.tornozelo, 7);
});

test('jogar do topo e palpite', () => {
  const s = jogo();
  const j = eu(s);
  limpar(s);
  j.torcida = 0;
  j.baralho = [c('lencol')];
  jogar(s, 'chute-escuro');
  assert.equal(j.torcida, 1 + 3);
  assert.ok(j.mesa.some((x) => x.id === 'lencol'));
  j.baralho = [c('pedalada')];
  jogar(s, 'palpite');
  ok(E.apply(s, { type: 'escolher', ids: ['drible'] }));
  assert.equal(j.mao[0].id, 'pedalada');
});

test('no máximo 3 pontos sem Resultado por turno', () => {
  const s = jogo();
  const j = eu(s);
  limpar(s);
  for (let i = 0; i < 5; i++) jogar(s, 'fair-play');
  assert.equal(s.prog.jogadores[j.id].pontos, 3);
});

test('Cirurgia no Joelho: 2 marcas e vai direto ao banco sem ocupar vaga', () => {
  const s = jogo();
  const j = eu(s);
  limpar(s);
  jogar(s, 'joelho');
  assert.equal(j.marcas, 2);
  assert.equal(j.banco[0].id, 'joelho');
  assert.equal(E.vagasBanco(s, s.ativo).usadas, 0);
});

test('empréstimo passa uma carta de custo 0 ao rival; Sangue Quente e Couro Grosso pagam por apanhar', () => {
  const s = jogo(7, TRES);
  s.ativo = 0;
  s.rodada = 2;
  limpar(s);
  const perna = c('drible-enfeite');
  eu(s).mao = [perna];
  const alvo = s.jogadores[1];
  alvo.mao = [];
  alvo.campo = [c('couro-grosso')];
  jogar(s, 'emprestimo');
  ok(E.apply(s, { type: 'escolher', ids: [String(perna.uid)] }));
  ok(E.apply(s, { type: 'escolher', ids: ['p1'] }));
  assert.ok(alvo.descarte.some((x) => x.uid === perna.uid));
  ok(E.apply(s, { type: 'encerrar' }));
  assert.equal(alvo.sofridos, 1);
  assert.equal(alvo.mao.length, 1, 'Couro Grosso comprou 1');
  limpar(s);
  alvo.torcida = 0;
  jogar(s, 'sangue-quente');
  assert.equal(alvo.torcida, 2 + 3);
});
