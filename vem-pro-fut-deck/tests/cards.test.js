const test = require('node:test');
const assert = require('node:assert');
require('../src/cards.js');
const { DEFS, TIMES, INICIAL, RESERVA, JANELA } = globalThis.VPF.cards;

const EFEITOS = ['torcida', 'comprarCartas', 'paraBanco', 'reciclar', 'trocaBanco', 'ganharCarta', 'ponto',
  'marca', 'curar', 'ataqueTorcida', 'ataqueDescarte', 'ataqueMarca', 'escolha'];
const AO_COMPRAR = ['torcida', 'comprarCartas', 'paraBanco', 'curar', 'ponto'];
const PASSIVOS = ['torcidaTurno', 'torcidaPorTipo', 'desconto', 'cartaExtra', 'imune', 'curaTurno', 'trocaGratis', 'vagaBanco'];
const TIPOS = ['drible', 'jogador', 'formacao', 'tecnico', 'ataque', 'resultado', 'lesao'];

function condicao(se) {
  if (!se) return;
  const chaves = Object.keys(se);
  assert.strictEqual(chaves.length, 1);
  assert.ok(['setor', 'formacao', 'marcasMin', 'lesaoNaMao'].includes(chaves[0]));
  if (se.setor) assert.ok(['defesa', 'meio', 'ataque'].includes(se.setor));
}
function efeito(ef, aninhado) {
  assert.ok(EFEITOS.includes(ef.e), ef.e);
  condicao(ef.se);
  if (ef.e === 'ganharCarta') assert.ok(ef.custoMax > 0);
  else if (!['trocaBanco', 'escolha'].includes(ef.e)) assert.ok(ef.v > 0);
  if (ef.e === 'escolha') {
    assert.ok(!aninhado);
    assert.ok(ef.opcoes.length >= 2 && ef.opcoes.length <= 3);
    ef.opcoes.forEach((o) => { assert.ok(o.texto); o.efeitos.forEach((x) => efeito(x, true)); });
  }
}
const todos = (d) => [...d.efeitos, ...(d.aoComprar || [])]
  .flatMap((e) => (e.e === 'escolha' ? [e, ...e.opcoes.flatMap((o) => o.efeitos)] : [e]));

test('definições só usam o que o contrato permite', () => {
  for (const [id, d] of Object.entries(DEFS)) {
    assert.strictEqual(d.id, id);
    assert.match(id, /^[a-z0-9-]+$/);
    assert.ok(d.nome && d.texto && TIPOS.includes(d.tipo), id);
    assert.ok(d.custo >= 0 && d.torcida >= 0, id);
    d.efeitos.forEach((e) => efeito(e, false));
    (d.aoComprar || []).forEach((e) => assert.ok(AO_COMPRAR.includes(e.e), id));
    (d.passivo || []).forEach((p) => { assert.ok(PASSIVOS.includes(p.p), id); condicao(p.se); });
    if (d.passivo) assert.ok(['jogador', 'formacao'].includes(d.tipo), id);
    assert.strictEqual(!!d.setor, d.tipo === 'jogador', id);
    assert.strictEqual(!!d.resultado, d.tipo === 'resultado', id);
  }
  assert.strictEqual(new Set(Object.values(DEFS).map((d) => d.nome)).size, Object.keys(DEFS).length);
});

test('baralho inicial, reserva e times', () => {
  assert.strictEqual(INICIAL.reduce((s, c) => s + c.qtd, 0), 10);
  [...INICIAL.map((c) => c.id), ...RESERVA].forEach((id) => assert.ok(DEFS[id], id));
  assert.deepStrictEqual(TIMES.map((t) => t.id), ['fornalha', 'gaviao', 'almirante', 'hercules', 'javali', 'tita', 'tubarao']);
});

test('composição da Janela', () => {
  assert.strictEqual(new Set(JANELA.map((c) => c.id)).size, JANELA.length);
  assert.ok(JANELA.length >= 28);
  const porTipo = {};
  const copias = [];
  for (const { id, qtd } of JANELA) {
    const d = DEFS[id];
    assert.ok(d && qtd >= 1 && qtd <= 3, id);
    assert.ok(d.custo >= 2 && d.custo <= 8, id);
    porTipo[d.tipo] = (porTipo[d.tipo] || 0) + qtd;
    for (let i = 0; i < qtd; i++) copias.push(d);
  }
  assert.deepStrictEqual(porTipo, { drible: 10, jogador: 14, formacao: 6, tecnico: 18, ataque: 12 });
  assert.strictEqual(copias.length, 60);
  assert.ok(copias.filter((d) => d.custo >= 3 && d.custo <= 6).length > 30);
  const decisao = ['escolha', 'paraBanco', 'reciclar', 'trocaBanco', 'marca', 'ataqueTorcida', 'ataqueDescarte', 'ataqueMarca'];
  assert.ok(copias.filter((d) => todos(d).some((e) => decisao.includes(e.e))).length >= 20);
  assert.ok(copias.filter((d) => todos(d).some((e) => e.e === 'ponto')).length <= 6);
});
