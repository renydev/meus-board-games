const test = require('node:test');
const assert = require('node:assert/strict');
require('../src/cards.js'); require('../src/engine.js'); require('../src/ai.js');
const { engine: E, ai, SETUP } = globalThis.VPF;

let uid = 1000;
const cards = (...ids) => ids.map((id) => ({ uid: uid++, id }));
const game = (opts) => E.createGame({ seed: 7, starter: 0, names: ['A', 'B'], formations: ['3-5-2', '3-5-2'], ...opts });
const give = (s, p, ...ids) => (s.players[p].hand = cards(...ids)).map((c) => c.uid);
const at = (z, l) => ({ z, l });
/** Lance pronto para atacar: bola em (z,l), marcações do jogador 1 e mão do jogador 0. */
function attack({ ball = at(2, 1), marks = [], hand = [], opts } = {}) {
  const s = game(opts);
  s.ball = ball; s.from = ball.z;
  const u = give(s, 1, ...marks.map((m) => m[0]));
  E.mark(s, 1, marks.map(([, z, l], i) => ({ uid: u[i], z, l })));
  return [s, give(s, 0, ...hand)];
}

test('preparação: baralho de 10, bola no meio, defesa decide primeiro', () => {
  const s = game();
  assert.deepEqual(s.players.map((p) => p.hand.length), [5, 6]);
  for (const pl of s.players) assert.equal(E.liveCards(pl).length, 10);
  assert.deepEqual(s.ball, at(2, 1)); assert.equal(E.toAct(s), 1);
});

test('marcar: ao lado da bola e até 2 zonas à frente, uma carta por casa, até 3', () => {
  const s = game();
  const u = give(s, 1, 'carrinho', 'toque', 'drible', 'chute');
  assert.equal(E.markable(s).length, 8);
  assert.throws(() => E.mark(s, 1, [{ uid: u[0], ...at(1, 1) }]), /não pode ser marcada/);
  assert.throws(() => E.mark(s, 1, [{ uid: u[0], ...at(2, 1) }]), /não pode ser marcada/);
  assert.throws(() => E.mark(s, 1, [{ uid: u[0], ...at(3, 1) }, { uid: u[1], ...at(3, 1) }]), /por casa/);
  assert.throws(() => E.mark(s, 1, u.map((x, i) => ({ uid: x, ...E.markable(s)[i] }))), /demais/);
  assert.throws(() => E.mark(s, 0, []), /vez/);
  E.mark(s, 1, [{ uid: u[0], ...at(3, 1) }]);
  assert.equal(E.toAct(s), 0); assert.equal(s.players[1].hand.length, 3);
});

test('cada marcação só para o movimento dela', () => {
  for (const [id, mark, to, stopped] of [
    ['toque', 'carrinho', at(3, 1), true], ['toque', 'marcacao', at(3, 1), false], ['drible', 'marcacao', at(3, 1), true],
    ['drible', 'carrinho', at(3, 1), false], ['lancamento', 'impedimento', at(4, 1), true], ['lancamento', 'xerife', at(4, 1), true],
    ['elastico', 'bote', at(3, 0), true], ['tabela', 'linha', at(2, 2), true], ['drible', 'contusao', at(3, 1), false],
  ]) {
    const [s, [c]] = attack({ marks: [[mark, to.z, to.l]], hand: [id] });
    E.move(s, 0, c, to);
    assert.equal(s.attacker, stopped ? 1 : 0, `${id} × ${mark}`);
    assert.deepEqual(s.ball, to);
  }
});

test('lançamento passa por cima da casa do meio', () => {
  const [s, [c]] = attack({ marks: [['xerife', 3, 1]], hand: ['lancamento'] });
  E.move(s, 0, c, at(4, 1));
  assert.equal(s.attacker, 0); assert.equal(s.marks[0].open, false);
});

test('movimentos possíveis valem para os dois lados do campo', () => {
  const s = game();
  assert.deepEqual(E.targetsOf(0, at(2, 0), 'toque'), [at(3, 0), at(2, 1)]);
  assert.deepEqual(E.targetsOf(1, at(2, 0), 'toque'), [at(1, 0), at(2, 1)]);
  assert.deepEqual(E.targetsOf(1, at(0, 1), 'drible'), []);
  assert.equal(E.targets(s, 'chute').length, 0);
});

