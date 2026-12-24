/* Vem pro Fut: encenação. Só lê state.eventos (informação pública) e desenha; nunca mexe no jogo. */
(function (root) {
  const VPF = (root.VPF = root.VPF || {});

  const defs = () => VPF.cards.DEFS;
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const semMovimento = () => !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const TIPO = {
    drible: 'Drible', jogador: 'Jogador', formacao: 'Formação', tecnico: 'Técnico',
    ataque: 'Toma essa!', resultado: 'Resultado', lesao: 'Lesão'
  };

  /* ---------- histórico: um registro por turno, para rever e para o painel ---------- */

  const retrato = (state, i) => {
    const j = state.jogadores[i];
    return {
      campo: j.campo.map((c) => c.id), formacao: j.formacao ? j.formacao.id : null,
      banco: j.banco.map((c) => c.id), torcida: j.torcida
    };
  };
  const pontosDe = (state) => state.jogadores.map((j) => state.prog.jogadores[j.id].pontos);

  // Guarda no histórico o que a última ação gerou. Devolve [{ turno, passo }] (a ação pode virar o turno).
  function registrar(historico, state, marcaEv, marcaLog, pontosAntes) {
    const eventos = state.eventos.slice(marcaEv);
    const logs = state.log.slice(marcaLog);
    const virada = eventos.findIndex((e) => e.tipo === 'turno');
    const saida = [];
    const juntar = (turno, evs, frases) => {
      if (!evs.length && !frases.length) return;
      const passo = Object.assign(retrato(state, turno.jogador), {
        eventos: evs, frases: frases.map((l) => l.texto), pontos: pontosDe(state)
      });
      turno.passos.push(passo);
      saida.push({ turno, passo });
    };
    const atual = historico[historico.length - 1];
    if (virada < 0) {
      if (atual) juntar(atual, eventos, logs);
      return saida;
    }
    const novo = eventos[virada];
    if (atual) {
      // o que aconteceu antes da virada é do turno anterior (o retrato dele fica como estava)
      const antes = eventos.slice(0, virada);
      const frases = logs.filter((l) => l.jogador !== novo.jogador);
      if (antes.length || frases.length) {
        const ult = atual.passos[atual.passos.length - 1] || atual.inicio;
        const passo = {
          campo: ult.campo, formacao: ult.formacao, banco: ult.banco, torcida: ult.torcida,
          eventos: antes, frases: frases.map((l) => l.texto), pontos: pontosDe(state)
        };
        atual.passos.push(passo);
        saida.push({ turno: atual, passo });
      }
    }
    const turno = {
      jogador: novo.jogador, rodada: novo.rodada, passos: [],
      inicio: Object.assign(retrato(state, novo.jogador), { pontos: pontosAntes || pontosDe(state) })
    };
    historico.push(turno);
    juntar(turno, eventos.slice(virada), atual ? logs.filter((l) => l.jogador === novo.jogador) : logs);
    return saida;
  }

  /* ---------- voos ---------- */

  function camada() {
    let c = document.getElementById('voo');
    if (!c) {
      c = document.createElement('div');
      c.id = 'voo';
      c.setAttribute('aria-hidden', 'true');
      document.body.appendChild(c);
    }
    return c;
  }
  const limpar = () => { camada().textContent = ''; };

  const retangulo = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return r.width ? r : null;
  };
  // Centro de um retângulo, preso dentro da tela.
  function centro(r) {
    const l = root.innerWidth, a = root.innerHeight;
    return {
      x: Math.min(l - 30, Math.max(30, r.left + r.width / 2)),
      y: Math.min(a - 30, Math.max(30, r.top + r.height / 2))
    };
  }

  const mini = (id, extra) => {
    const d = defs()[id];
    return `<div class="mini-carta t-${d.tipo}" data-id="${id}"><span>${TIPO[d.tipo]}</span><strong>${esc(d.nome)}</strong>${
      d.torcida ? `<b>+${d.torcida}</b>` : ''}${extra || ''}</div>`;
  };

  function solta(html, classe, ponto) {
    const el = document.createElement('div');
    el.className = classe;
    el.innerHTML = html;
    el.style.left = ponto.x + 'px';
    el.style.top = ponto.y + 'px';
    camada().appendChild(el);
    return el;
  }

  // Um elemento voa de um retângulo a outro. Decorativo: não bloqueia cliques.
  function voar(html, de, para, ms, o) {
    o = o || {};
    if (semMovimento() || !de || !para || !document.body.animate) return Promise.resolve();
    const a = centro(de), b = centro(para);
    const el = solta(html, 'voador ' + (o.classe || ''), a);
    const dx = b.x - a.x, dy = b.y - a.y;
    el.animate([
      { transform: 'translate(-50%,-50%) scale(1) rotate(0)', opacity: 1 },
      { transform: `translate(calc(-50% + ${dx / 2}px), calc(-50% + ${dy / 2 - 50}px)) scale(1.15) rotate(${o.giro || -8}deg)`, opacity: 1, offset: 0.5 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(${o.escala || 0.55}) rotate(0)`, opacity: o.some ? 0 : 0.95 }
    ], { duration: ms, delay: o.atraso || 0, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'both' });
    return esperar(ms + (o.atraso || 0)).then(() => el.remove());
  }

  function queimar(id, r, ms) {
    if (semMovimento() || !r) return;
    const el = solta(mini(id), 'voador queimando', centro(r));
    el.style.animationDuration = ms + 'ms';
    setTimeout(() => el.remove(), ms);
  }

  // Texto que sobe de um ponto (+2, VAR!, +3 pts).
  function flutuar(texto, r, classe) {
    if (!r) return;
    const el = solta(esc(texto), 'flutua ' + (classe || ''), centro(r));
    setTimeout(() => el.remove(), 1100);
  }
  function faixa(texto, classe) {
    const el = solta(esc(texto), 'faixa-aviso ' + (classe || ''), { x: root.innerWidth / 2, y: root.innerHeight * 0.3 });
    setTimeout(() => el.remove(), 1700);
  }
  const tituloAtaque = (d) => (d.nome === 'Toma essa!' ? d.nome : `Toma essa! ${d.nome}:`);
  function tremer(el, classe) {
    if (!el) return;
    el.classList.remove(classe);
    void el.offsetWidth; // reinicia a animação
    el.classList.add(classe);
  }

  /* ---------- palco: o turno de um jogador, lance a lance ---------- */

  // ctx: { nome(i), timeId(i), escudo(timeId, classe), ritmo() }
  function criar(host, turno, ctx, o) {
    o = o || {};
    const ator = turno.jogador;
    const inicio = Date.now();
    let morto = false;
    const topo = VPF.progress.TOPO;
    const pontos = turno.inicio.pontos.slice();

    host.innerHTML = `${o.replay ? '<div class="palco-veu"></div>' : ''}
      <section class="palco" role="${o.replay ? 'dialog' : 'region'}" aria-label="Turno de ${esc(ctx.nome(ator))}">
        <header>${ctx.escudo(ctx.timeId(ator))}
          <h2>${o.replay ? 'Revendo' : 'Vez de'}${o.replay ? ':' : ''} ${esc(ctx.nome(ator))} <small>rodada ${turno.rodada}</small></h2>
          <div class="p-torcida"><b>${turno.passos.length ? 0 : turno.inicio.torcida}</b><span>torcida</span></div>
          ${o.botoes || ''}
        </header>
        <div class="p-placas">${pontos.map((p, i) => `<div class="p-placa${i === ator ? ' ator' : ''}${i === 0 ? ' eu' : ''}" data-i="${i}">
          ${ctx.escudo(ctx.timeId(i), 'mini')}<span>${esc(i === 0 ? 'Você' : ctx.nome(i))}</span><b>${p}</b>
          <i class="barrinha" style="--p:${p / topo}"></i></div>`).join('')}</div>
        <div class="p-zonas">
          <div class="p-zona p-z-campo"><h3>Em campo</h3><div class="p-campo"></div></div>
          <div class="p-zona p-z-mesa"><h3>Jogadas</h3><div class="p-mesa"></div></div>
          <div class="p-zona"><h3>Contratou</h3><div class="p-compras"></div></div>
          <div class="p-zona"><h3>Banco</h3><div class="p-banco"></div></div>
        </div>
        <p class="p-narra" aria-live="polite">Começa o turno.</p>
      </section>`;

    const $ = (s) => host.querySelector(s);
    const placa = (i) => $(`.p-placa[data-i="${i}"]`);
    const r = (el) => retangulo(el);
    const ultima = (zona) => $(zona).lastElementChild;
    const narrar = (t) => { $('.p-narra').textContent = t; };
    const torcida = (v) => {
      const b = $('.p-torcida b');
      if (b.textContent !== String(v)) { b.textContent = v; tremer(b, 'pulo'); }
    };
    const por = (zona, id, extra) => {
      $(zona).insertAdjacentHTML('beforeend', mini(id, extra));
      const el = ultima(zona);
      return el;
    };
    const tirar = (zonas, id) => {
      for (const z of zonas) {
        const el = [...host.querySelectorAll(z + ' .mini-carta')].reverse().find((x) => x.dataset.id === id);
        if (el) { const ret = r(el); el.remove(); return ret; }
      }
      return null;
    };
    const campo = (p) => {
      const ids = p.campo.concat(p.formacao ? [p.formacao] : []);
      $('.p-campo').innerHTML = ids.map((id) => mini(id)).join('') || '<em>ninguém</em>';
      $('.p-banco').innerHTML = p.banco.map((id) => mini(id)).join('');
    };
    campo(turno.inicio);

    // Carta de origem que ainda está visível na tela de trás (Janela ou Mercado fixo).
    const naLoja = (id, origem) => r(document.querySelector(`${origem === 'reserva' ? '#fixo' : '#janela'} .carta[data-id="${id}"]`))
      || r(document.querySelector('#janela'));

    // Ritmo: depois de 1,4 s de turno, acelera para não arrastar.
    const fator = () => (ctx.ritmo() === 'rapido' ? 0.4 : (!o.replay && Date.now() - inicio > 1400 ? 0.35 : 1));

    // Um evento: desenha e devolve quanto tempo a tela deve parar nele.
    function evento(e, passo, anim) {
      const t = fator();
      const quem = e.jogador;
      const d = e.cardId ? defs()[e.cardId] : null;
      const ms = (x) => Math.round(x * t);
      const voa = (...a) => (anim ? voar(...a) : Promise.resolve());
      const solto = (texto, el, cl) => { if (anim) flutuar(texto, r(el), cl); };
      const chegar = (el, promessa) => {
        if (!anim || semMovimento()) return;
        el.style.visibility = 'hidden';
        promessa.then(() => { el.style.visibility = ''; tremer(el, 'chegou'); });
      };
      switch (e.tipo) {
        case 'turno': narrar(`${ctx.nome(ator)} começa o turno.`); return 400;
        case 'jogou': {
          const zona = d.tipo === 'jogador' || d.tipo === 'formacao' ? '.p-campo' : '.p-mesa';
          const vazio = $(zona + ' em');
          if (vazio) vazio.remove();
          const de = r(placa(quem));
          const el = por(zona, e.cardId);
          chegar(el, voa(mini(e.cardId), de, r(el), ms(330), { escala: 1 }));
          narrar(`Jogou ${d.nome}.`);
          if (d.torcida && anim) setTimeout(() => { if (!morto) solto(`+${d.torcida}`, el, 'torce'); }, ms(300));
          return 460;
        }
        case 'comprou':
        case 'ganhou': {
          const de = naLoja(e.cardId, e.origem);
          const el = por('.p-compras', e.cardId, `<u>${e.tipo === 'ganhou' ? 'grátis' : '−' + e.v}</u>`);
          chegar(el, voa(mini(e.cardId), de, r(el), ms(520), { escala: 1 }));
          narrar(e.tipo === 'ganhou' ? `Levou ${d.nome} de graça.` : `Contratou ${d.nome} por ${e.v}.`);
          return 620;
        }
        case 'trocouJanela':
          voa(mini(e.cardId), naLoja(e.cardId), r($('header')), ms(450), { some: true });
          narrar(`Trocou ${d.nome} na Janela.`);
          return 420;
        case 'ataque': {
          voa(mini(e.cardId), r(placa(quem)), r(placa(e.alvo)), ms(620), { classe: 'ataque', giro: 25 })
            .then(() => { if (!morto && anim) { tremer(placa(e.alvo), 'atingido'); flutuar('Toma essa!', r(placa(e.alvo)), 'dano'); } });
          placa(e.alvo).classList.add('marcado');
          const emMim = e.alvo === 0;
          narrar(`"${d.nome}" em ${emMim ? 'VOCÊ' : ctx.nome(e.alvo)}!`);
          if (emMim && anim) { faixa(`${tituloAtaque(d)} em você`, 'dano'); }
          return 850;
        }
        case 'anulado':
          voa(mini(e.cardId), r(placa(quem)), r(placa(e.alvo)), ms(450), { classe: 'ataque' })
            .then(() => { if (!morto && anim) flutuar(e.var ? 'VAR!' : 'Imune!', r(placa(e.alvo)), 'escudo-txt'); });
          narrar(`${e.alvo === 0 ? 'Você' : ctx.nome(e.alvo)} ${e.var ? 'chamou o VAR' : 'está imune'}: "${d.nome}" não pegou.`);
          return 800;
        case 'sofreu':
          if (anim) tremer(placa(quem), 'atingido');
          narrar(`Sofre ${e.v} "Toma essa!" no começo do turno.`);
          return 500;
        case 'descartou':
          voa(mini(e.cardId), r(placa(quem)), r($('.p-narra')), ms(500), { some: true, classe: 'ataque' });
          narrar(`${quem === 0 ? 'Você perdeu' : ctx.nome(quem) + ' perdeu'} ${d.nome}.`);
          return 600;
        case 'lesao':
          voa(mini(e.cardId), r($('header')), r(placa(quem)), ms(520));
          solto(d.nome, placa(quem), 'dano');
          narrar(`${quem === 0 ? 'Você ganhou' : ctx.nome(quem) + ' ganhou'} ${d.nome}.`);
          return 560;
        case 'marca':
          solto(`+${e.v} marca`, placa(quem), 'dano');
          if (anim) tremer(placa(quem), 'atingido');
          return 250;
        case 'grave':
        case 'banco': {
          if (quem !== ator) { narrar(`${ctx.nome(quem)}: ${d.nome} foi para o banco.`); return 500; }
          const de = tirar(['.p-mesa', '.p-campo'], e.cardId) || r(placa(quem));
          const el = por('.p-banco', e.cardId);
          chegar(el, voa(mini(e.cardId), de, r(el), ms(450), { escala: 1 }));
          narrar(e.tipo === 'grave' ? `5ª marca! ${d.nome} vai para o banco.` : `${d.nome} foi para o banco.`);
          return e.tipo === 'grave' ? 900 : 450;
        }
        case 'queimou': {
          let de = tirar(['.p-mesa', '.p-banco'], e.cardId);
          if (anim) queimar(e.cardId, de || r($('.p-mesa')), ms(700));
          narrar(`Queimou ${d.nome}: saiu do jogo.`);
          return 700;
        }
        case 'topo':
          narrar(`Virou o topo do baralho: ${d.nome}.`);
          if (d.tipo === 'resultado') return 500;
          solto('do topo!', $('.p-mesa'), 'torce');
          return 300;
        case 'aposta':
          solto(e.acertou ? 'Acertou! +3' : 'Errou', $('.p-mesa'), e.acertou ? 'torce' : 'dano');
          narrar(`${e.acertou ? 'Acertou' : 'Errou'} o palpite: era ${d.nome}.`);
          return 700;
        case 'embaralhou':
          if (anim) for (let i = 0; i < 4; i++) voar('<div class="verso"></div>', r($('.p-z-mesa')), r(placa(quem)), ms(380), { atraso: i * ms(70), escala: 0.7 });
          solto('embaralhou', placa(quem));
          narrar(`${quem === 0 ? 'Você embaralhou' : ctx.nome(quem) + ' embaralhou'} o descarte: ${e.v} cartas no baralho novo.`);
          return 500;
        case 'ponto':
          narrar(`${ctx.nome(quem)} ganhou ${e.v} ponto(s).`);
          return 450;
        case 'marco': {
          const m = VPF.progress.MARCOS.find((x) => x.id === e.marco);
          if (anim) faixa(`${ctx.nome(quem)}: ${m.nome}!`);
          narrar(`${ctx.nome(quem)} alcançou o marco ${m.nome}!`);
          return 800;
        }
        default: return 0;
      }
    }

    function subir(passo, anim) {
      passo.pontos.forEach((p, i) => {
        if (p === pontos[i]) return;
        const el = placa(i);
        el.querySelector('b').textContent = p;
        el.querySelector('.barrinha').style.setProperty('--p', p / topo);
        if (anim) { flutuar(`+${p - pontos[i]} pts`, retangulo(el), 'torce grande'); tremer(el, 'subiu'); }
        pontos[i] = p;
      });
    }

    // anim = false: só aplica (para retomar um turno já visto em parte).
    async function tocar(passo, anim) {
      if (anim === undefined) anim = true;
      for (const e of passo.eventos) {
        if (morto) return;
        const parada = evento(e, passo, anim);
        if (anim) await esperar(Math.round(parada * fator()));
      }
      if (morto) return;
      // suspensão, VAR, troca de mão etc. não têm evento: a frase do lance explica
      const extra = passo.frases.find((f) => /suspenso|trocou \d|trouxe|emprestou|saiu do campo|perdeu|começa com|imune|VAR/.test(f));
      if (extra) narrar(extra);
      campo(passo);
      torcida(passo.torcida);
      const antes = pontos.join();
      subir(passo, anim);
      if (anim && antes !== pontos.join()) await esperar(Math.round(700 * fator()));
    }

    return { tocar, turno, fechar() { morto = true; host.textContent = ''; }, get morto() { return morto; } };
  }

  VPF.palco = { tituloAtaque, registrar, criar, voar, queimar, flutuar, faixa, tremer, limpar, mini, retangulo, semMovimento, esperar };
})(globalThis);
