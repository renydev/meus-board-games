const test = require('node:test');
const assert = require('node:assert');
require('../src/cards.js');
const { DEFS, TIMES, INICIAL, RESERVA, JANELA } = globalThis.VPF.cards;

const EFEITOS = ['torcida', 'comprarCartas', 'paraBanco', 'reciclar', 'trocaBanco', 'ganharCarta', 'ponto', 'marca',
  'curar', 'queimar', 'emprestar', 'ganharLesao', 'jogarTopo', 'apostar', 'ataqueTorcida', 'ataqueDescarte',
  'ataquePreco', 'ataqueSuspende', 'ataqueTopo', 'ataqueLesao', 'escolha'];
const AO_COMPRAR = ['torcida', 'comprarCartas', 'paraBanco', 'curar', 'ponto'];
const PASSIVOS = ['torcidaTurno', 'torcidaPorTipo', 'desconto', 'cartaExtra', 'imune', 'curaTurno', 'trocaGratis',
  'vagaBanco', 'pontoTurno', 'compraPorSofrido', 'bonusTopo'];
const CONDICOES = ['setor', 'formacao', 'marcasMin', 'lesaoNaMao', 'cartasMin', 'cartasMax', 'jogadoresMin',
  'jogadasMin', 'sofridosMin', 'semResultado'];
const TIPOS = ['drible', 'jogador', 'formacao', 'tecnico', 'ataque', 'resultado', 'lesao'];

function condicao(se) {
  if (!se) return;
  const chaves = Object.keys(se);
  assert.strictEqual(chaves.length, 1);
  assert.ok(CONDICOES.includes(chaves[0]));
  if (se.setor) assert.ok(['defesa', 'meio', 'ataque'].includes(se.setor));
}
function efeito(ef, aninhado) {
  assert.ok(EFEITOS.includes(ef.e), ef.e);
  condicao(ef.se);
  if (ef.e === 'ganharCarta') assert.ok(ef.custoMax > 0);
  else if (['ataqueLesao', 'ganharLesao'].includes(ef.e)) assert.strictEqual(DEFS[ef.id].tipo, 'lesao');
  else if (!['trocaBanco', 'escolha', 'ataqueSuspende', 'emprestar', 'apostar'].includes(ef.e)) assert.ok(ef.v > 0);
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

test('composição da Janela: 8 vitrines', () => {
  const { VITRINES, LESOES } = globalThis.VPF.cards;
  assert.strictEqual(new Set(JANELA.map((c) => c.id)).size, JANELA.length);
  assert.strictEqual(VITRINES.length, 8);
  Object.keys(LESOES).forEach((id) => assert.strictEqual(DEFS[id].tipo, 'lesao'));
  const copias = VITRINES.map(() => []);
  for (const { id, qtd } of JANELA) {
    const d = DEFS[id];
    assert.ok(d && qtd >= 1 && qtd <= 4, id);
    assert.ok(d.custo >= 2 && d.custo <= 8, id);
    assert.ok(!['resultado', 'lesao'].includes(d.tipo), id);
    for (let i = 0; i < qtd; i++) copias[d.vitrine - 1].push(d);
  }
  copias.forEach((lista, i) => {
    assert.ok(lista.length >= 12, VITRINES[i]);
    assert.ok(lista.filter((d) => d.custo <= 4).length >= 4, VITRINES[i]);
  });
});
