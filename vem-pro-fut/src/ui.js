/* Interface sobre a cena 3D. Você é sempre o jogador 0 (ataca para a direita).
   Toda ação passa por act(): o motor muda o estado, a cena encena a mudança e só então a vez segue. */
(function () {
  const { CARDS, FORMATIONS, MOVES, SETUP, TEAMS, engine: E, ai, world: W, Match } = globalThis.VPF;
  const $ = (id) => document.getElementById(id);
  const YOU = 0, AI = 1;
  const THINK_MS = 550, AUTO_MS = 1100;

  let s = null, teams = [], level = 'normal';
  let picked = null;          // uid da carta escolhida na mão
  let draft = new Map();      // marcação sendo montada: "zona,corredor" -> uid
  let shopped = false, startedAt = 0, endedAt = 0, timer = null;
  let busy = false, playing = Promise.resolve(), round = 0; // round: descarta animações de uma partida anterior
  let shown = [0, 0];                                      // gols já mostrados: o placar só muda quando a bola entra
  let market = false;                                      // gaveta do Mercado aberta pelo jogador

  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const colors = (t) => `--c1:${t.cor};--c2:${t.cor2}`;
  const yourTurn = () => E.toAct(s) === YOU;
  const card = (uid) => s.players[YOU].hand.find((c) => c.uid === uid);
  const key = (c) => `${c.z},${c.l}`;
  const cellOf = (k) => { const [z, l] = k.split(',').map(Number); return { z, l }; };

  /* Cena */
  const PLACES = ['sua área', 'sua defesa', 'meio-campo', 'ataque', 'área do rival'];
  const LANES = ['de cima', 'do meio', 'de baixo'], CORNERS = ['de cima', 'do meio', 'de baixo'];
  const placeName = (c) => `${PLACES[c.z]}, corredor ${LANES[c.l]}`;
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
    ball: { ...s.ball }, attacker: s.attacker, lance: s.lance, marks: s.marks.filter((m) => !m.open).map(({ z, l }) => ({ z, l })),
    forms: s.players.map((p) => p.formation), off: s.players.map((p) => p.faltas >= SETUP.faltasMax),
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
  // Desenho do movimento: a bola e as casas que ela alcança (o ataque vai para a direita)
  function moveIcon(d) {
    const rows = Math.max(1, ...d.casas.map((c) => Math.abs(c[1]))), h = rows > 1 ? 9 : 14, out = [];
    for (let z = 0; z < 3; z++) for (let l = -rows; l <= rows; l++) {
      const hit = d.casas.some((c) => c[0] === z && c[1] === l);
      out.push(`<rect x="${z * 26}" y="${(l + rows) * (h + 2)}" width="24" height="${h}" rx="2" class="${hit ? 'vai' : ''}"/>`);
    }
    return `<svg class="mapa" viewBox="0 0 76 ${(rows * 2 + 1) * (h + 2)}" aria-hidden="true">${out.join('')}<circle cx="12" cy="${rows * (h + 2) + h / 2}" r="${h / 2.8}"/></svg>`;
  }
  const cardFace = (c) => {
    const d = CARDS[c.id];
    return `<span class="nome">${d.nome}</span>${d.casas ? moveIcon(d) : ''}${d.para ? `<span class="barra">Barra<b>${d.para.length > 2 ? 'tudo' : d.para.map((k) => MOVES[k].nome).join('<br>')}</b></span>` : d.casas ? `<span class="oculto">${d.texto}</span>${d.nota ? `<span class="texto" aria-hidden="true">${d.nota}</span>` : ''}` : `<span class="texto">${d.texto}</span>`}
      ${d.torcida ? `<span class="tag">+${d.torcida} Torcida</span>` : ''}`;
  };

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
        el.title = CARDS[c.id].texto;
        el.className = `carta t-${CARDS[c.id].tipo} chegou`;
        el.style.setProperty('--ordem', fresh++);
        el.addEventListener('animationend', () => el.classList.remove('chegou'));
        slots.set(c.uid, el);
      }
      const placed = [...draft.values()].includes(c.uid);
      const d = CARDS[c.id], act = E.canUseAction(s, YOU, c);
      const ok = !busy && (yourTurn() || burning) && (burning || s.phase === 'mark' || act || (s.phase === 'attack' && !!(d.mov || d.chute)) ||
        (s.phase === 'shot' && s.attacker !== YOU && !!d.goleiro && E.coverCount(s, true) > s.shot.covers));
      const label = burning ? '<span class="tag fadiga">Queimar</span>' : placed ? '<span class="tag usar">Marcando</span>' : '';
      el.classList.toggle('posta', placed);
      const html = cardFace(c) + label;
      if (el.lastHtml !== html) el.innerHTML = el.lastHtml = html;
      el.disabled = !ok;
      if (ok && !burning) el.setAttribute('aria-pressed', picked === c.uid);
      else el.removeAttribute('aria-pressed');
      if (box.children[i] !== el) box.insertBefore(el, box.children[i] ?? null);
    });
    box.classList.toggle('vazia', !hand.length);
    const me = s.players[YOU];
    $('piles').textContent = `${me.formation}: ${FORMATIONS[me.formation].texto} Monte: ${me.deck.length}. Descarte: ${me.discard.length + me.inPlay.length}. Queimadas: ${me.burned.length}.`;
  }

  /* Lance */
  function outcomeText() {
    const l = s.last, mine = l.by === YOU;
    return {
      gol: mine ? 'Gol seu!' : 'Gol do rival.',
      parou: mine ? 'Você parou e segurou o terreno.' : 'O rival parou com a bola.',
      desarme: mine ? 'O rival roubou a bola. Você não compra cartas agora.' : 'Você roubou a bola!',
      defesa: mine ? 'O goleiro defendeu. Você não compra cartas agora.' : 'Seu goleiro defendeu! A bola é sua.',
      enrolou: mine ? 'Dois lances sem avançar: a bola é do rival.' : 'O rival enrolou e a bola é sua.',
      falta: mine ? 'Falta do rival. Você segue com a bola e compra 1 a mais.' : 'Você parou a jogada com falta.',
    }[l.outcome];
  }
  function renderDuel() {
    $('duel').innerHTML = s.phase === 'between' || s.phase === 'over' ? `<strong>${outcomeText()}</strong>`
      : `Bola com ${s.attacker === YOU ? 'você' : s.players[AI].name}: ${PLACES[s.ball.z]}`;
  }

  /* Casas do campo: botões por cima da cena, na posição de cada casa (sem 3D viram uma grade) */
  const cells = [];
  for (let l = 0; l < 3; l++) for (let z = 0; z < 5; z++) {
    const el = document.createElement('button');
    el.type = 'button';
    el.dataset.cell = el.dataset.key = `${z},${l}`;
    cells.push({ z, l, el });
    $('campo').append(el);
  }
  function placeCells() {
    if (!match) return;
    for (const c of cells) {
      if (c.el.hidden) continue;
      const a = world.project(Match.cellAt({ z: c.z - 0.46, l: c.l + 0.42 })), b = world.project(Match.cellAt({ z: c.z + 0.46, l: c.l + 0.42 })), top = world.project(Match.cellAt({ z: c.z, l: c.l - 0.42 }));
      c.el.style.cssText = `left:${(a.x + b.x) / 2}px;top:${(a.y + top.y) / 2}px;width:${b.x - a.x}px;height:${a.y - top.y}px`;
    }
  }
  if (world) world.updaters.push(placeCells);

  const moving = () => (picked !== null ? card(picked)?.id : s.chain?.id); // carta que moveria a bola agora
  function cellState(c) {
    const own = s.attacker !== YOU, k = key(c), m = s.marks.find((x) => !x.open && E.same(x, c));
    const ball = E.same(s.ball, c);
    if (busy || !['mark', 'attack', 'react'].includes(s.phase)) return { ball };
    if (s.phase === 'mark' && own) {
      if (!E.markable(s).some((x) => E.same(x, c))) return { ball };
      const put = draft.get(k), full = draft.size >= E.maxMarks(s, YOU);
      if (full && !put && picked !== null) return { ball }; // cheia: só dá para trocar
      return { ball, on: true, cls: put ? `posta ${full && picked !== null ? 'alvo' : ''}` : picked !== null ? 'alvo' : 'livre', text: put ? CARDS[card(put).id].nome : '+', say: put ? `marcada com ${CARDS[card(put).id].nome}. Tirar` : 'Marcar' };
    }
    const seen = m && (own || s.seen.includes(m.uid)) ? CARDS[m.id].nome : m ? '?' : '';
    const st = { ball, cls: m ? 'marcada' : '', text: seen, say: m ? (seen === '?' ? 'marcada' : `marcada com ${seen}`) : '' };
    if (s.phase !== 'attack' || own) return st;
    const spy = picked !== null && CARDS[card(picked)?.id]?.acao === 'espiar';
    const hit = spy ? E.peekable(s).some((x) => E.same(x, c)) : moving() && E.targets(s, moving()).some((x) => E.same(x, c));
    return hit ? { ...st, on: true, cls: `${st.cls} alvo`, say: `${spy ? 'Espiar' : 'Mover para cá'}${st.say ? `, casa ${st.say}` : ''}` } : st;
  }
  function renderField() {
    for (const c of cells) {
      const st = cellState(c), el = c.el;
      el.hidden = !!match && !st.on && !st.text;
      el.disabled = !st.on;
      el.className = `casa ${st.cls || ''} ${st.ball ? 'bola' : ''}`;
      el.textContent = st.text || '';
      el.setAttribute('aria-label', `${placeName(c)}${st.ball ? ', com a bola' : ''}${st.say ? `: ${st.say}` : ''}`);
    }
    placeCells();
  }

  /* Decisão */
  const button = (what, text, { main, off, data = '' } = {}) =>
    `<button type="button" class="${main ? 'primary' : 'quiet'}" data-key="${what}${data}" data-do="${what}" ${data} ${off ? 'disabled' : ''}>${text}</button>`;
  const odds = (i) => `goleiro cobre ${i.covers} de ${i.corners.length} cantos`;

  function renderTurn() {
    let status = '', controls = '';
    const me = s.players[YOU], rival = s.players[AI], c = picked !== null ? card(picked) : null, d = c && CARDS[c.id];
    const useIt = c && E.canUseAction(s, YOU, c) && d.acao !== 'espiar' ? button('use', `Usar ${d.nome}`) : '';
    if (busy) {
      status = s.log[s.log.length - 1].text;
      controls = button('skip', 'Pular animação');
    } else if (s.phase === 'over') {
      status = 'Partida encerrada.';
      controls = button('end', 'Ver resultado', { main: true });
    } else if (s.phase === 'between') {
      status = canBuy() ? 'O Mercado está aberto: a carta comprada vai para o topo do seu monte.' : 'Preparando o próximo lance…';
      controls = button('next', 'Próximo lance', { main: true });
    } else if (s.pendingBurn === YOU) {
      status = 'Escolha a carta que vai ser queimada.';
    } else if (!yourTurn()) {
      status = { mark: `${rival.name} arma a marcação…`, attack: `${rival.name} pensa no próximo movimento…`, react: `${rival.name} decide se faz falta…`, shot: s.attacker === YOU ? 'O goleiro se prepara…' : `${rival.name} escolhe o canto…` }[s.phase];
    } else if (s.phase === 'mark') {
      const max = E.maxMarks(s, YOU);
      status = c ? `${d.nome}: ${d.para ? d.texto.toLowerCase().replace('.', '') : 'não barra ninguém, serve de blefe'}. ${draft.size >= max ? 'Marcação cheia: clique numa casa marcada para trocar.' : 'Clique na casa que ela vai marcar.'}`
        : draft.size >= max ? 'Marcação pronta. O rival só vê as casas, não as cartas.' : `Defenda: escolha uma carta e a casa que ela marca. Até ${max} casas; o rival não vê qual carta é.`;
      controls = useIt + button('mark', draft.size ? `Fechar marcação (${draft.size} de ${max})` : 'Não marcar', { main: draft.size > 0 });
    } else if (s.phase === 'react') {
      status = `O rival chegou perto da sua área com ${plural(rival.hand.length, 'carta', 'cartas')} na mão. Fazer falta para a jogada, mas ele fica com a bola.`;
      controls = button('foul', me.faltas ? 'Fazer falta (expulsão)' : 'Fazer falta (amarelo)') + button('letgo', 'Deixar seguir', { main: true });
    } else if (s.phase === 'shot') {
      if (s.attacker === YOU) {
        status = `Escolha o canto. O ${odds(s.shot)}.`;
        controls = s.shot.corners.map((k) => button('aim', `Canto ${CORNERS[k]}`, { main: true, data: `data-corner="${k}"` })).join('');
      } else {
        const n = E.coverCount(s, !!d?.goleiro), leave = n > 1;
        status = leave ? `Seu goleiro cobre ${n} cantos. Qual fica aberto?` : `Chute do rival! Qual canto seu goleiro cobre?${me.hand.some((x) => CARDS[x.id].goleiro) && s.shot.corners.length > 2 ? ' A Muralha cobre mais um.' : ''}`;
        controls = s.shot.corners.map((k) => button('keep', `${leave ? 'Abrir' : 'Cobrir'} ${CORNERS[k].replace('do ', 'o ').replace('de ', 'o de ')}`, { main: true, data: `data-corner="${k}"` })).join('');
      }
    } else {
      const strong = d?.chute ? E.shotInfo(s, c.id) : null, weak = E.shotInfo(s, null);
      const stall = E.wouldStall(s);
      if (d?.chute) status = strong ? `Chutar com ${d.nome}: o ${odds(strong)}.` : 'Daqui não dá para chutar: leve a bola à área ou, de longe, ao corredor do meio.';
      else if (d?.acao === 'espiar') status = 'Clique na casa marcada que você quer espiar.';
      else if (d?.acao) status = d.texto;
      else if (moving()) {
        const name = CARDS[moving()], can = E.targets(s, moving()).length;
        status = !can ? `${name.nome} não tem para onde ir daqui.` : `${c ? name.nome : `${name.nome}: repita o movimento de graça`}. Clique no destino. Quem barra: ${MOVES[name.mov].de}.`;
      } else status = stall ? 'Se não avançar de zona neste lance, você perde a bola.' : s.path.length ? 'Continue a jogada ou pare aqui para garantir o terreno.' : 'Escolha uma carta para mover a bola. As casas com “?” estão marcadas.';
      controls = useIt + button('stop', stall ? 'Parar (perde a bola)' : s.path.length ? 'Parar aqui' : 'Segurar a bola') +
        (strong ? button('shoot', 'Chutar', { main: true }) : weak ? button('weak', `Chutar sem carta (cobre ${weak.covers} de ${weak.corners.length})`) : '');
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
      return `${d.texto}${d.torcida ? ` +${d.torcida} de Torcida.` : ''}`;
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

  // O descarte é aberto: dá para saber o que o rival ainda pode ter
  function mayHave() {
    const attacking = s.attacker === AI;
    const list = Object.entries(E.unseen(s, AI)).filter(([id]) => (attacking ? CARDS[id].mov || CARDS[id].chute : CARDS[id].para));
    return `Ainda pode ${attacking ? 'atacar' : 'marcar'} com: ${list.map(([id, n]) => `${CARDS[id].nome}${n > 1 ? ` ×${n}` : ''}`).join(', ') || 'nada'}.`;
  }
  function render() {
    const focus = document.activeElement?.dataset?.key;
    const opp = s.players[AI];
    renderScore();
    $('rival').innerHTML = `<strong>${opp.name}</strong><span class="leque" role="img" aria-label="${plural(opp.hand.length, 'carta', 'cartas')} na mão">${'<i class="verso"></i>'.repeat(opp.hand.length)}</span>
      <span class="pode">${mayHave()}</span><span class="dado">${opp.torcida} de Torcida. ${opp.formation}: ${FORMATIONS[opp.formation].texto}</span>`;
    $('cena').setAttribute('aria-label', `Bola: ${placeName(s.ball)}. Posse do ${s.players[s.attacker].name}.`);
    renderField(); renderTurn(); renderHand(); renderMarket();
    $('log').innerHTML = [...s.log].reverse().map((l) => `<li><span>${l.minuto}'</span>${l.text}</li>`).join('');
    if (focus) document.querySelector(`[data-key="${CSS.escape(focus)}"]:not(:disabled)`)?.focus({ preventScroll: true });
  }

  /* Encenação: compara o antes e o depois e chama a coreografia certa */
  const snap = () => ({
    phase: s.phase, attacker: s.attacker, lance: s.lance, moves: s.path.length, burned: s.players.map((p) => p.burned.length),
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
    picked = null;
    draft.clear();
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
    const jobs = [], ended = s.phase === 'between' && pre.phase !== 'between', l = ended ? s.last : null;
    // Cartas do ataque e ações vão para a mesa conforme são jogadas
    if (!ended) for (const p of [0, 1]) {
      const pl = s.players[p];
      if (pl.inPlay.length <= pre.inPlay[p]) continue;
      const id = pl.inPlay[pl.inPlay.length - 1].id;
      if (CARDS[id].acao) float(CARDS[id].nome, match.pileAt[p]);
      await match.lay(p, pl.inPlay, origins);
    }
    if (s.phase === 'attack' && pre.phase === 'mark') {
      jobs.push(match.place(viewOf(), 0.7));
      await match.setMarks(1 - s.attacker, s.marks, origins);
    }

    // Um movimento da bola
    const path = ended ? l.path : s.path, step = path.length > pre.moves ? path[path.length - 1] : null;
    const after = viewOf();
    if (step) {
      if (ended) await match.lay(l.by, l.played[l.by], origins); // no motor, a carta já foi para o descarte
      const mid = { ...match.view, ball: step.to, marks: match.view.marks.filter((m) => !E.same(m, step.to)) };
      const d = step.mark && CARDS[step.mark].nome;
      if (!step.stopped) renderDuel();
      await match.move(step, mid, after, {
        livre: (at) => float(CARDS[step.id].nome, at),
        passou: (at) => { float(CARDS[step.mark].para ? `Passou por ${d}!` : `Era blefe: ${d}`, at, 'torce'); },
        parou: (at) => float(`Roubou! ${d} barra ${CARDS[step.id].nome}`, at, 'defesa'),
      });
      if (CARDS[step.id].torcida && step.from && pre.moves < path.length) world.excite[ended ? l.by : s.attacker] = 0.4;
    }

    if (ended) {
      const who = s.players[l.by].name, shot = l.shot;
      renderDuel();
      jobs.push(match.clearMarks(), match.sweep(new Set(s.players.flatMap((p, i) => p.burned.slice(pre.burned[i]).map((c) => c.uid)))));
      if (shot) {
        document.body.classList.add('no-gol');
        await match.shoot(l.outcome === 'gol', shot.corner, shot.covered, after, (at) => {
          if (l.outcome !== 'gol') return float('Defendeu!', at, 'defesa');
          shown = s.players.map((p) => p.goals);
          renderScore();
          $('score').classList.add('pulo');
          banner('Gol!', `${who} marca no canto ${CORNERS[shot.corner]}: ${shown[0]} × ${shown[1]}`, l.by === YOU ? 'meu' : 'deles');
        });
        $('score').classList.remove('pulo');
        document.body.classList.remove('no-gol');
      } else if (l.outcome === 'falta') {
        const red = s.players[1 - l.by].faltas >= SETUP.faltasMax;
        await match.foul(red, after, (at) => float(red ? 'Segundo amarelo: expulso!' : 'Falta! Amarelo', at));
      } else if (l.outcome === 'parou') await match.hold(after, (at) => float('Segurou o terreno', at));
      else if (l.outcome === 'enrolou') await match.clear(after, (at) => float('Enrolou demais', at));
    } else if (s.phase === 'between') {
      // Compras: a carta nova voa para o topo do monte
      for (const p of [0, 1]) for (const c of s.players[p].deck) if (!pre.decks[p].has(c.uid)) {
        float(c.id === 'contusao' ? 'Contusão!' : CARDS[c.id].nome, match.pileAt[p]);
        await match.buy(p, c.id);
      }
      if (s.players.map((p) => p.formation).join() !== pre.forms) jobs.push(match.place(viewOf(), 0.8));
    }

    if (s.lance !== pre.lance && s.phase !== 'over') {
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
    if (s.phase === 'between' && !shopped) {
      shopped = true;
      return act(() => ai.shop(s, AI, level));
    }
    render();
    renderDuel();
    match?.aim();
    if (match && world.view !== 'mesa') world.go(s.phase === 'over' ? 'festa' : 'mesa', 0.9);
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
      ['Movimentos', `${t.movimentos}, com ${t.dribladas} marcações vencidas`],
      ['Bolas roubadas na marcação', t.roubadas],
      ['Chutes', `${t.chutes}, com ${t.defesas} defesas`],
      ['Faltas', t.faltas],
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
    match.place({ ball: { z: 2, l: 1 }, attacker: 0, lance: 1, marks: [], forms: [new FormData($('form-setup')).get('formacao'), '4-4-2'], off: [false, false] }, 0);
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
    if (match) { match.aim(); await Promise.all([match.sweep(), match.clearMarks()]); world.go('abertura', 1.1); }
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
      match.setMarks(1 - s.attacker, s.marks.filter((m) => !m.open));
      for (const p of [0, 1]) match.lay(p, s.players[p].inPlay);
    }
    refresh();
  }

  function start(form) {
    const data = new FormData(form);
    round++;
    level = data.get('nivel');
    s = E.createGame({ names: teams.map((t) => t.nome), formations: [data.get('formacao'), pick(Object.keys(FORMATIONS))] });
    picked = null;
    draft.clear();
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
    if (s.pendingBurn === YOU) return act(() => E.burnCard(s, YOU, uid));
    const put = [...draft].find(([, u]) => u === uid);
    if (put) draft.delete(put[0]);
    picked = picked === uid ? null : uid;
    render();
    showAim();
  });
  // Seta até o destino quando só há um; com vários, aparece ao passar por eles
  function showAim(cell) {
    if (!match || busy || s.phase !== 'attack' || !yourTurn()) return;
    const id = moving(), list = id ? E.targets(s, id) : [], to = cell && list.some((c) => E.same(c, cell)) ? cell : list.length === 1 ? list[0] : null;
    match.aim(to ? { cell: to, mov: CARDS[id].mov } : {});
  }
  // De onde cada carta escolhida sai voando
  const originOf = (uids) => Object.fromEntries(uids.filter((u) => slots.has(u)).map((uid) => {
    const r = slots.get(uid).getBoundingClientRect();
    return [uid, { x: r.left + r.width / 2, y: r.top + r.height / 2 }];
  }));
  $('campo').addEventListener('click', (e) => {
    const el = e.target.closest('[data-cell]');
    if (!el || el.disabled || busy) return;
    const cell = cellOf(el.dataset.cell), k = el.dataset.cell, uid = picked;
    if (s.phase === 'mark') {
      if (uid === null) {
        if (draft.has(k)) picked = draft.get(k), draft.delete(k);
        else notice('flutua', 'Escolha uma carta primeiro', `left:${innerWidth / 2}px;top:${el.getBoundingClientRect().top}px`);
      } else if (draft.has(k) || draft.size < E.maxMarks(s, YOU)) { draft.set(k, uid); picked = null; }
      else notice('flutua', `São até ${E.maxMarks(s, YOU)} casas`, `left:${innerWidth / 2}px;top:${el.getBoundingClientRect().top}px`);
      return render();
    }
    const from = uid === null ? {} : originOf([uid]);
    if (uid !== null && CARDS[card(uid).id].acao === 'espiar') return act(() => E.useAction(s, YOU, uid, cell), from);
    act(() => E.move(s, YOU, uid, cell), from);
  });
  for (const ev of ['pointerover', 'focusin']) $('campo').addEventListener(ev, (e) => { const el = e.target.closest('[data-cell]'); if (el) showAim(cellOf(el.dataset.cell)); });
  for (const ev of ['pointerover', 'focusin']) $('controls').addEventListener(ev, (e) => {
    const el = e.target.closest('[data-do="aim"]');
    if (el && match && !busy) match.aim({ corner: Number(el.dataset.corner) });
  });
  const DO = {
    mark: () => E.mark(s, YOU, plan),
    use: () => E.useAction(s, YOU, chosenUid),
    stop: () => E.stop(s, YOU),
    foul: () => E.foul(s, YOU),
    letgo: () => E.letGo(s, YOU),
    shoot: () => E.shoot(s, YOU, chosenUid),
    weak: () => E.shoot(s, YOU, null),
    aim: (k) => E.aim(s, YOU, k),
    keep: (k) => {
      const wall = chosenUid !== null && CARDS[card(chosenUid).id].goleiro ? chosenUid : null;
      E.keep(s, YOU, E.coverCount(s, wall !== null) > 1 ? s.shot.corners.filter((c) => c !== k) : [k], wall);
    },
  };
  let plan = [], chosenUid = null; // o que estava escolhido quando o botão foi apertado
  $('controls').addEventListener('click', (e) => {
    const el = e.target.closest('[data-do]');
    if (!el || el.disabled) return;
    const what = el.dataset.do;
    if (what === 'end') return showEnd();
    if (what === 'next') return advance();
    if (what === 'skip') { W.clock.skipping = true; return W.flush(); }
    if (busy) return;
    chosenUid = picked;
    plan = [...draft].map(([k, uid]) => ({ uid, ...cellOf(k) }));
    act(() => DO[what](Number(el.dataset.corner)), originOf([...plan.map((m) => m.uid), ...(picked === null ? [] : [picked])]));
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
