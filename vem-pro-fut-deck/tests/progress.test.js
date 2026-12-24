const test = require('node:test');
const assert = require('node:assert/strict');
require('../src/progress.js');
const P = globalThis.VPF.progress;

const IDS = ['p0', 'p1', 'p2', 'p3'];
const EMPATE = { pontos: 1, gp: 1, gc: 1, vitoria: false };
const VITORIA = { pontos: 3, gp: 2, gc: 1, vitoria: true };
const GOLEADA = { pontos: 4, gp: 4, gc: 0, vitoria: true };

const novo = (seed = 1) => P.create(IDS, seed);
const ordem = (prog) => P.tabela(prog).map((l) => l.id);
const posicao = (prog, id) => P.tabela(prog).find((l) => l.id === id).posicao;
const definir = (prog, id, dados) => Object.assign(prog.jogadores[id], dados);
// p0 e p1 empatados em tudo; p0 perderia no sorteio, para o critério testado decidir sozinho.
function empatados() {
  const prog = novo();
  IDS.forEach((id, i) => { prog.jogadores[id].sorteio = [4, 1, 2, 3][i]; });
  definir(prog, 'p0', { pontos: 5 });
  definir(prog, 'p1', { pontos: 5 });
  return prog;
}

test('create: estado zerado, JSON puro e determinístico pela semente', () => {
  const prog = novo(42);
  assert.deepEqual(prog.ordem, IDS);
  assert.deepEqual(prog, novo(42));
  assert.deepEqual(prog, JSON.parse(JSON.stringify(prog)));
  assert.deepEqual(IDS.map((id) => prog.jogadores[id].sorteio).sort(), [1, 2, 3, 4]);
  const sorteios = new Set();
  for (let s = 0; s < 50; s++) sorteios.add(IDS.map((id) => novo(s).jogadores[id].sorteio).join());
  assert.ok(sorteios.size > 5);
});

test('resultados somam pontos, vitórias, empates e gols', () => {
  const prog = novo();
  P.addResultado(prog, 'p0', EMPATE);
  P.addResultado(prog, 'p0', VITORIA);
  P.addResultado(prog, 'p0', GOLEADA);
  const l = P.tabela(prog)[0];
  assert.deepEqual(
    [l.id, l.pontos, l.vitorias, l.empates, l.gp, l.gc, l.saldo],
    ['p0', 8, 2, 1, 7, 2, 5]);
});

test('marcos: só os cruzados na chamada, em ordem, uma vez', () => {
  const prog = novo();
  assert.deepEqual(P.addPontos(prog, 'p0', 3), { pontos: 3, marcos: [] });
  assert.deepEqual(P.addPontos(prog, 'p0', 1), { pontos: 4, marcos: ['estadual'] });
  assert.deepEqual(P.addPontos(prog, 'p0', 0), { pontos: 4, marcos: [] });
  assert.deepEqual(P.addPontos(prog, 'p0', 9), { pontos: 13, marcos: ['copa', 'libertadores'] });
  assert.deepEqual(P.addResultado(prog, 'p0', GOLEADA), { pontos: 17, marcos: ['reta'] });
});

test('teto em 24 e campeão', () => {
  const prog = novo();
  assert.equal(P.campeao(prog), null);
  P.addPontos(prog, 'p2', 23);
  assert.equal(P.campeao(prog), null);
  assert.deepEqual(P.addResultado(prog, 'p2', GOLEADA), { pontos: 24, marcos: ['campeao'] });
  assert.deepEqual(P.addPontos(prog, 'p2', 5), { pontos: 24, marcos: [] });
  assert.equal(P.campeao(prog), 'p2');
  assert.equal(P.TOPO, 24);
  assert.deepEqual(P.MARCOS.map((m) => m.pontos), [4, 8, 12, 16, 24]);
});

test('lanterna: só quando há um único último', () => {
  const prog = novo();
  assert.equal(P.lanterna(prog), null);
  ['p0', 'p1'].forEach((id) => P.addPontos(prog, id, 2));
  assert.equal(P.lanterna(prog), null);
  P.addPontos(prog, 'p2', 1);
  assert.equal(P.lanterna(prog), 'p3');
});

test('critério 1: pontos', () => {
  const prog = empatados();
  definir(prog, 'p0', { pontos: 6 });
  definir(prog, 'p1', { vitorias: 9, gp: 9 });
  assert.equal(ordem(prog)[0], 'p0');
});

