/* Motor de regras: não conhece tela nem IA. Jogadores são 0 e 1.
   Marcador: 0 (área do jogador 0) a 4 (área do jogador 1).
   Fases: open (ataque escolhe a jogada) -> duel (cobrir ou desistir) -> between (compras) -> open ... over */
(function (root) {
  const { CARDS, FORMATIONS, PLAYS, SETUP } = root.VPF;

  // Gerador com semente: a mesma semente e as mesmas decisões reproduzem a partida.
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
  const log = (s, text) => s.log.push({ minuto: minute(s), text });
  const minute = (s) => (s.lance - 1) * 5;

  function draw(s, p, n) {
    const pl = s.players[p];
    for (let i = 0; i < n && pl.hand.length < SETUP.maoMaxima; i++) {
      if (!pl.deck.length) {
        if (!pl.discard.length) return;
        pl.deck = shuffle(s, pl.discard);
        pl.discard = [];
      }
      pl.hand.push(pl.deck.pop());
    }
  }

  function createGame(opts = {}) {
    const seed = (opts.seed ?? Math.floor(Math.random() * 1e9)) | 0;
    const s = {
      seed, rng: seed, nextUid: 1, lance: 1, phase: 'open', marker: 2, attacker: 0,
      boost: null,       // 'contra' ou 'falta': vantagem do ataque neste lance
      held: false,       // o ataque segurou a bola no lance anterior?
      pendingBurn: null, duel: null, last: null, winner: null, tiebreak: null,
      players: [], market: {}, log: [],
      stats: { disputas: 0, respostas: 0, viradas: 0, faltas: 0, impedimentos: 0, seguradas: 0, chutes: 0 },
    };
    for (let p = 0; p < 2; p++) {
      s.players.push({
        name: opts.names?.[p] ?? `Jogador ${p + 1}`, formation: opts.formations?.[p] ?? '4-4-2',
        hand: [], deck: shuffle(s, makePile(s, SETUP.baralhoInicial)), discard: [], burned: [],
        inPlay: [], torcida: 0, goals: 0, faltas: 0, bought: 0,
      });
    }
    s.market = {
      decks: { jogada: shuffle(s, makePile(s, SETUP.monteJogada)), jogador: shuffle(s, makePile(s, SETUP.monteJogador)) },
      open: { jogada: [], jogador: [] }, fixed: { ...SETUP.fixas },
    };
    for (const k of ['jogada', 'jogador'])
      for (let i = 0; i < SETUP.vagas[k]; i++) s.market.open[k].push(s.market.decks[k].pop() ?? null);
    for (const p of [0, 1]) draw(s, p, SETUP.maoInicial);
    s.attacker = opts.starter ?? (nextRandom(s) < 0.5 ? 0 : 1);
    s.starter = s.attacker;
    draw(s, other(s.starter), SETUP.cartaSemSaida);
    log(s, `Moeda no alto: a saída é do ${s.players[s.attacker].name}.`);
    return s;
  }

  // Quem precisa decidir agora
  const toAct = (s) => (s.phase === 'open' ? s.attacker : s.phase === 'duel' ? s.duel.turn : null);
  const zoneOf = (s, p) => (p === 0 ? s.marker : 4 - s.marker);
  const attackZone = (s) => zoneOf(s, s.attacker);
  const targetZone = (s, type) => (PLAYS[type].gol ? 5 : attackZone(s) + PLAYS[type].casas);

  const playLegal = (s, type) =>
    PLAYS[type].gol ? attackZone(s) >= 3 : targetZone(s, type) <= 4;

  /* Pontos */
  function cardPoints(s, p, card, type, count) {
    const d = def(card);
    const attacking = p === s.attacker;
    let n = (attacking ? d.atk : d.def) || 0;
    const x = d.extra || {};
    if (attacking) {
      n += x[type] || 0;
      if (s.boost === 'falta') n += x.falta || 0;
    } else if (type === 'chute') n += x.goleiro || 0;
    if (d.tabela) n += d.tabela * (count - 1);
    return n;
  }

  // Vantagens fixas do lance, com o motivo de cada uma
  function bonuses(s, p, type) {
    const f = FORMATIONS[s.players[p].formation];
    const list = [];
    const add = (label, n) => { if (n) list.push({ label, n }); };
    if (p === s.attacker) {
      if (s.boost === 'contra') add('contra-ataque', SETUP.contraAtaque + (f.contra || 0));
      if (s.boost === 'falta') add('falta sofrida', SETUP.bonusFalta);
      add('formação', (f.atk || 0) + (type === 'chute' ? f.chute || 0 : 0));
    } else {
      const r = PLAYS[type].rival;
      add(type === 'chute' ? 'goleiro' : 'bola longa', typeof r === 'object' ? r[attackZone(s)] : r);
      add('formação', f.def || 0);
    }
    return list;
  }

  function total(s, p, type, cards) {
    return bonuses(s, p, type).reduce((t, b) => t + b.n, 0) +
      cards.reduce((t, c) => t + cardPoints(s, p, c, type, cards.length), 0);
  }
  const duelTotal = (s, p, extra = []) => total(s, p, s.duel.type, [...s.duel.cards[p], ...extra]);

  // Total que as cartas dariam e o que precisam superar
  function preview(s, p, uids, type = s.duel?.type) {
    const cards = uids.map((u) => s.players[p].hand.find((c) => c.uid === u) ?? fail('Carta não está na mão.'));
    const played = s.duel ? s.duel.cards : [[], []];
    const mine = total(s, p, type, [...played[p], ...cards]);
    const rival = total(s, other(p), type, played[other(p)]);
    return { mine, rival, ok: cards.length > 0 && mine > rival };
  }

  /* Decisões */
  function assertTurn(s, p) {
    if (toAct(s) !== p) fail('Não é a vez desse jogador.');
    if (s.pendingBurn !== null) fail('Escolha antes a carta para queimar.');
  }
  function takeFromHand(s, p, uid) {
    const hand = s.players[p].hand;
    const i = hand.findIndex((c) => c.uid === uid);
    if (i < 0) fail('Carta não está na mão.');
    return hand.splice(i, 1)[0];
  }
  function layCards(s, p, uids) {
    if (new Set(uids).size !== uids.length) fail('Carta repetida.');
    const pl = s.players[p];
    const cards = uids.map((u) => takeFromHand(s, p, u));
    s.duel.cards[p].push(...cards);
    for (const c of cards) pl.torcida += def(c).torcida || 0;
    draw(s, p, cards.reduce((t, c) => t + (def(c).compra || 0), 0));
    s.duel.turn = other(p);
    // Fotografia para a tela: continua válida depois que a posse muda
    s.duel.totals = [0, 1].map((q) => duelTotal(s, q));
    s.duel.bonuses = [0, 1].map((q) => bonuses(s, q, s.duel.type));
    s.duel.values = [0, 1].map((q) => s.duel.cards[q].map((c) => cardPoints(s, q, c, s.duel.type, s.duel.cards[q].length)));
  }
  const playable = (card) => !def(card).acao;

  function open(s, p, type, uids) {
    assertTurn(s, p);
    if (s.phase !== 'open' || !PLAYS[type] || !playLegal(s, type)) fail('Jogada não permitida daqui.');
    if (uids.some((u) => !playable(s.players[p].hand.find((c) => c.uid === u) ?? fail('Carta não está na mão.')))) fail('Essa carta é uma ação.');
    if (!preview(s, p, uids, type).ok) fail('A jogada precisa superar a vantagem da defesa.');
    s.duel = { type, cards: [[], []], turn: p };
    s.phase = 'duel';
    s.stats.disputas++;
    if (type === 'chute') s.stats.chutes++;
    layCards(s, p, uids);
    log(s, `${s.players[p].name} tenta ${PLAYS[type].nome.toLowerCase()} com ${duelTotal(s, p)}.`);
  }

  function cover(s, p, uids) {
    assertTurn(s, p);
    if (s.phase !== 'duel') fail('Não há disputa.');
    if (uids.some((u) => !playable(s.players[p].hand.find((c) => c.uid === u) ?? fail('Carta não está na mão.')))) fail('Essa carta é uma ação.');
    if (!preview(s, p, uids).ok) fail('Precisa superar o total do rival.');
    layCards(s, p, uids);
    s.stats.respostas++;
    log(s, `${s.players[p].name} cobre: ${duelTotal(s, p)}.`);
  }

  function giveUp(s, p) {
    assertTurn(s, p);
    if (s.phase !== 'duel') fail('Não há disputa.');
    if (p === s.attacker) steal(s, 'desarme');
    else succeed(s);
  }

  const canFoul = (s, p) =>
    s.phase === 'duel' && toAct(s) === p && s.pendingBurn === null && p !== s.attacker &&
    s.duel.type !== 'chute' && s.players[p].faltas < SETUP.faltasMax;

  function foul(s, p) {
    if (!canFoul(s, p)) fail('Não dá para fazer falta agora.');
    const pl = s.players[p];
    pl.faltas++;
    s.stats.faltas++;
    log(s, pl.faltas >= SETUP.faltasMax
      ? `Falta do ${pl.name} e segundo amarelo: um jogador expulso.`
      : `Falta do ${pl.name} para parar a jogada. Cartão amarelo.`);
    endLance(s, 'falta', { boost: 'falta' });
  }

  const canOffside = (s, p) =>
    s.phase === 'duel' && toAct(s) === p && s.pendingBurn === null && p !== s.attacker &&
    s.duel.type !== 'chute' && targetZone(s, s.duel.type) === 4;

  function offside(s, p, uid) {
    if (!canOffside(s, p)) fail('Impedimento só vale quando a bola entraria na sua área.');
    if (s.players[p].hand.find((c) => c.uid === uid)?.id !== 'impedimento') fail('Carta inválida.');
    s.players[p].inPlay.push(takeFromHand(s, p, uid));
    s.stats.impedimentos++;
    steal(s, 'impedimento');
  }

  const canHold = (s, p) => s.phase === 'open' && toAct(s) === p && s.pendingBurn === null && !s.held;

  function hold(s, p) {
    if (!canHold(s, p)) fail('Não dá para segurar a bola duas vezes seguidas.');
    const extra = SETUP.compraSegurar + (FORMATIONS[s.players[p].formation].segurar || 0);
    s.stats.seguradas++;
    log(s, `${s.players[p].name} segura a bola e recompõe a mão.`);
    endLance(s, 'segurou', { extra, held: true, boost: null });
  }

  // Entregar a bola: saída para quem não pode ou não quer abrir jogada
  function clearBall(s, p) {
    assertTurn(s, p);
    if (s.phase !== 'open') fail('Só antes de abrir a jogada.');
    s.attacker = other(p);
    log(s, `${s.players[p].name} afasta a bola e entrega a posse.`);
    endLance(s, 'afastou', { by: p });
  }

  function steal(s, how) {
    const a = s.attacker, d = other(a);
    s.stats.viradas++;
    s.players[d].torcida += SETUP.torcidaDesarme;
    s.attacker = d;
    log(s, how === 'impedimento' ? `Impedimento! Bola do ${s.players[d].name}.`
      : s.duel.type === 'chute' ? `Defendeu! ${s.players[d].name} sai com a bola.` : `${s.players[d].name} rouba a bola.`);
    endLance(s, how, { boost: 'contra', by: a });
  }

  function succeed(s) {
    const a = s.attacker, A = s.players[a], D = s.players[other(a)];
    if (PLAYS[s.duel.type].gol) {
      A.goals++;
      A.discard.push(makeCard(s, 'gol'));
      D.torcida += SETUP.torcidaAoSofrerGol;
      log(s, `GOL do ${A.name}! ${s.players[0].goals} × ${s.players[1].goals}.`);
      s.marker = 2;
      s.attacker = other(a);
      return endLance(s, 'gol', { by: a });
    }
    s.marker += (a === 0 ? 1 : -1) * PLAYS[s.duel.type].casas;
    log(s, `${A.name} avança ${PLAYS[s.duel.type].casas === 2 ? '2 casas' : '1 casa'}.`);
    endLance(s, 'avanco', { extra: SETUP.compraEmbalo });
  }

  function endLance(s, outcome, { boost = null, held = false, extra = 0, by = s.attacker } = {}) {
    const d = s.duel;
    s.last = {
      outcome, by, type: d?.type ?? null, extra,
      cards: d ? d.cards.map((l) => l.map((c) => ({ ...c }))) : [[], []],
      totals: d ? d.totals : null, bonuses: d?.bonuses, values: d?.values,
    };
    if (d) {
      s.players.forEach((pl, p) => {
        for (const c of d.cards[p]) (def(c).fadiga ? pl.burned : pl.discard).push(c);
      });
    }
    for (const pl of s.players) { pl.discard.push(...pl.inPlay); pl.inPlay = []; }
    s.duel = null;
    s.boost = boost;
    s.held = held;
    s.phase = 'between';
  }

  /* Ações imediatas */
  const canUseAction = (s, p, card) => toAct(s) === p && s.pendingBurn === null && !!def(card).acao;

  function useAction(s, p, uid) {
    const pl = s.players[p];
    const card = pl.hand.find((c) => c.uid === uid);
    if (!card || !canUseAction(s, p, card)) fail('Ação não permitida agora.');
    pl.inPlay.push(takeFromHand(s, p, uid));
    if (def(card).acao === 'gol') {
      pl.torcida++;
      draw(s, p, 1);
      return log(s, `${pl.name} usa a Carta de Gol.`);
    }
    draw(s, p, 2);
    log(s, `${pl.name} faz uma Substituição.`);
    if (pl.hand.length) s.pendingBurn = p;
  }

  function burnCard(s, p, uid) {
    if (s.pendingBurn !== p) fail('Não há carta para queimar.');
    const card = takeFromHand(s, p, uid);
    s.players[p].burned.push(card);
    s.pendingBurn = null;
    log(s, `${s.players[p].name} queima ${def(card).nome}.`);
  }

  /* Mercado: aberto entre os lances. A carta comprada vai para o topo do monte. */
  const canShop = (s) => s.phase === 'between';

  function offers(s, p) {
    const list = [];
    for (const k of ['jogada', 'jogador'])
      s.market.open[k].forEach((c, slot) => c && list.push({ key: `${k}:${slot}`, kind: k, slot, id: c.id, custo: def(c).custo }));
    for (const [id, n] of Object.entries(s.market.fixed)) if (n > 0) list.push({ key: `fixa:${id}`, kind: 'fixa', id, qtd: n, custo: CARDS[id].custo });
    for (const f of Object.keys(FORMATIONS)) if (f !== s.players[p].formation) list.push({ key: `formacao:${f}`, kind: 'formacao', id: f, custo: FORMATIONS[f].custo });
    return list;
  }

  function buy(s, p, key) {
    if (!canShop(s)) fail('O Mercado abre entre os lances.');
    const o = offers(s, p).find((x) => x.key === key) ?? fail('Carta não está mais à venda.');
    const pl = s.players[p];
    if (pl.torcida < o.custo) fail('Torcida insuficiente.');
    pl.torcida -= o.custo;
    pl.bought++;
    if (o.kind === 'formacao') {
      pl.formation = o.id;
      return log(s, `${pl.name} muda para o ${o.id}.`);
    }
    if (o.kind === 'fixa') {
      s.market.fixed[o.id]--;
      const target = o.id === 'contusao' ? other(p) : p;
      s.players[target].deck.push(makeCard(s, o.id));
      return log(s, o.id === 'contusao' ? `${pl.name} causa uma Contusão no ${s.players[target].name}.` : `${pl.name} contrata ${CARDS[o.id].nome}.`);
    }
    pl.deck.push(s.market.open[o.kind][o.slot]);
    s.market.open[o.kind][o.slot] = s.market.decks[o.kind].pop() ?? null;
    log(s, `${pl.name} contrata ${CARDS[o.id].nome}.`);
  }

  const liveCards = (pl) => [...pl.hand, ...pl.deck, ...pl.discard, ...pl.inPlay];

  function next(s) {
    if (s.phase !== 'between') fail('O lance ainda não terminou.');
    const [a, b] = s.players;
    const tied = a.goals === b.goals;
    if ((s.lance >= SETUP.lances && !tied) || s.lance >= SETUP.lances + SETUP.acrescimos) return finish(s);
    for (const p of [0, 1]) {
      const sentOff = s.players[p].faltas >= SETUP.faltasMax ? 1 : 0;
      draw(s, p, SETUP.compraPorLance - sentOff + (s.last.by === p ? s.last.extra : 0));
    }
    s.lance++;
    s.phase = 'open';
    if (s.lance === SETUP.lances / 2 + 1) {
      for (const p of [0, 1]) draw(s, p, Math.max(0, SETUP.maoInicial - s.players[p].hand.length));
      s.marker = 2;
      s.attacker = other(s.starter);
      s.boost = null;
      s.held = false;
      log(s, `Segundo tempo: a saída é do ${s.players[s.attacker].name}. Quem tinha menos de 5 cartas completa a mão.`);
    }
    if (s.lance === SETUP.lances + 1) log(s, 'Acréscimos: quem fizer o próximo gol vence.');
  }

  function finish(s) {
    const [a, b] = s.players;
    const hit = [['gols', a.goals, b.goals], ['torcida', a.torcida, b.torcida]].find(([, x, y]) => x !== y);
    s.winner = hit ? (hit[1] > hit[2] ? 0 : 1) : nextRandom(s) < 0.5 ? 0 : 1;
    s.tiebreak = hit ? hit[0] : 'moeda';
    s.phase = 'over';
    log(s, `Fim de jogo: ${a.name} ${a.goals} × ${b.goals} ${b.name}.`);
  }

  root.VPF.engine = {
    createGame, open, cover, giveUp, foul, offside, hold, clearBall, useAction, burnCard, buy, next,
    toAct, attackZone, zoneOf, targetZone, playLegal, playable, canFoul, canOffside, canHold, canUseAction, canShop,
    cardPoints, bonuses, duelTotal, preview, offers, liveCards, minute,
  };
})(globalThis);
