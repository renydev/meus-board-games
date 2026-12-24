/* Partidas bot × bot. Uso: node tools/simulate.js [partidas] [modo] [semente inicial]
   modo: misto (4 perfis sorteados), alvo (cada perfil contra 3 equilibrados), casca (cascagrossa contra 3
   sabotadores) ou todos (padrão). */
require('../src/cards.js');
require('../src/progress.js');
require('../src/engine.js');
require('../src/bots.js');
const { cards, progress, engine, bots } = globalThis.VPF;

const N = Number(process.argv[2]) || 1000;
const MODO = process.argv[3] || 'todos';
const INICIO = Number(process.argv[4]) || 1;
const times = cards.TIMES.map((t) => t.id);
const pct = (v, total) => (total ? ((100 * v) / total).toFixed(1) + '%' : '-');

// sorteio próprio do simulador (não interfere no jogo)
function sorteador(seed) {
  let a = seed * 2654435761 >>> 0;
  return (n) => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return Math.floor((a / 4294967296) * n); };
}
const misturar = (lista, r) => {
  for (let i = lista.length - 1; i > 0; i--) { const k = r(i + 1); [lista[i], lista[k]] = [lista[k], lista[i]]; }
  return lista;
};

function partida(seed, perfis) {
  const r = sorteador(seed);
  const meusTimes = misturar(times.slice(), r);
  const state = engine.createGame({
    seed, jogadores: perfis.map((perfil, i) => ({ nome: 'B' + i, bot: true, timeId: meusTimes[i], perfil }))
  });
  for (let passos = 0; !state.fim; passos++) {
    const a = bots.escolher(state);
    const res = engine.apply(state, a);
    if (!res.ok) throw new Error(`seed ${seed}: ação inválida ${JSON.stringify(a)}: ${res.erro}`);
    if (passos > 20000) throw new Error(`seed ${seed}: partida não termina`);
  }
  return state;
}

function medir(nome, n, escolherPerfis) {
  const rodadas = [];
  const assento = [0, 0, 0, 0];
  const jogos = {}, vitorias = {}, jt = {}, vt = {};
  const cont = { ataque: 0, anulado: 0, queimou: 0, embaralhou: 0, semCartas: 0 };
  let comCampeao = 0;
  for (let seed = INICIO; seed < INICIO + n; seed++) {
    const state = partida(seed, escolherPerfis(seed));
    rodadas.push(state.rodada);
    if (progress.campeao(state.prog)) comCampeao++;
    state.eventos.forEach((e) => { if (e.tipo in cont) cont[e.tipo]++; });
    const vencedor = progress.tabela(state.prog)[0].id;
    state.jogadores.forEach((j, i) => {
      jogos[j.perfil] = (jogos[j.perfil] || 0) + 1;
      jt[j.timeId] = (jt[j.timeId] || 0) + 1;
      if (j.id !== vencedor) return;
      assento[(i - state.primeiro + 4) % 4]++;
      vitorias[j.perfil] = (vitorias[j.perfil] || 0) + 1;
      vt[j.timeId] = (vt[j.timeId] || 0) + 1;
    });
  }
  rodadas.sort((a, b) => a - b);
  const q = (p) => rodadas[Math.min(n - 1, Math.floor(p * n))];
  console.log(`== ${nome}: ${n} partidas`);
  console.log(`rodadas: mediana ${q(0.5)} | p10 ${q(0.1)} | p90 ${q(0.9)} | máx ${rodadas[n - 1]}; com campeão ${pct(comCampeao, n)}`);
  console.log('ordem de saída:', assento.map((v) => pct(v, n)).join(' '));
  console.log('perfil:', Object.keys(jogos).map((k) => `${k} ${pct(vitorias[k] || 0, jogos[k])}`).join(', '));
  console.log('time:', Object.keys(jt).map((k) => `${k} ${pct(vt[k] || 0, jt[k])}`).join(', '));
  console.log('por partida:', Object.keys(cont).map((k) => `${k} ${(cont[k] / n).toFixed(1)}`).join(', '));
}

const ESTRATEGIAS = ['elenco', 'enxuto', 'craques', 'pontos', 'roda', 'escuro', 'cascagrossa'];
const rodar = (seed, perfis) => misturar(perfis, sorteador(seed + 7919));
if (MODO === 'misto' || MODO === 'todos') {
  medir('misto', N, (seed) => misturar(bots.PERFIS.slice(), sorteador(seed + 31)).slice(0, 4));
}
if (MODO === 'alvo' || MODO === 'todos') {
  ESTRATEGIAS.concat(['ofensivo', 'sabotador']).forEach((p) =>
    medir(`${p} x 3 equilibrados`, Math.ceil(N / 4), (seed) => rodar(seed, [p, 'equilibrado', 'equilibrado', 'equilibrado'])));
}
if (MODO === 'casca' || MODO === 'todos') {
  medir('cascagrossa x 3 sabotadores', Math.ceil(N / 4), (seed) => rodar(seed, ['cascagrossa', 'sabotador', 'sabotador', 'sabotador']));
}