test('critério 2: vitórias valem mais que saldo', () => {
  const prog = empatados();
  definir(prog, 'p0', { vitorias: 1 });
  definir(prog, 'p1', { gp: 9 });
  assert.equal(ordem(prog)[0], 'p0');
});

test('critério 3: saldo vale mais que gols pró', () => {
  const prog = empatados();
  definir(prog, 'p0', { gp: 3, gc: 0 });
  definir(prog, 'p1', { gp: 8, gc: 6 });
  assert.equal(ordem(prog)[0], 'p0');
});

test('critério 4: gols pró', () => {
  const prog = empatados();
  definir(prog, 'p0', { gp: 4, gc: 2 });
  definir(prog, 'p1', { gp: 2, gc: 0 });
  assert.equal(ordem(prog)[0], 'p0');
});

test('critério 5: confronto direto conta só ataques dentro do grupo empatado', () => {
  const prog = empatados();
  P.registrarAtaque(prog, 'p1', 'p2'); // fora do grupo
  P.registrarAtaque(prog, 'p1', 'p3'); // fora do grupo
  P.registrarAtaque(prog, 'p0', 'p1');
  definir(prog, 'p0', { graves: 3 });
  assert.equal(ordem(prog)[0], 'p0');
});

test('critério 5: grupo de três soma os ataques contra os outros dois', () => {
  const prog = empatados();
  definir(prog, 'p2', { pontos: 5 });
  P.registrarAtaque(prog, 'p0', 'p1');
  P.registrarAtaque(prog, 'p0', 'p2');
  P.registrarAtaque(prog, 'p2', 'p1');
  assert.deepEqual(ordem(prog), ['p0', 'p2', 'p1', 'p3']);
});

test('critério 6: menos cartas perdidas por lesão', () => {
  const prog = empatados();
  P.registrarGrave(prog, 'p1');
  P.registrarMarcas(prog, 'p0', 9);
  assert.equal(ordem(prog)[0], 'p0');
});

test('critério 7: menos marcas recebidas no total', () => {
  const prog = empatados();
  P.registrarMarcas(prog, 'p1', 2);
  P.registrarMarcas(prog, 'p0', 1);
  assert.equal(ordem(prog)[0], 'p0');
});

test('critério 8: sorteio; posições sem repetição', () => {
  const prog = empatados();
  assert.equal(ordem(prog)[0], 'p1');
  assert.equal(posicao(prog, 'p0'), 2);
  assert.deepEqual(P.tabela(prog).map((l) => l.posicao), [1, 2, 3, 4]);
});

test('jogador desconhecido é erro', () => {
  assert.throws(() => P.addPontos(novo(), 'x', 1), /desconhecido/);
});

// DOM mínimo, só para garantir que render monta, substitui e anima sem navegador.
function domFalso() {
  const doc = {
    createElement: (tag) => {
      const el = {
        tag, ownerDocument: doc, className: '', children: [], attrs: {}, _texto: '',
        style: { setProperty(k, v) { this[k] = v; } },
        appendChild(f) { this.children.push(f); return f; },
        setAttribute(k, v) { this.attrs[k] = v; },
        get lastChild() { return this.children[this.children.length - 1]; },
        set textContent(t) { this._texto = t; this.children = []; },
        get textContent() { return this._texto + this.children.map((c) => c.textContent).join(' '); }
      };
      return el;
    },
    getElementById: (id) => doc.head.children.find((c) => c.id === id) || null
  };
  doc.head = doc.createElement('head');
  return doc;
}
const achar = (el, classe) =>
  (el.className.split(' ').includes(classe) ? [el] : [])
    .concat(...el.children.map((c) => achar(c, classe)));

test('render: um peão por jogador, substitui o conteúdo, estilo uma vez, anima quem subiu', () => {
  const doc = domFalso();
  const alvo = doc.createElement('div');
  const prog = novo();
  const jogadores = IDS.map((id, i) => ({ id, nome: 'Time ' + i, cor: '#123456' }));
  P.render(alvo, prog, jogadores);
  assert.equal(achar(alvo, 'vpf-mapa-peao').length, 4);
  assert.equal(achar(alvo, 'vpf-mapa-subiu').length, 0);
  P.addPontos(prog, 'p1', 4);
  P.render(alvo, prog, jogadores);
  assert.equal(alvo.children.length, 1);
  assert.equal(doc.head.children.length, 1);
  assert.equal(achar(alvo, 'vpf-mapa-subiu').length, 1);
  assert.equal(achar(alvo, 'vpf-mapa-ganho')[0].textContent, '+4');
  assert.match(alvo.textContent, /Libertadores/);
});
