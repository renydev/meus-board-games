/* Partidas bot × bot para medir duração, fim e equilíbrio. Uso: node tools/simulate.js [partidas] */
require('../src/cards.js');
require('../src/progress.js');
require('../src/engine.js');
require('../src/bots.js');
const { cards, progress, engine, bots } = globalThis.VPF;

const N = Number(process.argv[2]) || 1000;
const PERFIS = ['ofensivo', 'equilibrado', 'sabotador', 'equilibrado'];
const rodadas = [];
const porAssento = [0, 0, 0, 0];
const porPerfil = {};
const jogosPerfil = {};
const porTime = {};
const jogosTime = {};
let comCampeao = 0;

for (let seed = 1; seed <= N; seed++) {
  // times e perfis rodam para não se confundirem com o assento
  const times = cards.TIMES.map((t) => t.id);
  const jogadores = [0, 1, 2, 3].map((i) => ({
    nome: 'B' + i, bot: true,
    timeId: times[(seed + i * 2) % times.length],
    perfil: PERFIS[(i + Math.floor(seed / 4)) % 4]
  }));
  const state = engine.createGame({ jogadores, seed });
  let passos = 0;
  while (!state.fim) {
    const a = bots.escolher(state);
    const r = engine.apply(state, a);
    if (!r.ok) throw new Error(`seed ${seed}: ação inválida ${JSON.stringify(a)}: ${r.erro}`);
    if (++passos > 20000) throw new Error(`seed ${seed}: partida não termina`);
  }
  rodadas.push(state.rodada);
  if (progress.campeao(state.prog)) comCampeao++;
  const vencedor = progress.tabela(state.prog)[0].id;
  state.jogadores.forEach((j, i) => {
    jogosPerfil[j.perfil] = (jogosPerfil[j.perfil] || 0) + 1;
    jogosTime[j.timeId] = (jogosTime[j.timeId] || 0) + 1;
    if (j.id !== vencedor) return;
    porAssento[(i - state.primeiro + 4) % 4]++;
    porPerfil[j.perfil] = (porPerfil[j.perfil] || 0) + 1;
    porTime[j.timeId] = (porTime[j.timeId] || 0) + 1;
  });
}

rodadas.sort((a, b) => a - b);
const q = (p) => rodadas[Math.min(N - 1, Math.floor(p * N))];
const pct = (v, total) => ((100 * v) / total).toFixed(1) + '%';
console.log(`${N} partidas, topo ${progress.TOPO}`);
console.log(`rodadas: mediana ${q(0.5)} | p10 ${q(0.1)} | p90 ${q(0.9)} | mín ${rodadas[0]} | máx ${rodadas[N - 1]}`);
console.log(`terminam com campeão antes da rodada limite: ${pct(comCampeao, N)}`);
console.log('vitória por ordem de saída (1º..4º):', porAssento.map((v) => pct(v, N)).join(' '));
console.log('vitória por perfil:', Object.keys(porPerfil).map((k) => `${k} ${pct(porPerfil[k], jogosPerfil[k])}`).join(', '));
console.log('vitória por time:', Object.keys(jogosTime).map((k) => `${k} ${pct(porTime[k] || 0, jogosTime[k])}`).join(', '));
