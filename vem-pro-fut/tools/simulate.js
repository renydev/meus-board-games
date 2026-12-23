/* Simula partidas e mede se há decisão de verdade.
   Uso: node tools/simulate.js [partidas] [cenário...] */
require('../src/cards.js'); require('../src/engine.js'); require('../src/ai.js');
const { engine: E, ai, CARDS, SETUP, FORMATIONS } = globalThis.VPF;
const N = Number(process.argv[2]) || 1000;

function dice(seed) { // sorteios da IA também com semente
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Estratégias ingênuas: se alguma vencer a IA, a decisão correspondente é falsa.
function naive(s, p, kind, rand) {
  const hand = s.players[p].hand;
  if (s.phase === 'mark') {
    if (kind === 'nao-marca') return E.mark(s, p, []);
    if (kind === 'marca-ao-acaso') {
      const cells = E.markable(s), cards = [...hand], list = [];
      while (list.length < E.maxMarks(s, p) && cells.length && cards.length)
        list.push({ uid: cards.splice(Math.floor(rand() * cards.length), 1)[0].uid, ...cells.splice(Math.floor(rand() * cells.length), 1)[0] });
      return E.mark(s, p, list);
    }
  }
  if (s.phase === 'attack' && s.pendingBurn === null) {
    const d = E.dirOf(p), go = [];
    for (const c of [...(s.chain ? [{ uid: null, id: s.chain.id }] : []), ...hand])
      for (const t of E.targets(s, c.id)) if ((t.z - s.ball.z) * d > 0) go.push({ uid: c.uid, t, free: !E.markAt(s, t) });
    const shot = [...hand.filter((c) => CARDS[c.id].chute), null].find((c) => E.shotInfo(s, c?.id ?? null));
    if (kind === 'corre' || (kind === 'so-livre' && s.path.length < 9)) {
      if (shot !== undefined) return E.shoot(s, p, shot?.uid ?? null);
      const list = kind === 'corre' ? go : go.filter((g) => g.free);
      if (list.length) return E.move(s, p, list[0].uid, list[0].t);
      return E.stop(s, p);
    }
    if (kind === 'um-passo') {
      if (shot !== undefined) return E.shoot(s, p, shot?.uid ?? null);
      go.sort((a, b) => b.free - a.free);
      return s.path.length || !go.length ? E.stop(s, p) : E.move(s, p, go[0].uid, go[0].t);
    }
  }
  return ai.step(s, p, 'normal', rand);
}

function run(label, second = 'normal', formations) {
  const t = { gols: 0, zero: 0, acr: 0, torc: 0, ini: 0, v0: 0, compras: 0, st: {}, passos: 0, blefe: 0, fim: {}, lances: 0 };
  const hold = Array.from({ length: 5 }, () => [0, 0]);
  for (let seed = 1; seed <= N; seed++) {
    const s = E.createGame({ seed, formations }), rand = dice(seed * 7919);
    const ini = s.attacker;
    let open = [];
    while (s.phase !== 'over') {
      if (s.phase === 'between') {
        const l = s.last;
        t.lances++; t.passos += l.path.length; t.fim[l.outcome] = (t.fim[l.outcome] || 0) + 1;
        if (l.outcome === 'gol') { for (const o of open) hold[o.z][0] += o.p === l.by ? 1 : -1; open = []; }
        ai.shop(s, l.by, 'normal', rand); ai.shop(s, 1 - l.by, 'normal', rand); E.next(s);
        if (s.phase === 'mark') { const z = E.attackZone(s); hold[z][1]++; open.push({ z, p: s.attacker }); }
        continue;
      }
      const p = E.toAct(s);
      if (p === 1 && !['normal', 'facil'].includes(second)) naive(s, p, second, rand);
      else ai.step(s, p, p ? second : 'normal', rand);
    }
    const [a, b] = s.players;
    t.gols += a.goals + b.goals; t.zero += a.goals + b.goals === 0;
    t.acr += s.lance > SETUP.lances; t.torc += s.tiebreak !== 'gols';
    t.ini += s.winner === ini; t.v0 += s.winner === 0; t.compras += a.bought + b.bought;
    for (const k in s.stats) t.st[k] = (t.st[k] || 0) + s.stats[k];
  }
  const av = (n) => (n / N).toFixed(1), pct = (n, d = N) => `${((100 * n) / d).toFixed(0)}%`;
  console.log(`${label}
  gols ${av(t.gols)} | 0×0 ${pct(t.zero)} | acréscimos ${pct(t.acr)} | sem gol decisivo ${pct(t.torc)} | quem começa vence ${pct(t.ini)} | jogador 1 vence ${pct(t.v0)}
  movimentos por lance ${(t.passos / t.lances).toFixed(1)} | por partida: ${Object.entries(t.st).map(([k, v]) => `${k} ${av(v)}`).join(', ')}, compras ${av(t.compras)}
  fim do lance: ${Object.entries(t.fim).map(([k, v]) => `${k} ${pct(v, t.lances)}`).join(', ')} | valor da posse por zona: ${hold.map(([g, n]) => (g / (n || 1)).toFixed(2)).join(' ')}`);
}
const scenarios = {
  normal: () => run('normal × normal'),
  facil: () => run('normal × fácil', 'facil'),
};
for (const k of ['corre', 'so-livre', 'um-passo', 'nao-marca', 'marca-ao-acaso']) scenarios[k] = () => run(`normal × ${k}`, k);
for (const f of Object.keys(FORMATIONS)) if (f !== '4-4-2') scenarios[f] = () => run(`${f} × 4-4-2`, 'normal', [f, '4-4-2']);
const chosen = process.argv.slice(3);
for (const k of chosen.length ? chosen : Object.keys(scenarios)) scenarios[k]();
