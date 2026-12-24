/* Vem pro Fut: regras do jogo. Contrato: design/CONTRATO.md. Estado é JSON puro. */
(function (root) {
  const VPF = (root.VPF = root.VPF || {});

  const ULTIMA_RODADA = 30;
  const MAO = 5;
  const BANCO = 4;
  const BONUS_INICIAL = [0, 1, 2, 3];
  const PREMIOS = {
    estadual: { e: 'paraBanco', v: 1 },
    copa: { e: 'comprarCartas', v: 2 },
    libertadores: { e: 'ganharCarta', custoMax: 5, soJanela: true }
  };

  const defs = () => VPF.cards.DEFS;
  const def = (inst) => defs()[inst.id];
  const time = (j) => VPF.cards.TIMES.find((t) => t.id === j.timeId);

  /* ---------- aleatoriedade (mulberry32 guardado no estado) ---------- */

  function rand(state) {
    const a = (state.rng = (state.rng + 0x6d2b79f5) >>> 0);
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function embaralhar(state, lista) {
    for (let i = lista.length - 1; i > 0; i--) {
      const k = Math.floor(rand(state) * (i + 1));
      [lista[i], lista[k]] = [lista[k], lista[i]];
    }
    return lista;
  }

  const inst = (state, id) => ({ uid: ++state.ultimoUid, id });

  function log(state, jogador, texto) {
    state.log.push({ rodada: state.rodada, jogador, texto });
  }

  /* ---------- consultas ---------- */

  function condicao(j, se) {
    if (!se) return true;
    if (se.setor) return j.campo.some((c) => def(c).setor === se.setor);
    if (se.formacao) return !!j.formacao;
    if (se.marcasMin) return j.marcas >= se.marcasMin;
    if (se.lesaoNaMao) return j.mao.some((c) => c.id === 'lesao');
    return true;
  }

  // Passivos ativos do jogador (time, campo e formação) de um dado tipo.
  function passivos(j, p) {
    const fontes = [time(j).passivo];
    j.campo.forEach((c) => fontes.push(def(c).passivo || []));
    if (j.formacao) fontes.push(def(j.formacao).passivo || []);
    return fontes.flat().filter((x) => x.p === p && condicao(j, x.se));
  }
  const soma = (j, p, filtro) =>
    passivos(j, p).filter(filtro || (() => true)).reduce((s, x) => s + x.v, 0);

  function custo(state, cardId, ji) {
    const d = defs()[cardId];
    if (!d.custo) return 0;
    return Math.max(1, d.custo - soma(state.jogadores[ji], 'desconto', (x) => x.tipo === d.tipo));
  }

  function vagasBanco(state, ji) {
    const j = state.jogadores[ji];
    return {
      usadas: j.banco.filter((c) => c.id !== 'lesao').length,
      total: BANCO + soma(j, 'vagaBanco')
    };
  }
  const vagasLivres = (state, ji) => {
    const v = vagasBanco(state, ji);
    return Math.max(0, v.total - v.usadas);
  };

  const custoTroca = (j) => (passivos(j, 'trocaGratis').length ? 0 : 1);
  const obrigatoria = (c) => c.id !== 'lesao' && def(c).tipo !== 'resultado';

  /* ---------- movimentos básicos ---------- */

  function sacar(state, ji, n) {
    const j = state.jogadores[ji];
    for (let i = 0; i < n; i++) {
      if (!j.baralho.length) {
        if (!j.descarte.length) return;
        j.baralho = embaralhar(state, j.descarte.splice(0));
      }
      j.mao.push(j.baralho.pop());
    }
  }

  function tirar(lista, uid) {
    const i = lista.findIndex((c) => c.uid === uid);
    return i < 0 ? null : lista.splice(i, 1)[0];
  }

  function revelar(state) {
    if (!state.janelaBaralho.length && state.janelaDescarte.length) {
      state.janelaBaralho = embaralhar(state, state.janelaDescarte.splice(0));
    }
    return state.janelaBaralho.pop() || null;
  }

  // 5ª marca: sorteia uma carta (menos Resultados) para o banco.
  function lesaoGrave(state, ji) {
    const j = state.jogadores[ji];
    const fontes = [j.baralho, j.descarte, j.mao];
    const pool = [];
    fontes.forEach((f) => f.forEach((c) => { if (def(c).tipo !== 'resultado') pool.push([f, c]); }));
    if (!pool.length) return;
    const [fonte, carta] = pool[Math.floor(rand(state) * pool.length)];
    if (carta.id !== 'lesao' && !vagasLivres(state, ji)) {
      log(state, ji, `5ª marca (${j.nome}): banco cheio, ninguém sai.`);
      return;
    }
    j.banco.push(tirar(fonte, carta.uid));
    if (carta.id !== 'lesao') VPF.progress.registrarGrave(state.prog, j.id);
    log(state, ji, `5ª marca (${j.nome}): ${def(carta).nome} vai para o banco de reserva.`);
  }

  function marcar(state, ji, v) {
    const j = state.jogadores[ji];
    VPF.progress.registrarMarcas(state.prog, j.id, v);
    j.marcas += v;
    if (j.marcas >= 5) {
      j.marcas = 0;
      lesaoGrave(state, ji);
    }
  }

  function encerrarCampeonato(state) {
    state.fim = true;
    state.pendente = null;
    state.fila = [];
  }

  // Recebe o retorno de addResultado/addPontos e enfileira os prêmios dos marcos.
  function pontuou(state, ji, ret) {
    const j = state.jogadores[ji];
    ret.marcos.forEach((m) => {
      const marco = VPF.progress.MARCOS.find((x) => x.id === m);
      log(state, ji, `${j.nome} alcançou o marco ${marco.nome}!`);
      if (m === 'reta') j.retaFinal = true;
      else if (PREMIOS[m]) state.fila.push(Object.assign({}, PREMIOS[m]));
    });
    if (VPF.progress.campeao(state.prog)) {
      log(state, ji, `Fim do campeonato: ${j.nome} chegou a ${VPF.progress.TOPO} pontos.`);
      encerrarCampeonato(state);
    }
  }

  /* ---------- decisões pendentes ---------- */

  function pedir(state, tipo, motivo, texto, opcoes, min, max, extra) {
    state.pendente = Object.assign(
      { jogador: state.ativo, tipo, motivo, texto, opcoes, min, max }, extra);
  }

  const opcaoCarta = (c, onde) => ({
    id: String(c.uid), uid: c.uid, cardId: c.id,
    rotulo: def(c).nome + (onde ? ` (${onde})` : '')
  });

  function atacar(state, alvoIdx, ef) {
    const eu = state.jogadores[state.ativo];
    const alvo = state.jogadores[alvoIdx];
    if (!alvo.imuneUsado && passivos(alvo, 'imune').length) {
      alvo.imuneUsado = true;
      log(state, state.ativo, `${alvo.nome} estava imune: o ataque de ${eu.nome} não pegou.`);
      return;
    }
    VPF.progress.registrarAtaque(state.prog, eu.id, alvo.id);
    if (ef.e === 'ataqueMarca') {
      log(state, state.ativo, `${eu.nome} deu ${ef.v} marca(s) de lesão em ${alvo.nome}.`);
      marcar(state, alvoIdx, ef.v);
    } else {
      alvo.ataquePendente = { e: ef.e, v: ef.v, de: state.ativo };
      const efeito = ef.e === 'ataqueTorcida' ? `−${ef.v} de torcida` : `descarte de ${ef.v} carta(s)`;
      log(state, state.ativo, `${eu.nome} mandou um "Toma essa!" em ${alvo.nome}: ${efeito} no próximo turno.`);
    }
  }

  function executar(state, ef) {
    const ji = state.ativo;
    const j = state.jogadores[ji];
    if (!condicao(j, ef.se)) return;
    switch (ef.e) {
      case 'torcida': j.torcida += ef.v; break;
      case 'comprarCartas': sacar(state, ji, ef.v); break;
      case 'marca': marcar(state, ji, ef.v); break;
      case 'curar': j.marcas = Math.max(0, j.marcas - ef.v); break;
      case 'ponto':
        log(state, ji, `${j.nome} ganhou ${ef.v} ponto(s) no campeonato.`);
        pontuou(state, ji, VPF.progress.addPontos(state.prog, j.id, ef.v));
        break;
      case 'paraBanco': {
        const livres = vagasLivres(state, ji);
        const cabe = (c) => def(c).tipo !== 'resultado' && (c.id === 'lesao' || livres > 0);
        const opcoes = j.mao.filter(cabe).map((c) => opcaoCarta(c, 'mão'))
          .concat(j.descarte.filter(cabe).map((c) => opcaoCarta(c, 'descarte')));
        const lesoes = opcoes.filter((o) => o.cardId === 'lesao').length;
        const max = Math.min(ef.v, opcoes.length, livres + lesoes);
        if (max) pedir(state, 'cartas', 'paraBanco', `Mande até ${max} carta(s) para o banco de reserva.`, opcoes, 0, max);
        break;
      }
      case 'reciclar': {
        const max = Math.min(ef.v, j.mao.length);
        if (max) {
          pedir(state, 'cartas', 'reciclar', `Descarte até ${max} carta(s) da mão e compre o mesmo número.`,
            j.mao.map((c) => opcaoCarta(c)), 0, max);
        }
        break;
      }
      case 'trocaBanco': {
        const livres = vagasLivres(state, ji);
        // só volta quem deixa alguém da mão sair no lugar (nunca é resgate de graça)
        const volta = j.banco.filter((b) => j.mao.some((c) => def(c).tipo !== 'resultado' &&
          (c.id === 'lesao' || livres + (b.id === 'lesao' ? 0 : 1) > 0)));
        if (volta.length) {
          pedir(state, 'cartas', 'bancoEntra', 'Quem volta do banco para a sua mão? (opcional)',
            volta.map((c) => opcaoCarta(c, 'banco')), 0, 1);
        }
        break;
      }
      case 'bancoSai': { // passo interno da troca
        const livres = vagasLivres(state, ji);
        const opcoes = j.mao
          .filter((c) => c.uid !== ef.entrou && def(c).tipo !== 'resultado' && (c.id === 'lesao' || livres > 0))
          .map((c) => opcaoCarta(c));
        if (opcoes.length) pedir(state, 'cartas', 'bancoSai', 'Quem sai da mão para o banco?', opcoes, 1, 1);
        break;
      }
      case 'ganharCarta': {
        const serve = (id) => defs()[id].tipo !== 'resultado' && defs()[id].custo <= ef.custoMax;
        const opcoes = [];
        state.janela.forEach((c, i) => {
          if (c && serve(c.id)) opcoes.push({ id: 'j' + i, cardId: c.id, uid: c.uid, rotulo: def(c).nome + ' (Janela)' });
        });
        if (!ef.soJanela) {
          VPF.cards.RESERVA.filter(serve).forEach((id) =>
            opcoes.push({ id: 'r:' + id, cardId: id, rotulo: defs()[id].nome + ' (Mercado fixo)' }));
        }
        if (opcoes.length) {
          pedir(state, 'ganhar', 'ganhar', `Pegue de graça 1 carta de custo até ${ef.custoMax}.`, opcoes, 0, 1);
        }
        break;
      }
      case 'ataqueTorcida':
      case 'ataqueDescarte':
      case 'ataqueMarca': {
        const opcoes = state.jogadores
          .map((a, i) => ({ a, i }))
          .filter(({ a, i }) => i !== ji && (ef.e === 'ataqueMarca' || !a.ataquePendente))
          .map(({ a }) => ({ id: a.id, rotulo: a.nome }));
        const texto = ef.e === 'ataqueMarca' ? `Quem leva ${ef.v} marca(s) de lesão?`
          : ef.e === 'ataqueTorcida' ? `Quem começa o turno com −${ef.v} de torcida?`
            : `Quem descarta ${ef.v} carta(s) no próximo turno?`;
        if (opcoes.length) pedir(state, 'alvo', 'ataque', texto, opcoes, 1, 1, { efeito: ef });
        else log(state, ji, 'Todos os rivais já têm um "Toma essa!" pendente: o ataque se perdeu.');
        break;
      }
      case 'escolha':
        pedir(state, 'opcao', 'escolha', 'Escolha um efeito.',
          ef.opcoes.map((o, i) => ({ id: String(i), rotulo: o.texto })), 1, 1, { efeito: ef });
        break;
      case 'substituirCampo':
        pedir(state, 'cartas', 'substituirCampo', 'Campo cheio: quem sai? (vai para o descarte)',
          j.campo.map((c) => opcaoCarta(c)), 1, 1);
        break;
      case 'entrar': { // jogador ou formação que acabou de entrar
        const carta = j.campo.find((c) => c.uid === ef.uid) ||
          (j.formacao && j.formacao.uid === ef.uid ? j.formacao : null);
        if (!carta) break;
        const d = def(carta);
        (d.passivo || []).filter((p) => p.p === 'torcidaTurno' && condicao(j, p.se))
          .forEach((p) => { j.torcida += p.v; });
        state.fila.unshift(...d.efeitos);
        break;
      }
    }
  }

  function avancar(state) {
    while (!state.fim && !state.pendente && state.fila.length) executar(state, state.fila.shift());
  }

  function resolver(state, ids) {
    const p = state.pendente;
    if (!p) return 'Não há escolha pendente.';
    if (!Array.isArray(ids) || new Set(ids).size !== ids.length) return 'Escolha inválida.';
    const sel = ids.map((id) => p.opcoes.find((o) => o.id === id));
    if (sel.some((o) => !o)) return 'Opção inexistente.';
    if (sel.length < p.min || sel.length > p.max) return `Escolha de ${p.min} a ${p.max}.`;
    const ji = state.ativo;
    const j = state.jogadores[ji];
    if (p.motivo === 'paraBanco' && sel.filter((o) => o.cardId !== 'lesao').length > vagasLivres(state, ji)) {
      return 'O banco não tem vaga para tudo isso.';
    }
    state.pendente = null;
    switch (p.motivo) {
      case 'paraBanco':
        sel.forEach((o) => {
          const c = tirar(j.mao, o.uid) || tirar(j.descarte, o.uid);
          if (!c) return;
          j.banco.push(c);
          log(state, ji, `${j.nome} mandou ${def(c).nome} para o banco.`);
        });
        break;
      case 'reciclar':
        sel.forEach((o) => j.descarte.push(tirar(j.mao, o.uid)));
        if (sel.length) log(state, ji, `${j.nome} trocou ${sel.length} carta(s) da mão.`);
        sacar(state, ji, sel.length);
        break;
      case 'bancoEntra':
        if (sel.length) {
          const c = tirar(j.banco, sel[0].uid);
          j.mao.push(c);
          log(state, ji, `${j.nome} trouxe ${def(c).nome} do banco.`);
          state.fila.unshift({ e: 'bancoSai', entrou: c.uid });
        }
        break;
      case 'bancoSai': {
        const c = tirar(j.mao, sel[0].uid);
        j.banco.push(c);
        log(state, ji, `${j.nome} mandou ${def(c).nome} para o banco.`);
        break;
      }
      case 'substituirCampo': {
        const c = tirar(j.campo, sel[0].uid);
        j.descarte.push(c);
        log(state, ji, `${def(c).nome} saiu do campo de ${j.nome}.`);
        break;
      }
      case 'escolha':
        state.fila.unshift(...p.efeito.opcoes[Number(sel[0].id)].efeitos);
        break;
      case 'ataque':
        atacar(state, state.jogadores.findIndex((x) => x.id === sel[0].id), p.efeito);
        break;
      case 'ganhar':
        if (sel.length) {
          const id = sel[0].id;
          let c;
          if (id[0] === 'j') {
            const i = Number(id.slice(1));
            c = state.janela[i];
            state.janela[i] = null;
          } else c = inst(state, sel[0].cardId);
          j.descarte.push(c);
          log(state, ji, `${j.nome} levou ${def(c).nome} de graça.`);
          state.fila.unshift(...(def(c).aoComprar || []));
        }
        break;
    }
    return null;
  }

  /* ---------- ações ---------- */

  function jogar(state, uid) {
    const ji = state.ativo;
    const j = state.jogadores[ji];
    const c = j.mao.find((x) => x.uid === uid);
    if (!c) return 'Essa carta não está na mão.';
    const d = def(c);
    if (d.tipo === 'resultado') return 'Resultado não se joga: fica na mão até o fim do turno.';
    tirar(j.mao, uid);
    j.torcida += d.torcida;
    if (!j.tiposJogados.includes(d.tipo)) {
      j.torcida += soma(j, 'torcidaPorTipo', (x) => x.tipo === d.tipo);
      j.tiposJogados.push(d.tipo);
    }
    log(state, ji, `${j.nome} jogou ${d.nome}.`);
    if (d.tipo === 'lesao') {
      j.descarte.push(c);
      marcar(state, ji, 1);
    } else if (d.tipo === 'jogador') {
      j.campo.push(c);
      if (j.campo.length > 3) state.fila.push({ e: 'substituirCampo' });
      state.fila.push({ e: 'entrar', uid: c.uid });
    } else if (d.tipo === 'formacao') {
      if (j.formacao) j.descarte.push(j.formacao);
      j.formacao = c;
      state.fila.push({ e: 'entrar', uid: c.uid });
    } else {
      j.mesa.push(c);
      state.fila.push(...d.efeitos);
    }
    return null;
  }

  function comprar(state, a) {
    const ji = state.ativo;
    const j = state.jogadores[ji];
    let cardId;
    if (a.origem === 'janela') {
      if (!state.janela[a.index]) return 'Vaga vazia na Janela.';
      cardId = state.janela[a.index].id;
    } else if (a.origem === 'reserva') {
      if (!VPF.cards.RESERVA.includes(a.cardId)) return 'Essa carta não está no Mercado fixo.';
      cardId = a.cardId;
    } else return 'Origem inválida.';
    const d = defs()[cardId];
    const preco = custo(state, cardId, ji);
    if (j.torcida < preco) return 'Torcida insuficiente.';
    if (d.tipo === 'resultado' && j.comprouResultado) return 'Só 1 Resultado por turno.';
    j.torcida -= preco;
    let c;
    if (a.origem === 'janela') {
      c = state.janela[a.index];
      state.janela[a.index] = null;
    } else c = inst(state, cardId);
    j.descarte.push(c);
    log(state, ji, `${j.nome} contratou ${d.nome} por ${preco}.`);
    state.fila.push(...(d.aoComprar || []));
    if (d.tipo === 'resultado') {
      j.comprouResultado = true;
      pontuou(state, ji, VPF.progress.addResultado(state.prog, j.id, d.resultado));
    }
    return null;
  }

  function trocarJanela(state, index) {
    const j = state.jogadores[state.ativo];
    const velha = state.janela[index];
    if (!velha) return 'Vaga vazia na Janela.';
    if (j.trocouJanela) return 'A Janela só pode ser trocada 1 vez por turno.';
    const preco = custoTroca(j);
    if (preco && j.torcida < preco) return 'Torcida insuficiente.';
    j.torcida -= preco;
    j.trocouJanela = true;
    state.janela[index] = revelar(state);
    state.janelaDescarte.push(velha);
    log(state, state.ativo, `${j.nome} trocou ${def(velha).nome} na Janela.`);
    return null;
  }

  /* ---------- turnos ---------- */

  function iniciarTurno(state) {
    const ji = state.ativo;
    const j = state.jogadores[ji];
    j.imuneUsado = false;
    let ganho = 0;
    let perda = 0;
    const atk = j.ataquePendente;
    j.ataquePendente = null;
    if (atk && atk.e === 'ataqueTorcida') perda = atk.v;
    if (atk && atk.e === 'ataqueDescarte') {
      for (let i = 0; i < atk.v; i++) {
        const alvos = j.mao.filter(obrigatoria);
        if (!alvos.length) break;
        const c = tirar(j.mao, alvos[Math.floor(rand(state) * alvos.length)].uid);
        j.descarte.push(c);
        log(state, ji, `"Toma essa!": ${j.nome} perdeu ${def(c).nome} da mão.`);
      }
    }
    const cura = soma(j, 'curaTurno');
    j.marcas = Math.max(0, j.marcas - cura);
    ganho += soma(j, 'torcidaTurno');
    if (VPF.progress.lanterna(state.prog) === j.id) ganho += 1;
    if (j.retaFinal) ganho += 1;
    if (state.rodada === 1) {
      const n = state.jogadores.length;
      ganho += BONUS_INICIAL[(ji - state.primeiro + n) % n] || 0;
    }
    // A perda vira dívida: pode ficar negativa e é paga pelas cartas jogadas neste turno.
    j.torcida = ganho - perda;
    if (perda) log(state, ji, `"Toma essa!": ${j.nome} começa com −${perda} de torcida.`);
  }

  function encerrar(state) {
    const ji = state.ativo;
    const j = state.jogadores[ji];
    if (j.mao.some(obrigatoria)) return 'Jogue todas as cartas antes de encerrar (só a Lesão pode ficar).';
    j.descarte.push(...j.mesa.splice(0));
    const ficam = j.mao.filter((c) => c.id === 'lesao');
    j.descarte.push(...j.mao.filter((c) => c.id !== 'lesao'));
    j.mao = ficam;
    sacar(state, ji, Math.max(0, MAO + soma(j, 'cartaExtra') - j.mao.length));
    j.torcida = 0;
    j.comprouResultado = false;
    j.trocouJanela = false;
    j.tiposJogados = [];
    state.janela = state.janela.map((c) => c || revelar(state));
    state.ativo = (ji + 1) % state.jogadores.length;
    if (state.ativo === state.primeiro) {
      if (state.rodada >= ULTIMA_RODADA) {
        log(state, ji, `Fim do campeonato: ${ULTIMA_RODADA} rodadas disputadas.`);
        encerrarCampeonato(state);
        return null;
      }
      state.rodada += 1;
    }
    iniciarTurno(state);
    return null;
  }

  function createGame({ jogadores, seed }) {
    const semente = seed === undefined ? 1 : seed;
    const state = {
      seed: semente, rng: (Number(semente) >>> 0) || 1, ultimoUid: 0,
      rodada: 1, ativo: 0, primeiro: 0, jogadores: [], janela: [], janelaBaralho: [],
      janelaDescarte: [], prog: null, pendente: null, fila: [], fim: false, log: []
    };
    state.jogadores = jogadores.map((cfg, i) => {
      const baralho = [];
      VPF.cards.INICIAL.forEach(({ id, qtd }) => {
        for (let k = 0; k < qtd; k++) baralho.push(inst(state, id));
      });
      return {
        id: 'p' + i, nome: cfg.nome, timeId: cfg.timeId, bot: !!cfg.bot, perfil: cfg.perfil || 'equilibrado',
        baralho: embaralhar(state, baralho), mao: [], mesa: [], descarte: [], banco: [],
        campo: [], formacao: null, torcida: 0, marcas: 0, ataquePendente: null,
        comprouResultado: false, trocouJanela: false, retaFinal: false,
        imuneUsado: false, tiposJogados: []
      };
    });
    state.prog = VPF.progress.create(state.jogadores.map((j) => j.id), semente);
    state.jogadores.forEach((_, i) => sacar(state, i, MAO));

    const todas = [];
    VPF.cards.JANELA.forEach(({ id, qtd }) => {
      for (let k = 0; k < qtd; k++) todas.push(inst(state, id));
    });
    const baratas = () => todas.slice(-8).filter((c) => def(c).custo <= 4).length;
    do embaralhar(state, todas); while (baratas() < 3);
    state.janela = todas.splice(-8);
    state.janelaBaralho = todas;

    state.primeiro = state.ativo = Math.floor(rand(state) * state.jogadores.length);
    log(state, state.ativo, `${state.jogadores[state.ativo].nome} dá a saída.`);
    iniciarTurno(state);
    return state;
  }

  function apply(state, action) {
    const falha = (erro) => ({ ok: false, erro });
    if (state.fim) return falha('O campeonato já acabou.');
    if (!action) return falha('Ação vazia.');
    if (state.pendente && action.type !== 'escolher') return falha('Resolva a escolha primeiro.');
    let erro;
    switch (action.type) {
      case 'jogar': erro = jogar(state, action.uid); break;
      case 'comprar': erro = comprar(state, action); break;
      case 'trocarJanela': erro = trocarJanela(state, action.index); break;
      case 'escolher': erro = resolver(state, action.ids); break;
      case 'encerrar': erro = encerrar(state); break;
      default: erro = 'Ação desconhecida.';
    }
    if (erro) return falha(erro);
    avancar(state);
    return { ok: true };
  }

  function legalActions(state) {
    if (state.fim || state.pendente) return [];
    const ji = state.ativo;
    const j = state.jogadores[ji];
    const acoes = j.mao.filter((c) => def(c).tipo !== 'resultado').map((c) => ({ type: 'jogar', uid: c.uid }));
    const pode = (id) => j.torcida >= custo(state, id, ji) &&
      !(defs()[id].tipo === 'resultado' && j.comprouResultado);
    state.janela.forEach((c, index) => {
      if (c && pode(c.id)) acoes.push({ type: 'comprar', origem: 'janela', index });
    });
    VPF.cards.RESERVA.filter(pode).forEach((cardId) => acoes.push({ type: 'comprar', origem: 'reserva', cardId }));
    if (!j.trocouJanela && (!custoTroca(j) || j.torcida >= custoTroca(j))) {
      state.janela.forEach((c, index) => { if (c) acoes.push({ type: 'trocarJanela', index }); });
    }
    if (!j.mao.some(obrigatoria)) acoes.push({ type: 'encerrar' });
    return acoes;
  }

  VPF.engine = {
    ULTIMA_RODADA, createGame, apply, legalActions, custo, vagasBanco,
    custoTroca: (state, ji) => custoTroca(state.jogadores[ji])
  };
})(globalThis);
