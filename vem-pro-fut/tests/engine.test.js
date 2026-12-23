const test = require('node:test');
const assert = require('node:assert/strict');
require('../src/cards.js'); require('../src/engine.js'); require('../src/ai.js');
const { engine: E, ai, SETUP } = globalThis.VPF;

let uid = 1000;
const cards = (...ids) => ids.map((id) => ({ uid: uid++, id }));
const game = (opts) => E.createGame({ seed: 7, starter: 0, names: ['A', 'B'], formations: ['3-5-2', '3-5-2'], ...opts });
const give = (s, p, ...ids) => (s.players[p].hand = cards(...ids)).map((c) => c.uid);

test('preparação: mão de 5 (6 para quem não dá a saída), baralho de 10, bola no meio', () => {
  const s = game();
  assert.deepEqual(s.players.map((p) => p.hand.length), [5, 6]);
  for (const pl of s.players) { assert.equal(E.liveCards(pl).length, 10); }
  assert.equal(s.marker, 2); assert.equal(E.toAct(s), 0);
});

test('disputa: cobrir alterna a vez e exige superar o total', () => {
  const s = game();
  const a = give(s, 0, 'drible', 'chute'), d = give(s, 1, 'drible', 'carrinho');
  E.open(s, 0, 'passe', [a[0]]);
  assert.equal(E.duelTotal(s, 0), 2); assert.equal(E.toAct(s), 1);
  assert.throws(() => E.cover(s, 1, [d[0]]), /superar/);
  E.cover(s, 1, [d[1]]);
  assert.equal(E.toAct(s), 0);
  E.cover(s, 0, [a[1]]);
  assert.equal(E.duelTotal(s, 0), 4);
  E.giveUp(s, 1);
  assert.equal(s.marker, 3); assert.equal(s.attacker, 0); assert.deepEqual(s.last.totals, [4, 3]);
});

test('ataque desiste: perde a bola e o rival ganha contra-ataque e Torcida', () => {
  const s = game();
  const a = give(s, 0, 'drible'), d = give(s, 1, 'carrinho');
  E.open(s, 0, 'passe', a); E.cover(s, 1, d); E.giveUp(s, 0);
  assert.equal(s.attacker, 1); assert.equal(s.marker, 2);
  assert.equal(s.players[1].torcida, 1);
  E.next(s);
  assert.deepEqual(E.bonuses(s, 1, 'passe'), [{ label: 'contra-ataque', n: 2 }]);
});

test('lançamento anda 2 casas e começa atrás; não passa da área', () => {
  const s = game();
  const a = give(s, 0, 'drible', 'drible');
  assert.throws(() => E.open(s, 0, 'lancamento', [a[0]]), /vantagem/);
  E.open(s, 0, 'lancamento', a); E.giveUp(s, 1);
  assert.equal(s.marker, 4);
  assert.equal(E.playLegal(s, 'passe'), false);
  s.marker = 3;
  assert.equal(E.playLegal(s, 'lancamento'), false); assert.equal(E.playLegal(s, 'chute'), true);
});

test('gol: placar, Carta de Gol, +3 de Torcida e saída de quem sofreu', () => {
  const s = game(); s.marker = 4;
  const a = give(s, 0, 'chute');
  E.open(s, 0, 'chute', a);
  assert.equal(E.duelTotal(s, 0), 4); assert.equal(E.duelTotal(s, 1), 1);
  E.giveUp(s, 1);
  assert.equal(s.players[0].goals, 1); assert.equal(s.marker, 2); assert.equal(s.attacker, 1);
  assert.equal(s.players[1].torcida, 3);
  assert.ok(s.players[0].discard.some((c) => c.id === 'gol'));
});

test('chute só no Ataque e na Grande área, para os dois lados', () => {
  const s = game();
  assert.equal(E.playLegal(s, 'chute'), false);
  s.attacker = 1; s.marker = 1;
  assert.equal(E.playLegal(s, 'chute'), true);
});

test('falta: para a jogada, mantém a posse, dá +2 e o segundo amarelo expulsa', () => {
  const s = game();
  for (let i = 0; i < 2; i++) {
    const a = give(s, 0, 'drible', 'drible', 'drible');
    E.open(s, 0, 'passe', a);
    E.foul(s, 1);
    assert.equal(s.marker, 2); assert.equal(s.attacker, 0); assert.equal(s.boost, 'falta');
    if (!i) E.next(s);
  }
  s.players.forEach((p) => { p.hand = []; });
  E.next(s);
  assert.equal(s.players[0].hand.length, 2); assert.equal(s.players[1].hand.length, 1);
  const a = give(s, 0, 'drible');
  E.open(s, 0, 'passe', a);
  assert.equal(E.canFoul(s, 1), false);
});

test('não existe falta em chute', () => {
  const s = game(); s.marker = 4;
  E.open(s, 0, 'chute', give(s, 0, 'chute'));
  assert.equal(E.canFoul(s, 1), false);
});

test('Impedimento só quando a bola entraria na área', () => {
  const s = game();
  const f = give(s, 1, 'impedimento');
  E.open(s, 0, 'passe', give(s, 0, 'drible'));
  assert.throws(() => E.offside(s, 1, f[0]));
  E.giveUp(s, 1); E.next(s);
  const g = give(s, 1, 'impedimento');
  E.open(s, 0, 'passe', give(s, 0, 'drible'));
  E.offside(s, 1, g[0]);
  assert.equal(s.attacker, 1); assert.equal(s.marker, 3);
});