test('perdeu a bola: rival ataca dali, ganha Torcida, e quem perdeu não compra', () => {
  const [s, [a]] = attack({ marks: [['carrinho', 3, 1]], hand: ['toque', 'drible'] });
  s.players[0].torcida = s.players[1].torcida = 0;
  E.move(s, 0, a, at(3, 1));
  assert.equal(s.phase, 'between'); assert.equal(s.last.outcome, 'desarme'); assert.equal(s.players[1].torcida, 1);
  E.next(s);
  assert.deepEqual([s.phase, s.attacker, s.ball.z, E.attackZone(s)], ['mark', 1, 3, 1]);
  assert.deepEqual(s.players.map((p) => p.hand.length), [1, 2]);
});

test('marcação revelada é descartada; a fechada volta para a mão sem ser mostrada', () => {
  const [s, [a]] = attack({ marks: [['marcacao', 3, 1], ['carrinho', 3, 0]], hand: ['toque'] });
  E.move(s, 0, a, at(3, 1)); E.letGo(s, 1); E.stop(s, 0);
  assert.deepEqual(s.players[1].hand.map((c) => c.id), ['carrinho']);
  assert.deepEqual(s.players[1].discard.map((c) => c.id), ['marcacao']);
  assert.ok(s.last.hidden.every((m) => !('id' in m)));
});

test('Tabela repete o Toque; Corrida repete o Drible e queima', () => {
  const [s, [t]] = attack({ hand: ['tabela'] });
  E.move(s, 0, t, at(2, 0)); E.move(s, 0, null, at(3, 0));
  assert.throws(() => (s.phase === 'react' && E.letGo(s, 1), E.move(s, 0, null, at(4, 0))), /repetir/);
  const [r, [c]] = attack({ hand: ['corrida'] });
  E.move(r, 0, c, at(3, 1)); E.letGo(r, 1); E.move(r, 0, null, at(4, 1)); E.stop(r, 0);
  assert.equal(r.players[0].burned[0].id, 'corrida');
});

test('Pedalada compra 2 ao passar por marcação; Camisa 10 compra 1', () => {
  const [s, [a]] = attack({ marks: [['carrinho', 3, 1]], hand: ['pedalada'] });
  E.move(s, 0, a, at(3, 1));
  assert.equal(s.players[0].hand.length, 2); assert.equal(s.players[0].torcida, 1);
  const [r, [b]] = attack({ hand: ['camisa10'] });
  E.move(r, 0, b, at(3, 2));
  assert.equal(r.players[0].hand.length, 1);
});

test('parar guarda o terreno; dois lances sem avançar entregam a bola', () => {
  const s = game({ formations: ['4-4-2', '4-4-2'] });
  E.mark(s, 1, []); give(s, 0); E.stop(s, 0);
  assert.equal(s.attacker, 0); E.next(s);
  assert.equal(s.players[0].hand.length, 3, 'parou sem jogar compra 1 a mais');
  E.mark(s, 1, []); assert.equal(E.wouldStall(s), true);
  E.stop(s, 0);
  assert.equal(s.attacker, 1); assert.equal(s.last.outcome, 'enrolou');
});

test('falta: só ao entrar no Ataque; mantém a posse, dá 1 carta e a segunda expulsa', () => {
  const s = game();
  for (let i = 0; i < 2; i++) {
    s.ball = at(2, 1); s.from = 2;
    E.mark(s, 1, []);
    assert.equal(E.canFoul(s, 1), false);
    const [a] = give(s, 0, 'toque');
    E.move(s, 0, a, at(3, 1));
    assert.equal(E.toAct(s), 1); E.foul(s, 1);
    assert.deepEqual([s.attacker, s.ball.z], [0, 3]);
    E.next(s);
    assert.equal(s.players[0].hand.length, 3);
  }
  assert.equal(E.maxMarks(s, 1), 2);
  s.ball = at(2, 1); E.mark(s, 1, []);
  E.move(s, 0, give(s, 0, 'toque')[0], at(3, 1));
  assert.equal(s.phase, 'attack', 'sem falta depois do segundo amarelo');
});

