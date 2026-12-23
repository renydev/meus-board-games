/* IA. Decide só com informação pública: a própria mão, as casas marcadas (viradas),
   o descarte aberto e quais cartas o rival ainda pode ter. */
(function (root) {
  const { CARDS, SETUP, engine: E } = root.VPF;

  // Quanto vale (em gols) ter a bola em cada zona no começo de um lance
  const HOLD = [-0.05, 0.03, 0.12, 0.27, 0.42];
  const CARD_VALUE = 0.022;
  const tune = { fear: 2.8 };
  const KINDS = ['toque', 'drible', 'lancamento'];

  const weighted = (list, weight, rand) => {
    let r = rand() * list.reduce((t, x) => t + weight(x), 0);
    return list.find((x) => (r -= weight(x)) <= 0) ?? list[list.length - 1];
  };

  // Chance de uma casa marcada esconder a carta que para cada movimento
  function stopOdds(s, p) {
    const pool = E.unseen(s, 1 - p), total = Object.values(pool).reduce((a, b) => a + b, 0) || 1;
    return Object.fromEntries(KINDS.map((k) => {
      const n = Object.entries(pool).reduce((t, [id, q]) => t + (CARDS[id].para?.includes(k) ? q : 0), 0);
      return [k, Math.min(0.85, (n / total) * tune.fear)]; // quem defende põe na mesa as cartas que param
    }));
  }

  const cardCost = (id) => CARD_VALUE * (1 + (CARDS[id].custo || 1) * 0.25) + (CARDS[id].chute ? 0.03 : 0);
  // Quanto uma mão ajuda a defender logo depois de perder a bola
  const guard = (ids) => Math.min(3, ids.filter((id) => CARDS[id].para).length) * 0.03;

  /** Procura a melhor sequência a partir daqui, contando o risco de cada casa. */
  function plan(s, p, bold = 0) {
    const hand = s.players[p].hand.map((c) => ({ uid: c.uid, id: c.id }));
    const odds = stopOdds(s, p), formation = s.players[p].formation;
    const marks = s.marks.filter((m) => !m.open);
    const known = new Map(marks.filter((m) => s.seen.includes(m.uid)).map((m) => [m.uid, m.id]));
    const memo = new Map();
    const diff = s.players[p].goals - s.players[1 - p].goals;
    const last = s.lance >= SETUP.lances && diff < 0;
    const zone = (z) => E.zoneOf(p, z);
    const restOf = (mask) => hand.filter((_, i) => mask & (1 << i)).map((c) => c.id);

    const risk = (cell, mov) => {
      const m = marks.find((x) => E.same(x, cell));
      if (!m) return 0;
      if (known.has(m.uid)) return CARDS[known.get(m.uid)].para?.includes(mov) ? 1 : 0;
      return odds[mov];
    };
    const lossAt = (z, mask) => -HOLD[4 - zone(z)] - 0.05 + guard(restOf(mask)) + bold * 0.05;

    function best(ball, mask, chain) {
      const key = `${ball.z}${ball.l}|${mask}|${chain ? chain.id + chain.left : ''}`;
      if (memo.has(key)) return memo.get(key);
      const z = zone(ball.z), ids = restOf(mask);
      const stall = z <= s.from && s.stale + 1 >= SETUP.enrolar;
      const chute = ids.some((id) => CARDS[id].chute);
      let top = {
        ev: last ? -0.5 : stall ? lossAt(ball.z, mask) : HOLD[z] + (z >= 3 && chute ? 0.1 : 0) + (z === 4 && ball.l !== 1 ? -0.05 : 0) + ids.reduce((t, id) => t + cardCost(id), 0) - bold * 0.04 * (z < 3),
        act: 'stop',
      };
      const consider = (o) => { if (o.ev > top.ev + 1e-9) top = o; };
      const shots = [null, ...hand.filter((c, i) => mask & (1 << i) && CARDS[c.id].chute)];
      for (const c of shots) {
        const info = E.shotInfoAt(z, ball.l, formation, c?.id);
        if (!info) continue;
        const goal = 1 - info.covers / info.corners.length;
        const left = c ? mask & ~(1 << hand.indexOf(c)) : mask;
        consider({ ev: goal * (1 + 0.02 * restOf(left).length) + (1 - goal) * lossAt(ball.z, left), act: 'shoot', uid: c?.uid ?? null });
      }
      const go = (id, uid, left, nextChain) => {
        for (const cell of E.targetsOf(p, ball, id)) {
          const r = risk(cell, CARDS[id].mov), d = CARDS[id];
          const gain = uid === null ? 0 : (d.torcida || 0) * 0.02 + (d.compra || 0) * CARD_VALUE - (d.fadiga ? 0.03 : 0);
          const on = r < 1 ? best(cell, left, nextChain).ev : 0;
          consider({ ev: gain + (1 - r) * on + r * lossAt(cell.z, left), act: 'move', uid, cell });
        }
      };
      if (chain) go(chain.id, null, mask, chain.left > 1 ? { id: chain.id, left: chain.left - 1 } : null);
      const tried = new Set();
      hand.forEach((c, i) => {
        if (!(mask & (1 << i)) || !CARDS[c.id].mov || tried.has(c.id)) return;
        tried.add(c.id);
        go(c.id, c.uid, mask & ~(1 << i), CARDS[c.id].passos > 1 ? { id: c.id, left: CARDS[c.id].passos - 1 } : null);
      });
      memo.set(key, top);
      return top;
    }
    return best(s.ball, (1 << hand.length) - 1, s.chain);
  }

  /** Onde marcar: cartas que param nas casas mais perigosas para elas, blefes no resto. Sorteia para não ser previsível. */
  function chooseMarks(s, p, rand = Math.random) {
    const pool = E.unseen(s, 1 - p), d = E.dirOf(s.attacker);
    const threat = Object.fromEntries(KINDS.map((k) => [k, Object.entries(pool).reduce((t, [id, n]) => t + (CARDS[id].mov === k ? n : 0), 0)]));
    let cells = E.markable(s).map((c) => {
      const ahead = (c.z - s.ball.z) * d, side = Math.abs(c.l - s.ball.l), z = E.zoneOf(s.attacker, c.z);
      const value = [0.3, 0.5, 0.9, 1.4, 2.2][z];
      const reach = {
        toque: ahead === 0 ? (side === 1 ? 0.45 : 0.1) : ahead === 1 ? (side ? 0.5 : 1) : side ? 0.3 : 0.5,
        drible: ahead === 0 ? 0 : ahead === 1 ? (side ? 0.4 : 1) : side ? 0.3 : 0.6,
        lancamento: ahead === 2 ? (side ? 0.15 : 1.1) : side && ahead < 2 ? 0.08 : 0,
      };
      return { z: c.z, l: c.l, value, reach };
    });
    const fit = (c, id) => c.value * (CARDS[id].para || []).reduce((t, k) => t + c.reach[k] * threat[k], 0);
    const lure = (c) => c.value * KINDS.reduce((t, k) => t + c.reach[k] * threat[k], 0);
    const hand = [...s.players[p].hand];
    const stoppers = hand.filter((c) => CARDS[c.id].para).sort((a, b) => Math.max(...cells.map((c) => fit(c, b.id))) - Math.max(...cells.map((c) => fit(c, a.id))));
    // De blefe vão primeiro as cartas que menos doem perder
    const bluffs = hand.filter((c) => !CARDS[c.id].para).sort((a, b) => (a.id === 'contusao' ? -1 : cardCost(a.id)) - (b.id === 'contusao' ? -1 : cardCost(b.id)));
    const out = [];
    for (const card of [...stoppers, ...bluffs]) {
      if (out.length >= E.maxMarks(s, p) || !cells.length) break;
      const score = (c) => (CARDS[card.id].para ? fit(c, card.id) : lure(c)) ** 2 + 1e-4;
      const c = weighted(cells, score, rand);
      out.push({ uid: card.uid, z: c.z, l: c.l });
      cells = cells.filter((x) => x !== c);
    }
    return out;
  }

  // Falta: vale quando o ataque chega perto da área com muita carta na mão
  function wantsFoul(s, p) {
    const pl = s.players[p], rest = s.players[1 - p].hand.length, open = s.marks.filter((m) => !m.open && E.zoneOf(s.attacker, m.z) === 4).length;
    return rest >= (pl.faltas ? 4 : 3) && open < (pl.faltas ? 1 : 2);
  }

  function chooseBuy(s, p) {
    const pl = s.players[p], left = SETUP.lances - s.lance;
    if (left < 1) return null; // nos acréscimos a Torcida é o desempate
    const own = E.liveCards(pl);
    const has = (f) => own.filter((c) => f(CARDS[c.id])).length;
    const worth = {
      diagonal: 2.2, tabela: 3.6, virada: 2.6, pedalada: 3, elastico: 3.6, corrida: 3.6, olheiro: 1.8, bote: 4.2, linha: 3.2,
      camisa10: 5, foguinho: 5.5, xerife: 5.5, muralha: 3, contusao: 1.6,
      impedimento: 1 + 0.8 * (E.unseen(s, 1 - p).lancamento || 0) - has((d) => d.para?.includes('lancamento')),
    };
    const score = (o) => (o.kind === 'formacao' ? 0 : worth[o.id] + (CARDS[o.id].para && has((d) => d.para) < 4 ? 1 : 0) + (CARDS[o.id].chute && has((d) => d.chute) < 2 ? 1 : 0));
    const best = E.offers(s, p).filter((o) => o.custo <= pl.torcida).sort((a, b) => score(b) - score(a))[0];
    return best && score(best) > 1.5 ? best.key : null;
  }

  function shop(s, p, level = 'normal', rand = Math.random) {
    for (let i = 0; i < 5; i++) {
      const key = chooseBuy(s, p);
      if (!key || (level === 'facil' && rand() < 0.6)) return;
      E.buy(s, p, key);
    }
  }

  const sample = (list, n, rand) => {
    const l = [...list];
    return Array.from({ length: n }, () => l.splice(Math.floor(rand() * l.length), 1)[0]);
  };

  // Executa UMA decisão, para a tela poder mostrar passo a passo
  function step(s, p, level = 'normal', rand = Math.random) {
    const hand = s.players[p].hand, easy = level === 'facil';
    if (s.pendingBurn === p) {
      const rank = (c) => (c.id === 'contusao' ? -1 : c.id === 'substituicao' ? 0 : cardCost(c.id));
      return E.burnCard(s, p, [...hand].sort((a, b) => rank(a) - rank(b))[0].uid);
    }
    const action = hand.find((c) => CARDS[c.id].acao !== 'espiar' && E.canUseAction(s, p, c));
    if (action && hand.length < SETUP.maoMaxima) return E.useAction(s, p, action.uid);

    if (s.phase === 'mark') return E.mark(s, p, easy ? chooseMarks(s, p, rand).slice(0, 2) : chooseMarks(s, p, rand));
    if (s.phase === 'react') return !easy && wantsFoul(s, p) ? E.foul(s, p) : E.letGo(s, p);
    if (s.phase === 'shot') {
      if (p === s.attacker) return E.aim(s, p, sample(s.shot.corners, 1, rand)[0]);
      const wall = hand.find((c) => CARDS[c.id].goleiro && E.coverCount(s, true) > s.shot.covers);
      return E.keep(s, p, sample(s.shot.corners, E.coverCount(s, !!wall), rand), wall?.uid ?? null);
    }
    const spy = hand.find((c) => CARDS[c.id].acao === 'espiar' && E.canUseAction(s, p, c));
    if (spy) {
      const d = E.dirOf(p), near = (m) => Math.abs((m.z - s.ball.z) * d - 1) + Math.abs(m.l - s.ball.l);
      return E.useAction(s, p, spy.uid, [...E.peekable(s)].sort((a, b) => near(a) - near(b))[0]);
    }
    if (easy && s.path.length && rand() < 0.4 && !E.wouldStall(s)) return E.stop(s, p);
    const diff = s.players[p].goals - s.players[1 - p].goals;
    const o = plan(s, p, s.lance > SETUP.lances * 0.6 ? -Math.sign(diff) : 0);
    if (o.act === 'stop') return E.stop(s, p);
    if (o.act === 'shoot') return E.shoot(s, p, o.uid);
    return E.move(s, p, o.uid, o.cell);
  }

  root.VPF.ai = { step, shop, plan, chooseMarks, chooseBuy, stopOdds, HOLD, tune };
})(globalThis);