test('segurar: +2 cartas, sem repetir em seguida; dá para afastar', () => {
  const s = game({ formations: ['4-4-2', '4-4-2'] });
  s.players[0].hand = [];
  E.hold(s, 0); E.next(s);
  assert.equal(s.players[0].hand.length, 4);
  assert.throws(() => E.hold(s, 0));
  E.clearBall(s, 0);
  assert.equal(s.attacker, 1);
});

test('avançar dá embalo: 1 carta a mais', () => {
  const s = game();
  E.open(s, 0, 'passe', give(s, 0, 'drible')); s.players[1].hand = [];
  E.giveUp(s, 1); E.next(s);
  assert.equal(s.players[0].hand.length, 3); assert.equal(s.players[1].hand.length, 2);
});

test('Substituição compra 2 e queima 1; Carta de Gol dá Torcida', () => {
  const s = game();
  const [x] = give(s, 0, 'substituicao');
  E.useAction(s, 0, x);
  assert.equal(s.players[0].hand.length, 2);
  assert.throws(() => E.hold(s, 0));
  E.burnCard(s, 0, s.players[0].hand[0].uid);
  const [g] = give(s, 0, 'gol');
  E.useAction(s, 0, g);
  assert.equal(s.players[0].torcida, 1); assert.equal(s.players[0].hand.length, 1);
});

test('pontos por situação: tabela, goleiro, lançamento, falta e fadiga', () => {
  const s = game(); s.marker = 4;
  const pt = (p, id, type, n = 1) => E.cardPoints(s, p, { id }, type, n);
  assert.equal(pt(0, 'toque', 'passe', 3), 4);
  assert.equal(pt(1, 'muralha', 'chute'), 8); assert.equal(pt(1, 'muralha', 'passe'), 4);
  assert.equal(pt(0, 'corrida', 'lancamento'), 7);
  s.boost = 'falta'; assert.equal(pt(0, 'falta', 'chute'), 7); s.boost = null;
  s.marker = 2;
  E.open(s, 0, 'passe', give(s, 0, 'corrida')); E.giveUp(s, 1);
  assert.equal(s.players[0].burned[0].id, 'corrida');
});

test('mercado: só entre lances, vai pro topo do monte; Contusão vai pro rival', () => {
  const s = game();
  s.players[0].torcida = 20;
  assert.throws(() => E.buy(s, 0, 'fixa:contusao'), /entre os lances/);
  E.hold(s, 0);
  const o = E.offers(s, 0)[0];
  E.buy(s, 0, o.key); assert.equal(s.players[0].deck.at(-1).id, o.id);
  E.buy(s, 0, 'fixa:contusao'); assert.equal(s.players[1].deck.at(-1).id, 'contusao');
  E.buy(s, 0, 'formacao:4-3-3'); assert.equal(s.players[0].formation, '4-3-3');
  s.players[0].torcida = 0;
  assert.throws(() => E.buy(s, 0, E.offers(s, 0)[0].key), /insuficiente/);
});

test('segundo tempo: saída troca de lado; empate vai aos acréscimos; gol de ouro encerra', () => {
  const s = game();
  s.lance = 9; s.marker = 4; E.hold(s, 0); E.next(s);
  assert.equal(s.lance, 10); assert.equal(s.attacker, 1); assert.equal(s.marker, 2);
  s.lance = 18; s.attacker = 0; E.hold(s, 0); E.next(s);
  assert.equal(s.phase, 'open'); assert.equal(s.lance, 19);
  s.marker = 4; E.open(s, 0, 'chute', give(s, 0, 'chute')); E.giveUp(s, 1); E.next(s);
  assert.equal(s.phase, 'over'); assert.equal(s.winner, 0); assert.equal(s.tiebreak, 'gols');
});

test('IA não depende das cartas escondidas do rival', () => {
  const s = game();
  E.open(s, 0, 'passe', give(s, 0, 'drible').slice(0, 1));
  const t = structuredClone(s);
  s.players[0].hand = cards('chute', 'chute'); t.players[0].hand = cards('contusao', 'camisa10');
  t.players[0].deck.reverse();
  assert.deepEqual(ai.chooseAnswer(s, 1), ai.chooseAnswer(t, 1));
});

test('100 partidas completas terminam e nenhuma carta some', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const s = E.createGame({ seed });
    let guard = 0;
    while (s.phase !== 'over') {
      assert.ok(++guard < 600);
      if (s.phase === 'between') { ai.shop(s, 0); ai.shop(s, 1); E.next(s); }
      else ai.step(s, E.toAct(s), seed % 2 ? 'normal' : 'facil');
      const all = [...s.players.flatMap((p) => [...E.liveCards(p), ...p.burned]), ...(s.duel?.cards.flat() ?? [])];
      const trocas = s.log.filter((l) => /muda para o/.test(l.text)).length;
      const [a, b] = s.players;
      assert.equal(new Set(all.map((c) => c.uid)).size, 20 + a.bought + b.bought - trocas + a.goals + b.goals);
      assert.ok(s.players.every((p) => p.hand.length <= SETUP.maoMaxima && p.torcida >= 0));
    }
  }
});
