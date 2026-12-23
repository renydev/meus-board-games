/* Interface. Você é sempre o jogador 0 (ataca para a direita). */
(function () {
  const { CARDS, FORMATIONS, PLAYS, SETUP, TEAMS, engine: E, ai } = globalThis.VPF;
  const $ = (id) => document.getElementById(id);
  const YOU = 0, AI = 1;
  const THINK_MS = 1000, AUTO_MS = 2000;

  let s = null, teams = [], level = 'normal';
  let selected = new Set(), play = null;
  let shopped = false, startedAt = 0, endedAt = 0, timer = null;

  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const signed = (n) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);
  const num = (n) => `${n}`.replace('-', '−');
  const colors = (t) => `--c1:${t.cor};--c2:${t.cor2}`;
  const yourTurn = () => E.toAct(s) === YOU;
  const picked = () => s.players[YOU].hand.filter((c) => selected.has(c.uid)).map((c) => c.uid);

  /* Campo */
  const FIELD = { x: 40, w: 184 };
  const PLACES = ['sua área', 'sua defesa', 'meio-campo', 'ataque', 'área do rival'];
  const UNTIL = ['a sua área', 'a sua defesa', 'o meio-campo', 'o seu ataque', 'a área do rival'];
  const ballX = (m) => (m < 0 ? 24 : m > 4 ? 976 : FIELD.x + FIELD.w * (m + 0.5));

  function buildPitch() {
    const x = FIELD.x;
    const line = 'fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="3"';
    let g = '';
    for (const i of [1, 3]) g += `<rect x="${x + i * FIELD.w}" y="0" width="${FIELD.w}" height="360" fill="#268043"/>`;
    g += `<rect x="${x}" y="14" width="920" height="332" ${line}/>
      <path d="M500 14V316M500 341V346" ${line}/><circle cx="500" cy="180" r="58" ${line}/>
      <rect x="${x}" y="80" width="130" height="200" ${line}/><rect x="830" y="80" width="130" height="200" ${line}/>
      <rect x="8" y="130" width="32" height="100" fill="#fff" fill-opacity=".35" stroke="#fff" stroke-width="3"/>
      <rect x="960" y="130" width="32" height="100" fill="#fff" fill-opacity=".35" stroke="#fff" stroke-width="3"/>`;
    ['Sua área', 'Sua defesa', 'Meio-campo', 'Ataque', 'Área rival'].forEach((n, i) => {
      g += `<text class="zona-nome" x="${ballX(i)}" y="337">${n}</text>`;
    });
    for (const p of [0, 1]) for (let i = 0; i < 11; i++)
      g += `<g class="peca" id="p${p}-${i}"><circle r="15" fill="${teams[p].cor2}" stroke="#14283c" stroke-width="1.5"/><circle r="9" fill="${teams[p].cor}"/></g>`;
    g += '<g id="target"></g><g id="ball"><circle r="12" fill="#fff" stroke="#14283c" stroke-width="2.5"/><path d="M0-5L5-1L3 5H-3L-5-1Z" fill="#14283c"/></g>';
    $('pitch').innerHTML = g;
  }

  function renderPitch() {
    const scored = s.phase === 'between' && s.last.outcome === 'gol';
    const shift = (s.marker - 2) * 45;
    for (const p of [0, 1]) {
      const spots = [[62, 0.5]];
      FORMATIONS[s.players[p].formation].linhas.forEach((n, l) => {
        for (let i = 0; i < n; i++) spots.push([[185, 345, 560][l], (i + 1) / (n + 1)]);
      });
      spots.forEach(([x, y], i) => {
        $(`p${p}-${i}`).style.transform = `translate(${(p === 0 ? x : 1000 - x) + (i ? shift : 0)}px, ${24 + y * 290}px)`;
      });
    }
    const at = scored ? (s.last.by === YOU ? 5 : -1) : s.marker;
    $('ball').style.transform = `translate(${ballX(at)}px, 180px)`;

    // Seta: para onde a bola vai se o ataque vencer
    const type = s.duel?.type ?? (s.phase === 'open' && yourTurn() ? play : null);
    let arrow = '';
    if (type) {
      const dir = s.attacker === YOU ? 1 : -1;
      const to = PLAYS[type].gol ? (dir > 0 ? 5 : -1) : s.marker + dir * PLAYS[type].casas;
      const x1 = ballX(s.marker), x2 = ballX(to), h = PLAYS[type].casas === 2 ? 70 : 128;
      arrow = `<path class="alvo" d="M${x1} 180Q${(x1 + x2) / 2} ${h} ${x2} 180"/><path class="alvo-fim" transform="translate(${x2} 180) scale(${dir} 1)" d="M-4-13L16 0L-4 13Z"/>`;
    }
    $('target').innerHTML = arrow;
    $('pitch').setAttribute('aria-label', `Bola: ${PLACES[s.marker]}. Posse do ${s.players[s.attacker].name}.`);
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

  function renderHand() {
    const burning = s.pendingBurn === YOU;
    $('hand').innerHTML = s.players[YOU].hand.map((c) => {
      const flag = !burning && c.id === 'impedimento' && E.canOffside(s, YOU);
      const action = !burning && (E.canUseAction(s, YOU, c) || flag);
      const ok = burning || action || (yourTurn() && E.playable(c));
      const label = burning ? '<span class="tag fadiga">Queimar</span>' : action ? '<span class="tag usar">Usar agora</span>' : '';
      return `<button type="button" class="carta t-${CARDS[c.id].tipo}" data-key="c${c.uid}" data-uid="${c.uid}" ${ok && !burning && !action ? `aria-pressed="${selected.has(c.uid)}"` : ''} ${ok ? '' : 'disabled'}>${cardFace(c)}${label}</button>`;
    }).join('') || '<p class="vazio">Você está sem cartas.</p>';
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
    const side = (p) => {
      if (!v?.totals) return '';
      const mini = v.cards[p].map((c, i) => `<div class="mini t-${CARDS[c.id].tipo}"><span>${CARDS[c.id].nome}</span><b>${v.values[p][i]}</b></div>`).join('');
      return mini + v.bonuses[p].map((b) => `<span class="bonus">${signed(b.n)} ${b.label}</span>`).join('');
    };
    let mid, share = 50;
    if (v?.totals) {
      const [a, b] = v.totals.map((n) => Math.max(0, n));
      share = a + b ? Math.min(94, Math.max(6, (100 * a) / (a + b))) : 50;
      const name = PLAYS[v.type].nome;
      mid = `<div class="conta">${num(v.totals[0])} × ${num(v.totals[1])}</div><p>${s.duel ? `${name} ${s.attacker === YOU ? 'seu' : 'do rival'}` : `<strong>${outcomeText()}</strong>`}</p>`;
    } else if (s.phase === 'between' || s.phase === 'over') mid = `<p><strong>${outcomeText()}</strong></p>`;
    else mid = `<p class="dado">Bola com ${s.attacker === YOU ? 'você' : s.players[AI].name}: ${PLACES[s.marker]}${s.boost ? `, com ${s.boost === 'contra' ? 'contra-ataque' : 'vantagem da falta'}` : ''}</p>`;
    $('duel').innerHTML = `<div class="lado-duelo">${side(YOU)}</div><div class="resultado">${mid}</div><div class="lado-duelo">${side(AI)}</div>`;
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
    const show = s.phase === 'open' && yourTurn() && s.pendingBurn === null;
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
    if (s.phase === 'over') {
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
    const off = (o) => (E.canShop(s) && me.torcida >= o.custo ? '' : 'disabled');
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

  function render() {
    const focus = document.activeElement?.dataset?.key;
    const [me, opp] = s.players;
    const cardsOf = (pl) => (pl.faltas >= 2 ? '<i class="cartao vermelho" role="img" aria-label="um expulso"></i>' : pl.faltas ? '<i class="cartao" role="img" aria-label="um amarelo"></i>' : '');
    const half = s.lance > SETUP.lances ? 'gol de ouro' : s.lance > SETUP.lances / 2 ? '2º tempo' : '1º tempo';
    $('score').innerHTML = `<i class="botao" style="${colors(teams[0])}"></i><span>${me.name}${cardsOf(me)}</span><b>${me.goals}</b> × <b>${opp.goals}</b><span>${opp.name}${cardsOf(opp)}</span><i class="botao" style="${colors(teams[1])}"></i><small>${E.minute(s)}', ${half}</small>`;
    $('rival').innerHTML = `<strong>${opp.name}</strong><span class="leque" role="img" aria-label="${plural(opp.hand.length, 'carta', 'cartas')} na mão">${'<i class="verso"></i>'.repeat(opp.hand.length)}</span>
      <span class="dado">${plural(opp.hand.length, 'carta', 'cartas')}, ${opp.torcida} de Torcida. ${opp.formation}: ${FORMATIONS[opp.formation].texto}</span>`;
    renderPitch(); renderDuel(); renderPlays(); renderTurn(); renderHand(); renderMarket();
    $('log').innerHTML = [...s.log].reverse().map((l) => `<li><span>${l.minuto}'</span>${l.text}</li>`).join('');
    if (focus) document.querySelector(`[data-key="${CSS.escape(focus)}"]:not(:disabled)`)?.focus({ preventScroll: true });
  }

  /* Fluxo: cada mudança de estado passa por aqui */
  function refresh() {
    clearTimeout(timer);
    for (const uid of selected) if (!s.players[YOU].hand.some((c) => c.uid === uid)) selected.delete(uid);
    if (s.phase === 'open' && yourTurn() && (!play || !E.playLegal(s, play))) play = E.playLegal(s, 'passe') ? 'passe' : 'chute';
    if (s.phase === 'between' && !shopped) {
      shopped = true;
      selected.clear();
      play = null;
      if (s.last.outcome === 'gol') shout();
      ai.shop(s, AI, level);
    }
    render();
    if (E.toAct(s) === AI) timer = setTimeout(() => { ai.step(s, AI, level); refresh(); }, THINK_MS);
    else if (s.phase === 'between' && !canBuy()) timer = setTimeout(advance, AUTO_MS);
  }

  function advance() {
    E.next(s);
    shopped = false;
    if (s.phase === 'over') endedAt = Date.now();
    refresh();
    if (s.phase === 'over') showEnd();
  }

  function shout() {
    const el = $('shout');
    el.textContent = 'Gol!';
    el.classList.remove('on');
    void el.offsetWidth; // reinicia a animação
    el.classList.add('on');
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

  function start(form) {
    const data = new FormData(form);
    const mine = Number(data.get('time'));
    const pick = (l) => l[Math.floor(Math.random() * l.length)];
    // Evita adversário com botão da mesma cor ou com as cores invertidas
    const my = TEAMS[mine];
    teams = [my, pick(TEAMS.filter((t) => t.cor !== my.cor && t.cor !== my.cor2))];
    level = data.get('nivel');
    s = E.createGame({ names: teams.map((t) => t.nome), formations: [data.get('formacao'), pick(Object.keys(FORMATIONS))] });
    $('shout').classList.remove('on');
    selected.clear();
    play = null;
    shopped = false;
    startedAt = Date.now();
    buildPitch();
    refresh();
  }

  /* Eventos */
  $('hand').addEventListener('click', (e) => {
    const el = e.target.closest('[data-uid]');
    if (!el || el.disabled) return;
    const uid = Number(el.dataset.uid);
    const card = s.players[YOU].hand.find((c) => c.uid === uid);
    if (s.pendingBurn === YOU) E.burnCard(s, YOU, uid);
    else if (E.canUseAction(s, YOU, card)) E.useAction(s, YOU, uid);
    else if (card.id === 'impedimento' && E.canOffside(s, YOU)) E.offside(s, YOU, uid);
    else if (!selected.delete(uid)) selected.add(uid);
    refresh();
  });
  $('plays').addEventListener('click', (e) => {
    const el = e.target.closest('[data-play]');
    if (!el || el.disabled) return;
    play = el.dataset.play;
    refresh();
  });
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
    DO[what]();
    selected.clear();
    refresh();
  });
  $('market').addEventListener('click', (e) => {
    const el = e.target.closest('[data-buy]');
    if (!el || el.disabled) return;
    E.buy(s, YOU, el.dataset.buy);
    refresh();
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
  $('dlg-setup').addEventListener('cancel', (e) => { if (!s) e.preventDefault(); });

  $('teams').innerHTML = TEAMS.map((t, i) =>
    `<label><input type="radio" name="time" value="${i}" ${i ? '' : 'checked'}><i class="botao" style="${colors(t)}"></i>${t.nome}</label>`).join('');
  $('formations').innerHTML = Object.entries(FORMATIONS).map(([id, f], i) =>
    `<label><input type="radio" name="formacao" value="${id}" ${i ? '' : 'checked'}> <strong>${id}</strong> ${f.texto}</label>`).join('');
  $('dlg-setup').showModal();
})();
