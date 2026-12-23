const test = require('node:test');
const assert = require('node:assert/strict');
require('../src/cards.js'); require('../src/engine.js'); require('../src/ai.js');
const { engine: E, ai, CARDS } = globalThis.VPF;

let uid = 1000;
const cards = (...ids) => ids.map((id) => ({ uid: uid++, id }));
const game = (opts) => E.createGame({ seed: 7, starter: 0, names: ['A', 'B'], ...opts });
// Joga uma rodada com mãos montadas; devolve o resultado
function duel(s, atkIds, defIds) {
  const a = s.attacker, d = 1 - a;
  const A = cards(...atkIds), D = cards(...defIds);
  s.players[a].hand = A; s.players[d].hand = D;
  E.commit(s, a, A.map((c) => c.uid));
  E.commit(s, d, D.map((c) => c.uid));
  return s.last;
}

test('preparação: 10 cartas, mão de 5, mercado 4+2, marcador no meio', () => {
  const s = game();
  for (const pl of s.players) {
    assert.equal(pl.hand.length, 5);
    assert.equal(E.liveCards(pl).length, 10);
  }
  assert.equal(s.market.open.jogada.length, 4);
  assert.equal(s.market.open.jogador.length, 2);
  assert.equal(s.marker, 2);
});

test('ataque maior avança e mantém a posse', () => {
  const s = game();
  assert.equal(duel(s, ['chute'], []).outcome, 'avanco');
  assert.equal(s.marker, 3); assert.equal(s.attacker, 0);
});

test('empate é passe: nada se move', () => {
  const s = game();
  assert.equal(duel(s, ['chute'], ['carrinho']).outcome, 'passe');
  assert.equal(s.marker, 2); assert.equal(s.attacker, 0);
});

test('defesa maior vira a posse sem mover, e o próximo puxão inverte', () => {
  const s = game();
  assert.equal(duel(s, ['drible'], ['carrinho']).outcome, 'virada');
  assert.equal(s.marker, 2); assert.equal(s.attacker, 1);
  E.nextRound(s);
  duel(s, ['chute'], []);
  assert.equal(s.marker, 1);
});

test('gol: três avanços, Carta de Gol, +3 de Torcida e volta ao meio', () => {
  const s = game();
  for (let i = 0; i < 3; i++) { if (i) E.nextRound(s); duel(s, ['chute'], []); }
  assert.equal(s.last.outcome, 'gol');
  assert.equal(s.players[0].goals, 1);
  assert.ok(s.players[0].discard.some((c) => c.id === 'gol'));
  assert.equal(s.players[1].torcida, 3);
  assert.equal(s.marker, 2); assert.equal(s.attacker, 1);
});

test('Drible dá +1 de Torcida por carta', () => {
  const s = game();
  duel(s, ['drible', 'drible'], ['elastico']);
  assert.equal(s.players[0].torcida, 2); assert.equal(s.players[1].torcida, 1);
});

test('Impedimento só na zona certa, só defendendo, e anula até gol', () => {
  const s = game();
  const [imp] = (s.players[1].hand = cards('impedimento'));
  E.commit(s, 0, []);
  assert.equal(E.canCommit(s, 1, imp), false);
  E.commit(s, 1, []); E.nextRound(s);
  s.marker = 4;
  assert.equal(duel(s, ['chute'], ['impedimento']).outcome, 'impedimento');
  assert.equal(s.marker, 4); assert.equal(s.players[0].goals, 0); assert.equal(s.attacker, 0);
  // Para o jogador 1 atacando, a zona perigosa é a oposta
  const t = game({ starter: 1 });
  t.marker = 1;
  assert.equal(duel(t, ['chute'], ['impedimento']).outcome, 'impedimento');
});

test('Substituição compra 1 e obriga a queimar 1', () => {
  const s = game();
  const pl = s.players[0];
  pl.hand = cards('substituicao', 'drible');
  E.useAction(s, 0, pl.hand[0].uid);
  assert.equal(pl.hand.length, 2);
  assert.throws(() => E.commit(s, 0, []));
  E.burnCard(s, 0, pl.hand[0].uid);
  assert.equal(pl.burned.length, 1); assert.equal(pl.hand.length, 1);
});

test('Carta de Gol usada não volta na mesma rodada', () => {
  const s = game();
  const pl = s.players[0];
  pl.hand = cards('gol'); pl.deck = []; pl.discard = [];
  E.useAction(s, 0, pl.hand[0].uid);
  assert.equal(pl.torcida, 1); assert.equal(pl.hand.length, 0);
  E.commit(s, 0, []); E.commit(s, 1, []); E.nextRound(s);
  assert.ok(pl.hand.some((c) => c.id === 'gol'));
});

test('fadiga queima a carta; carta normal vai pro descarte; mão volta a 5', () => {
  const s = game();
  duel(s, ['corrida', 'chute'], []);
  E.nextRound(s);
  assert.deepEqual(s.players[0].burned.map((c) => c.id), ['corrida']);
  assert.equal(s.players[0].hand.length, 5);
});

