/* Interface sobre a cena 3D. Você é sempre o jogador 0 (ataca para a direita).
   Toda ação passa por act(): o motor muda o estado, a cena encena a mudança e só então a vez segue. */
(function () {
  const { CARDS, FORMATIONS, PLAYS, SETUP, TEAMS, engine: E, ai, world: W, Match } = globalThis.VPF;
  const $ = (id) => document.getElementById(id);
  const YOU = 0, AI = 1;
  const THINK_MS = 550, AUTO_MS = 1100;

  let s = null, teams = [], level = 'normal';
  let selected = new Set(), play = null;
  let shopped = false, startedAt = 0, endedAt = 0, timer = null;
  let busy = false, playing = Promise.resolve(), round = 0; // round: descarta animações de uma partida anterior
  let shown = [0, 0];                                      // gols já mostrados: o placar só muda quando a bola entra
  let market = false;                                      // gaveta do Mercado aberta pelo jogador

  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const signed = (n) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);
  const num = (n) => `${n}`.replace('-', '−');
  const colors = (t) => `--c1:${t.cor};--c2:${t.cor2}`;
  const yourTurn = () => E.toAct(s) === YOU;
  const picked = () => s.players[YOU].hand.filter((c) => selected.has(c.uid)).map((c) => c.uid);

  /* Cena */
  const PLACES = ['sua área', 'sua defesa', 'meio-campo', 'ataque', 'área do rival'];
  const UNTIL = ['a sua área', 'a sua defesa', 'o meio-campo', 'o seu ataque', 'a área do rival'];
  let world = null, match = null;
  try {
    world = new W.World($('cena'));
    match = new Match(world);
    globalThis.VPF.cena = { world, match }; // para inspecionar no console
  } catch (err) {
    console.error(err);
    document.body.classList.add('sem-3d');
  }

  const viewOf = () => ({
    marker: s.marker, attacker: s.attacker, lance: s.lance,
    forms: s.players.map((p) => p.formation), off: s.players.map((p) => p.faltas >= SETUP.faltasMax),
    center: s.marker === 2 && (s.lance === 1 || s.lance === SETUP.lances / 2 + 1 || s.last?.outcome === 'gol'),
  });

  // A câmera enquadra só o pedaço da tela que os painéis deixam livre
  function fit() {
    if (!world) return;
    const w = innerWidth, h = innerHeight, dlg = $('dlg-setup');
    if (dlg.open) {
      const r = dlg.getBoundingClientRect();
      return world.setFree(w > 960 ? { x: r.right, y: 0, w: w - r.right, h } : { x: 0, y: 0, w, h });
    }
    const top = document.querySelector('.placar').offsetHeight, side = w > 960 && document.body.classList.contains('com-mercado') ? $('gaveta').offsetWidth : 0;
    world.setFree({ x: 0, y: top, w: w - side, h: Math.max(140, document.querySelector('.base').getBoundingClientRect().top - top) });
  }
  addEventListener('resize', fit);
  new ResizeObserver(fit).observe(document.querySelector('.base'));

  /* Avisos sobre a cena */
  function notice(cls, html, style = '') {
    if (W.clock.skipping) return;
    const el = document.createElement('div');
    el.className = cls;
    el.style.cssText = style;
    el.innerHTML = html;
    el.addEventListener('animationend', () => el.remove());
    $('avisos').append(el);
  }
  const banner = (title, sub = '', cls = '') => notice(`faixa ${cls}`, `<strong>${title}</strong>${sub ? `<span>${sub}</span>` : ''}`);
  function float(text, at, cls = '') {
    if (!world) return;
    const p = world.project(at.clone().setY(at.y + 1));
    const x = Math.min(innerWidth - 90, Math.max(90, p.x));
    notice(`flutua ${cls}`, text, `left:${x}px;top:${p.y}px`);
  }

  /* Cartas */
  const EXTRA = { passe: 'no passe', lancamento: 'no lançamento', chute: 'no chute', goleiro: 'contra chute', falta: 'após sofrer falta' };
  const cardText = (d) => [
    d.texto,
    ...Object.entries(d.extra || {}).map(([k, n]) => `+${n} ${EXTRA[k]}`),
    d.tabela && `+${d.tabela} por outra carta sua no lance`,
    d.compra && 'Compra 1 carta',
  ].filter(Boolean).join('. ');

  function cardFace(c) {
    const d = CARDS[c.id];
    const type = s.duel?.type ?? (yourTurn() ? play : null);
    const role = s.attacker === YOU ? 'atk' : 'def';
    const value = (r, label) => {
      const active = type && r === role;
      const count = (s.duel?.cards[YOU].length ?? 0) + selected.size + (selected.has(c.uid) ? 0 : 1);
      return `<span class="valor ${r} ${type && !active ? 'inativo' : ''}"><b>${active ? E.cardPoints(s, YOU, c, type, count) : d[r]}</b>${label}</span>`;
    };
    return `<span class="nome">${d.nome}</span>
      ${d.torcida ? `<span class="tag">+${d.torcida} Torcida</span>` : ''}${d.fadiga ? '<span class="tag fadiga">Queima após o uso</span>' : ''}
      ${cardText(d) ? `<span class="texto">${cardText(d)}</span>` : ''}
      ${d.acao ? '' : `<span class="valores">${value('atk', 'Ataque')}${value('def', 'Defesa')}</span>`}`;
  }

  const slots = new Map(); // uid -> botão: o mesmo elemento fica na tela para as transições funcionarem
  function renderHand() {
    const burning = s.pendingBurn === YOU, box = $('hand'), hand = s.players[YOU].hand;
    for (const [uid, el] of slots) if (!hand.some((c) => c.uid === uid)) { el.remove(); slots.delete(uid); }
    let fresh = 0;
    hand.forEach((c, i) => {
      let el = slots.get(c.uid);
      if (!el) {
        el = document.createElement('button');
        el.type = 'button';
        el.dataset.uid = c.uid;
        el.className = `carta t-${CARDS[c.id].tipo} chegou`;
        el.style.setProperty('--ordem', fresh++);
        el.addEventListener('animationend', () => el.classList.remove('chegou'));
        slots.set(c.uid, el);
      }
      const flag = !burning && c.id === 'impedimento' && E.canOffside(s, YOU);
      const action = !burning && (E.canUseAction(s, YOU, c) || flag);
      const ok = !busy && (burning || action || (yourTurn() && E.playable(c)));
      const label = burning ? '<span class="tag fadiga">Queimar</span>' : action ? '<span class="tag usar">Usar agora</span>' : '';
      const html = cardFace(c) + label;
      if (el.lastHtml !== html) el.innerHTML = el.lastHtml = html;
      el.disabled = !ok;
      if (ok && !burning && !action) el.setAttribute('aria-pressed', selected.has(c.uid));
      else el.removeAttribute('aria-pressed');
      if (box.children[i] !== el) box.insertBefore(el, box.children[i] ?? null);
    });
    box.classList.toggle('vazia', !hand.length);
    const me = s.players[YOU];
    $('piles').textContent = `${me.formation}: ${FORMATIONS[me.formation].texto} Monte: ${me.deck.length}. Descarte: ${me.discard.length + me.inPlay.length}. Queimadas: ${me.burned.length}.`;
  }

  /* Disputa */
  function outcomeText() {
    const l = s.last, mine = l.by === YOU;
    return {
      gol: mine ? 'Gol seu!' : 'Gol do rival.',
      avanco: mine ? 'Você avançou e compra 1 carta a mais.' : 'O rival avançou.',
      desarme: l.type === 'chute' ? (mine ? 'O rival defendeu o chute.' : 'Você defendeu! Contra-ataque.') : mine ? 'O rival roubou a bola.' : 'Você roubou a bola! Contra-ataque.',
      impedimento: mine ? 'Impedimento: bola do rival.' : 'Impedimento! A bola é sua.',
      falta: mine ? 'Falta do rival. Você segue com a bola e +2.' : 'Você parou a jogada com falta. O rival tem +2.',
      segurou: mine ? 'Você segurou a bola.' : 'O rival segurou a bola.',
      afastou: mine ? 'Você entregou a bola.' : 'O rival entregou a bola.',
    }[l.outcome];
  }

  function renderDuel() {
    const v = s.duel ?? (s.phase === 'open' ? null : s.last);
    // As cartas estão na mesa 3D; aqui ficam em texto para leitor de tela (e para quem está sem 3D)
    const side = (p) => (!v?.totals ? '' :
      `<ul class="lidas">${v.cards[p].map((c, i) => `<li>${CARDS[c.id].nome}: ${v.values[p][i]}</li>`).join('')}</ul>` +
      v.bonuses[p].map((b) => `<span class="bonus">${signed(b.n)} ${b.label}</span>`).join(''));
    let mid, share = 50;
    if (v?.totals) {
      const [a, b] = v.totals.map((n) => Math.max(0, n));
      share = a + b ? Math.min(94, Math.max(6, (100 * a) / (a + b))) : 50;
      const name = PLAYS[v.type].nome;
      mid = `<div class="conta"><b class="${v.totals[0] > v.totals[1] ? 'frente' : ''}">${num(v.totals[0])}</b> × <b class="${v.totals[1] > v.totals[0] ? 'frente' : ''}">${num(v.totals[1])}</b></div><p>${s.duel ? `${name} ${s.attacker === YOU ? 'seu' : 'do rival'}` : `<strong>${outcomeText()}</strong>`}</p>`;
    } else if (s.phase === 'between' || s.phase === 'over') mid = `<p><strong>${outcomeText()}</strong></p>`;
    else mid = `<p class="dado">Bola com ${s.attacker === YOU ? 'você' : s.players[AI].name}: ${PLACES[s.marker]}${s.boost ? `, com ${s.boost === 'contra' ? 'contra-ataque' : 'vantagem da falta'}` : ''}</p>`;
    $('duel').innerHTML = `<div class="lado-duelo">${side(YOU)}</div><div class="resultado">${mid}</div><div class="lado-duelo deles">${side(AI)}</div>`;
    // A barra é persistente para a transição de largura funcionar
    bar.className = `cabo ${v?.totals ? '' : 'parado'}`;
    bar.firstChild.style.width = `${share}%`;
    $('duel').append(bar);
  }
  const bar = document.createElement('div');
  bar.setAttribute('aria-hidden', 'true');
  bar.append(document.createElement('i'));

  /* Decisão */
  const button = (what, text, { main, off } = {}) =>
    `<button type="button" class="${main ? 'primary' : 'quiet'}" data-key="${main ? 'main' : what}" data-do="${what}" ${off ? 'disabled' : ''}>${text}</button>`;

  function renderPlays() {
    const show = !busy && s.phase === 'open' && yourTurn() && s.pendingBurn === null;
    if (!show) return ($('plays').innerHTML = '');
    const z = s.marker;
    const item = (type, note) => {
      const ok = E.playLegal(s, type);
      return `<button type="button" class="jogada" data-key="j${type}" data-play="${type}" aria-pressed="${play === type}" ${ok ? '' : 'disabled'}><b>${PLAYS[type].nome}</b><span>${ok ? note() : type === 'chute' ? 'Só do Ataque em diante' : 'Sem espaço'}</span></button>`;
    };
    const base = (type) => E.bonuses(s, AI, type).reduce((t, b) => t + b.n, 0);
    $('plays').innerHTML =
      item('passe', () => `Até ${UNTIL[z + 1]}. Defesa: ${num(base('passe'))}`) +
      item('lancamento', () => `Até ${UNTIL[z + 2]}. Defesa: ${num(base('lancamento'))}`) +
      item('chute', () => `Vale gol. Goleiro: ${num(base('chute'))}`);
  }

  function renderTurn() {
    let status = '', controls = '';
    const me = s.players[YOU], rival = s.players[AI];
    const uids = picked();
    if (busy) {
      status = s.log[s.log.length - 1].text;
      controls = button('skip', 'Pular animação');
    } else if (s.phase === 'over') {
      status = 'Partida encerrada.';
      controls = button('end', 'Ver resultado', { main: true });
    } else if (s.phase === 'between') {
      status = canBuy() ? 'O Mercado está aberto: a carta comprada vem para a sua mão na próxima compra.' : 'Preparando o próximo lance…';
      controls = button('next', 'Próximo lance', { main: true });
    } else if (!yourTurn()) {
      status = s.phase === 'open' ? `${rival.name} prepara a jogada…` : `${rival.name} decide se cobre…`;
    } else if (s.pendingBurn === YOU) {
      status = 'Escolha a carta que vai ser queimada.';
    } else if (s.phase === 'open') {
      const pre = uids.length ? E.preview(s, YOU, uids, play) : null;
      status = pre && !pre.ok ? `Sua jogada soma ${pre.mine}. Precisa passar de ${pre.rival}.` : 'Escolha a jogada e as cartas para abrir. Guarde força para cobrir a resposta.';
      controls = (E.canHold(s, YOU) ? button('hold', `Segurar a bola (+${SETUP.compraSegurar + (FORMATIONS[me.formation].segurar || 0)} cartas)`) : button('clear', 'Entregar a bola')) +
        button('open', pre ? `${PLAYS[play].nome} com ${pre.mine}` : 'Escolha as cartas', { main: true, off: !pre?.ok });
    } else {
      const defending = s.attacker !== YOU;
      const pre = E.preview(s, YOU, uids);
      const all = E.preview(s, YOU, me.hand.filter(E.playable).map((c) => c.uid));
      const target = UNTIL[s.marker + (defending ? -1 : 1) * (PLAYS[s.duel.type].casas || 0)];
      const risk = PLAYS[s.duel.type].gol ? (defending ? 'é gol do rival' : 'o goleiro fica com a bola') : defending ? `o rival avança até ${target}` : 'você perde a bola e toma contra-ataque';
      status = all.ok ? `Você precisa de mais que ${num(pre.rival)} para cobrir. Se não cobrir, ${risk}.` : `Suas cartas não superam ${num(pre.rival)}. Sem cobrir, ${risk}.`;
      controls = button('giveup', defending ? 'Deixar passar' : 'Desistir') +
        (E.canFoul(s, YOU) ? button('foul', me.faltas ? 'Fazer falta (expulsão)' : 'Fazer falta (amarelo)') : '') +
        button('cover', uids.length ? `Cobrir com ${pre.mine}` : 'Cobrir', { main: true, off: !pre.ok });
    }
    if ($('status').textContent !== status) $('status').textContent = status;
    $('controls').innerHTML = controls;
  }

  /* Mercado */
  const canBuy = () => E.canShop(s) && E.offers(s, YOU).some((o) => o.custo <= s.players[YOU].torcida);

  function renderMarket() {
    const me = s.players[YOU];
    $('wallet').textContent = `${me.torcida} de Torcida`;
    $('btn-market').textContent = `Mercado (${me.torcida})`;
    $('btn-market').classList.toggle('chama', !busy && canBuy());
    const open = market || (!busy && canBuy() && innerWidth > 960);
    document.body.classList.toggle('com-mercado', open);
    $('gaveta').inert = !open;
    $('btn-market').setAttribute('aria-expanded', open);
    fit();
    const off = (o) => (!busy && E.canShop(s) && me.torcida >= o.custo ? '' : 'disabled');
    const list = E.offers(s, YOU);
    const info = (o) => {
      if (o.id === 'contusao') return `Carta inútil no topo do monte do rival. Restam ${o.qtd}.`;
      const d = CARDS[o.id];
      return [`Ataque ${d.atk}, Defesa ${d.def}`, d.torcida && `+${d.torcida} Torcida`, cardText(d), d.fadiga && 'Queima após o uso'].filter(Boolean).join('. ');
    };
    const row = (o) => `<button type="button" class="oferta t-${CARDS[o.id].tipo}" data-key="m${o.key}" data-buy="${o.key}" ${off(o)}>
      <span class="nome">${CARDS[o.id].nome}</span><span class="info">${info(o)}</span><span class="custo" aria-label="custa ${o.custo} de Torcida">${o.custo}</span></button>`;
    const group = (title, kind) => `<p class="grupo">${title}</p>${list.filter((o) => o.kind === kind).map(row).join('') || '<p class="vazio">Esgotado</p>'}`;
    const chips = list.filter((o) => o.kind === 'formacao');
    $('market').innerHTML = group('Jogadas', 'jogada') + group('Jogadores', 'jogador') + group('Sempre à venda', 'fixa') +
      `<p class="grupo">Mudar a formação, por ${chips[0].custo}</p><div class="chips">${chips.map((o) =>
        `<button type="button" class="chip" data-key="m${o.key}" data-buy="${o.key}" title="${FORMATIONS[o.id].texto}" aria-label="${o.id}: ${FORMATIONS[o.id].texto}" ${off(o)}>${o.id}</button>`).join('')}</div>`;
  }

  function renderScore() {
    const [me, opp] = s.players;
    const cardsOf = (pl) => (pl.faltas >= 2 ? '<i class="cartao vermelho" role="img" aria-label="um expulso"></i>' : pl.faltas ? '<i class="cartao" role="img" aria-label="um amarelo"></i>' : '');
    const half = s.lance > SETUP.lances ? 'gol de ouro' : s.lance > SETUP.lances / 2 ? '2º tempo' : '1º tempo';
    $('score').innerHTML = `<i class="botao" style="${colors(teams[0])}"></i><span>${me.name}${cardsOf(me)}</span><b>${shown[0]}</b> × <b>${shown[1]}</b><span>${opp.name}${cardsOf(opp)}</span><i class="botao" style="${colors(teams[1])}"></i><small>${E.minute(s)}', ${half}</small>`;
    world?.setPanel(`${me.name} ${shown[0]} × ${shown[1]} ${opp.name}`, `${E.minute(s)}' ${half}`);
  }

  function render() {
    const focus = document.activeElement?.dataset?.key;
    const opp = s.players[AI];
    renderScore();
    $('rival').innerHTML = `<strong>${opp.name}</strong><span class="leque" role="img" aria-label="${plural(opp.hand.length, 'carta', 'cartas')} na mão">${'<i class="verso"></i>'.repeat(opp.hand.length)}</span>
      <span class="dado">${opp.torcida} de Torcida. ${opp.formation}: ${FORMATIONS[opp.formation].texto}</span>`;
    $('cena').setAttribute('aria-label', `Bola: ${PLACES[s.marker]}. Posse do ${s.players[s.attacker].name}.`);
    renderPlays(); renderTurn(); renderHand(); renderMarket();
    $('log').innerHTML = [...s.log].reverse().map((l) => `<li><span>${l.minuto}'</span>${l.text}</li>`).join('');
    if (focus) document.querySelector(`[data-key="${CSS.escape(focus)}"]:not(:disabled)`)?.focus({ preventScroll: true });
  }

  /* Encenação: compara o antes e o depois e chama a coreografia certa */
  const snap = () => ({
    phase: s.phase, attacker: s.attacker, lance: s.lance, last: s.last, type: s.duel?.type,
    uids: new Set(s.duel?.cards.flat().map((c) => c.uid)), burned: s.players.map((p) => p.burned.length),
    decks: s.players.map((p) => new Set(p.deck.map((c) => c.uid))), forms: s.players.map((p) => p.formation).join(), inPlay: s.players.map((p) => p.inPlay.length),
  });

  function act(change, origins) {
    if (busy) return;
    const pre = snap();
    change();
    return stage(pre, origins);
  }
  async function stage(pre, origins) {
    clearTimeout(timer);
    const mine = round;
    busy = true;
    render();
    playing = animate(pre, origins).catch((err) => console.error(err));
    await playing;
    if (mine !== round) return;
    busy = false;
    W.clock.skipping = false;
    refresh();
  }

  async function animate(pre, origins) {
    if (!match) { shown = s.players.map((p) => p.goals); return renderDuel(); }
    const jobs = [];
    // Substituição e Carta de Gol
    s.players.forEach((pl, p) => { if (s.phase !== 'between' && pl.inPlay.length > pre.inPlay[p]) float(CARDS[pl.inPlay[pl.inPlay.length - 1].id].nome, match.pileAt[p]); });

    if (s.phase === 'duel') {
      const d = s.duel;
      for (const p of [0, 1]) {
        const fresh = d.cards[p].filter((c) => !pre.uids.has(c.uid));
        if (!fresh.length) continue;
        match.aim(d.type);
        world.go('disputa', 0.7);
        await match.lay(p, d.cards[p].map((c, i) => ({ ...c, value: d.values[p][i] })), p === s.attacker ? 'atk' : 'def', origins);
        renderDuel();
        const fans = fresh.reduce((t, c) => t + (CARDS[c.id].torcida || 0), 0);
        if (fans) {
          float(`+${fans} de Torcida`, match.slot(p, 0, 1).p, 'torce');
          world.excite[p] = Math.max(world.excite[p], 0.35);
        }
        await match.feint(p);
      }
    }

    if (s.phase === 'between' && pre.phase !== 'between') {
      const l = s.last, next = viewOf(), who = s.players[l.by].name;
      if (l.totals) await W.wait(0.25);
      renderDuel();
      const burned = new Set(s.players.flatMap((p, i) => p.burned.slice(pre.burned[i]).map((c) => c.uid)));
      jobs.push(match.sweep(burned));
      const say = {
        gol: () => { shown = s.players.map((p) => p.goals); renderScore(); $('score').classList.add('pulo'); banner('Gol!', `${who} marca: ${shown[0]} × ${shown[1]}`, l.by === YOU ? 'meu' : 'deles'); },
        avanco: (at) => float(l.type === 'lancamento' ? 'Lançamento certo!' : 'Passou!', at),
        desarme: (at) => float(l.type === 'chute' ? 'Defendeu!' : 'Roubou!', at, 'defesa'),
        falta: (at) => float(s.players[1 - l.by].faltas >= SETUP.faltasMax ? 'Segundo amarelo: expulso!' : 'Falta! Amarelo', at),
        impedimento: () => banner('Impedimento', `Bola do ${s.players[s.attacker].name}`),
        segurou: (at) => float(`Segurou: +${l.extra} cartas`, at),
        afastou: (at) => float('Afastou', at),
      }[l.outcome];
      document.body.classList.toggle('no-gol', l.type === 'chute');
      if (l.outcome === 'gol') await match.shoot(true, next, say);
      else if (l.outcome === 'desarme' && l.type === 'chute') await match.shoot(false, next, say);
      else if (l.outcome === 'desarme') await match.steal(next, say);
      else if (l.outcome === 'avanco') await match.pass(l.type, next, say);
      else if (l.outcome === 'falta') await match.foul(s.players[1 - l.by].faltas >= SETUP.faltasMax, next, say);
      else if (l.outcome === 'impedimento') await match.offside(next, say);
      else if (l.outcome === 'segurou') await match.hold(next, say);
      else await match.clear(next, say);
      $('score').classList.remove('pulo');
      document.body.classList.remove('no-gol');
    } else if (s.phase === 'between') {
      // Compras: a carta nova voa para o topo do monte
      for (const p of [0, 1]) for (const c of s.players[p].deck) if (!pre.decks[p].has(c.uid)) {
        float(c.id === 'contusao' ? 'Contusão!' : CARDS[c.id].nome, match.pileAt[p]);
        await match.buy(p, c.id);
      }
      if (s.players.map((p) => p.formation).join() !== pre.forms) jobs.push(match.place(viewOf(), 0.8));
    }

    if (s.lance !== pre.lance) {
      renderDuel();
      if (s.lance === SETUP.lances / 2 + 1) banner('Segundo tempo', `Saída do ${s.players[s.attacker].name}`);
      if (s.lance === SETUP.lances + 1) banner('Gol de ouro', 'Quem marcar vence');
      jobs.push(match.place(viewOf(), 0.6));
    }
    await Promise.all(jobs);
  }

  /* Fluxo: depois de cada animação a vez segue por aqui */
  function refresh() {
    clearTimeout(timer);
    for (const uid of selected) if (!s.players[YOU].hand.some((c) => c.uid === uid)) selected.delete(uid);
    if (s.phase === 'open' && yourTurn() && (!play || !E.playLegal(s, play))) play = E.playLegal(s, 'passe') ? 'passe' : 'chute';
    if (s.phase === 'between' && !shopped) {
      shopped = true;
      selected.clear();
      play = null;
      return act(() => ai.shop(s, AI, level));
    }
    render();
    renderDuel();
    match?.aim(s.duel?.type ?? (s.phase === 'open' && yourTurn() ? play : null));
    if (match && world.view !== 'mesa' && s.phase !== 'duel') world.go(s.phase === 'over' ? 'festa' : 'mesa', 0.9);
    if (s.phase === 'over') return;
    if (E.toAct(s) === AI) timer = setTimeout(() => act(() => ai.step(s, AI, level)), THINK_MS / W.clock.speed);
    else if (s.phase === 'between' && !canBuy()) timer = setTimeout(advance, AUTO_MS / W.clock.speed);
  }

  async function advance() {
    const mine = round;
    await act(() => { E.next(s); shopped = false; if (s.phase === 'over') endedAt = Date.now(); });
    if (mine !== round || s.phase !== 'over') return;
    if (match) {
      world.excite[s.winner] = 1.6;
      world.go('festa', 1.2);
      world.confetti(W.v3(0, 4, -3), [teams[s.winner].cor, teams[s.winner].cor2, '#ffcb2e']);
      banner('Fim de jogo', `${shown[0]} × ${shown[1]}`);
      await W.wait(1.8);
    }
    if (mine === round) showEnd();
  }

  function summary() {
    const [a, b] = s.players, t = s.stats;
    const sec = Math.round((endedAt - startedAt) / 1000);
    return [
      ['Decidido por', { gols: s.lance > SETUP.lances ? 'Gol de ouro' : 'Gols', torcida: `Torcida (${a.torcida} × ${b.torcida})`, moeda: 'Moeda' }[s.tiebreak]],
      ['Disputas', `${t.disputas}, com ${t.respostas} coberturas`],
      ['Chutes', t.chutes],
      ['Roubadas de bola', t.viradas],
      ['Faltas e impedimentos', `${t.faltas} e ${t.impedimentos}`],
      ['Compras', `${a.bought} suas, ${b.bought} do rival`],
      ['Formações no fim', `${a.formation} × ${b.formation}`],
      ['Duração', `${Math.floor(sec / 60)} min ${sec % 60} s`],
      ['Semente', s.seed],
    ];
  }

  function showEnd() {
    const [a, b] = s.players;
    $('t-end').textContent = `${s.winner === YOU ? 'Você venceu' : 'Você perdeu'}: ${a.goals} × ${b.goals}`;
    $('end-body').innerHTML = `<table>${summary().map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('')}</table>`;
    $('btn-copy').textContent = 'Copiar resumo';
    $('dlg-end').showModal();
  }

  const pick = (l) => l[Math.floor(Math.random() * l.length)];
  // Evita adversário com botão da mesma cor ou com as cores invertidas
  const rivalOf = (my) => pick(TEAMS.filter((t) => t.cor !== my.cor && t.cor !== my.cor2));
  const chosen = () => TEAMS[Number(new FormData($('form-setup')).get('time'))];

  // Atrás da tela de escolha, os dois times já aparecem em campo
  function showTeams() {
    teams = [chosen(), rivalOf(chosen())];
    if (!match) return;
    match.setTeams(teams);
    match.place({ marker: 2, attacker: 0, lance: 1, forms: [new FormData($('form-setup')).get('formacao'), '4-4-2'], off: [false, false] }, 0);
    world.setPanel('Vem pro Fut', `${teams[0].nome} × ${teams[1].nome}`);
  }
  let kept = null; // times da partida em andamento, para poder voltar a ela
  async function openSetup() {
    round++;
    clearTimeout(timer);
    W.clock.skipping = true;
    W.flush();
    await playing;
    W.clock.skipping = false;
    busy = false;
    kept = s && s.phase !== 'over' ? teams : null;
    $('btn-back').hidden = !kept;
    document.body.classList.remove('em-jogo');
    $('dlg-setup').showModal();
    if (match) { match.aim(null); await match.sweep(); world.go('abertura', 1.1); }
    showTeams();
    fit();
  }

  async function resume() {
    if (!kept) return;
    $('dlg-setup').close();
    teams = kept;
    shown = s.players.map((p) => p.goals);
    document.body.classList.add('em-jogo');
    if (match) {
      match.setTeams(teams);
      match.place(viewOf(), 0);
      world.go('mesa', 1);
      const d = s.duel;
      if (d) for (const p of [0, 1]) match.lay(p, d.cards[p].map((c, i) => ({ ...c, value: d.values[p][i] })), p === s.attacker ? 'atk' : 'def');
    }
    refresh();
  }

  function start(form) {
    const data = new FormData(form);
    round++;
    level = data.get('nivel');
    s = E.createGame({ names: teams.map((t) => t.nome), formations: [data.get('formacao'), pick(Object.keys(FORMATIONS))] });
    selected.clear();
    play = null;
    shopped = market = busy = false;
    shown = [0, 0];
    startedAt = Date.now();
    document.body.classList.add('em-jogo');
    if (match) {
      match.place(viewOf(), 0.9);
      world.go('mesa', 1.6);
      banner(`Saída do ${s.players[s.attacker].name}`, `${teams[0].nome} × ${teams[1].nome}`);
    }
    refresh();
  }

  /* Eventos */
  $('hand').addEventListener('click', (e) => {
    const el = e.target.closest('[data-uid]');
    if (!el || el.disabled || busy) return;
    const uid = Number(el.dataset.uid);
    const card = s.players[YOU].hand.find((c) => c.uid === uid);
    if (s.pendingBurn === YOU) return act(() => E.burnCard(s, YOU, uid));
    if (E.canUseAction(s, YOU, card)) return act(() => E.useAction(s, YOU, uid));
    if (card.id === 'impedimento' && E.canOffside(s, YOU)) return act(() => E.offside(s, YOU, uid));
    if (!selected.delete(uid)) selected.add(uid);
    refresh();
  });
  $('plays').addEventListener('click', (e) => {
    const el = e.target.closest('[data-play]');
    if (!el || el.disabled) return;
    play = el.dataset.play;
    refresh();
  });
  // De onde cada carta escolhida sai voando
  const origins = () => Object.fromEntries(picked().map((uid) => {
    const r = slots.get(uid).getBoundingClientRect();
    return [uid, { x: r.left + r.width / 2, y: r.top + r.height / 2 }];
  }));
  const DO = {
    open: () => E.open(s, YOU, play, picked()),
    cover: () => E.cover(s, YOU, picked()),
    giveup: () => E.giveUp(s, YOU),
    foul: () => E.foul(s, YOU),
    hold: () => E.hold(s, YOU),
    clear: () => E.clearBall(s, YOU),
  };
  $('controls').addEventListener('click', (e) => {
    const el = e.target.closest('[data-do]');
    if (!el || el.disabled) return;
    const what = el.dataset.do;
    if (what === 'end') return showEnd();
    if (what === 'next') return advance();
    if (what === 'skip') { W.clock.skipping = true; return W.flush(); }
    if (busy) return;
    const from = origins();
    act(() => { DO[what](); selected.clear(); }, from);
  });
  $('market').addEventListener('click', (e) => {
    const el = e.target.closest('[data-buy]');
    if (!el || el.disabled) return;
    act(() => E.buy(s, YOU, el.dataset.buy));
  });
  $('btn-new').addEventListener('click', openSetup);
  $('btn-market').addEventListener('click', () => { market = !document.body.classList.contains('com-mercado'); render(); });
  $('btn-speed').addEventListener('click', () => {
    const v = (W.clock.speed = W.clock.speed === 1 ? 2 : 1);
    $('btn-speed').textContent = `${v}×`;
    document.documentElement.style.setProperty('--ritmo', v);
  });
  $('btn-rules').addEventListener('click', () => $('dlg-rules').showModal());
  $('btn-again').addEventListener('click', () => { $('dlg-end').close(); openSetup(); });
  $('btn-copy').addEventListener('click', async () => {
    const [a, b] = s.players;
    const text = [`Vem pro Fut: ${a.name} ${a.goals} × ${b.goals} ${b.name}`, ...summary().map(([k, v]) => `${k}: ${v}`)].join('\n');
    try { await navigator.clipboard.writeText(text); $('btn-copy').textContent = 'Resumo copiado'; }
    catch { $('btn-copy').textContent = 'O navegador bloqueou a cópia'; }
  });
  $('form-setup').addEventListener('submit', (e) => start(e.target));
  $('form-setup').addEventListener('change', (e) => { if (e.target.name !== 'nivel') showTeams(); });
  $('dlg-setup').addEventListener('cancel', (e) => { e.preventDefault(); resume(); });
  $('btn-back').addEventListener('click', resume);

  $('teams').innerHTML = TEAMS.map((t, i) =>
    `<label><input type="radio" name="time" value="${i}" ${i ? '' : 'checked'}><i class="botao" style="${colors(t)}"></i>${t.nome}</label>`).join('');
  $('formations').innerHTML = Object.entries(FORMATIONS).map(([id, f], i) =>
    `<label><input type="radio" name="formacao" value="${id}" ${i ? '' : 'checked'}> <strong>${id}</strong> ${f.texto}</label>`).join('');
  openSetup();
})();
