/* Simula partidas IA × IA e mede o que o playtest quer responder.
   Uso: node tools/simulate.js [partidas] */
require('../src/cards.js'); require('../src/engine.js'); require('../src/ai.js');
const { engine: E, ai } = globalThis.VPF;
const N = Number(process.argv[2]) || 5000;

// Estratégia ingênua: usa e joga tudo que puder, sem pensar
function playAll(s, p) {
  const saved = ai.view(s, p);
  E.commit(s, p, saved.hand.filter(saved.canCommit).map((c) => c.uid));
}

function run(label, opts, second = 'normal') {
  const t = { gols: 0, zero: 0, desempate: 0, moeda: 0, viradas: 0, v0: 0, inicio: 0, travada: 0 };
  for (let seed = 1; seed <= N; seed++) {
    const s = E.createGame({ seed, ...opts });
    const starter = s.attacker;
    const turn = (p) => (p === 1 && second === 'tudo' ? playAll(s, p) : ai.takeTurn(s, p, p ? (second === 'tudo' ? 'normal' : second) : 'normal'));
    while (s.phase !== 'over') {
      const a = s.attacker;
      turn(a); turn(1 - a);
      if (!s.last.cards[1 - a].length) t.travada++;
      ai.shop(s, a, 'normal', Math.random); ai.shop(s, 1 - a, 'normal', Math.random);
      E.nextRound(s);
    }
    const g = s.players[0].goals + s.players[1].goals;
    t.gols += g; t.zero += g === 0; t.viradas += s.stats.viradas;
    t.desempate += s.tiebreak.por !== 'gols'; t.moeda += s.tiebreak.por === 'moeda';
    t.v0 += s.winner === 0; t.inicio += s.winner === starter;
  }
  const pct = (n, d = N) => `${((100 * n) / d).toFixed(1)}%`;
  console.log(`\n${label} (${N} partidas)
  gols por partida ........... ${(t.gols / N).toFixed(2)}
  terminam 0 × 0 ............. ${pct(t.zero)}
  decididas no desempate ..... ${pct(t.desempate)}
  viradas de posse ........... ${(t.viradas / N).toFixed(2)} por partida
  defesa sem jogar carta ..... ${pct(t.travada, N * 9)} das rodadas
  vitória de quem começa ..... ${pct(t.inicio)}
  vitória do jogador 1 ....... ${pct(t.v0)}`);
}

run('Regras literais, normal × normal', { blefe: false });
run('Com blefe, normal × normal', { blefe: true });
run('Regras literais, normal × "joga tudo"', { blefe: false }, 'tudo');
run('Regras literais, normal × fácil', { blefe: false }, 'facil');
