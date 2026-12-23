/* Motor de regras: não conhece tela nem IA. Jogadores são 0 e 1.
   Campo: zona 0 (área do jogador 0) a 4 (área do jogador 1), corredor 0 a 2.
   Fases: mark (defesa marca casas) -> attack (ataque move a bola, carta a carta) -> [react: falta?] -> [shot: canto e goleiro]
          -> between (compras) -> mark ... over */
(function (root) {
  const { CARDS, FORMATIONS, SETUP } = root.VPF;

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
  const dirOf = (p) => (p === 0 ? 1 : -1);
  const fail = (msg) => { throw new Error(msg); };
  const log = (s, text) => s.log.push({ minuto: minute(s), text });
  const minute = (s) => (s.lance - 1) * 5;
  const form = (s, p) => FORMATIONS[s.players[p].formation];
  const same = (a, b) => a.z === b.z && a.l === b.l;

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
      seed, rng: seed, nextUid: 1, lance: 1, phase: 'mark', attacker: 0,
      ball: { z: 2, l: 1 },
      marks: [],         // casas marcadas neste lance: { uid, id, z, l, open }
      path: [],          // o que o ataque já fez neste lance
      chain: null,       // repetição pendente da Tabela ou da Corrida: { id, left }
      seen: [],          // marcações que o ataque espiou
      stale: 0,          // lances seguidos sem avançar
      from: 2,           // zona (do ataque) em que o lance começou
      shot: null, pendingBurn: null, last: null, winner: null, tiebreak: null,
      players: [], market: {}, log: [],
      stats: { movimentos: 0, dribladas: 0, roubadas: 0, paradas: 0, faltas: 0, chutes: 0, defesas: 0 },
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

  // Quem precisa decidir agora. No chute, o ataque escolhe o canto primeiro, em segredo.
  function toAct(s) {
    if (s.phase === 'attack') return s.attacker;
    if (s.phase === 'mark' || s.phase === 'react') return other(s.attacker);
    if (s.phase === 'shot') return s.shot.corner === null ? s.attacker : other(s.attacker);
    return null;
  }
  const zoneOf = (p, z) => (p === 0 ? z : 4 - z);           // zona vista por quem ataca
  const attackZone = (s) => zoneOf(s.attacker, s.ball.z);

  function assertTurn(s, p, phase) {
    if (toAct(s) !== p) fail('Não é a vez desse jogador.');
    if (phase && s.phase !== phase) fail('Não é hora disso.');
    if (s.pendingBurn !== null) fail('Escolha antes a carta para queimar.');
  }
  const inHand = (s, p, uid) => s.players[p].hand.find((c) => c.uid === uid) ?? fail('Carta não está na mão.');
  function takeFromHand(s, p, uid) {
    const hand = s.players[p].hand;
    hand.splice(hand.indexOf(inHand(s, p, uid)), 1);
  }

  /* Defesa: marcar */
  const maxMarks = (s, p) => SETUP.marcas + (form(s, p).marcas || 0) - (s.players[p].faltas >= SETUP.faltasMax ? 1 : 0);

  // Ao lado da bola e até 2 zonas à frente dela
  function markable(s) {
    const cells = [], zone = attackZone(s);
    for (let d = 0; d <= SETUP.alcance && zone + d <= 4; d++)
      for (let l = 0; l < 3; l++) if (d || l !== s.ball.l) cells.push({ z: s.ball.z + d * dirOf(s.attacker), l });
    return cells;
  }

  function mark(s, p, list) {
    assertTurn(s, p, 'mark');
    if (list.length > maxMarks(s, p)) fail('Marcações demais.');
    const cells = markable(s);
    list.forEach((m, i) => {
      inHand(s, p, m.uid);
      if (!cells.some((c) => same(c, m))) fail('Essa casa não pode ser marcada.');
      if (list.some((o, j) => j < i && (same(o, m) || o.uid === m.uid))) fail('Uma carta por casa.');
    });
    for (const m of list) {
      s.marks.push({ uid: m.uid, id: inHand(s, p, m.uid).id, z: m.z, l: m.l, open: false });
      takeFromHand(s, p, m.uid);
    }
    s.phase = 'attack';
    log(s, `${s.players[p].name} marca ${list.length} ${list.length === 1 ? 'casa' : 'casas'}.`);
  }
  const markAt = (s, cell) => s.marks.find((m) => !m.open && same(m, cell));

  /* Ataque: mover */
  function targetsOf(attacker, ball, id) {
    return (CARDS[id].casas || [])
      .map(([dz, dl]) => ({ z: ball.z + dz * dirOf(attacker), l: ball.l + dl }))
      .filter((c) => c.z >= 0 && c.z <= 4 && c.l >= 0 && c.l <= 2);
  }
  const targets = (s, id) => targetsOf(s.attacker, s.ball, id);

  // uid nulo repete a Tabela ou a Corrida que está em andamento
  function move(s, p, uid, cell) {
    assertTurn(s, p, 'attack');
    const pl = s.players[p];
    const id = uid === null ? s.chain?.id ?? fail('Não há movimento para repetir.') : inHand(s, p, uid).id;
    const d = CARDS[id];
    if (!targets(s, id).some((c) => same(c, cell))) fail('A bola não chega nessa casa com essa carta.');
    if (uid !== null) {
      const card = inHand(s, p, uid);
      takeFromHand(s, p, uid);
      pl.inPlay.push(card);
      pl.torcida += d.torcida || 0;
      draw(s, p, d.compra || 0);
    }
    s.chain = uid === null ? (s.chain.left > 1 ? { id, left: s.chain.left - 1 } : null) : d.passos > 1 ? { id, left: d.passos - 1 } : null;
    const before = attackZone(s), m = markAt(s, cell);
    const step = { id, mov: d.mov, from: { ...s.ball }, to: { z: cell.z, l: cell.l }, mark: m?.id ?? null, stopped: false };
    s.ball = { ...step.to };
    s.path.push(step);
    s.stats.movimentos++;
    if (m) {
      m.open = true;
      if (CARDS[m.id].para?.includes(d.mov)) {
        step.stopped = true;
        s.stats.roubadas++;
        log(s, `${d.nome} do ${pl.name} barrado por ${CARDS[m.id].nome}: bola do ${s.players[other(p)].name}.`);
        return turnover(s, 'desarme');
      }
      s.stats.dribladas++;
      draw(s, p, d.seduz || 0);
      log(s, `${d.nome} do ${pl.name} passa por ${CARDS[m.id].nome}.`);
    } else log(s, `${d.nome} do ${pl.name}.`);
    if (attackZone(s) === 3 && before < 3 && s.players[other(p)].faltas < SETUP.faltasMax) s.phase = 'react';
  }

  // Parar: garante o terreno. Dois lances seguidos sem avançar entregam a bola.
  const wouldStall = (s) => attackZone(s) <= s.from && s.stale + 1 >= SETUP.enrolar;
  function stop(s, p) {
    assertTurn(s, p, 'attack');
    s.stats.paradas++;
    if (wouldStall(s)) {
      log(s, `${s.players[p].name} enrola demais e perde a bola.`);
      return turnover(s, 'enrolou');
    }
    s.stale = attackZone(s) > s.from ? 0 : s.stale + 1;
    log(s, s.path.length ? `${s.players[p].name} para e segura o terreno.` : `${s.players[p].name} segura a bola.`);
    endLance(s, 'parou', { by: p, extra: [p, (s.path.length ? 0 : SETUP.compraSemJogar) + (form(s, p).posse || 0)] });
  }

  /* Falta: só quando a bola acaba de entrar no Ataque, antes da área */
  const canFoul = (s, p) => s.phase === 'react' && toAct(s) === p;
  function foul(s, p) {
    if (!canFoul(s, p)) fail('Não dá para fazer falta agora.');
    const pl = s.players[p];
    pl.faltas++;
    s.stats.faltas++;
    s.stale = 0;
    log(s, pl.faltas >= SETUP.faltasMax
      ? `Falta do ${pl.name} e segundo amarelo: um jogador expulso.`
      : `Falta do ${pl.name} para parar a jogada. Cartão amarelo.`);
    endLance(s, 'falta', { by: s.attacker, extra: [s.attacker, SETUP.compraFalta] });
  }
  function letGo(s, p) {
    assertTurn(s, p, 'react');
    s.phase = 'attack';
  }

  /* Chute: { corners: cantos possíveis, covers: quantos o goleiro cobre } ou null se não dá */
  function shotInfoAt(zone, lane, formation, id) {
    if (zone < 3) return null;
    const c = id ? CARDS[id] : {}, f = FORMATIONS[formation];
    if (id && !c.chute) return null;
    if (zone === 3 && !id) return null;
    const strong = zone === 4 ? c.chute || f.matador : c.longe;
    const corners = lane === 1 || f.pontas ? [0, 1, 2] : [0, 1, 2].filter((k) => k !== 2 - lane);
    const covers = strong ? 1 : 2;
    return covers < corners.length ? { corners, covers } : null;
  }
  const shotInfo = (s, id = null) => shotInfoAt(attackZone(s), s.ball.l, s.players[s.attacker].formation, id);

  function shoot(s, p, uid = null) {
    assertTurn(s, p, 'attack');
    const card = uid === null ? null : inHand(s, p, uid);
    const info = shotInfo(s, card?.id) ?? fail('Não dá para chutar daqui assim.');
    if (card) {
      takeFromHand(s, p, uid);
      s.players[p].inPlay.push(card);
    }
    s.shot = { ...info, id: card?.id ?? null, corner: null };
    s.chain = null;
    s.phase = 'shot';
    s.stats.chutes++;
    log(s, `${s.players[p].name} prepara o chute${attackZone(s) === 3 ? ' de longe' : ''}.`);
  }
  function aim(s, p, corner) {
    assertTurn(s, p, 'shot');
    if (p !== s.attacker || !s.shot.corners.includes(corner)) fail('Canto inválido.');
    s.shot.corner = corner;
  }
  // Quantos cantos o goleiro cobre, com ou sem a Muralha
  const coverCount = (s, wall) => Math.min(s.shot.covers + (wall ? 1 : 0), s.shot.corners.length - 1);
  function keep(s, p, corners, wallUid = null) {
    assertTurn(s, p, 'shot');
    if (p === s.attacker) fail('Quem defende é o rival.');
    if (wallUid !== null && !def(inHand(s, p, wallUid)).goleiro) fail('Carta inválida.');
    if (new Set(corners).size !== corners.length || corners.length !== coverCount(s, wallUid !== null) || corners.some((c) => !s.shot.corners.includes(c))) fail('Cantos inválidos.');
    if (wallUid !== null) {
      s.players[p].inPlay.push(inHand(s, p, wallUid));
      takeFromHand(s, p, wallUid);
    }
    s.shot.covered = [...corners];
    const a = s.attacker, A = s.players[a], D = s.players[p];
    if (corners.includes(s.shot.corner)) {
      s.stats.defesas++;
      log(s, `Defendeu! ${D.name} sai com a bola.`);
      s.ball.l = 1;
      return turnover(s, 'defesa');
    }
    A.goals++;
    A.discard.push(makeCard(s, 'gol'));
    D.torcida += SETUP.torcidaAoSofrerGol;
    log(s, `GOL do ${A.name}! ${s.players[0].goals} × ${s.players[1].goals}.`);
    s.ball = { z: 2, l: 1 };
    s.attacker = p;
    s.stale = 0;
    endLance(s, 'gol', { by: a });
  }

  // A bola troca de dono: quem perdeu não compra cartas para o próximo lance
  function turnover(s, how) {
    const a = s.attacker, d = other(a);
    s.players[d].torcida += SETUP.torcidaDesarme;
    s.attacker = d;
    s.stale = 0;
    endLance(s, how, { by: a, lost: a, extra: [d, form(s, d).contra || 0] });
  }

  function endLance(s, outcome, { by, lost = null, extra = [0, 0] }) {
    s.last = {
      outcome, by, lost, extra, lance: s.lance,
      path: s.path, marks: s.marks.filter((m) => m.open), hidden: s.marks.filter((m) => !m.open).map(({ uid, z, l }) => ({ uid, z, l })),
      shot: s.shot, played: s.players.map((pl) => pl.inPlay.map((c) => ({ ...c }))),
    };
    // Marcação revelada vai para o descarte; a que ficou fechada volta para a mão, em segredo
    const d = s.players[other(by)];
    for (const m of s.marks) (m.open ? d.discard : d.hand).push({ uid: m.uid, id: m.id });
    for (const pl of s.players) {
      for (const c of pl.inPlay) (def(c).fadiga ? pl.burned : pl.discard).push(c);
      pl.inPlay = [];
    }
    Object.assign(s, { marks: [], path: [], chain: null, seen: [], shot: null, phase: 'between' });
  }

  /* Ações imediatas: na sua vez de marcar ou de atacar */
  function canUseAction(s, p, card) {
    const a = def(card).acao;
    if (!a || toAct(s) !== p || s.pendingBurn !== null || !['mark', 'attack'].includes(s.phase)) return false;
    return a !== 'espiar' || (s.phase === 'attack' && peekable(s).length > 0);
  }
  const peekable = (s) => s.marks.filter((m) => !m.open && !s.seen.includes(m.uid));

  function useAction(s, p, uid, cell) {
    const pl = s.players[p];
    const card = inHand(s, p, uid);
    if (!canUseAction(s, p, card)) fail('Ação não permitida agora.');
    const a = def(card).acao;
    const spied = a === 'espiar' ? peekable(s).find((m) => cell && same(m, cell)) ?? fail('Escolha uma casa marcada.') : null;
    takeFromHand(s, p, uid);
    pl.inPlay.push(card);
    if (a === 'gol') {
      pl.torcida++;
      draw(s, p, 1);
      return log(s, `${pl.name} usa a Carta de Gol.`);
    }
    if (a === 'espiar') {
      s.seen.push(spied.uid);
      draw(s, p, def(card).compra);
      return log(s, `${pl.name} ergue a cabeça e lê uma marcação.`);
    }
    draw(s, p, 2);
    log(s, `${pl.name} faz uma Substituição.`);
    if (pl.hand.length) s.pendingBurn = p;
  }

  function burnCard(s, p, uid) {
    if (s.pendingBurn !== p) fail('Não há carta para queimar.');
    const card = inHand(s, p, uid);
    takeFromHand(s, p, uid);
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

  // Informação pública: o que o jogador ainda pode ter na mão, no monte ou marcando (o descarte é aberto)
  function unseen(s, p) {
    const count = {};
    const marks = other(s.attacker) === p ? s.marks.filter((m) => !m.open) : [];
    for (const c of [...s.players[p].hand, ...s.players[p].deck, ...marks]) count[c.id] = (count[c.id] || 0) + 1;
    return count;
  }

  function next(s) {
    if (s.phase !== 'between') fail('O lance ainda não terminou.');
    const [a, b] = s.players;
    const tied = a.goals === b.goals;
    if ((s.lance >= SETUP.lances && !tied) || s.lance >= SETUP.lances + SETUP.acrescimos) return finish(s);
    for (const p of [0, 1])
      draw(s, p, (s.last.lost === p ? 0 : SETUP.compraPorLance) + (s.last.extra[0] === p ? s.last.extra[1] : 0));
    s.lance++;
    s.phase = 'mark';
    if (s.lance === SETUP.lances / 2 + 1) {
      for (const p of [0, 1]) draw(s, p, Math.max(0, SETUP.maoInicial - s.players[p].hand.length));
      s.ball = { z: 2, l: 1 };
      s.attacker = other(s.starter);
      s.stale = 0;
      log(s, `Segundo tempo: a saída é do ${s.players[s.attacker].name}. Quem tinha menos de 5 cartas completa a mão.`);
    }
    if (s.lance === SETUP.lances + 1) log(s, 'Acréscimos: quem fizer o próximo gol vence.');
    s.from = attackZone(s);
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
    createGame, mark, move, stop, foul, letGo, shoot, aim, keep, useAction, burnCard, buy, next,
    toAct, zoneOf, attackZone, maxMarks, markable, markAt, targets, targetsOf, wouldStall, canFoul, shotInfo, shotInfoAt, coverCount,
    peekable, canUseAction, canShop, offers, liveCards, unseen, minute, same, dirOf,
  };
})(globalThis);
