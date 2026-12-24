/* Vem pro Fut: regras do jogo. Contrato: design/CONTRATO.md. Estado é JSON puro. */
(function (root) {
  const VPF = (root.VPF = root.VPF || {});

  const ULTIMA_RODADA = 30;
  const MAO = 5;
  const BANCO = 4;
  const BONUS_INICIAL = [0, 1, 2, 3];
  const TETO_PONTOS = 3; // pontos avulsos (sem Resultado) por turno
  const TETO_PERDA = 4; // torcida perdida por "Toma essa!" num turno
  const TETO_DESCARTE = 2;
  const TIPOS_APOSTA = [['drible', 'Drible'], ['tecnico', 'Ação do Técnico'], ['ataque', 'Toma essa!'], ['outro', 'Outro tipo']];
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

  // Registro estruturado para a tela (formato em design/CONTRATO.md). Só leva o que é público.
  function evento(state, ji, tipo, extra) {
    state.eventos.push(Object.assign({ n: state.eventos.length + 1, rodada: state.rodada, jogador: ji, tipo }, extra));
  }

  const eLesao = (c) => def(c).tipo === 'lesao';
  // Cartas do jogador que circulam (campo, formação e banco ficam de fora).
  const circulando = (j) => [].concat(j.baralho, j.mao, j.mesa, j.descarte);
  const emCampo = (j) => j.campo.filter((c) => !j.suspensos.includes(c.uid));

  /* ---------- consultas ---------- */

  function condicao(j, se) {
    if (!se) return true;
    if (se.setor) return emCampo(j).some((c) => def(c).setor === se.setor);
    if (se.formacao) return !!j.formacao;
    if (se.marcasMin) return j.marcas >= se.marcasMin;
    if (se.lesaoNaMao) return j.mao.some(eLesao);
    if (se.cartasMin) return circulando(j).length >= se.cartasMin;
    if (se.cartasMax) return circulando(j).length <= se.cartasMax;
    if (se.jogadoresMin) return emCampo(j).length >= se.jogadoresMin;
    if (se.jogadasMin) return j.jogadas >= se.jogadasMin;
    if (se.sofridosMin) return j.sofridos >= se.sofridosMin;
    if (se.semResultado) return !circulando(j).some((c) => def(c).tipo === 'resultado');
    return true;
  }

  // Passivos ativos do jogador (time, campo e formação) de um dado tipo.
  function passivos(j, p) {
    const fontes = [time(j).passivo];
    emCampo(j).forEach((c) => fontes.push(def(c).passivo || []));
    if (j.formacao && !j.suspensos.includes(j.formacao.uid)) fontes.push(def(j.formacao).passivo || []);
    return fontes.flat().filter((x) => x.p === p && condicao(j, x.se));
  }
  const soma = (j, p, filtro) =>
    passivos(j, p).filter(filtro || (() => true)).reduce((s, x) => s + x.v, 0);

  // origem 'janela' soma a sobretaxa do Atravessador.
  function custo(state, cardId, ji, origem) {
    const d = defs()[cardId];
    if (!d.custo) return 0;
    const j = state.jogadores[ji];
    const base = Math.max(1, d.custo - soma(j, 'desconto', (x) => x.tipo === d.tipo));
    return base + (origem === 'janela' ? j.sobretaxa : 0);
  }

  function vagasBanco(state, ji) {
    const j = state.jogadores[ji];
    return {
      usadas: j.banco.filter((c) => !eLesao(c)).length,
      total: BANCO + soma(j, 'vagaBanco')
    };
  }
  const vagasLivres = (state, ji) => {
    const v = vagasBanco(state, ji);
    return Math.max(0, v.total - v.usadas);
  };

  const custoTroca = (j) => (passivos(j, 'trocaGratis').length ? 0 : 1);
  const obrigatoria = (c) => !eLesao(c) && def(c).tipo !== 'resultado';

  /* ---------- movimentos básicos ---------- */

  // Baralho vazio: embaralha o descarte. Devolve false se não há de onde tirar.
  function reabastecer(state, ji) {
    const j = state.jogadores[ji];
    if (j.baralho.length) return true;
    if (!j.descarte.length) {
      log(state, ji, `${j.nome}: sem cartas para comprar.`);
      evento(state, ji, 'semCartas');
      return false;
    }
    j.baralho = embaralhar(state, j.descarte.splice(0));
    log(state, ji, `${j.nome} embaralhou o descarte.`);
    evento(state, ji, 'embaralhou', { v: j.baralho.length });
    return true;
  }

  function sacar(state, ji, n) {
    const j = state.jogadores[ji];
    for (let i = 0; i < n; i++) {
      if (!reabastecer(state, ji)) return;
      j.mao.push(j.baralho.pop());
    }
  }

  function tirar(lista, uid) {
    const i = lista.findIndex((c) => c.uid === uid);
    return i < 0 ? null : lista.splice(i, 1)[0];
  }

  // Cada vaga da Janela tem a própria pilha (vitrine) e o próprio descarte.
  function revelar(state, i) {
    const pilha = state.janelaBaralho[i];
    if (!pilha.length && state.janelaDescarte[i].length) {
      pilha.push(...embaralhar(state, state.janelaDescarte[i].splice(0)));
      log(state, state.ativo, `A vitrine ${VPF.cards.VITRINES[i]} foi reembaralhada.`);
    }
    if (!pilha.length) {
      log(state, state.ativo, `A vitrine ${VPF.cards.VITRINES[i]} ficou sem cartas para comprar.`);
      return null;
    }
    return pilha.pop();
  }

  // 5ª marca: sorteia uma carta (menos Resultados) para o banco.
  function lesaoGrave(state, ji) {
    const j = state.jogadores[ji];
    const fontes = [j.baralho, j.descarte, j.mao];
    const pool = [];
    fontes.forEach((f) => f.forEach((c) => { if (def(c).tipo !== 'resultado') pool.push([f, c]); }));
    if (!pool.length) return;
    const [fonte, carta] = pool[Math.floor(rand(state) * pool.length)];
    if (!eLesao(carta) && !vagasLivres(state, ji)) {
      log(state, ji, `5ª marca (${j.nome}): banco cheio, ninguém sai.`);
      return;
    }
    j.banco.push(tirar(fonte, carta.uid));
    if (!eLesao(carta)) VPF.progress.registrarGrave(state.prog, j.id);
    log(state, ji, `5ª marca (${j.nome}): ${def(carta).nome} vai para o banco de reserva.`);
    evento(state, ji, 'grave', { cardId: carta.id });
  }

  function marcar(state, ji, v) {
    const j = state.jogadores[ji];
    if (!v) return;
    VPF.progress.registrarMarcas(state.prog, j.id, v);
    j.marcas += v;
    evento(state, ji, 'marca', { v });
    if (j.marcas >= 5) {
      j.marcas = 0;
      lesaoGrave(state, ji);
    }
  }

  function paraOBanco(state, ji, c) {
    const j = state.jogadores[ji];
    j.banco.push(c);
    log(state, ji, `${j.nome} mandou ${def(c).nome} para o banco.`);
    evento(state, ji, 'banco', { cardId: c.id });
  }

  // Lesão do departamento médico: vai para o descarte; a pilha é finita.
  function darLesao(state, ji, id) {
    const j = state.jogadores[ji];
    if (!state.lesoesPilha[id]) {
      log(state, ji, `O departamento médico não tem mais ${defs()[id].nome}.`);
      return false;
    }
    state.lesoesPilha[id] -= 1;
    j.descarte.push(inst(state, id));
    log(state, ji, `${j.nome} ganhou ${defs()[id].nome}.`);
    evento(state, ji, 'lesao', { cardId: id });
    return true;
  }

  // Pontos avulsos, sem gols: teto por turno.
  function pontoAvulso(state, ji, v) {
    const j = state.jogadores[ji];
    const ganho = Math.min(v, TETO_PONTOS - j.pontosTurno);
    if (ganho <= 0) {
      log(state, ji, `${j.nome} já fez ${TETO_PONTOS} pontos avulsos neste turno.`);
      return;
    }
    j.pontosTurno += ganho;
    log(state, ji, `${j.nome} ganhou ${ganho} ponto(s) no campeonato.`);
    evento(state, ji, 'ponto', { v: ganho });
    pontuou(state, ji, VPF.progress.addPontos(state.prog, j.id, ganho));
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
      evento(state, ji, 'marco', { marco: m });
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

  // Quem pode levar este ataque: no máximo 1 pendente de cada rival e nunca duas cartas iguais.
  function alvoValido(state, i, ef) {
    const a = state.jogadores[i];
    if (i === state.ativo) return false;
    if (a.ataques.some((x) => x.de === state.ativo || x.cardId === ef.cardId)) return false;
    if (ef.e === 'ataqueSuspende') return a.campo.length > 0 || !!a.formacao;
    if (ef.e === 'ataqueTopo') return a.baralho.length + a.descarte.length > 0;
    if (ef.e === 'ataqueLesao') return state.lesoesPilha[ef.id] > 0;
    return true;
  }

  const PERGUNTA = {
    ataqueTorcida: (ef) => `Quem começa o turno com −${ef.v} de torcida?`,
    ataqueDescarte: (ef) => `Quem descarta ${ef.v} carta(s) no próximo turno?`,
    ataquePreco: (ef) => `Quem paga +${ef.v} na próxima compra da Janela?`,
    ataqueSuspende: () => 'Quem fica com um craque (ou a formação) suspenso?',
    ataqueTopo: () => 'Quem perde a melhor carta do topo do baralho?',
    ataqueLesao: (ef) => `Quem ganha ${defs()[ef.id].nome}?`,
    emprestar: () => 'Quem recebe o seu perna de pau?'
  };

  function pedirAlvo(state, ef) {
    const opcoes = state.jogadores
      .map((a, i) => ({ a, i }))
      .filter(({ i }) => alvoValido(state, i, ef))
      .map(({ a }) => ({ id: a.id, rotulo: a.nome }));
    if (opcoes.length) pedir(state, 'alvo', 'ataque', PERGUNTA[ef.e](ef), opcoes, 1, 1, { efeito: ef });
    else log(state, state.ativo, `"${defs()[ef.cardId].nome}" não tinha em quem pegar: o ataque se perdeu.`);
  }

  function atacar(state, alvoIdx, ef) {
    const eu = state.jogadores[state.ativo];
    const alvo = state.jogadores[alvoIdx];
    const carta = defs()[ef.cardId];
    const dados = { cardId: ef.cardId, alvo: alvoIdx };
    if (!alvo.imuneUsado && passivos(alvo, 'imune').length) {
      alvo.imuneUsado = true;
      log(state, state.ativo, `${alvo.nome} estava imune: o ataque de ${eu.nome} não pegou.`);
      evento(state, state.ativo, 'anulado', dados);
      return;
    }
    if (!alvo.varUsado && alvo.mao.some((c) => def(c).reacao)) {
      alvo.varUsado = true;
      log(state, state.ativo, `${alvo.nome} chamou o VAR: o ataque de ${eu.nome} foi anulado.`);
      evento(state, state.ativo, 'anulado', Object.assign({ var: true }, dados));
      return;
    }
    VPF.progress.registrarAtaque(state.prog, eu.id, alvo.id);
    const reg = { cardId: ef.cardId, e: ef.e, v: ef.v || 0, de: state.ativo };
    alvo.ataques.push(reg);
    log(state, state.ativo, `${eu.nome} mandou "${carta.nome}" em ${alvo.nome}.`);
    evento(state, state.ativo, 'ataque', dados);
    if (ef.e === 'ataqueLesao') {
      darLesao(state, alvoIdx, ef.id);
    } else if (ef.e === 'ataqueTopo') {
      const vistas = [];
      for (let i = 0; i < ef.v && reabastecer(state, alvoIdx); i++) vistas.push(alvo.baralho.pop());
      const boas = vistas.filter((c) => !eLesao(c)).sort((a, b) => def(b).custo - def(a).custo);
      const fora = boas[0];
      if (fora) {
        alvo.descarte.push(fora);
        log(state, alvoIdx, `${alvo.nome} teve ${def(fora).nome} descartado do topo.`);
        evento(state, alvoIdx, 'descartou', { cardId: fora.id });
      }
      vistas.filter((c) => c !== fora).reverse().forEach((c) => alvo.baralho.push(c));
    } else if (ef.e === 'emprestar') {
      const c = tirar(eu.mao, ef.uid);
      if (c) {
        alvo.descarte.push(c);
        log(state, state.ativo, `${eu.nome} emprestou ${def(c).nome} para ${alvo.nome}.`);
      }
    }
  }

  // Joga a carta do topo do baralho na hora, com bônus de torcida.
  function jogarDoTopo(state) {
    const ji = state.ativo;
    const j = state.jogadores[ji];
    if (!reabastecer(state, ji)) return;
    const c = j.baralho.pop();
    log(state, ji, `${j.nome} virou ${def(c).nome} do topo do baralho.`);
    evento(state, ji, 'topo', { cardId: c.id });
    j.mao.push(c);
    if (def(c).tipo === 'resultado') return;
    j.torcida += soma(j, 'bonusTopo');
    state.fila.unshift(...baixar(state, c));
  }

  function executar(state, ef) {
    const ji = state.ativo;
    const j = state.jogadores[ji];
    if (!condicao(j, ef.se)) return;
    switch (ef.e) {
      case 'torcida': {
        if (!ef.por) { j.torcida += ef.v; break; }
        const n = ef.por === 'jogadores' ? emCampo(j).length
          : ef.por === 'sofridos' ? j.sofridos
            : Math.floor(Math.max(0, circulando(j).length - 10) / 4);
        const ganho = Math.min(ef.max, n * ef.v);
        if (ganho) j.torcida += ganho;
        break;
      }
      case 'comprarCartas': sacar(state, ji, ef.v); break;
      case 'marca': marcar(state, ji, ef.v); break;
      case 'curar': j.marcas = Math.max(0, j.marcas - ef.v); break;
      case 'ponto': pontoAvulso(state, ji, ef.v); break;
      case 'ganharLesao': darLesao(state, ji, ef.id); break;
      case 'jogarTopo':
        if (ef.v > 1) state.fila.unshift({ e: 'jogarTopo', v: ef.v - 1 });
        jogarDoTopo(state);
        break;
      case 'apostar':
        if (reabastecer(state, ji)) {
          pedir(state, 'opcao', 'apostar', 'Qual é o tipo da carta do topo do seu baralho?',
            TIPOS_APOSTA.map(([id, rotulo]) => ({ id, rotulo })), 1, 1);
        }
        break;
      case 'queimar': {
        const serve = (c) => def(c).tipo !== 'resultado' &&
          (ef.filtro === 'lesao' ? eLesao(c) : ef.filtro === 'inicial' ? !def(c).custo : true);
        const de = (lista, onde) => lista.filter(serve).map((c) => opcaoCarta(c, onde));
        const opcoes = ef.onde === 'mao' ? de(j.mao, 'mão')
          : de(j.mao, 'mão').concat(de(j.descarte, 'descarte'), de(j.banco, 'banco'));
        const max = Math.min(ef.v, opcoes.length);
        if (max) pedir(state, 'cartas', 'queimar', `Queime até ${max} carta(s): elas saem do jogo.`, opcoes, 0, max, { efeito: ef });
        break;
      }
      case 'emprestar': {
        const opcoes = j.mao.filter((c) => !def(c).custo).map((c) => opcaoCarta(c, 'mão'));
        if (opcoes.length) {
          pedir(state, 'cartas', 'emprestar', 'Qual carta de custo 0 você quer passar a um rival? (opcional)',
            opcoes, 0, 1, { efeito: ef });
        }
        break;
      }
      case 'paraBanco': {
        const livres = vagasLivres(state, ji);
        const cabe = (c) => def(c).tipo !== 'resultado' && (eLesao(c) || livres > 0);
        const opcoes = j.mao.filter(cabe).map((c) => opcaoCarta(c, 'mão'))
          .concat(j.descarte.filter(cabe).map((c) => opcaoCarta(c, 'descarte')));
        const lesoes = opcoes.filter((o) => defs()[o.cardId].tipo === 'lesao').length;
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
          (eLesao(c) || livres + (eLesao(b) ? 0 : 1) > 0)));
        if (volta.length) {
          pedir(state, 'cartas', 'bancoEntra', 'Quem volta do banco para a sua mão? (opcional)',
            volta.map((c) => opcaoCarta(c, 'banco')), 0, 1);
        }
        break;
      }
      case 'bancoSai': { // passo interno da troca
        const livres = vagasLivres(state, ji);
        const opcoes = j.mao
          .filter((c) => c.uid !== ef.entrou && def(c).tipo !== 'resultado' && (eLesao(c) || livres > 0))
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
      case 'ataquePreco':
      case 'ataqueSuspende':
      case 'ataqueTopo':
      case 'ataqueLesao':
      case 'emprestarAlvo':
        pedirAlvo(state, ef.e === 'emprestarAlvo' ? Object.assign({}, ef, { e: 'emprestar' }) : ef);
        break;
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
    if (p.motivo === 'paraBanco' && sel.filter((o) => defs()[o.cardId].tipo !== 'lesao').length > vagasLivres(state, ji)) {
      return 'O banco não tem vaga para tudo isso.';
    }
    state.pendente = null;
    switch (p.motivo) {
      case 'paraBanco':
        sel.forEach((o) => {
          const c = tirar(j.mao, o.uid) || tirar(j.descarte, o.uid);
          if (!c) return;
          paraOBanco(state, ji, c);
        });
        break;
      case 'queimar':
        sel.forEach((o) => {
          const c = tirar(j.mao, o.uid) || tirar(j.descarte, o.uid) || tirar(j.banco, o.uid);
          if (!c) return;
          if (eLesao(c)) state.lesoesPilha[c.id] += 1;
          else state.queimadas.push(c);
          log(state, ji, `${j.nome} queimou ${def(c).nome}: saiu do jogo.`);
          evento(state, ji, 'queimou', { cardId: c.id });
          if (p.efeito.rende) j.torcida += Math.min(5, def(c).custo + 1);
        });
        break;
      case 'emprestar':
        if (sel.length) state.fila.unshift({ e: 'emprestarAlvo', uid: sel[0].uid, cardId: p.efeito.cardId });
        break;
      case 'apostar': {
        const c = j.baralho.pop();
        if (!c) break;
        const tipo = def(c).tipo;
        const chute = sel[0].id;
        const acertou = chute === 'outro' ? !TIPOS_APOSTA.some(([t]) => t === tipo) : chute === tipo;
        (acertou ? j.mao : j.descarte).push(c);
        if (acertou) j.torcida += 3;
        log(state, ji, `${j.nome} ${acertou ? 'acertou' : 'errou'} o palpite: era ${def(c).nome}.`);
        evento(state, ji, 'aposta', { cardId: c.id, acertou });
        break;
      }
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
        paraOBanco(state, ji, tirar(j.mao, sel[0].uid));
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
          evento(state, ji, 'ganhou', { cardId: c.id });
          state.fila.unshift(...(def(c).aoComprar || []));
        }
        break;
    }
    return null;
  }

  /* ---------- ações ---------- */

  // Tira a carta da mão e a põe em jogo; devolve os efeitos a enfileirar.
  function baixar(state, c) {
    const ji = state.ativo;
    const j = state.jogadores[ji];
    const d = def(c);
    tirar(j.mao, c.uid);
    j.torcida += d.torcida;
    j.jogadas += 1;
    if (!j.tiposJogados.includes(d.tipo)) {
      j.torcida += soma(j, 'torcidaPorTipo', (x) => x.tipo === d.tipo);
      j.tiposJogados.push(d.tipo);
    }
    log(state, ji, `${j.nome} jogou ${d.nome}.`);
    evento(state, ji, 'jogou', { cardId: c.id });
    if (d.tipo === 'lesao') {
      if (d.destino === 'banco') paraOBanco(state, ji, c);
      else j.descarte.push(c);
      marcar(state, ji, d.marcas);
      return [];
    }
    if (d.tipo === 'jogador') {
      j.campo.push(c);
      const entra = { e: 'entrar', uid: c.uid };
      return j.campo.length > 3 ? [{ e: 'substituirCampo' }, entra] : [entra];
    }
    if (d.tipo === 'formacao') {
      if (j.formacao) j.descarte.push(j.formacao);
      j.formacao = c;
      return [{ e: 'entrar', uid: c.uid }];
    }
    j.mesa.push(c);
    // os ataques lembram de qual carta vieram (limite de 1 carta igual por vítima)
    return d.efeitos.map((e) => (/^(ataque|emprestar)/.test(e.e) ? Object.assign({ cardId: c.id }, e) : e));
  }

  function jogar(state, uid) {
    const j = state.jogadores[state.ativo];
    const c = j.mao.find((x) => x.uid === uid);
    if (!c) return 'Essa carta não está na mão.';
    if (def(c).tipo === 'resultado') return 'Resultado não se joga: fica na mão até o fim do turno.';
    state.fila.push(...baixar(state, c));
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
    const preco = custo(state, cardId, ji, a.origem);
    if (j.torcida < preco) return 'Torcida insuficiente.';
    if (d.tipo === 'resultado' && j.comprouResultado) return 'Só 1 Resultado por turno.';
    j.torcida -= preco;
    let c;
    if (a.origem === 'janela') {
      c = state.janela[a.index];
      state.janela[a.index] = null;
      j.sobretaxa = 0;
    } else c = inst(state, cardId);
    j.descarte.push(c);
    log(state, ji, `${j.nome} contratou ${d.nome} por ${preco}.`);
    evento(state, ji, 'comprou', { cardId, v: preco, origem: a.origem });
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
    state.janela[index] = revelar(state, index);
    state.janelaDescarte[index].push(velha);
    log(state, state.ativo, `${j.nome} trocou ${def(velha).nome} na Janela.`);
    evento(state, state.ativo, 'trocouJanela', { cardId: velha.id });
    return null;
  }

  /* ---------- turnos ---------- */

  function iniciarTurno(state) {
    const ji = state.ativo;
    const j = state.jogadores[ji];
    j.imuneUsado = false;
    j.varUsado = false;
    j.pontosTurno = 0;
    j.jogadas = 0;
    j.suspensos = [];
    j.sobretaxa = 0;
    evento(state, ji, 'turno');

    const sofridos = j.ataques.splice(0);
    j.sofridos = sofridos.length;
    const total = (e) => sofridos.filter((a) => a.e === e).reduce((s, a) => s + a.v, 0);
    sofridos.filter((a) => a.e === 'ataqueSuspende').forEach(() => {
      const livre = (c) => c && !j.suspensos.includes(c.uid);
      const craque = j.campo.filter(livre).sort((a, b) => def(b).custo - def(a).custo || a.uid - b.uid)[0];
      const alvo = craque || (livre(j.formacao) ? j.formacao : null);
      if (!alvo) return;
      j.suspensos.push(alvo.uid);
      log(state, ji, `"Toma essa!": ${def(alvo).nome} de ${j.nome} está suspenso neste turno.`);
    });
    j.sobretaxa = Math.min(TETO_PERDA, total('ataquePreco'));
    const perda = Math.min(TETO_PERDA, total('ataqueTorcida'));
    const descartes = Math.min(TETO_DESCARTE, total('ataqueDescarte'));
    for (let i = 0; i < descartes; i++) {
      const alvos = j.mao.filter(obrigatoria);
      if (!alvos.length) break;
      const c = tirar(j.mao, alvos[Math.floor(rand(state) * alvos.length)].uid);
      j.descarte.push(c);
      log(state, ji, `"Toma essa!": ${j.nome} perdeu ${def(c).nome} da mão.`);
      evento(state, ji, 'descartou', { cardId: c.id });
    }

    j.marcas = Math.max(0, j.marcas - soma(j, 'curaTurno'));
    let ganho = soma(j, 'torcidaTurno');
    if (VPF.progress.lanterna(state.prog) === j.id) ganho += 1;
    if (j.retaFinal) ganho += 1;
    if (state.rodada === 1) {
      const n = state.jogadores.length;
      ganho += BONUS_INICIAL[(ji - state.primeiro + n) % n] || 0;
    }
    // A perda vira dívida: pode ficar negativa e é paga pelas cartas jogadas neste turno.
    j.torcida = ganho - perda;
    if (perda) log(state, ji, `"Toma essa!": ${j.nome} começa com −${perda} de torcida.`);
    if (j.sofridos) evento(state, ji, 'sofreu', { v: j.sofridos });

    passivos(j, 'compraPorSofrido').forEach((p) => {
      const n = Math.min(p.max, j.sofridos * p.v);
      if (n) sacar(state, ji, n);
    });
    const pontos = soma(j, 'pontoTurno');
    if (pontos) pontoAvulso(state, ji, pontos);
  }

  function encerrar(state) {
    const ji = state.ativo;
    const j = state.jogadores[ji];
    if (j.mao.some(obrigatoria)) return 'Jogue todas as cartas antes de encerrar (só a Lesão pode ficar).';
    j.descarte.push(...j.mesa.splice(0));
    const ficam = j.mao.filter(eLesao);
    j.descarte.push(...j.mao.filter((c) => !eLesao(c)));
    j.mao = ficam;
    sacar(state, ji, Math.max(0, MAO + soma(j, 'cartaExtra') - j.mao.length));
    j.torcida = 0;
    j.comprouResultado = false;
    j.trocouJanela = false;
    j.tiposJogados = [];
    j.jogadas = 0;
    j.suspensos = [];
    j.sobretaxa = 0;
    state.janela = state.janela.map((c, i) => c || revelar(state, i));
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
      janelaDescarte: [], lesoesPilha: Object.assign({}, VPF.cards.LESOES), queimadas: [],
      prog: null, pendente: null, fila: [], fim: false, log: [], eventos: []
    };
    state.jogadores = jogadores.map((cfg, i) => {
      const baralho = [];
      VPF.cards.INICIAL.forEach(({ id, qtd }) => {
        for (let k = 0; k < qtd; k++) baralho.push(inst(state, id));
      });
      return {
        id: 'p' + i, nome: cfg.nome, timeId: cfg.timeId, bot: !!cfg.bot, perfil: cfg.perfil || 'equilibrado',
        baralho: embaralhar(state, baralho), mao: [], mesa: [], descarte: [], banco: [],
        campo: [], formacao: null, torcida: 0, marcas: 0, ataques: [], sofridos: 0, suspensos: [],
        sobretaxa: 0, pontosTurno: 0, jogadas: 0, varUsado: false,
        comprouResultado: false, trocouJanela: false, retaFinal: false,
        imuneUsado: false, tiposJogados: []
      };
    });
    state.prog = VPF.progress.create(state.jogadores.map((j) => j.id), semente);
    state.jogadores.forEach((_, i) => sacar(state, i, MAO));

    // Uma pilha por vaga. Na abertura, pelo menos 3 vagas com carta de custo até 4.
    const pilhas = VPF.cards.VITRINES.map(() => []);
    VPF.cards.JANELA.forEach(({ id, qtd }) => {
      for (let k = 0; k < qtd; k++) pilhas[defs()[id].vitrine - 1].push(inst(state, id));
    });
    const baratas = () => pilhas.filter((p) => def(p[p.length - 1]).custo <= 4).length;
    do pilhas.forEach((p) => embaralhar(state, p)); while (baratas() < 3);
    state.janela = pilhas.map((p) => p.pop());
    state.janelaBaralho = pilhas;
    state.janelaDescarte = pilhas.map(() => []);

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
    const pode = (id, origem) => j.torcida >= custo(state, id, ji, origem) &&
      !(defs()[id].tipo === 'resultado' && j.comprouResultado);
    state.janela.forEach((c, index) => {
      if (c && pode(c.id, 'janela')) acoes.push({ type: 'comprar', origem: 'janela', index });
    });
    VPF.cards.RESERVA.filter((id) => pode(id)).forEach((cardId) => acoes.push({ type: 'comprar', origem: 'reserva', cardId }));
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
