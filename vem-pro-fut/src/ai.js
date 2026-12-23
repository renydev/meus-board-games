/* IA. Decide só com informação pública (view): nunca lê a mão
   nem as cartas viradas do adversário. */
(function (root) {
  const { CARDS, FORMATIONS, SETUP, engine: E } = root.VPF;

  function view(s, p) {
    const me = s.players[p], opp = s.players[1 - p];
    return {
      p, phase: s.phase, round: s.round, blefe: s.options.blefe, zone: E.attackZone(s),
      hand: me.hand.map((c) => ({ ...c })),
      atk: (c) => E.cardValue(s, p, c, 'atk'), def: (c) => E.cardValue(s, p, c, 'def'),
      canCommit: (c) => E.canCommit(s, p, c),
      torcida: me.torcida, formation: me.formation, goalDiff: me.goals - opp.goals,
      ownIds: E.liveCards(me).map((c) => c.id),
      // As compras são abertas, então a composição do baralho rival é pública;
      // ordenada para não revelar onde cada carta está.
      oppIds: E.liveCards(opp).map((c) => c.id).sort(),
      oppFormation: opp.formation,
      oppCount: opp.committed ? opp.committed.length : null,
      offers: E.offers(s),
    };
  }

  const sum = (list, f) => list.reduce((t, x) => t + f(x), 0);

  function expectedAttack(v) {
    const mod = FORMATIONS[v.oppFormation].atk;
    const values = v.oppIds.filter((id) => CARDS[id].atk).map((id) => CARDS[id].atk + mod);
    const avg = values.length ? sum(values, (x) => x) / values.length : 0;
    return avg * v.oppCount * (v.blefe ? 0.75 : 1);
  }

  function chooseCommit(v, level, rand) {
    const legal = v.hand.filter(v.canCommit);
    if (level === 'facil') return legal.filter(() => rand() < 0.6).map((c) => c.uid);

    if (v.phase === 'attack') {
      const pure = legal.filter((c) => v.atk(c) && !CARDS[c.id].def);
      const dual = legal.filter((c) => v.atk(c) && CARDS[c.id].def);
      // Cartas mistas ficam guardadas para a defesa se o ataque já está forte.
      const chosen = sum(pure, v.atk) >= 6 ? pure : [...pure, ...dual];
      if (v.blefe) chosen.push(...legal.filter((c) => c.id === 'contusao'));
      return chosen.map((c) => c.uid);
    }

    const expected = expectedAttack(v);
    const defenders = legal.filter((c) => v.def(c)).sort((a, b) => v.def(b) - v.def(a));
    const total = sum(defenders, v.def);
    const offside = legal.find((c) => c.id === 'impedimento');
    if (offside && expected > 0 && total < expected * 1.2) return [offside.uid];
    const junk = v.blefe ? legal.filter((c) => c.id === 'contusao') : [];
    // Sem chance real, guarda a defesa para somar mais depois. Na área, tenta tudo.
    if (total < expected * 0.6 && v.zone < 4) return junk.map((c) => c.uid);
    const chosen = [];
    let acc = 0;
    for (const c of defenders) {
      if (acc > expected * 1.5) break;
      chosen.push(c);
      acc += v.def(c);
    }
    return [...chosen, ...junk].map((c) => c.uid);
  }

  // Quanto vale manter a carta (a pior é queimada na Substituição)
  function keepValue(id) {
    if (id === 'contusao') return -1;
    if (id === 'impedimento') return 4;
    if (id === 'gol') return 5;
    const c = CARDS[id];
    return (c.atk || 0) + (c.def || 0) * 1.2 + (c.torcida || 0) * 0.5;
  }

  function chooseBuy(v, level, rand) {
    const can = v.offers.filter((o) => o.custo <= v.torcida);
    if (!can.length) return null;
    if (level === 'facil') return rand() < 0.5 ? can[Math.floor(rand() * can.length)].key : null;

    // Última rodada: só o desempate por soma de Ataque ainda importa.
    if (v.round >= SETUP.rodadas) {
      const best = can.filter((o) => CARDS[o.id]?.atk).sort((a, b) => CARDS[b.id].atk - CARDS[a.id].atk)[0];
      return v.goalDiff === 0 && best ? best.key : null;
    }
    const atk = sum(v.ownIds, (id) => CARDS[id].atk || 0), dfs = sum(v.ownIds, (id) => CARDS[id].def || 0);
    const defWeight = dfs < atk * 0.7 ? 1.5 : 1;
    const score = (o) => {
      if (o.kind === 'formacao') return o.id === '4-3-3' ? 6.5 : v.formation === '4-4-2' ? 2 : 0;
      if (o.id === 'contusao') return 2.5;
      if (o.id === 'impedimento') return 3.5;
      const c = CARDS[o.id];
      return (c.atk || 0) + (c.def || 0) * defWeight + (c.torcida || 0) - (c.fadiga ? 1.5 : 0);
    };
    const best = can.map((o) => ({ o, n: score(o) })).sort((a, b) => b.n - a.n)[0];
    return best.n >= 2 ? best.o.key : null;
  }

  function shop(s, p, level, rand) {
    for (let i = 0; i < 10; i++) {
      const key = chooseBuy(view(s, p), level, rand);
      if (!key) return;
      E.buy(s, p, key);
    }
  }

  // Turno completo: ações, compras e cartas viradas pra baixo
  function takeTurn(s, p, level = 'normal', rand = Math.random) {
    for (let i = 0; i < 20; i++) {
      const action = s.players[p].hand.find((c) => E.canUseAction(s, p, c));
      if (!action) break;
      E.useAction(s, p, action.uid);
      if (s.pendingBurn === p) {
        const worst = view(s, p).hand.sort((a, b) => keepValue(a.id) - keepValue(b.id))[0];
        E.burnCard(s, p, worst.uid);
      }
    }
    shop(s, p, level, rand);
    E.commit(s, p, chooseCommit(view(s, p), level, rand));
  }

  root.VPF.ai = { view, takeTurn, shop, chooseCommit, chooseBuy };
})(globalThis);