test('compra: vai pro descarte, repõe a vaga e respeita a Torcida', () => {
  const s = game();
  const o = E.offers(s).find((x) => x.kind === 'jogada');
  assert.throws(() => E.buy(s, 0, o.key), /insuficiente/);
  s.players[0].torcida = o.custo;
  E.buy(s, 0, o.key);
  assert.equal(s.players[0].torcida, 0);
  assert.equal(s.players[0].discard[0].id, o.id);
  assert.ok(s.market.open.jogada[o.slot]);
  s.players[1].torcida = 20;
  assert.throws(() => E.buy(s, 1, 'fixa:contusao'), /turno/);
});

test('Contusão comprada vai pro descarte do adversário', () => {
  const s = game();
  s.players[0].torcida = 4;
  E.buy(s, 0, 'fixa:contusao');
  assert.equal(s.players[1].discard[0].id, 'contusao');
  assert.equal(s.players[0].discard.length, 0);
});

test('formações: 4-3-3 muda valores; 4-5-1 premia o contra-ataque', () => {
  const s = game();
  s.players[0].formation = '4-3-3';
  assert.equal(duel(s, ['drible', 'chute'], []).atk, 5);
  assert.equal(E.cardValue(s, 0, { id: 'carrinho' }, 'def'), 1);
  assert.equal(E.cardValue(s, 0, { id: 'carrinho' }, 'atk'), 0);

  const t = game();
  t.players[1].formation = '4-5-1';
  duel(t, [], ['carrinho']); E.nextRound(t);
  const pl = t.players[1];
  pl.hand = cards('substituicao', 'chute');
  const chute = pl.hand[1].uid;
  E.useAction(t, 1, pl.hand[0].uid);
  E.burnCard(t, 1, pl.hand.find((c) => c.uid !== chute).uid);
  E.commit(t, 1, [chute]); E.commit(t, 0, []);
  assert.equal(t.last.atk, 4);
});

test('blefe: carta sem valor só pode ser jogada com a opção ligada', () => {
  for (const blefe of [false, true]) {
    const s = game({ blefe });
    const [c] = (s.players[0].hand = cards('contusao'));
    assert.equal(E.canCommit(s, 0, c), blefe);
  }
});

test('desempate: ataque do baralho, depois número de cartas', () => {
  const end = (setup) => {
    const s = game(); s.round = 9; setup(s);
    E.commit(s, 0, []); E.commit(s, 1, []); E.nextRound(s);
    return s;
  };
  const a = end((s) => s.players[1].discard.push(...cards('chute')));
  assert.equal(a.phase, 'over'); assert.equal(a.winner, 1); assert.equal(a.tiebreak.por, 'ataque');
  const b = end((s) => s.players[0].discard.push(...cards('carrinho')));
  assert.equal(b.winner, 0); assert.equal(b.tiebreak.por, 'cartas');
  assert.equal(end(() => {}).tiebreak.por, 'moeda');
});

test('IA não usa informação escondida', () => {
  const s = game();
  s.players[0].hand = cards('chute', 'drible', 'drible');
  E.commit(s, 0, s.players[0].hand.map((c) => c.uid));
  const t = structuredClone(s);
  // Mesma composição pública, outras cartas viradas pra baixo
  const pl = t.players[0];
  const all = [...pl.committed, ...pl.deck].reverse();
  pl.committed = all.slice(0, 3); pl.deck = all.slice(3);
  const pick = (g) => ai.chooseCommit(ai.view(g, 1), 'normal', () => 0.5);
  assert.deepEqual(pick(s), pick(t));
});

test('500 partidas IA × IA terminam e nenhuma carta some', () => {
  for (let seed = 1; seed <= 500; seed++) {
    const s = E.createGame({ seed, blefe: seed % 2 === 0 });
    const level = seed % 3 ? 'normal' : 'facil';
    let guard = 0;
    while (s.phase !== 'over') {
      assert.ok(++guard < 50);
      ai.takeTurn(s, s.attacker, level); ai.takeTurn(s, E.activePlayer(s), level);
      for (const p of [s.last.attacker, 1 - s.last.attacker]) ai.shop(s, p, level, Math.random);
      E.nextRound(s);
      const all = s.players.flatMap((p) => [...E.liveCards(p), ...p.burned]);
      assert.equal(new Set(all.map((c) => c.uid)).size, all.length);
      const formacoes = s.log.filter((l) => /muda para o/.test(l.text)).length;
      const compras = s.players[0].bought + s.players[1].bought - formacoes;
      assert.equal(all.length, 20 + compras + s.players[0].goals + s.players[1].goals);
      assert.ok(all.every((c) => CARDS[c.id]) && s.players.every((p) => p.torcida >= 0));
    }
    assert.equal(s.round, 9);
  }
});
