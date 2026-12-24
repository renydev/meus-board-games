/* Vem pro Fut: rivais controlados pelo computador. Determinístico, sem mutar o estado e sem olhar
   cartas escondidas (mão dos rivais e ordem dos baralhos). */
(function (root) {
  const VPF = (root.VPF = root.VPF || {});
  const defs = () => VPF.cards.DEFS;

  // placar: peso dos Resultados; resultadoDe: rodada em que começa a comprá-los; empateDe: pontos para aceitar
  // Empate; ataque: peso dos "Toma essa!"; vit: vaga da Janela que o perfil persegue; piso: não queima abaixo disso
  const PERFIS = {
    ofensivo: { placar: 1.4, ataque: 0.8, resultadoDe: 4, empateDe: 14 },
    equilibrado: { placar: 1.0, ataque: 1.0, resultadoDe: 4, empateDe: 12 },
    sabotador: { placar: 1.15, ataque: 0.85, resultadoDe: 4, empateDe: 12, vit: 8, gosto: 0.5 },
    elenco: { placar: 1.0, ataque: 0.8, resultadoDe: 5, empateDe: 12, vit: 1 },
    enxuto: { placar: 1.0, ataque: 0.8, resultadoDe: 4, empateDe: 14, vit: 2, piso: 8, gosto: 1.5 },
    craques: { placar: 1.0, ataque: 0.8, resultadoDe: 4, empateDe: 12, vit: 3 },
    pontos: { placar: 0, ataque: 0.8, resultadoDe: 99, empateDe: 99, vit: 4 },
    roda: { placar: 1.0, ataque: 0.8, resultadoDe: 4, empateDe: 12, vit: 5 },
    escuro: { placar: 1.0, ataque: 0.8, resultadoDe: 4, empateDe: 12, vit: 6 },
    cascagrossa: { placar: 1.0, ataque: 1.1, resultadoDe: 4, empateDe: 12, vit: 7 }
  };

  const eLesao = (id) => defs()[id].tipo === 'lesao';
  const RUINS = { tornozelo: -4, joelho: -3.5, lesao: -2, fisgada: -1.5 };

  // Valor de uma carta dentro do baralho (para comprar, guardar ou dispensar).
  function valor(id) {
    if (eLesao(id)) return RUINS[id];
    const d = defs()[id];
    if (d.tipo === 'resultado') return -1;
    if (!d.custo) return id === 'toma-essa' ? 1.4 : id === 'drible-enfeite' ? 1 : 1.1;
    return d.custo + (d.tipo === 'jogador' ? 1.5 : 0) + d.torcida * 0.3;
  }

  const cartasDe = (j) => [].concat(j.baralho, j.mao, j.mesa, j.descarte, j.campo, j.formacao ? [j.formacao] : []);
  const circulando = (j) => [].concat(j.baralho, j.mao, j.mesa, j.descarte);

  function qualidade(j) {
    const c = cartasDe(j);
    return c.length ? c.filter((x) => defs()[x.id].custo > 0).length / c.length : 0;
  }

  const temEfeito = (d, e) => d.efeitos.some((x) => x.e === e);

  function notaCompra(state, j, id, perfil) {
    const d = defs()[id];
    const pontos = state.prog.jogadores[j.id].pontos;
    if (d.tipo === 'resultado') {
      const r = d.resultado;
      if (pontos + r.pontos >= VPF.progress.TOPO) return 1000;
      if (!perfil.placar) return -1;
      const maduro = state.rodada >= perfil.resultadoDe && cartasDe(j).length >= 11;
      if (id === 'empate') return pontos >= perfil.empateDe && state.rodada >= perfil.resultadoDe ? 3.2 * perfil.placar : 0;
      const nota = (id === 'goleada' ? 14 : 10) * perfil.placar;
      return maduro || pontos >= 8 ? nota : nota * 0.45;
    }
    const meus = cartasDe(j);
    const tem = meus.filter((x) => x.id === id).length;
    let nota = valor(id) - tem * 1.2;
    if (d.tipo === 'ataque') nota *= perfil.ataque;
    if (d.tipo === 'jogador' && j.campo.length >= 3) nota -= 2;
    if (d.tipo === 'formacao' && meus.some((x) => defs()[x.id].tipo === 'formacao')) nota -= 2;
    if (perfil.vit) nota += d.vitrine === perfil.vit ? perfil.gosto || 3 : d.vitrine ? -0.5 : 0;
    // quem vive de apanhar não quer se proteger
    if (perfil.vit === 7 && (d.reacao || (d.passivo || []).some((x) => x.p === 'imune'))) nota -= 5;
    // limpeza só vale com o que limpar
    if (temEfeito(d, 'queimar')) {
      const fracas = circulando(j).filter((x) => !defs()[x.id].custo).length;
      const limpas = meus.filter((x) => temEfeito(defs()[x.id], 'queimar')).length;
      nota += (fracas >= 4 ? 1 : fracas ? 0 : -4) - (limpas >= 2 ? 3 : 0);
    }
    if (perfil.piso) { // baralho enxuto: só entra o que é bom ou limpa
      if (circulando(j).length >= 12 && !temEfeito(d, 'queimar') && d.custo < 5) nota -= 2.5;
    }
    if (!perfil.placar && temEfeito(d, 'comprarCartas')) nota += 2; // precisa achar as cartas de ponto
    if (state.rodada > 12) nota -= 1.5;
    return nota;
  }

  // Quanto vale este ataque contra este rival (só informação pública).
  function notaAlvo(state, i, ef, perfil) {
    const a = state.jogadores[i];
    const ordem = VPF.progress.tabela(state.prog).map((l) => l.id);
    const ameaca = 3 - ordem.indexOf(a.id);
    let util = 1;
    if (ef.e === 'ataqueDescarte') util = 2 * ef.v;
    else if (ef.e === 'ataqueTorcida') util = ef.v;
    else if (ef.e === 'ataqueLesao') util = ef.id === 'joelho' ? 3 : 2;
    else if (ef.e === 'ataqueTopo') util = 2;
    else if (ef.e === 'ataqueSuspende') util = a.campo.length ? 2.5 : 1.5;
    return util + perfil.ataque * ameaca - 1.5 * a.ataques.length;
  }

  function tipoMaisComum(j) {
    const lista = j.baralho.length ? j.baralho : j.descarte; // só a composição, nunca a ordem
    const n = { drible: 0, tecnico: 0, ataque: 0, outro: 0 };
    lista.forEach((c) => { const t = defs()[c.id].tipo; n[t in n ? t : 'outro'] += 1; });
    return Object.keys(n).sort((a, b) => n[b] - n[a])[0];
  }

  function escolherPendente(state, j, perfil) {
    const p = state.pendente;
    const ids = (lista) => ({ type: 'escolher', ids: lista.map((o) => o.id) });
    const porValor = (dir) => p.opcoes.slice().sort((a, b) => dir * (valor(a.cardId) - valor(b.cardId)));
    switch (p.motivo) {
      case 'ataque': {
        const idx = (o) => state.jogadores.findIndex((x) => x.id === o.id);
        const nota = (o) => notaAlvo(state, idx(o), p.efeito, perfil);
        return ids(p.opcoes.slice().sort((a, b) => nota(b) - nota(a)).slice(0, 1));
      }
      case 'apostar':
        return { type: 'escolher', ids: [tipoMaisComum(j)] };
      case 'queimar': {
        let n = circulando(j).length;
        const piso = perfil.piso || 8;
        const sel = [];
        porValor(1).forEach((o) => {
          if (sel.length >= p.max) return;
          const teto = p.efeito.rende ? 1.5 : 1.45;
          if (valor(o.cardId) > teto) return;
          if (!eLesao(o.cardId)) {
            if (n <= piso && !/\(banco\)/.test(o.rotulo)) return;
            n -= 1;
          }
          sel.push(o);
        });
        return ids(sel);
      }
      case 'emprestar':
        return ids(porValor(1).filter((o) => valor(o.cardId) < 1.2).slice(0, 1));
      case 'paraBanco': {
        const vagas = VPF.engine.vagasBanco(state, state.ativo);
        let livres = vagas.total - vagas.usadas;
        let n = circulando(j).length;
        const sel = [];
        porValor(1).forEach((o) => {
          if (sel.length >= p.max || valor(o.cardId) > 1.5) return;
          if (!eLesao(o.cardId)) {
            if (livres <= 0 || n <= (perfil.piso || 8)) return;
            livres -= 1;
            n -= 1;
          }
          sel.push(o);
        });
        return ids(sel);
      }
      case 'reciclar':
        return ids(porValor(1).filter((o) => valor(o.cardId) < 0).slice(0, p.max));
      case 'bancoEntra': {
        const melhor = porValor(-1)[0];
        const pior = Math.min(99, ...j.mao.filter((c) => defs()[c.id].tipo !== 'resultado').map((c) => valor(c.id)));
        return ids(valor(melhor.cardId) > pior ? [melhor] : []);
      }
      case 'bancoSai':
      case 'substituirCampo':
        return ids(porValor(1).slice(0, 1));
      case 'ganhar': {
        const nota = (o) => notaCompra(state, j, o.cardId, perfil);
        const melhor = p.opcoes.slice().sort((a, b) => nota(b) - nota(a))[0];
        return ids(nota(melhor) > 1.5 ? [melhor] : []);
      }
      default: { // escolha de efeito
        const pontos = state.prog.jogadores[j.id].pontos;
        const nota = (ef) => {
          if (ef.e === 'curar') return Math.min(ef.v, j.marcas) * (j.marcas >= 3 ? 3 : 0.5);
          if (ef.e === 'ponto') return pontos >= 14 || perfil.placar > 1 || !perfil.placar ? 10 : 3;
          if (ef.e === 'torcida') return ef.v * (state.rodada < 8 ? 1.4 : 1);
          if (ef.e === 'comprarCartas') return ef.v * 1.8;
          return 1;
        };
        const total = (o) => p.efeito.opcoes[Number(o.id)].efeitos.reduce((s, e) => s + nota(e), 0);
        return ids(p.opcoes.slice().sort((a, b) => total(b) - total(a)).slice(0, 1));
      }
    }
  }

  // Ordem de jogo: quem entra em campo, quem compra cartas, o resto; condicionais por último.
  function ordemJogo(id) {
    const d = defs()[id];
    if (d.tipo === 'jogador') return 0;
    if (d.tipo === 'formacao') return 1;
    if (d.efeitos.some((e) => e.se && e.se.jogadasMin)) return 8;
    if (temEfeito(d, 'comprarCartas')) return 2;
    if (temEfeito(d, 'jogarTopo') || temEfeito(d, 'apostar')) return 5;
    return { tecnico: 3, ataque: 4, drible: 6, lesao: 9 }[d.tipo];
  }

  function escolher(state) {
    const j = state.jogadores[state.ativo];
    const perfil = PERFIS[j.perfil] || PERFIS.equilibrado;
    if (state.pendente) return escolherPendente(state, j, perfil);
    const legais = VPF.engine.legalActions(state);
    if (!legais.length) return null;

    const jogaveis = j.mao
      .filter((c) => !eLesao(c.id) && defs()[c.id].tipo !== 'resultado')
      .sort((a, b) => ordemJogo(a.id) - ordemJogo(b.id) || a.uid - b.uid);
    if (jogaveis.length) return { type: 'jogar', uid: jogaveis[0].uid };

    // Lesão: joga, a não ser que a 5ª marca possa tirar um bom jogador.
    const vagas = VPF.engine.vagasBanco(state, state.ativo);
    const lesao = j.mao.find((c) => eLesao(c.id) &&
      (!defs()[c.id].marcas || j.marcas + defs()[c.id].marcas < 5 || vagas.usadas >= vagas.total || qualidade(j) < 0.4));
    if (lesao) return { type: 'jogar', uid: lesao.uid };

    const compras = legais.filter((a) => a.type === 'comprar').map((a) => {
      const id = a.origem === 'janela' ? state.janela[a.index].id : a.cardId;
      return { a, nota: notaCompra(state, j, id, perfil), custo: VPF.engine.custo(state, id, state.ativo, a.origem) };
    }).sort((x, y) => y.nota - x.nota || y.custo - x.custo);
    if (compras.length && compras[0].nota > 2) return compras[0].a;

    // Torcida sobrando se perde: usa para renovar a Janela (de preferência a própria vitrine).
    const trocas = legais.filter((a) => a.type === 'trocarJanela');
    if (trocas.length) {
      const nota = (a) => notaCompra(state, j, state.janela[a.index].id, perfil) -
        (perfil.vit === a.index + 1 ? 3 : 0);
      return trocas.sort((a, b) => nota(a) - nota(b))[0];
    }
    return { type: 'encerrar' };
  }

  VPF.bots = { escolher, PERFIS: Object.keys(PERFIS) };
})(globalThis);
