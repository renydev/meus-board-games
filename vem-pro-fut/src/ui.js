/* Interface. Você é sempre o jogador 0 (embaixo, ataca para a direita). */
(function () {
  const { CARDS, FORMATIONS, SETUP, TEAMS, ZONES, engine: E, ai } = globalThis.VPF;
  const $ = (id) => document.getElementById(id);
  const YOU = 0, AI = 1;
  const THINK_MS = 800;

  let s = null, teams = [], level = 'normal';
  let selected = new Set();
  let aiShopped = false, startedAt = 0, endedAt = 0, timer = null;

  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const colors = (t) => `--c1:${t.cor};--c2:${t.cor2}`;
  const yourTurn = () => s.phase !== 'result' && E.activePlayer(s) === YOU;

  /* Campo */
  const FIELD = { x: 40, w: 184, h: 360 };
  const ballX = (m) => FIELD.x + FIELD.w * (m + 0.5);

  function buildPitch() {
    const W = 920, r = FIELD.x;
    let g = '';
    for (let i = 0; i < 5; i++) {
      if (i % 2) g += `<rect x="${r + i * FIELD.w}" y="0" width="${FIELD.w}" height="360" fill="#268043"/>`;
    }
    const line = 'fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="3"';
    g += `<rect x="${r}" y="14" width="${W}" height="332" ${line}/>
      <path d="M500 14V316M500 341V346" ${line}/><circle cx="500" cy="180" r="58" ${line}/>
      <rect x="${r}" y="80" width="130" height="200" ${line}/><rect x="${r + W - 130}" y="80" width="130" height="200" ${line}/>
      <rect x="8" y="130" width="32" height="100" fill="#fff" fill-opacity=".35" stroke="#fff" stroke-width="3"/>
      <rect x="960" y="130" width="32" height="100" fill="#fff" fill-opacity=".35" stroke="#fff" stroke-width="3"/>`;
    const names = ['Sua área', 'Sua defesa', 'Meio-campo', 'Ataque', 'Área rival'];
    names.forEach((n, i) => { g += `<text class="zona-nome" x="${ballX(i)}" y="337">${n}</text>`; });
    for (const p of [0, 1]) for (let i = 0; i < 11; i++)
      g += `<g class="peca" id="p${p}-${i}"><circle r="15" fill="${teams[p].cor2}" stroke="#14283c" stroke-width="1.5"/><circle r="9" fill="${teams[p].cor}"/></g>`;
    g += `<g id="ball"><circle r="11" fill="#fff" stroke="#14283c" stroke-width="2.5"/><path d="M0-5L5-1L3 5H-3L-5-1Z" fill="#14283c"/></g>`;
    $('pitch').innerHTML = g;
  }

  function renderPitch() {
    const scored = s.phase === 'result' && s.last.outcome === 'gol';
    const goalX = scored ? (s.last.attacker === 0 ? 976 : 24) : null;
    const shift = (s.marker - 2) * 45;
    for (const p of [0, 1]) {
      const spots = [[62, 0.5]];
      const lines = FORMATIONS[s.players[p].formation].linhas;
      lines.forEach((n, l) => {
        for (let i = 0; i < n; i++) spots.push([[185, 345, 560][l], (i + 1) / (n + 1)]);
      });
      spots.forEach(([x, y], i) => {
        const px = (p === 0 ? x : 1000 - x) + (i ? shift : 0);
        $(`p${p}-${i}`).style.transform = `translate(${px}px, ${24 + y * 290}px)`;
      });
    }
    const ball = $('ball');
    ball.classList.toggle('gol', scored);
    ball.style.transform = `translate(${goalX ?? ballX(s.marker)}px, 180px)`;
    $('pitch').setAttribute('aria-label',
      `Bola: ${ZONES[s.marker].replace('própria', 'sua').replace('adversária', 'do rival')}. ${s.players[s.attacker].name} com a posse.`);
  }

  /* Cartas */
  function cardFace(c, live) {
    const d = CARDS[c.id];
    const value = (role, label) => {
      if (!d[role]) return '';
      return `<span class="valor ${role}"><b>${live ? E.cardValue(s, YOU, c, role) : d[role]}</b>${label}</span>`;
    };
    return `<span class="nome">${d.nome}</span>
      ${d.torcida ? `<span class="tag">+${d.torcida} Torcida</span>` : ''}
      ${d.fadiga ? '<span class="tag fadiga">Fadiga</span>' : ''}
      ${d.texto ? `<span class="texto">${d.texto}</span>` : ''}
      ${d.atk || d.def ? `<span class="valores">${value('atk', 'Ataque')}${value('def', 'Defesa')}</span>` : ''}`;
  }

  function renderHand() {
    const burning = s.pendingBurn === YOU;
    $('hand').innerHTML = s.players[YOU].hand.map((c) => {
      const action = !burning && E.canUseAction(s, YOU, c);
      const ok = burning || action || E.canCommit(s, YOU, c);
      const pressed = !burning && !action && ok ? `aria-pressed="${selected.has(c.uid)}"` : '';
      return `<button type="button" class="carta t-${CARDS[c.id].tipo}" data-key="c${c.uid}" data-uid="${c.uid}" ${pressed} ${ok ? '' : 'disabled'}>
        ${cardFace(c, true)}${burning ? '<span class="tag fadiga">Queimar</span>' : action ? '<span class="tag usar">Usar agora</span>' : ''}</button>`;
    }).join('');
    const me = s.players[YOU];
    $('piles').textContent = `Formação ${me.formation}. Monte: ${me.deck.length}. Descarte: ${me.discard.length + me.inPlay.length}. Queimadas: ${me.burned.length}.`;
  }

  function renderDuel() {
    const mini = (c, i, p) => `<div class="mini t-${CARDS[c.id].tipo}"><span>${CARDS[c.id].nome}</span><b>${s.last.values[p][i]}</b></div>`;
    const empty = (t) => `<span class="vazio">${t}</span>`;
    let left = '', right = '', mid = '';
    if (s.phase === 'result' || s.phase === 'over') {
      const l = s.last;
      const side = (p) => l.cards[p].map((c, i) => mini(c, i, p)).join('') || empty('Nenhuma carta');
      left = side(YOU); right = side(AI);
      const mine = l.attacker === YOU ? l.atk : l.def, theirs = l.attacker === YOU ? l.def : l.atk;
      const you = l.attacker === YOU;
      const text = {
        gol: you ? 'Gol seu!' : 'Gol do rival.', avanco: you ? 'Você avança 1 casa.' : 'O rival avança 1 casa.',
        passe: 'Empate: a posse não muda.', virada: you ? 'O rival roubou a bola.' : 'Você roubou a bola!',
        impedimento: 'Impedimento: puxão anulado.',
      }[l.outcome];
      const bonus = l.bonus ? `<p class="dado">Inclui +${l.bonus} do contra-ataque</p>` : '';
      const gain = l.torcida[YOU] ? `<p class="dado">Você ganhou ${l.torcida[YOU]} de Torcida</p>` : '';
      mid = `<div class="conta">${mine} × ${theirs}</div><p><strong>${text}</strong></p>${bonus}${gain}`;
    } else {
      const down = (pl) => (pl.committed.length ? '<i class="verso"></i>'.repeat(pl.committed.length) : empty('Nenhuma carta'));
      const [me, opp] = s.players;
      left = me.committed ? down(me) : ''; right = opp.committed ? down(opp) : '';
      mid = `<p class="dado">${s.attacker === YOU ? 'Você ataca' : 'Você defende'}</p>`;
    }
    $('duel').innerHTML = `<div class="lado-duelo">${left}</div><div class="resultado">${mid}</div><div class="lado-duelo">${right}</div>`;
  }

  function renderTurn() {
    let status, controls = '';
    if (s.phase === 'over') {
      status = 'Partida encerrada.';
      controls = '<button type="button" class="primary" data-key="main" data-do="end">Ver resultado</button>';
    } else if (s.phase === 'result') {
      status = s.round >= SETUP.rodadas ? 'Última chance de comprar: o Ataque do baralho conta no desempate.' : 'Compre no Mercado, se quiser, e siga o jogo.';
      controls = `<button type="button" class="primary" data-key="main" data-do="next">${s.round >= SETUP.rodadas ? 'Encerrar partida' : 'Próxima rodada'}</button>`;
    } else if (!yourTurn()) {
      status = `${s.players[AI].name} está pensando…`;
    } else if (s.pendingBurn === YOU) {
      status = 'Escolha a carta que vai ser queimada.';
    } else {
      const role = s.phase === 'attack' ? 'atk' : 'def';
      const cards = s.players[YOU].hand.filter((c) => selected.has(c.uid));
      const total = cards.reduce((t, c) => t + E.cardValue(s, YOU, c, role), 0) + (role === 'atk' ? s.players[YOU].bonus : 0);
      const n = s.players[AI].committed?.length;
      status = role === 'atk'
        ? 'Escolha as cartas de Ataque. O rival só vai ver a quantidade.'
        : `O rival atacou com ${plural(n, 'carta', 'cartas')}. Escolha a sua Defesa.`;
      const word = role === 'atk' ? 'Atacar' : 'Defender';
      controls = `<button type="button" class="primary" data-key="main" data-do="commit">${cards.length ? `${word} com ${plural(cards.length, 'carta', 'cartas')}, valor ${total}` : `${word} sem cartas`}</button>`;
    }
    if ($('status').textContent !== status) $('status').textContent = status;
    $('controls').innerHTML = controls;
  }

  function renderMarket() {
    const me = s.players[YOU];
    $('wallet').textContent = `${me.torcida} de Torcida`;
    const open = E.canShop(s, YOU);
    const info = (o) => {
      if (o.kind === 'formacao') return FORMATIONS[o.id].texto;
      if (o.id === 'contusao') return `Vai pro descarte do rival. Restam ${o.qtd}.`;
      if (o.id === 'impedimento') return 'Defesa: anula o puxão perto do seu gol.';
      const d = CARDS[o.id];
      return [d.atk && `Ataque ${d.atk}`, d.def && `Defesa ${d.def}`, d.torcida && `+${d.torcida} Torcida`, d.fadiga && 'fadiga'].filter(Boolean).join(', ');
    };
    const row = (o) => {
      const tipo = o.kind === 'formacao' ? 'tecnica' : CARDS[o.id].tipo;
      return `<button type="button" class="oferta t-${tipo}" data-key="m${o.key}" data-buy="${o.key}" ${open && me.torcida >= o.custo ? '' : 'disabled'}>
        <span class="nome">${o.kind === 'formacao' ? `Formação ${o.id}` : CARDS[o.id].nome}</span><span class="info">${info(o)}</span>
        <span class="custo" aria-label="custa ${o.custo} de Torcida">${o.custo}</span></button>`;
    };
    const list = E.offers(s);
    const group = (title, kinds) => {
      const rows = list.filter((o) => kinds.includes(o.kind)).map(row).join('');
      return `<p class="grupo">${title}</p>${rows || '<p class="vazio">Esgotado</p>'}`;
    };
    $('market').innerHTML = group('Jogadas', ['jogada']) + group('Jogadores', ['jogador']) + group('Sempre à venda', ['formacao', 'fixa']);
  }

  function render() {
    const focus = document.activeElement?.dataset?.key;
    const [me, opp] = s.players;
    $('score').innerHTML = `<i class="botao" style="${colors(teams[0])}"></i>${me.name} <b>${me.goals}</b> × <b>${opp.goals}</b> ${opp.name}<i class="botao" style="${colors(teams[1])}"></i><small>Rodada ${s.round} de ${SETUP.rodadas}</small>`;
    $('rival').innerHTML = `<strong>${opp.name}</strong><span class="leque" role="img" aria-label="${plural(opp.hand.length, 'carta', 'cartas')} na mão">${'<i class="verso"></i>'.repeat(opp.hand.length)}</span>
      <span class="dado">Formação ${opp.formation}. Torcida: ${opp.torcida}. Baralho: ${plural(E.liveCards(opp).length, 'carta', 'cartas')}.</span>`;
    renderPitch(); renderDuel(); renderTurn(); renderHand(); renderMarket();
    $('log').innerHTML = [...s.log].reverse().map((l) => `<li><span>${l.round}</span>${l.text}</li>`).join('');
    if (focus) (document.querySelector(`[data-key="${CSS.escape(focus)}"]:not(:disabled)`))?.focus({ preventScroll: true });
  }

  /* Fluxo */
  function aiShop() {
    if (aiShopped) return;
    aiShopped = true;
    ai.shop(s, AI, level, Math.random);
  }

  // Quem atacou na rodada compra primeiro
  function afterChange() {
    selected.clear();
    if (s.phase === 'result' && s.last.attacker === AI) aiShop();
    render();
    if (E.activePlayer(s) === AI) {
      clearTimeout(timer);
      timer = setTimeout(() => { ai.takeTurn(s, AI, level); afterChange(); }, THINK_MS);
    }
  }

  function advance() {
    aiShop();
    E.nextRound(s);
    aiShopped = false;
    if (s.phase === 'over') endedAt = Date.now();
    afterChange();
    if (s.phase === 'over') showEnd();
  }

  function summary() {
    const [a, b] = s.players;
    const sec = Math.round((endedAt - startedAt) / 1000);
    const motivo = {
      gols: 'Gols', ataque: 'Desempate: soma de Ataque do baralho', cartas: 'Desempate: número de cartas', moeda: 'Desempate: moeda',
    }[s.tiebreak.por] + (s.tiebreak.valores ? ` (${s.tiebreak.valores.join(' × ')})` : '');
    return [
      ['Decidido por', motivo],
      ['Viradas de posse', s.stats.viradas],
      ['Lances empatados', s.stats.passes],
      ['Impedimentos', s.stats.impedimentos],
      ['Compras', `${a.bought} suas, ${b.bought} do rival`],
      ['Duração', `${Math.floor(sec / 60)} min ${sec % 60} s`],
      ['Variações', [s.options.blefe && 'blefe', s.options.fadiga && 'Corrida Lateral'].filter(Boolean).join(', ') || 'nenhuma'],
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

  function start(form) {
    clearTimeout(timer);
    const data = new FormData(form);
    const mine = Number(data.get('time'));
    const rest = TEAMS.filter((_, i) => i !== mine);
    teams = [TEAMS[mine], rest[Math.floor(Math.random() * rest.length)]];
    level = data.get('nivel');
    s = E.createGame({ names: teams.map((t) => t.nome), blefe: data.has('blefe'), fadiga: data.has('fadiga') });
    aiShopped = false;
    startedAt = Date.now();
    buildPitch();
    afterChange();
  }

  /* Eventos */
  $('hand').addEventListener('click', (e) => {
    const el = e.target.closest('[data-uid]');
    if (!el || el.disabled) return;
    const uid = Number(el.dataset.uid);
    const card = s.players[YOU].hand.find((c) => c.uid === uid);
    if (s.pendingBurn === YOU) { E.burnCard(s, YOU, uid); selected.delete(uid); }
    else if (E.canUseAction(s, YOU, card)) E.useAction(s, YOU, uid);
    else if (!selected.delete(uid)) selected.add(uid);
    render();
  });
  $('controls').addEventListener('click', (e) => {
    const what = e.target.closest('[data-do]')?.dataset.do;
    if (what === 'commit') { E.commit(s, YOU, [...selected]); afterChange(); }
    if (what === 'next') advance();
    if (what === 'end') showEnd();
  });
  $('market').addEventListener('click', (e) => {
    const el = e.target.closest('[data-buy]');
    if (!el || el.disabled) return;
    E.buy(s, YOU, el.dataset.buy);
    render();
  });
  $('btn-new').addEventListener('click', () => $('dlg-setup').showModal());
  $('btn-rules').addEventListener('click', () => $('dlg-rules').showModal());
  $('btn-again').addEventListener('click', () => { $('dlg-end').close(); $('dlg-setup').showModal(); });
  $('btn-copy').addEventListener('click', async () => {
    const [a, b] = s.players;
    const text = [`Vem pro Fut: ${a.name} ${a.goals} × ${b.goals} ${b.name}`, ...summary().map(([k, v]) => `${k}: ${v}`)].join('\n');
    try { await navigator.clipboard.writeText(text); $('btn-copy').textContent = 'Resumo copiado'; }
    catch { $('btn-copy').textContent = 'O navegador bloqueou a cópia'; }
  });
  $('form-setup').addEventListener('submit', (e) => start(e.target));
  // Sem partida em andamento não há o que mostrar atrás do diálogo
  $('dlg-setup').addEventListener('cancel', (e) => { if (!s) e.preventDefault(); });

  $('teams').innerHTML = TEAMS.map((t, i) =>
    `<label><input type="radio" name="time" value="${i}" ${i ? '' : 'checked'}><i class="botao" style="${colors(t)}"></i>${t.nome}</label>`).join('');
  $('dlg-setup').showModal();
})();
