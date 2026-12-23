/* IA. Decide só com informação pública: a própria mão, a mesa
   e quantas cartas o rival tem. */
(function (root) {
  const { CARDS, FORMATIONS, SETUP, PLAYS, engine: E } = root.VPF;
  const sum = (l, f) => l.reduce((t, x) => t + f(x), 0);

  const COST = 0.8;
  const KEEP = 0.8; // perder a frente não é o fim: ainda dá para cobrir de novo
  // Quanto dói gastar a carta
  function cost(c) {
    if (c.id === 'contusao') return -0.5;
    if (c.id === 'impedimento') return 3;
    const d = CARDS[c.id];
    return COST * (Math.max(d.atk, d.def) + 0.4 * Math.min(d.atk, d.def)) + (d.fadiga ? 1 : 0) - (d.torcida ? 0.4 : 0) - (d.compra ? 0.8 : 0);
  }

  // Todas as combinações da mão que podem ir à mesa
  function subsets(s, p) {
    const cards = s.players[p].hand.filter(E.playable);
    const list = [];
    for (let m = 1; m < 1 << cards.length; m++) list.push(cards.filter((_, i) => m & (1 << i)));
    return list;
  }

  const lateLeader = (s, p) => {
    const diff = s.players[p].goals - s.players[1 - p].goals;
    return s.lance > SETUP.lances * 0.6 ? Math.sign(diff) : 0;
  };

  // Valor de o ataque vencer este lance
  function stake(s, type) {
    const target = E.targetZone(s, type);
    if (target === 5) return 11;
    const gain = [0, 1.2, 2, 3.4, 5.5][target];
    return gain + (type === 'lancamento' ? 0.8 : 0);
  }

  // Chance de o rival não cobrir uma vantagem de m pontos
  function holds(m, rivalCards, value) {
    const reach = Math.min(rivalCards * 1.7, 1 + value * 0.9);
    return 1 / (1 + Math.exp((reach * 0.6 - m) / 1.3));
  }

  function chooseOpening(s, p) {
    const rival = s.players[1 - p].hand.length;
    const late = lateLeader(s, p);
    const sets = subsets(s, p);
    let best = null;
    for (const type of Object.keys(PLAYS)) {
      if (!E.playLegal(s, type)) continue;
      const value = stake(s, type) + (late < 0 ? 1 : 0);
      const lose = 1.5 + E.attackZone(s) * 0.2;
      for (const set of sets) {
        const pre = E.preview(s, p, set.map((c) => c.uid), type);
        if (!pre.ok) continue;
        const win = KEEP * 0.5 + (1 - KEEP * 0.5) * holds(pre.mine - pre.rival, rival, value);
        const ev = win * value - (1 - win) * lose - sum(set, cost);
        if (!best || ev > best.ev) best = { ev, type, uids: set.map((c) => c.uid) };
      }
    }
    if (E.canHold(s, p)) {
      const room = SETUP.maoMaxima - s.players[p].hand.length;
      const holdEv = 0.75 * Math.min(2, Math.max(0, room - 2)) - 0.6 + (late > 0 ? 1.5 : late < 0 ? -1.5 : 0) - (s.boost ? 1.2 : 0);
      if (!best || holdEv > best.ev) return { hold: true };
    }
    return best ?? { clear: true };
  }

  function chooseAnswer(s, p) {
    const type = s.duel.type;
    const attacking = p === s.attacker;
    const late = lateLeader(s, p);
    const value = stake(s, type) + 1.5 + (attacking ? (late < 0 ? 1 : 0) : late > 0 ? 1 : 0);
    const rival = s.players[1 - p].hand.length;
    const flag = s.players[p].hand.find((c) => c.id === 'impedimento');
    if (flag && E.canOffside(s, p)) return { offside: flag.uid };
    let best = null;
    for (const set of subsets(s, p)) {
      const pre = E.preview(s, p, set.map((c) => c.uid));
      if (!pre.ok) continue;
      const win = holds(pre.mine - pre.rival, rival, value);
      const ev = (KEEP + (1 - KEEP) * win) * value - sum(set, cost);
      if (!best || ev > best.ev) best = { ev, uids: set.map((c) => c.uid) };
    }
    if (best && best.ev > 0) return best;
    if (E.canFoul(s, p)) {
      const danger = E.targetZone(s, type);
      if (s.players[p].faltas === 0 ? danger >= 3 : danger === 4 && s.lance > SETUP.lances * 0.75) return { foul: true };
    }
    return { giveUp: true };
  }

  function chooseBuy(s, p) {
    const pl = s.players[p];
    const left = SETUP.lances - s.lance;
    if (left < 1 && s.players[0].goals !== s.players[1].goals) return null;
    if (left < 1) return null; // nos acréscimos a Torcida é o desempate
    const own = E.liveCards(pl);
    const score = (o) => {
      if (o.kind === 'formacao') return 0;
      if (o.id === 'contusao') return 2.6;
      if (o.id === 'impedimento') return own.some((c) => c.id === 'impedimento') ? 0 : 3.2;
      const d = CARDS[o.id];
      return d.atk + d.def + (d.torcida || 0) + (d.compra || 0) * 1.5 + sum(Object.values(d.extra || {}), (x) => x * 0.4) - (d.fadiga ? 1.5 : 0);
    };
    const best = E.offers(s, p).filter((o) => o.custo <= pl.torcida).sort((a, b) => score(b) - score(a))[0];
    return best && score(best) > 2 ? best.key : null;
  }

  function shop(s, p, level = 'normal', rand = Math.random) {
    for (let i = 0; i < 5; i++) {
      const key = chooseBuy(s, p);
      if (!key || (level === 'facil' && rand() < 0.6)) return;
      E.buy(s, p, key);
    }
  }

  // Executa UMA decisão, para a tela poder mostrar passo a passo
  function step(s, p, level = 'normal', rand = Math.random) {
    const hand = s.players[p].hand;
    if (s.pendingBurn === p) {
      return E.burnCard(s, p, [...hand].sort((a, b) => cost(a) - cost(b))[0].uid);
    }
    const action = hand.find((c) => E.canUseAction(s, p, c));
    if (action && hand.length < SETUP.maoMaxima) return E.useAction(s, p, action.uid);

    const sloppy = level === 'facil' && rand() < 0.45;
    if (s.phase === 'open') {
      const o = chooseOpening(s, p);
      if (sloppy && E.canHold(s, p)) return E.hold(s, p);
      if (o.hold) return E.hold(s, p);
      if (o.clear) return E.clearBall(s, p);
      return E.open(s, p, o.type, o.uids);
    }
    const o = sloppy ? { giveUp: true } : chooseAnswer(s, p);
    if (o.offside) return E.offside(s, p, o.offside);
    if (o.foul) return E.foul(s, p);
    if (o.giveUp) return E.giveUp(s, p);
    return E.cover(s, p, o.uids);
  }

  root.VPF.ai = { step, shop, chooseOpening, chooseAnswer, chooseBuy, subsets, cost };
})(globalThis);