test('chute: cantos e cobertura por posição, carta e formação', () => {
  const i = (z, l, f, id) => { const x = E.shotInfoAt(z, l, f, id); return x && [x.corners.length, x.covers]; };
  assert.deepEqual(i(4, 1, '3-5-2', 'chute'), [3, 1]); assert.deepEqual(i(4, 1, '3-5-2', null), [3, 2]);
  assert.deepEqual(i(4, 0, '3-5-2', 'chute'), [2, 1]); assert.equal(i(4, 0, '3-5-2', null), null);
  assert.deepEqual(i(3, 1, '3-5-2', 'chute'), [3, 2]); assert.equal(i(3, 0, '3-5-2', 'chute'), null);
  assert.equal(i(3, 1, '3-5-2', null), null); assert.equal(i(2, 1, '3-5-2', 'chute'), null);
  assert.deepEqual(i(3, 1, '3-5-2', 'foguinho'), [3, 1]);
  assert.deepEqual(i(4, 1, '4-4-2', null), [3, 1]); assert.deepEqual(i(4, 0, '4-3-3', 'chute'), [3, 1]);
  assert.deepEqual(E.shotInfoAt(4, 0, '3-5-2', 'chute').corners, [0, 1]);
});

test('gol: placar, Carta de Gol, +3 de Torcida e saída de quem sofreu', () => {
  const [s, [c]] = attack({ ball: at(4, 1), hand: ['chute'] });
  E.shoot(s, 0, c); assert.equal(E.toAct(s), 0);
  E.aim(s, 0, 2); assert.equal(E.toAct(s), 1);
  assert.throws(() => E.keep(s, 1, [0, 1]), /Cantos/);
  E.keep(s, 1, [0]);
  assert.equal(s.players[0].goals, 1); assert.deepEqual(s.ball, at(2, 1)); assert.equal(s.attacker, 1);
  assert.equal(s.players[1].torcida, 3);
  assert.ok(s.players[0].discard.some((x) => x.id === 'gol'));
});

test('defesa do goleiro rouba a bola; Muralha cobre 1 a mais, sem fechar tudo', () => {
  const [s, [c]] = attack({ ball: at(4, 1), hand: ['chute'] });
  E.shoot(s, 0, c); E.aim(s, 0, 2);
  const [m] = give(s, 1, 'muralha');
  assert.equal(E.coverCount(s, true), 2);
  E.keep(s, 1, [1, 2], m);
  assert.equal(s.attacker, 1); assert.equal(s.last.outcome, 'defesa'); assert.deepEqual(s.ball, at(4, 1));
  const [r, [d]] = attack({ ball: at(4, 0), hand: ['chute'] });
  E.shoot(r, 0, d); assert.equal(E.coverCount(r, true), 1);
});

test('Cabeça Erguida espia uma marcação e compra 1', () => {
  const [s, [o]] = attack({ marks: [['carrinho', 3, 1]], hand: ['olheiro'] });
  E.useAction(s, 0, o, at(3, 1));
  assert.equal(s.seen.length, 1); assert.equal(s.players[0].hand.length, 1);
  assert.equal(E.canUseAction(s, 0, { id: 'olheiro' }), false);
});

test('Substituição compra 2 e queima 1; Carta de Gol dá Torcida', () => {
  const s = game();
  const [x] = give(s, 1, 'substituicao');
  E.useAction(s, 1, x);
  assert.equal(s.players[1].hand.length, 2);
  assert.throws(() => E.mark(s, 1, []), /queimar/);
  E.burnCard(s, 1, s.players[1].hand[0].uid);
  const [g] = give(s, 1, 'gol');
  E.useAction(s, 1, g);
  assert.equal(s.players[1].torcida, 1); assert.equal(s.players[1].hand.length, 1);
});

