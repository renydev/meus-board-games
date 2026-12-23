/* Simula partidas e mede se há decisão de verdade.
   Uso: node tools/simulate.js [partidas] [cenário...] */
require('../src/cards.js'); require('../src/engine.js'); require('../src/ai.js');
const { engine: E, ai, SETUP, PLAYS, FORMATIONS } = globalThis.VPF;
const N = Number(process.argv[2]) || 1000;

const least = (list, f) => list.sort((a, b) => f(a) - f(b))[0];
const total = (s, p, set, type) => E.preview(s, p, set.map((c) => c.uid), type);
// Estratégias ingênuas: se alguma vencer a IA, a decisão correspondente é falsa.
function naive(s, p, kind) {
  if (s.pendingBurn === p || s.players[p].hand.some((c) => E.canUseAction(s, p, c))) return ai.step(s, p);
  const sets = ai.subsets(s, p);
  if (s.phase === 'open') {
    const type = ['chute', 'lancamento', 'passe'].filter((t) => E.playLegal(s, t));
    for (const t of kind === 'passe' ? type.reverse() : type) {
      const ok = sets.filter((x) => total(s, p, x, t).ok);
      if (ok.length) return E.open(s, p, t, least(ok, (x) => (kind === 'tudo' ? -x.length : x.length)).map((c) => c.uid));
    }
    return E.canHold(s, p) ? E.hold(s, p) : E.clearBall(s, p);
  }
  const ok = sets.filter((x) => total(s, p, x).ok);
  if (kind === 'nunca' || !ok.length) return E.giveUp(s, p);
  E.cover(s, p, least(ok, (x) => (kind === 'tudo' ? -x.length : x.length)).map((c) => c.uid));
}

function run(label, second = 'normal', formations) {
  const t = { gols: 0, zero: 0, acr: 0, torc: 0, ini: 0, v0: 0, lead: 0, compras: 0, st: {}, resp: 0 };
  for (let seed = 1; seed <= N; seed++) {
    const s = E.createGame({ seed, formations });
    const ini = s.attacker;
    while (s.phase !== 'over') {
      if (s.phase === 'between') { ai.shop(s, s.last.by); ai.shop(s, 1 - s.last.by); E.next(s); continue; }
      const p = E.toAct(s);
      if (p === 1 && !['normal', 'facil'].includes(second)) naive(s, p, second);
      else ai.step(s, p, p ? second : 'normal');
    }
    const [a, b] = s.players;
    t.gols += a.goals + b.goals; t.zero += a.goals + b.goals === 0;
    t.acr += s.lance > SETUP.lances; t.torc += s.tiebreak !== 'gols';
    t.ini += s.winner === ini; t.v0 += s.winner === 0; t.compras += a.bought + b.bought;
    for (const k in s.stats) t.st[k] = (t.st[k] || 0) + s.stats[k];
  }
  const av = (n) => (n / N).toFixed(1), pct = (n) => `${((100 * n) / N).toFixed(0)}%`;
  console.log(`${label}\n  gols ${av(t.gols)} | 0×0 ${pct(t.zero)} | acréscimos ${pct(t.acr)} | sem gol decisivo ${pct(t.torc)} | quem começa vence ${pct(t.ini)} | jogador 1 vence ${pct(t.v0)}
  por partida: ${Object.entries(t.st).map(([k, v]) => `${k} ${av(v)}`).join(', ')}, compras ${av(t.compras)}`);
}
const scenarios = {
  normal: () => run('normal × normal'),
  facil: () => run('normal × fácil', 'facil'),
  tudo: () => run('normal × joga tudo', 'tudo'),
  nunca: () => run('normal × nunca responde', 'nunca'),
  minimo: () => run('normal × sempre cobre o mínimo, busca o gol', 'minimo'),
  passe: () => run('normal × sempre passe, cobre o mínimo', 'passe'),
};
for (const f of Object.keys(FORMATIONS)) if (f !== '4-4-2') scenarios[f] = () => run(`${f} × 4-4-2`, 'normal', [f, '4-4-2']);
const chosen = process.argv.slice(3);
for (const k of chosen.length ? chosen : Object.keys(scenarios)) scenarios[k]();
