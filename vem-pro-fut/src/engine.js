/* Motor de regras: não conhece tela nem IA. Jogadores são 0 e 1.
   O marcador vai de 0 (área do jogador 0) a 4 (área do jogador 1). */
(function (root) {
  const { CARDS, FORMATIONS, SETUP } = root.VPF;

  // Gerador com semente: a mesma semente reproduz a mesma partida.
  function nextRandom(s) {
    s.rng = (s.rng + 0x6d2b79f5) | 0;
    let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function shuffle(s, list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(nextRandom(s) * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  const makeCard = (s, id) => ({ uid: s.nextUid++, id });
  const makePile = (s, counts) =>
    Object.entries(counts).flatMap(([id, n]) => Array.from({ length: n }, () => makeCard(s, id)));
  const def = (card) => CARDS[card.id];
  const other = (p) => 1 - p;
  const fail = (msg) => { throw new Error(msg); };

  function draw(s, p, n) {
    const pl = s.players[p];
    let drawn = 0;
    while (drawn < n) {
      if (!pl.deck.length) {
        if (!pl.discard.length) break;
        pl.deck = shuffle(s, pl.discard);
        pl.discard = [];
      }
      pl.hand.push(pl.deck.pop());
      drawn++;
    }
    return drawn;
  }

  function createGame(opts = {}) {
    const seed = (opts.seed ?? Math.floor(Math.random() * 1e9)) | 0;
    const s = {
      seed, rng: seed, nextUid: 1,
      options: { blefe: !!opts.blefe, fadiga: opts.fadiga !== false },
      round: 1, phase: 'attack', marker: 2,
      attacker: 0, recovered: null, pendingBurn: null,
      players: [], market: {}, last: null, winner: null, tiebreak: null,
      log: [], stats: { puxoes: 0, viradas: 0, passes: 0, impedimentos: 0 },
    };
    for (let p = 0; p < 2; p++) {
      s.players.push({
        name: opts.names?.[p] ?? `Jogador ${p + 1}`,
        hand: [], deck: shuffle(s, makePile(s, SETUP.baralhoInicial)), discard: [], burned: [],
        inPlay: [],       // ações já usadas; só vão pro descarte no fim da rodada
        committed: null,  // cartas viradas pra baixo
        torcida: 0, goals: 0, formation: '4-4-2', bonus: 0, bought: 0,
      });
    }
    const jogada = { ...SETUP.monteJogada, ...(s.options.fadiga ? { corrida: 1 } : {}) };
    s.market = {
      decks: { jogada: shuffle(s, makePile(s, jogada)), jogador: shuffle(s, makePile(s, SETUP.monteJogador)) },
      open: { jogada: [], jogador: [] },
      fixed: { ...SETUP.fixas },
      formations: [...SETUP.formacoesAVenda],
    };
    for (const k of ['jogada', 'jogador'])
      for (let i = 0; i < SETUP.vagas[k]; i++) s.market.open[k].push(s.market.decks[k].pop() ?? null);
    draw(s, 0, SETUP.mao);
    draw(s, 1, SETUP.mao);
    s.attacker = opts.starter ?? (nextRandom(s) < 0.5 ? 0 : 1);
    s.log.push({ round: 1, text: `Moeda no alto: ${s.players[s.attacker].name} começa atacando.` });
    return s;
  }

  const activePlayer = (s) =>
    s.phase === 'attack' ? s.attacker : s.phase === 'defense' ? other(s.attacker) : null;

  // Zona vista por quem ataca: 3 = Ataque, 4 = Grande área adversária
  const attackZone = (s) => (s.attacker === 0 ? s.marker : 4 - s.marker);

  function cardValue(s, p, card, role) {
    const base = def(card)[role] || 0;
    return base ? Math.max(0, base + FORMATIONS[s.players[p].formation][role]) : 0;
  }

  // Pode entrar na jogada virada pra baixo?
  function canCommit(s, p, card) {
    if (activePlayer(s) !== p || s.pendingBurn !== null) return false;
    const d = def(card);
    if (d.acao) return false;
    if (card.id === 'impedimento') return s.phase === 'defense' && attackZone(s) >= 3;
    return s.options.blefe || !!d[s.phase === 'attack' ? 'atk' : 'def'];
  }

  const canUseAction = (s, p, card) =>
    activePlayer(s) === p && s.pendingBurn === null && !!def(card).acao;

  function takeFromHand(s, p, uid) {
    const hand = s.players[p].hand;
    const i = hand.findIndex((c) => c.uid === uid);
    if (i < 0) fail('Carta não está na mão.');
    return hand.splice(i, 1)[0];
  }

  function useAction(s, p, uid) {
    const pl = s.players[p];
    const card = pl.hand.find((c) => c.uid === uid);
    if (!card || !canUseAction(s, p, card)) fail('Ação não permitida agora.');
    takeFromHand(s, p, uid);
    pl.inPlay.push(card);
    draw(s, p, 1);
    if (card.id === 'gol') {
      pl.torcida += 1;
      s.log.push({ round: s.round, text: `${pl.name} usa a Carta de Gol: +1 de Torcida e 1 carta.` });
      return;
    }
    let extra = '';
    const contra = FORMATIONS[pl.formation].contraAtaque;
    if (contra && s.phase === 'attack' && s.recovered === p && !pl.bonus) {
      pl.bonus = contra;
      extra = ` Contra-ataque: +${contra} de Ataque.`;
    }
    s.log.push({ round: s.round, text: `${pl.name} faz uma Substituição.${extra}` });
    if (pl.hand.length) s.pendingBurn = p;
  }

  function burnCard(s, p, uid) {
    if (s.pendingBurn !== p) fail('Não há carta para queimar.');
    const card = takeFromHand(s, p, uid);
    s.players[p].burned.push(card);
    s.pendingBurn = null;
    s.log.push({ round: s.round, text: `${s.players[p].name} queima ${def(card).nome}.` });
  }

  function commit(s, p, uids) {
    const pl = s.players[p];
    if (activePlayer(s) !== p) fail('Não é a vez desse jogador.');
    if (s.pendingBurn !== null) fail('Escolha antes a carta para queimar.');
    if (new Set(uids).size !== uids.length) fail('Carta repetida.');
    for (const uid of uids) {
      const card = pl.hand.find((c) => c.uid === uid);
      if (!card || !canCommit(s, p, card)) fail('Carta não pode ser jogada agora.');
    }
    pl.committed = uids.map((uid) => takeFromHand(s, p, uid));
    if (s.phase === 'attack') s.phase = 'defense';
    else resolve(s);
  }

  function resolve(s) {
    const a = s.attacker, d = other(a);
    const A = s.players[a], D = s.players[d];
    const sum = (p, role) => s.players[p].committed.reduce((t, c) => t + cardValue(s, p, c, role), 0);
    const atk = sum(a, 'atk') + A.bonus;
    const dfs = sum(d, 'def');
    const offside = D.committed.some((c) => c.id === 'impedimento');
    const torcida = [0, 0];
    for (const p of [0, 1]) {
      torcida[p] = s.players[p].committed.reduce((t, c) => t + (def(c).torcida || 0), 0);
      s.players[p].torcida += torcida[p];
    }
    s.stats.puxoes++;
    s.recovered = null;

    let outcome;
    if (offside) {
      outcome = 'impedimento';
      s.stats.impedimentos++;
    } else if (atk > dfs) {
      s.marker += a === 0 ? 1 : -1;
      outcome = s.marker < 0 || s.marker > 4 ? 'gol' : 'avanco';
    } else if (atk === dfs) {
      outcome = 'passe';
      s.stats.passes++;
    } else {
      outcome = 'virada';
      s.stats.viradas++;
      s.attacker = d;
      s.recovered = d;
    }
    s.last = {
      round: s.round, attacker: a, atk, def: dfs, bonus: A.bonus, outcome, torcida,
      cards: [0, 1].map((p) => s.players[p].committed.map((c) => ({ ...c }))),
      values: [0, 1].map((p) => s.players[p].committed.map((c) => cardValue(s, p, c, p === a ? 'atk' : 'def'))),
    };
    const text = {
      gol: `GOL do ${A.name}!`, avanco: `${A.name} avança uma casa.`,
      passe: `Empate no lance: ${A.name} segue com a bola.`,
      virada: `${D.name} rouba a bola.`, impedimento: `Impedimento! O puxão do ${A.name} é anulado.`,
    }[outcome];
    s.log.push({ round: s.round, text: `Ataque ${atk} × ${dfs} Defesa. ${text}` });

    if (outcome === 'gol') {
      A.goals++;
      A.discard.push(makeCard(s, 'gol'));
      D.torcida += SETUP.torcidaAoSofrerGol;
      torcida[d] += SETUP.torcidaAoSofrerGol;
      s.marker = 2;
      s.attacker = d; // suposição: quem sofreu o gol dá a saída
    }
    s.phase = 'result';
  }

  const canShop = (s, p) =>
    s.phase === 'result' || (activePlayer(s) === p && s.pendingBurn === null);

  // Tudo que está à venda, como lista de ofertas
  function offers(s) {
    const list = [];
    for (const k of ['jogada', 'jogador'])
      s.market.open[k].forEach((c, slot) => c && list.push({ key: `${k}:${slot}`, kind: k, slot, id: c.id, custo: def(c).custo }));
    for (const f of s.market.formations) list.push({ key: `formacao:${f}`, kind: 'formacao', id: f, custo: FORMATIONS[f].custo });
    for (const [id, n] of Object.entries(s.market.fixed)) if (n > 0) list.push({ key: `fixa:${id}`, kind: 'fixa', id, qtd: n, custo: CARDS[id].custo });
    return list;
  }

  function buy(s, p, key) {
    if (!canShop(s, p)) fail('Só dá para comprar no seu turno.');
    const o = offers(s).find((x) => x.key === key) ?? fail('Carta não está mais à venda.');
    const pl = s.players[p];
    if (pl.torcida < o.custo) fail('Torcida insuficiente.');
    pl.torcida -= o.custo;
    pl.bought++;
    if (o.kind === 'formacao') {
      // Suposição: entra em campo na hora; a anterior volta para a exposição.
      const old = pl.formation;
      s.market.formations = s.market.formations.filter((f) => f !== o.id);
      if (FORMATIONS[old].custo) s.market.formations.push(old);
      pl.formation = o.id;
      s.log.push({ round: s.round, text: `${pl.name} muda para o ${o.id}.` });
      return;
    }
    if (o.kind === 'fixa') {
      s.market.fixed[o.id]--;
      const target = o.id === 'contusao' ? other(p) : p;
      s.players[target].discard.push(makeCard(s, o.id));
      s.log.push({ round: s.round, text: o.id === 'contusao'
        ? `${pl.name} manda uma Contusão para o descarte do ${s.players[target].name}.`
        : `${pl.name} compra ${CARDS[o.id].nome}.` });
      return;
    }
    pl.discard.push(s.market.open[o.kind][o.slot]);
    s.market.open[o.kind][o.slot] = s.market.decks[o.kind].pop() ?? null;
    s.log.push({ round: s.round, text: `${pl.name} compra ${CARDS[o.id].nome}.` });
  }

  const liveCards = (pl) => [...pl.hand, ...pl.deck, ...pl.discard, ...pl.inPlay, ...(pl.committed || [])];

  function nextRound(s) {
    if (s.phase !== 'result') fail('A rodada ainda não terminou.');
    for (const pl of s.players) {
      for (const c of pl.committed) (def(c).fadiga ? pl.burned : pl.discard).push(c);
      pl.discard.push(...pl.inPlay);
      pl.committed = null;
      pl.inPlay = [];
      pl.bonus = 0;
    }
    if (s.round >= SETUP.rodadas) return finish(s);
    for (const p of [0, 1]) draw(s, p, SETUP.mao - s.players[p].hand.length);
    s.round++;
    s.phase = 'attack';
  }

  function finish(s) {
    const [a, b] = s.players;
    const atkSum = (pl) => liveCards(pl).reduce((t, c) => t + (def(c).atk || 0), 0);
    const criteria = [
      ['gols', a.goals, b.goals],
      ['ataque', atkSum(a), atkSum(b)],
      ['cartas', liveCards(a).length, liveCards(b).length],
    ];
    const hit = criteria.find(([, x, y]) => x !== y);
    s.winner = hit ? (hit[1] > hit[2] ? 0 : 1) : nextRandom(s) < 0.5 ? 0 : 1;
    s.tiebreak = hit ? { por: hit[0], valores: [hit[1], hit[2]] } : { por: 'moeda', valores: null };
    s.phase = 'over';
    s.log.push({ round: s.round, text: `Fim de jogo: ${a.name} ${a.goals} × ${b.goals} ${b.name}.` });
  }

  root.VPF.engine = {
    createGame, commit, useAction, burnCard, buy, nextRound, offers,
    canCommit, canUseAction, canShop, cardValue, activePlayer, attackZone, liveCards,
  };
})(globalThis);
