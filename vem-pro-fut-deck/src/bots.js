/* Vem pro Fut: rivais controlados pelo computador. Determinístico e sem mutar o estado. */
(function (root) {
  const VPF = (root.VPF = root.VPF || {});
  const defs = () => VPF.cards.DEFS;

  const PERFIS = {
    // empateDe: a partir de quantos pontos compra Empate; goles: rodada em que começa a comprar Resultados
    ofensivo: { placar: 1.4, ataque: 0.8, resultadoDe: 2, empateDe: 0 },
    equilibrado: { placar: 1.0, ataque: 1.0, resultadoDe: 4, empateDe: 12 },
    sabotador: { placar: 1.0, ataque: 1.25, resultadoDe: 4, empateDe: 12 }
  };

  // Valor de uma carta dentro do baralho (para comprar, guardar ou dispensar).
  function valor(id) {
    if (id === 'lesao') return -2;
    const d = defs()[id];
    if (d.tipo === 'resultado') return -1;
    if (!d.custo) return id === 'toma-essa' ? 1.5 : 1;
    return d.custo + (d.tipo === 'jogador' ? 1.5 : 0) + d.torcida * 0.3;
  }

  const cartasDe = (j) => [].concat(j.baralho, j.mao, j.mesa, j.descarte, j.campo, j.formacao ? [j.formacao] : []);

  function qualidade(j) {
    const c = cartasDe(j);
    return c.length ? c.filter((x) => defs()[x.id].custo > 0).length / c.length : 0;
  }

  function notaCompra(state, j, id, perfil) {
    const d = defs()[id];
    const pontos = state.prog.jogadores[j.id].pontos;
    if (d.tipo === 'resultado') {
      const r = d.resultado;
      if (pontos + r.pontos >= VPF.progress.TOPO) return 1000;
      const maduro = state.rodada >= perfil.resultadoDe && cartasDe(j).length >= 12;
      if (id === 'empate') return pontos >= perfil.empateDe && state.rodada >= perfil.resultadoDe ? 3.2 * perfil.placar : 0;
      const nota = (id === 'goleada' ? 14 : 10) * perfil.placar;
      return maduro || pontos >= 8 ? nota : nota * 0.45;
    }
    const tem = cartasDe(j).filter((x) => x.id === id).length;
    let nota = valor(id) - tem * 1.2;
    if (d.tipo === 'ataque') nota *= perfil.ataque;
    if (d.tipo === 'jogador' && j.campo.length >= 3) nota -= 2;
    if (d.tipo === 'formacao' && cartasDe(j).some((x) => defs()[x.id].tipo === 'formacao')) nota -= 2;
    if (state.rodada > 12) nota -= 1.5;
    return nota;
  }

  function escolherPendente(state, j, perfil) {
    const p = state.pendente;
    const ids = (lista) => ({ type: 'escolher', ids: lista.map((o) => o.id) });
    const porValor = (dir) => p.opcoes.slice().sort((a, b) => dir * (valor(a.cardId) - valor(b.cardId)));
    switch (p.motivo) {
      case 'ataque': {
        const ordem = VPF.progress.tabela(state.prog).map((l) => l.id);
        return ids(p.opcoes.slice().sort((a, b) => ordem.indexOf(a.id) - ordem.indexOf(b.id)).slice(0, 1));
      }
      case 'paraBanco': {
        const vagas = VPF.engine.vagasBanco(state, state.ativo);
        let livres = vagas.total - vagas.usadas;
        const sel = [];
        porValor(1).forEach((o) => {
          if (sel.length >= p.max || valor(o.cardId) > 1.5) return;
          if (o.cardId !== 'lesao') {
            if (livres <= 0) return;
            livres -= 1;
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
          if (ef.e === 'ponto') return pontos >= 14 || perfil.placar > 1 ? 10 : 3;
          if (ef.e === 'torcida') return ef.v * (state.rodada < 8 ? 1.4 : 1);
          if (ef.e === 'comprarCartas') return ef.v * 1.8;
          if (ef.e === 'ataqueTorcida') return ef.v * perfil.ataque;
          if (ef.e === 'paraBanco') return 1;
          return 1;
        };
        const total = (o) => p.efeito.opcoes[Number(o.id)].efeitos.reduce((s, e) => s + nota(e), 0);
        return ids(p.opcoes.slice().sort((a, b) => total(b) - total(a)).slice(0, 1));
      }
    }
  }

  const ORDEM_JOGO = { jogador: 0, formacao: 1, tecnico: 2, ataque: 3, drible: 4, lesao: 5 };

  function escolher(state) {
    const j = state.jogadores[state.ativo];
    const perfil = PERFIS[j.perfil] || PERFIS.equilibrado;
    if (state.pendente) return escolherPendente(state, j, perfil);
    const legais = VPF.engine.legalActions(state);
    if (!legais.length) return null;

    const jogaveis = j.mao
      .filter((c) => c.id !== 'lesao' && defs()[c.id].tipo !== 'resultado')
      .sort((a, b) => ORDEM_JOGO[defs()[a.id].tipo] - ORDEM_JOGO[defs()[b.id].tipo] || a.uid - b.uid);
    if (jogaveis.length) return { type: 'jogar', uid: jogaveis[0].uid };

    // Lesão: joga por 1 de torcida, a não ser que a 5ª marca possa tirar um bom jogador.
    const lesao = j.mao.find((c) => c.id === 'lesao');
    if (lesao) {
      const vagas = VPF.engine.vagasBanco(state, state.ativo);
      if (j.marcas < 4 || vagas.usadas >= vagas.total || qualidade(j) < 0.4) return { type: 'jogar', uid: lesao.uid };
    }

    const compras = legais.filter((a) => a.type === 'comprar').map((a) => {
      const id = a.origem === 'janela' ? state.janela[a.index].id : a.cardId;
      return { a, nota: notaCompra(state, j, id, perfil), custo: VPF.engine.custo(state, id, state.ativo) };
    }).sort((x, y) => y.nota - x.nota || y.custo - x.custo);
    if (compras.length && compras[0].nota > 2) return compras[0].a;

    // Torcida sobrando se perde: usa para renovar a Janela.
    const trocas = legais.filter((a) => a.type === 'trocarJanela');
    if (trocas.length) {
      const nota = (a) => notaCompra(state, j, state.janela[a.index].id, perfil);
      return trocas.sort((a, b) => nota(a) - nota(b))[0];
    }
    return { type: 'encerrar' };
  }

  VPF.bots = { escolher, PERFIS: Object.keys(PERFIS) };
})(globalThis);