test('mercado: só entre lances, vai pro topo do monte; Contusão vai pro rival', () => {
  const s = game();
  s.players[0].torcida = 20;
  assert.throws(() => E.buy(s, 0, 'fixa:contusao'), /entre os lances/);
  E.mark(s, 1, []); E.stop(s, 0);
  const o = E.offers(s, 0)[0];
  E.buy(s, 0, o.key); assert.equal(s.players[0].deck.at(-1).id, o.id);
  E.buy(s, 0, 'fixa:contusao'); assert.equal(s.players[1].deck.at(-1).id, 'contusao');
  E.buy(s, 0, 'formacao:4-3-3'); assert.equal(s.players[0].formation, '4-3-3');
  s.players[0].torcida = 0;
  assert.throws(() => E.buy(s, 0, E.offers(s, 0)[0].key), /insuficiente/);
});

test('segundo tempo: saída troca de lado; empate vai aos acréscimos; gol de ouro encerra', () => {
  const s = game();
  const pass = () => { E.mark(s, 1 - s.attacker, []); E.stop(s, s.attacker); E.next(s); };
  s.lance = 9; s.ball = at(4, 0); pass();
  assert.deepEqual([s.lance, s.attacker, s.ball.z, s.ball.l], [10, 1, 2, 1]);
  s.lance = 18; pass();
  assert.equal(s.phase, 'mark'); assert.equal(s.lance, 19);
  s.attacker = 0; s.ball = at(4, 1); E.mark(s, 1, []);
  E.shoot(s, 0, give(s, 0, 'chute')[0]); E.aim(s, 0, 0); E.keep(s, 1, [1]); E.next(s);
  assert.equal(s.phase, 'over'); assert.equal(s.winner, 0); assert.equal(s.tiebreak, 'gols');
});

const dice = () => { let i = 0; return () => ((i++ * 0.618) % 1); };
test('IA não depende do que está escondido: marcações, mão, monte nem canto do chute', () => {
  const [s] = attack({ marks: [['carrinho', 3, 1], ['toque', 4, 1]], hand: ['toque', 'drible', 'lancamento'] });
  s.players[1].hand = cards('marcacao', 'drible');
  const t = structuredClone(s);
  t.marks[0].id = 'drible'; t.marks[1].id = 'marcacao'; t.players[1].hand[0].id = 'carrinho'; t.players[1].hand[1].id = 'toque';
  t.players[1].deck.reverse(); t.players[0].deck.reverse();
  assert.deepEqual(ai.plan(s, 0), ai.plan(t, 0));
  const m = game(), n = structuredClone(m);
  n.players[0].hand.push(n.players[0].deck.shift()); n.players[0].deck.push(n.players[0].hand.shift());
  assert.deepEqual(ai.chooseMarks(m, 1, dice()), ai.chooseMarks(n, 1, dice()));
  const covers = [0, 1, 2].map((corner) => {
    const [g, [c]] = attack({ ball: at(4, 1), hand: ['chute'] });
    E.shoot(g, 0, c); E.aim(g, 0, corner); ai.step(g, 1, 'normal', dice());
    return g.last.shot.covered;
  });
  assert.deepEqual(covers[0], covers[1]); assert.deepEqual(covers[1], covers[2]);
});

test('100 partidas completas terminam e nenhuma carta some', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const s = E.createGame({ seed });
    let guard = 0;
    while (s.phase !== 'over') {
      assert.ok(++guard < 900);
      if (s.phase === 'between') { ai.shop(s, 0); ai.shop(s, 1); E.next(s); }
      else ai.step(s, E.toAct(s), seed % 2 ? 'normal' : 'facil');
      const all = [...s.players.flatMap((p) => [...E.liveCards(p), ...p.burned]), ...s.marks];
      const trocas = s.log.filter((l) => /muda para o/.test(l.text)).length;
      const [a, b] = s.players;
      assert.equal(new Set(all.map((c) => c.uid)).size, 20 + a.bought + b.bought - trocas + a.goals + b.goals);
      assert.equal(all.length, new Set(all.map((c) => c.uid)).size);
      assert.ok(s.players.every((p) => p.hand.length <= SETUP.maoMaxima && p.torcida >= 0));
    }
  }
});
