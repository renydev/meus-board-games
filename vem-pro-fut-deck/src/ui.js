/* Vem pro Fut: tela. Só conversa com o jogo por VPF.engine e VPF.bots. */
(function (root) {
  const VPF = (root.VPF = root.VPF || {});

  // Uniformes (cor principal, segunda cor, número)
  const UNIFORME = {
    fornalha: ['#1d1d22', '#ffffff'], gaviao: ['#c4202b', '#1d1d22'], almirante: ['#ffffff', '#1d1d22'],
    hercules: ['#ffffff', '#c4202b'], javali: ['#0b6b3f', '#ffffff'], tita: ['#ffffff', '#6b4fa0'],
    tubarao: ['#ffffff', '#2f7fc1']
  };
  const TIPO = {
    drible: 'Drible', jogador: 'Jogador', formacao: 'Formação', tecnico: 'Ação do técnico',
    ataque: 'Toma essa!', resultado: 'Resultado', lesao: 'Lesão'
  };
  const PERFIL = {
    ofensivo: 'corre para os Resultados', equilibrado: 'joga equilibrado', sabotador: 'vive de "Toma essa!"',
    elenco: 'monta elenco cheio', enxuto: 'enxuga o baralho', craques: 'aposta nos craques',
    pontos: 'quer ganhar sem comprar Resultado', roda: 'roda a bola', escuro: 'joga no escuro',
    cascagrossa: 'é casca-grossa: gosta de apanhar'
  };
  const ehLesao = (id) => defs()[id].tipo === 'lesao';
  const jogavel = (c) => !ehLesao(c.id) && defs()[c.id].tipo !== 'resultado';
  const efeitoAtaque = (a) => ({
    ataqueTorcida: `−${a.v} de torcida`, ataqueDescarte: `descartar ${a.v}`, ataquePreco: `+${a.v} na Janela`,
    ataqueSuspende: 'craque ou formação suspensa', ataqueTopo: 'já mexeu no seu baralho',
    ataqueLesao: 'Lesão no descarte', emprestar: 'carta no seu descarte'
  })[a.e];
  const ORDEM_JOGO = { jogador: 0, formacao: 1, tecnico: 2, ataque: 3, drible: 4 };

  let raiz, state = null, timer = null;
  let nomeTimes = {};
  let historico = [];   // um registro por turno (ver palco.js)
  let palco = null;     // encenação em tela
  let geracao = 0;      // muda quando a encenação em curso é abandonada
  const ui = {
    escolhido: 'fornalha', ritmo: 'normal', sel: [], ajuda: false, aviso: '',
    marcaLog: 0, fimFechado: false,
    cena: null,     // 'vivo' (rivais jogando) ou 'replay'; enquanto há cena, você não age
    painel: null    // índice do jogador cujo painel está aberto
  };

  const defs = () => VPF.cards.DEFS;
  const times = () => VPF.cards.TIMES;
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const humano = () => state.jogadores[0];
  const minhaVez = () => state && !state.fim && state.ativo === 0 && !ui.cena;
  const nomeDe = (j) => (j.id === 'p0' ? 'Você' : j.nome);

  function escudo(timeId, classe) {
    const [a, b] = UNIFORME[timeId];
    return `<i class="escudo ${classe || ''}" style="--a:${a};--b:${b}" aria-hidden="true"></i>`;
  }

  /* ---------- cartas ---------- */

  function carta(id, o) {
    o = o || {};
    const d = defs()[id];
    const preco = o.preco === undefined ? d.custo : o.preco;
    const custo = d.custo && !o.semCusto
      ? `<span class="custo${preco < d.custo ? ' barato' : ''}" title="Custo em torcida">${preco}</span>` : '';
    const setor = d.setor ? ` · ${d.setor}` : '';
    const placar = d.resultado
      ? `<span class="placar">${d.resultado.gp}<em>×</em>${d.resultado.gc}</span>` : '';
    const tag = o.acao ? 'button' : 'div';
    const attrs = o.acao
      ? ` type="button" data-act="${o.acao}" data-v="${esc(o.v)}" data-k="${o.acao}-${esc(o.v)}"` : '';
    return `<${tag} data-id="${id}" class="carta t-${d.tipo}${o.classe ? ' ' + o.classe : ''}"${attrs}>
      <span class="faixa">${TIPO[d.tipo]}${setor}</span>${custo}
      <strong>${esc(d.nome)}</strong>${placar}
      <span class="efeito">${VPF.icones.formatar(esc(d.texto))}</span>
      ${d.torcida ? `<span class="grito">${VPF.icones.torcida(d.torcida)}</span>` : ''}
      ${o.rodape ? `<span class="rodape">${o.rodape}</span>` : ''}
    </${tag}>`;
  }

  /* ---------- abertura ---------- */

  function telaInicial() {
    const opcoes = times().map((t) => `
      <button type="button" class="time${ui.escolhido === t.id ? ' on' : ''}" data-act="time" data-v="${t.id}" data-k="time-${t.id}" aria-pressed="${ui.escolhido === t.id}">
        ${escudo(t.id, 'grande')}<strong>${t.nome}</strong><span>${esc(t.texto)}</span>
      </button>`).join('');
    return `<main class="abertura">
      <header class="letreiro"><h1>Vem pro Fut</h1><p>Monte o baralho, chame a torcida e suba no campeonato. Você contra 3 rivais.</p></header>
      <h2>Escolha o seu time</h2>
      <div class="times">${opcoes}</div>
      <div class="linha">
        <button type="button" class="botao principal" data-act="comecar" data-k="comecar">Entrar em campo</button>
        <button type="button" class="botao" data-act="ajuda" data-k="ajuda">Como jogar</button>
      </div>
    </main>${ui.ajuda ? ajuda() : ''}`;
  }

  function ajuda() {
    return `<div class="veu"><section class="folha" role="dialog" aria-label="Como jogar">
      <h2>Como jogar</h2>
      <ol>
        <li><b>Jogue a mão toda.</b> Cada carta dá <b>torcida</b>, o dinheiro do jogo. Só as Lesões podem ficar na mão.</li>
        <li><b>Contrate</b> cartas na Janela de Transferências (8 vagas, uma por estratégia, disputadas pelos 4) ou no Mercado fixo. Elas vão para o seu descarte e voltam em turnos futuros.</li>
        <li><b>Resultados</b> (Empate, Vitória, Goleada) fazem você subir no mapa na hora. Depois só sujam a mão. Máximo de 1 por turno.</li>
        <li><b>Encerre o turno.</b> Torcida que sobrar se perde. Você completa a mão até 5.</li>
      </ol>
      <ul class="legenda">${VPF.icones.legenda()}</ul>
      <p><b>Jogadores</b> ficam em campo (até 3) e dão vantagens. Só há 1 <b>Formação</b>: a nova troca a antiga. <b>"Toma essa!"</b> atrapalha um rival: tira torcida, faz descartar, encarece a Janela, suspende um craque ou manda Lesão. Cada rival só pode ter 1 seu pendente, e nunca 2 cartas iguais. <b>Chama o VAR</b> na mão anula um ataque.</p>
      <p><b>Estratégias</b> (uma por vaga da Janela): elenco cheio, baralho enxuto, só craques, pontos sem Resultado, rodar o baralho, jogar no escuro (virar o topo) e casca-grossa (lucrar apanhando).</p>
      <p><b>Limpar o baralho:</b> mandar ao banco (ocupa vaga; a carta pode voltar) ou <b>queimar</b> (sai do jogo). Quando o baralho acaba, o descarte é embaralhado e vira o novo baralho.</p>
      <p><b>Lesão:</b> jogar dá a torcida e as marcas escritas na carta (há 4 tipos). Na 5ª marca, uma carta sorteada vai para o <b>banco de reserva</b> (4 vagas; Lesão não ocupa vaga). No máximo 3 pontos sem Resultado por turno.</p>
      <p>Quem chegar a <b>${VPF.progress.TOPO} pontos</b> encerra o campeonato. Desempate: vitórias, saldo, gols pró, confronto direto, menos lesões graves, menos marcas, sorteio.</p>
      <button type="button" class="botao principal" data-act="ajuda" data-k="fechar-ajuda">Entendi</button>
    </section></div>`;
  }

  /* ---------- mesa ---------- */

  function placarRivais() {
    const ordem = {};
    VPF.progress.tabela(state.prog).forEach((l) => { ordem[l.id] = l.posicao; });
    return state.jogadores.map((j, i) => {
      const v = VPF.engine.vagasBanco(state, i);
      const p = state.prog.jogadores[j.id];
      const campo = j.campo.concat(j.formacao ? [j.formacao] : []).map((c) => defs()[c.id].nome).join(', ');
      return `<button type="button" class="rival${state.ativo === i && !state.fim ? ' vez' : ''}" data-act="painel" data-v="${i}" data-k="painel-${i}" data-i="${i}" title="Ver o jogo de ${esc(i ? nomeTimes[j.id] : 'você')}">
        ${escudo(j.timeId)}
        <span class="ficha-rival"><strong>${ordem[j.id]}º ${esc(nomeTimes[j.id])}${i === 0 ? ' (você)' : ''}</strong>
        <span><b>${p.pontos}</b> pts · marcas ${j.marcas}/5 · banco ${v.usadas}/${v.total}</span>
        ${i && campo ? `<span class="campo-rival" title="${esc(campo)}">${esc(campo)}</span>` : ''}
        ${i ? `<span class="estilo">${PERFIL[j.perfil]}</span>` : ''}
        ${j.ataques.length ? `<em>Toma essa! pendente (${j.ataques.length})</em>` : ''}
        <span class="ver-jogo">ver jogo ▸</span></span>
      </button>`;
    }).join('');
  }

  function dica() {
    if (state.fim) return 'Campeonato encerrado.';
    if (ui.cena === 'vivo' || state.ativo !== 0) {
      const j = state.jogadores[state.ativo];
      const ult = [...state.log].reverse().find((l) => l.jogador === state.ativo);
      return `<b>Vez do ${esc(j.nome)}.</b> ${ult ? esc(ult.texto) : ''}
        <button type="button" class="botao mini" data-act="pular" data-k="pular">Pular rivais</button>`;
    }
    const j = humano();
    if (state.pendente) return esc(state.pendente.texto);
    const rever = ultimosRivais().length
      ? ' <button type="button" class="botao mini" data-act="rever" data-k="rever">Rever jogada dos rivais</button>' : '';
    const jogaveis = j.mao.filter(jogavel);
    if (jogaveis.length) return '<b>Sua vez.</b> Jogue as cartas: toque em cada uma ou use <b>Jogar tudo</b>.' + rever;
    const compras = VPF.engine.legalActions(state).filter((a) => a.type === 'comprar').length;
    const lesao = j.mao.some((c) => ehLesao(c.id))
      ? ' <b>Lesão</b> é opcional: jogue ou segure.' : '';
    if (compras) return `<b>Você tem ${j.torcida} de torcida.</b> Contrate na Janela ou no Mercado fixo, ou encerre.${lesao}${rever}`;
    return `<b>Nada mais para contratar.</b> Encerre o turno.${lesao}${rever}`;
  }

  function mao() {
    const j = humano();
    if (!j.mao.length) return '<p class="vazio">Mão vazia.</p>';
    return j.mao.map((c) => {
      const res = defs()[c.id].tipo === 'resultado';
      const pode = minhaVez() && !res && !state.pendente;
      return carta(c.id, {
        semCusto: true, acao: pode ? 'jogar' : null, v: c.uid,
        classe: pode ? 'pode' : 'parada',
        rodape: res ? 'sai no fim do turno' : (ehLesao(c.id) && pode ? 'jogar é opcional' : '')
      });
    }).join('');
  }

  function janela() {
    const vez = minhaVez() && !state.pendente;
    const j = humano();
    const troca = VPF.engine.custoTroca(state, 0);
    return state.janela.map((c, i) => {
      const nome = `<small class="vitrine">${VPF.cards.VITRINES[i]}</small>`;
      if (!c) return `<div class="oferta">${nome}<div class="carta vaga">Sem carta por enquanto</div></div>`;
      const preco = VPF.engine.custo(state, c.id, 0, 'janela');
      const compra = vez && j.torcida >= preco;
      const troco = vez && !j.trocouJanela && (!troca || j.torcida >= troca);
      return `<div class="oferta">${nome}${carta(c.id, { preco, classe: compra ? 'pode' : '' })}
        <div class="botoes">
          <button type="button" class="botao compra" data-act="comprar-j" data-v="${i}" data-k="cj-${i}" ${compra ? '' : 'disabled'}>Contratar ${preco}</button>
          <button type="button" class="botao troca" data-act="trocar" data-v="${i}" data-k="tr-${i}" ${troco ? '' : 'disabled'} title="Trocar esta carta da Janela (1 vez por turno)">Trocar ${troca ? troca : 'grátis'}</button>
        </div></div>`;
    }).join('');
  }

  function mercado() {
    const vez = minhaVez() && !state.pendente;
    const j = humano();
    return VPF.cards.RESERVA.map((id) => {
      const d = defs()[id];
      const preco = VPF.engine.custo(state, id, 0);
      const limite = d.resultado && j.comprouResultado && state.ativo === 0;
      const compra = vez && j.torcida >= preco && !limite;
      return `<div class="oferta">${carta(id, { preco, classe: compra ? 'pode' : '' })}
        <div class="botoes"><button type="button" class="botao compra" data-act="comprar-r" data-v="${id}" data-k="cr-${id}" ${compra ? '' : 'disabled'}>${limite ? '1 por turno' : 'Contratar ' + preco}</button></div></div>`;
    }).join('');
  }

  function meuClube() {
    const j = humano();
    const v = VPF.engine.vagasBanco(state, 0);
    const ficha = (c) => {
      const d = defs()[c.id];
      return `<li class="t-${d.tipo}"><strong>${esc(d.nome)}</strong><span>${VPF.icones.formatar(esc(d.texto))}</span></li>`;
    };
    const vazias = (n, t) => Array.from({ length: Math.max(0, n) }, () => `<li class="livre">${t}</li>`).join('');
    const marcas = [1, 2, 3, 4, 5].map((n) => `<i class="${n <= j.marcas ? 'on' : ''}"></i>`).join('');
    return `
      <div class="marcas" aria-label="${j.marcas} de 5 marcas de lesão">Marcas de lesão ${marcas}</div>
      ${j.ataques.length ? `<p class="alerta">"Toma essa!" contra você: ${j.ataques.map((a) => `${esc(defs()[a.cardId].nome)} de ${esc(nomeTimes['p' + a.de])} (${efeitoAtaque(a)})`).join('; ')}.</p>` : ''}
      ${j.suspensos.length ? `<p class="alerta">Suspenso neste turno: ${j.campo.concat(j.formacao || []).filter((c) => j.suspensos.includes(c.uid)).map((c) => esc(defs()[c.id].nome)).join(', ')}.</p>` : ''}
      ${j.sobretaxa ? `<p class="alerta">Atravessador: sua próxima compra na Janela custa +${j.sobretaxa}.</p>` : ''}
      <div class="gramado">
        <div><h3>Em campo (${j.campo.length}/3)</h3><ul>${j.campo.map(ficha).join('')}${vazias(3 - j.campo.length, 'posição livre')}</ul></div>
        <div><h3>Formação</h3><ul>${j.formacao ? ficha(j.formacao) : vazias(1, 'sem formação')}</ul>
          <h3>Seu time</h3><p class="passiva">${esc(times().find((t) => t.id === j.timeId).texto)}</p></div>
        <div class="banco"><h3>Banco de reserva (${v.usadas}/${v.total})</h3><ul>${j.banco.map(ficha).join('')}${vazias(v.total - v.usadas, 'vaga livre')}</ul></div>
      </div>
      <p class="pilhas">Baralho ${j.baralho.length} · descarte ${j.descarte.length} · na mesa ${j.mesa.length}</p>`;
  }

  function minhaMesa() {
    const j = humano();
    if (!j.mesa.length) return '<p class="vazio">Nada jogado neste turno.</p>';
    return j.mesa.map((c) => VPF.palco.mini(c.id)).join('');
  }

  /* ---------- painel de um jogador (só informação pública) ---------- */

  const nomeCarta = (id) => esc(defs()[id].nome);
  // "2× Drible, Pedalada"
  function contagem(ids) {
    const n = {};
    ids.forEach((id) => { n[id] = (n[id] || 0) + 1; });
    return Object.keys(n).sort((a, b) => defs()[b].custo - defs()[a].custo || defs()[a].nome.localeCompare(defs()[b].nome))
      .map((id) => `<span class="selo t-${defs()[id].tipo}" title="${esc(defs()[id].texto)}">${n[id] > 1 ? n[id] + '× ' : ''}${nomeCarta(id)}</span>`)
      .join('');
  }
  const quemE = (i) => (i === 0 ? 'você' : esc(nomeTimes['p' + i]));

  function resumoTurno(t, n) {
    const i = t.jogador;
    const evs = t.passos.flatMap((p) => p.eventos);
    const meus = (tipos) => evs.filter((e) => e.jogador === i && tipos.includes(e.tipo));
    const linha = (rotulo, html) => (html ? `<p><b>${rotulo}</b> ${html}</p>` : '');
    const ataques = meus(['ataque', 'anulado']).map((e) =>
      `<span class="selo t-ataque">${nomeCarta(e.cardId)} → ${quemE(e.alvo)}${e.tipo === 'anulado' ? (e.var ? ' (VAR)' : ' (imune)') : ''}</span>`).join('');
    const corpo = linha('Jogou', contagem(meus(['jogou']).map((e) => e.cardId))) +
      linha('Contratou', contagem(meus(['comprou', 'ganhou']).map((e) => e.cardId))) +
      linha('Toma essa!', ataques) +
      linha('Perdeu da mão', contagem(meus(['descartou']).map((e) => e.cardId))) +
      linha('Para o banco', contagem(meus(['banco', 'grave']).map((e) => e.cardId))) +
      linha('Queimou', contagem(meus(['queimou']).map((e) => e.cardId)));
    return `<li><header><strong>Rodada ${t.rodada}</strong>
      <button type="button" class="botao mini" data-act="rever-turno" data-v="${n}" data-k="rt-${n}">Rever</button></header>
      ${corpo || '<p>Nada até agora.</p>'}</li>`;
  }

  function painel() {
    const i = ui.painel;
    if (i === null) return '';
    const j = state.jogadores[i];
    const p = state.prog.jogadores[j.id];
    const v = VPF.engine.vagasBanco(state, i);
    const tudo = [].concat(j.baralho, j.mao, j.mesa, j.descarte, j.campo, j.formacao || [], j.banco).map((c) => c.id);
    const meus = state.eventos.filter((e) => e.jogador === i);
    const de = (tipos) => meus.filter((e) => tipos.includes(e.tipo)).map((e) => e.cardId);
    const bloco = (titulo, html, vazio) => `<h3>${titulo}</h3><div class="selos">${html || `<em>${vazio}</em>`}</div>`;
    const pendentes = j.ataques.map((a) =>
      `<span class="selo t-ataque">${nomeCarta(a.cardId)} de ${quemE(a.de)} (${efeitoAtaque(a)})</span>`).join('');
    const turnos = historico.map((t, n) => ({ t, n })).filter((x) => x.t.jogador === i).reverse();
    return `<div class="veu"><section class="folha painel" role="dialog" aria-label="Jogo de ${esc(nomeTimes[j.id])}">
      <header>${escudo(j.timeId)}<h2>${esc(nomeTimes[j.id])}${i === 0 ? ' (você)' : ''}</h2>
        <button type="button" class="botao mini" data-act="fechar-painel" data-k="fechar-painel">Fechar</button></header>
      <p><b>${p.pontos}</b> pontos · ${p.vitorias} vitórias · marcas ${j.marcas}/5 · mão ${j.mao.length} · baralho ${j.baralho.length} · descarte ${j.descarte.length}</p>
      <p class="criterios">${esc(times().find((t) => t.id === j.timeId).texto)}${i ? ` Estilo: ${PERFIL[j.perfil]}.` : ''}</p>
      ${bloco('Em campo', contagem(j.campo.map((c) => c.id)), 'ninguém')}
      ${bloco('Formação', j.formacao ? contagem([j.formacao.id]) : '', 'sem formação')}
      ${bloco(`Banco de reserva (${v.usadas}/${v.total})`, contagem(j.banco.map((c) => c.id)), 'vazio')}
      ${bloco('"Toma essa!" pendentes', pendentes, 'nenhum')}
      ${bloco(`Todas as cartas do clube (${tudo.length})`, contagem(tudo), 'nenhuma')}
      ${bloco('Contratou ou ganhou até aqui', contagem(de(['comprou', 'ganhou', 'lesao'])), 'nada ainda')}
      ${bloco('Queimou (saiu do jogo)', contagem(de(['queimou'])), 'nada')}
      <h3>Turnos</h3><ol class="turnos">${turnos.map((x) => resumoTurno(x.t, x.n)).join('') || '<li>Ainda não jogou.</li>'}</ol>
    </section></div>`;
  }

  function registro() {
    return state.log.slice(-60).reverse().map((l) =>
      `<li>${escudo(state.jogadores[l.jogador].timeId, 'mini')}<small>R${l.rodada}</small> ${esc(l.texto)}</li>`).join('');
  }

  function barra() {
    const j = humano();
    const vez = minhaVez() && !state.pendente;
    const temJogavel = vez && j.mao.some(jogavel);
    const podeFim = vez && !temJogavel;
    const t = state.ativo === 0 ? j.torcida : 0;
    return `<div class="torcida" aria-live="polite"><b>${t}</b><span>torcida</span></div>
      <div class="pilha" id="p-baralho" title="Seu baralho"><b>${j.baralho.length}</b><span>baralho</span></div>
      <div class="pilha" id="p-descarte" title="Seu descarte"><b>${j.descarte.length}</b><span>descarte</span></div>
      <button type="button" class="botao" data-act="tudo" data-k="tudo" ${temJogavel ? '' : 'disabled'}>Jogar tudo</button>
      <button type="button" class="botao principal" data-act="encerrar" data-k="encerrar" ${podeFim ? '' : 'disabled'}>Encerrar turno</button>`;
  }

  function escolha() {
    const p = state.pendente;
    if (!p || !minhaVez()) return '';
    const direto = p.min === 1 && p.max === 1;
    const itens = p.opcoes.map((o) => {
      const on = ui.sel.includes(o.id);
      const acao = { acao: 'opcao', v: o.id, classe: 'pode' + (on ? ' marcada' : '') };
      if (o.cardId) {
        const onde = /\(([^)]+)\)$/.exec(o.rotulo);
        return carta(o.cardId, Object.assign(acao, { semCusto: p.motivo !== 'ganhar', rodape: onde ? onde[1] : '' }));
      }
      const j = state.jogadores.find((x) => x.id === o.id);
      const extra = p.tipo === 'alvo' && j
        ? `${escudo(j.timeId)} ${esc(o.rotulo)} <small>${state.prog.jogadores[j.id].pontos} pts · ${j.marcas}/5 marcas</small>`
        : esc(o.rotulo);
      return `<button type="button" class="botao opcao${on ? ' marcada' : ''}" data-act="opcao" data-v="${esc(o.id)}" data-k="opcao-${esc(o.id)}">${extra}</button>`;
    }).join('');
    const confirma = direto ? '' :
      `<button type="button" class="botao principal" data-act="confirmar" data-k="confirmar" ${ui.sel.length < p.min ? 'disabled' : ''}>${ui.sel.length ? `Confirmar (${ui.sel.length})` : 'Nenhuma, seguir'}</button>`;
    return `<section class="escolha" role="dialog" aria-label="Escolha">
      <p><b>${esc(p.texto)}</b></p>${ui.aviso ? `<p class="alerta">${ui.aviso}</p>` : ''}<div class="opcoes">${itens}</div>${confirma}</section>`;
  }

  function telaFim() {
    if (!state.fim || ui.fimFechado) return '';
    const tab = VPF.progress.tabela(state.prog);
    const grupo = (a, b) => a.pontos === b.pontos && a.vitorias === b.vitorias && a.saldo === b.saldo && a.gp === b.gp;
    const linhas = tab.map((l) => {
      const j = state.jogadores.find((x) => x.id === l.id);
      const p = state.prog.jogadores[l.id];
      const direto = tab.filter((o) => o !== l && grupo(o, l))
        .reduce((s, o) => s + ((state.prog.ataques[l.id] || {})[o.id] || 0), 0);
      return `<tr class="${l.id === 'p0' ? 'eu' : ''}"><td>${l.posicao}º</td><th>${escudo(j.timeId, 'mini')} ${esc(nomeTimes[l.id])}${l.id === 'p0' ? ' (você)' : ''}</th>
        <td><b>${l.pontos}</b></td><td>${l.vitorias}</td><td>${l.saldo > 0 ? '+' : ''}${l.saldo}</td><td>${l.gp}</td><td>${direto}</td><td>${p.graves}</td><td>${p.marcasTotal}</td></tr>`;
    }).join('');
    const [a, b] = tab;
    const criterio = a.pontos !== b.pontos ? 'pontos' : a.vitorias !== b.vitorias ? 'vitórias'
      : a.saldo !== b.saldo ? 'saldo de gols' : a.gp !== b.gp ? 'gols pró' : 'desempate (confronto, lesões ou sorteio)';
    return `<div class="veu"><section class="folha fim" role="dialog" aria-label="Classificação final">
      <h2>${a.id === 'p0' ? 'Você é campeão!' : esc(nomeTimes[a.id]) + ' é o campeão'}</h2>
      <p>${state.rodada} rodadas. O título saiu por <b>${criterio}</b>.</p>
      <div class="rolar"><table>
        <thead><tr><th></th><th>Time</th><th title="Pontos">P</th><th title="Vitórias">V</th><th title="Saldo de gols">SG</th><th title="Gols pró">GP</th><th title="Confronto direto">CD</th><th title="Cartas perdidas por lesão">LG</th><th title="Marcas recebidas">M</th></tr></thead>
        <tbody>${linhas}</tbody></table></div>
      <p class="criterios">Ordem de desempate: 1) pontos (P); 2) vitórias (V); 3) saldo (SG); 4) gols pró (GP); 5) "Toma essa!" acertados nos empatados (CD); 6) menos cartas perdidas por lesão (LG); 7) menos marcas recebidas (M); 8) sorteio.</p>
      <div class="linha"><button type="button" class="botao principal" data-act="novo" data-k="novo">Novo campeonato</button>
      <button type="button" class="botao" data-act="ver" data-k="ver">Ver a mesa</button></div>
    </section></div>`;
  }

  /* ---------- montagem ---------- */

  function esqueleto() {
    raiz.innerHTML = `
      <header class="topo"><h1>Vem pro Fut</h1><div id="rodada"></div>
        <label>Rivais <select id="ritmo"><option value="normal">no ritmo</option><option value="rapido">rápidos</option><option value="instantaneo">instantâneos</option></select></label>
        <button type="button" class="botao mini" data-act="ajuda" data-k="ajuda">Como jogar</button>
        <button type="button" class="botao mini" data-act="novo" data-k="novo-topo">Sair</button></header>
      <div id="rivais" class="rivais"></div>
      <div id="dica" class="dica" aria-live="polite"></div>
      <div class="colunas">
        <aside id="mapa" class="mapa"></aside>
        <main>
          <section class="secao-mao"><h2>Sua mão</h2><div id="mao" class="mao"></div></section>
          <section class="secao-mesa"><h2>Sua mesa <small>jogadas neste turno</small></h2><div id="minhamesa" class="minhamesa"></div></section>
          <section><h2>Janela de Transferências <small>disputada pelos 4</small></h2><ul class="legenda na-mesa" aria-label="Legenda dos ícones">${VPF.icones.legenda()}</ul><div id="janela" class="mercado"></div></section>
          <section><h2>Mercado fixo <small>sempre à venda</small></h2><div id="fixo" class="mercado"></div></section>
          <section><h2>Seu clube</h2><div id="clube"></div></section>
        </main>
        <section class="registro"><h2>Lance a lance</h2><ol id="log"></ol></section>
      </div>
      <footer id="barra" class="barra"></footer>
      <div id="palco"></div>
      <div id="camada"></div>`;
    raiz.querySelector('#ritmo').value = ui.ritmo;
  }

  function render() {
    const foco = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.k;
    if (!state) {
      raiz.innerHTML = telaInicial();
    } else {
      const $ = (id) => raiz.querySelector('#' + id);
      if (!$('rivais')) esqueleto();
      $('rodada').textContent = state.fim ? 'Fim de jogo' : `Rodada ${state.rodada}`;
      $('rivais').innerHTML = placarRivais();
      $('dica').innerHTML = (ui.aviso && minhaVez() ? `<span class="alerta">${ui.aviso}</span>` : '') + dica() +
        (state.fim && ui.fimFechado ? ' <button type="button" class="botao mini" data-act="ver" data-k="ver">Ver classificação</button>' : '');
      $('mao').innerHTML = mao();
      $('minhamesa').innerHTML = minhaMesa();
      $('janela').innerHTML = janela();
      $('fixo').innerHTML = mercado();
      $('clube').innerHTML = meuClube();
      $('log').innerHTML = registro();
      $('barra').innerHTML = barra();
      $('camada').innerHTML = escolha() + painel() + (ui.cena || ui.painel !== null ? '' : telaFim()) + (ui.ajuda ? ajuda() : '');
      VPF.progress.render($('mapa'), state.prog, state.jogadores.map((j) => ({
        id: j.id, nome: nomeTimes[j.id], cor: times().find((t) => t.id === j.timeId).cor
      })));
      raiz.classList.toggle('escolhendo', !!(state.pendente && minhaVez()));
    }
    manterFoco(foco);
  }

  // Teclado: o foco continua no mesmo controle; se ele sumiu, vai para o próximo passo do turno.
  function manterFoco(foco) {
    const achar = (s) => raiz.querySelector(s);
    const dialogo = achar('.veu .folha') || achar('.escolha');
    let el = foco && achar(`[data-k="${foco}"]`);
    if (dialogo && !(el && dialogo.contains(el))) el = dialogo.querySelector('button:not(:disabled)');
    else if (foco && (!el || el.disabled)) {
      el = achar('#mao button') || achar('#barra button:not(:disabled)');
    }
    if (el && !el.disabled) el.focus({ preventScroll: true });
  }

  /* ---------- fluxo ---------- */

  const ctxPalco = {
    nome: (i) => (i === 0 ? 'Você' : nomeTimes['p' + i]),
    timeId: (i) => state.jogadores[i].timeId,
    escudo,
    ritmo: () => ui.ritmo
  };

  // Abandona qualquer encenação em curso (o estado do jogo não depende dela).
  function parar() {
    geracao += 1;
    clearTimeout(timer);
    if (palco) palco.fechar();
    palco = null;
    ui.cena = null;
    VPF.palco.limpar();
  }

  function comecar(timeId, seed) {
    parar();
    seed = seed === undefined ? (Date.now() % 1000000007) || 1 : seed;
    const embaralha = (l) => l.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    const rivais = embaralha(times().filter((t) => t.id !== timeId)).slice(0, 3);
    const perfis = embaralha(VPF.bots.PERFIS.slice());
    const meu = times().find((t) => t.id === timeId);
    state = VPF.engine.createGame({
      seed,
      jogadores: [{ nome: 'Você', timeId, bot: false }]
        .concat(rivais.map((t, i) => ({ nome: t.nome, timeId: t.id, bot: true, perfil: perfis[i] })))
    });
    nomeTimes = { p0: meu.nome };
    rivais.forEach((t, i) => { nomeTimes['p' + (i + 1)] = t.nome; });
    Object.assign(ui, { sel: [], aviso: '', marcaLog: 0, fimFechado: false, ajuda: false, painel: null });
    historico = [];
    VPF.palco.registrar(historico, state, 0, 0);
    raiz.innerHTML = '';
    render();
    root.scrollTo && root.scrollTo(0, 0);
    tocarBots();
  }

  // Resumo do que os rivais fizeram contra você desde o seu último turno.
  function avisar() {
    const novos = state.log.slice(ui.marcaLog).filter((l) =>
      /Você/.test(l.texto) && /Toma essa|marca|imune|VAR|mandou "|suspenso|Cirurgia|Tornozelo|emprestou/.test(l.texto));
    ui.aviso = novos.map((l) => esc(l.texto)).join(' ');
  }

  let segmentos = []; // o que a última ação acrescentou ao histórico

  function acao(a) {
    const eraHumano = state.ativo === 0;
    const marca = state.log.length;
    const marcaEv = state.eventos.length;
    const pontos = state.jogadores.map((j) => state.prog.jogadores[j.id].pontos);
    const r = VPF.engine.apply(state, a);
    segmentos = [];
    if (!r.ok) {
      ui.aviso = esc(r.erro);
    } else {
      segmentos = VPF.palco.registrar(historico, state, marcaEv, marca, pontos);
      ui.sel = [];
      if (eraHumano) ui.aviso = '';
      if (a.type === 'encerrar' && eraHumano) ui.marcaLog = marca;
      if (!eraHumano && state.ativo === 0) avisar();
    }
    return r.ok;
  }

  /* --- efeitos das suas próprias ações (decorativos, não travam nada) --- */

  const ORIGENS = ['.escolha', '#mao', '#janela', '#fixo', '#minhamesa', '#clube'];
  function fotografar() {
    const rets = {};
    ORIGENS.forEach((sel) => {
      raiz.querySelectorAll(`${sel} [data-id]`).forEach((el) => {
        const k = `${sel} ${el.dataset.id}`;
        if (!rets[k]) rets[k] = VPF.palco.retangulo(el);
      });
    });
    return {
      de(id, ordem) {
        for (const sel of ordem || ORIGENS) if (rets[`${sel} ${id}`]) return rets[`${sel} ${id}`];
        return null;
      },
      mao: new Set(humano().mao.map((c) => c.uid))
    };
  }

  function encenarMeu(eventos, foto) {
    const P = VPF.palco;
    const q = (s) => raiz.querySelector(s);
    const ret = (s) => P.retangulo(q(s));
    const rival = (i) => q(`#rivais [data-i="${i}"]`);
    let atraso = 0;
    eventos.forEach((e) => {
      const d = e.cardId ? defs()[e.cardId] : null;
      const meu = e.jogador === 0;
      const carta = () => P.mini(e.cardId);
      switch (e.tipo) {
        case 'jogou': {
          const destino = q(`#minhamesa [data-id="${e.cardId}"]`) ? `#minhamesa [data-id="${e.cardId}"]`
            : (d.tipo === 'jogador' || d.tipo === 'formacao' ? '#clube .gramado' : '#p-descarte');
          P.voar(carta(), foto.de(e.cardId, ['#mao', '.escolha']) || ret('#p-baralho'), ret(destino), 420, { atraso, escala: 0.8 });
          if (d.torcida) P.flutuar(`+${d.torcida}`, ret('#barra .torcida'), 'torce');
          atraso += 90;
          break;
        }
        case 'comprou':
        case 'ganhou':
          if (!meu) break;
          P.voar(carta(), foto.de(e.cardId, e.origem === 'reserva' ? ['#fixo'] : ['#janela', '.escolha', '#fixo']), ret('#p-descarte'), 650, { atraso });
          setTimeout(() => P.tremer(q('#p-descarte'), 'pulo'), atraso + 600);
          break;
        case 'trocouJanela':
          P.voar(carta(), foto.de(e.cardId, ['#janela']), { left: root.innerWidth, top: 0, width: 1, height: 1 }, 500, { some: true, giro: 30 });
          break;
        case 'embaralhou':
          if (!meu) break;
          for (let i = 0; i < 6; i++) P.voar('<div class="verso"></div>', ret('#p-descarte'), ret('#p-baralho'), 450, { atraso: i * 80, escala: 0.8 });
          P.faixa(`Descarte embaralhado: ${e.v} cartas no baralho novo`);
          break;
        case 'queimou':
          P.queimar(e.cardId, foto.de(e.cardId, ['.escolha', '#mao', '#clube']) || ret('#p-descarte'), 750);
          break;
        case 'banco':
        case 'grave':
          if (!meu) break;
          P.voar(carta(), foto.de(e.cardId, ['.escolha', '#mao', '#minhamesa']) || ret('#p-descarte'), ret('#clube .banco'), 600, { atraso });
          if (e.tipo === 'grave') P.faixa(`5ª marca: ${d.nome} vai para o banco`, 'dano');
          break;
        case 'ataque':
          P.voar(carta(), ret('#minhamesa') || ret('#p-descarte'), P.retangulo(rival(e.alvo)), 750, { classe: 'ataque', giro: 25 })
            .then(() => { P.tremer(rival(e.alvo), 'atingido'); P.flutuar('Toma essa!', P.retangulo(rival(e.alvo)), 'dano'); });
          P.faixa(`${P.tituloAtaque(d)} em ${nomeTimes['p' + e.alvo]}`);
          break;
        case 'anulado':
          P.faixa(`${nomeTimes['p' + e.alvo]} ${e.var ? 'chamou o VAR' : 'está imune'}: ataque anulado`);
          break;
        case 'descartou':
          if (meu) {
            P.voar(carta(), ret('#mao'), ret('#p-descarte'), 800, { atraso: atraso + 200, classe: 'ataque' });
            P.faixa(`Toma essa! Você perdeu ${d.nome}`, 'dano');
            atraso += 200;
          }
          break;
        case 'sofreu':
          if (meu) P.tremer(q('#mao'), 'atingido');
          break;
        case 'lesao':
          P.voar(carta(), meu ? ret('#clube .marcas') || ret('#barra') : ret('#minhamesa'), meu ? ret('#p-descarte') : P.retangulo(rival(e.jogador)), 650);
          P.flutuar(d.nome, meu ? ret('#p-descarte') : P.retangulo(rival(e.jogador)), 'dano');
          break;
        case 'marca':
          if (meu) { P.flutuar(`+${e.v} marca`, ret('#barra'), 'dano'); P.tremer(q('#clube .marcas'), 'atingido'); }
          break;
        case 'aposta':
          P.faixa(e.acertou ? `Acertou! Era ${d.nome} (+3)` : `Errou: era ${d.nome}`, e.acertou ? '' : 'dano');
          break;
        case 'topo':
          P.voar(carta(), ret('#p-baralho'), ret('#minhamesa'), 550, { atraso, escala: 1 });
          atraso += 150;
          break;
        case 'ponto':
          P.flutuar(`+${e.v} pts`, P.retangulo(rival(e.jogador)), 'torce grande');
          break;
        case 'marco':
          P.faixa(`${meu ? 'Você alcançou' : nomeTimes['p' + e.jogador] + ' alcançou'}: ${VPF.progress.MARCOS.find((m) => m.id === e.marco).nome}!`);
          break;
      }
    });
    comprarNaMao(foto);
  }

  // Cartas novas na mão saem voando do baralho.
  function comprarNaMao(foto) {
    const P = VPF.palco;
    const de = P.retangulo(raiz.querySelector('#p-baralho'));
    if (!de || P.semMovimento()) return;
    let n = 0;
    humano().mao.forEach((c) => {
      if (foto.mao.has(c.uid)) return;
      const el = [...raiz.querySelectorAll('#mao .carta')].find((x) => !x.dataset.voou && x.dataset.id === c.id &&
        (x.dataset.v === String(c.uid) || !x.dataset.v));
      if (!el || !el.animate) return;
      el.dataset.voou = '1';
      const r = el.getBoundingClientRect();
      el.animate([
        { transform: `translate(${de.left - r.left}px, ${de.top - r.top}px) scale(.3) rotate(-20deg)`, opacity: 0 },
        { opacity: 1, offset: 0.3 },
        { transform: 'none', opacity: 1 }
      ], { duration: 480, delay: n++ * 90, easing: 'cubic-bezier(.3,.9,.3,1)', fill: 'backwards' });
    });
  }

  /* --- turnos dos rivais --- */

  const botoesVivo = () => `<div class="p-botoes">
    <button type="button" class="botao mini" data-act="acelerar" data-k="acelerar">${ui.ritmo === 'rapido' ? 'No ritmo' : 'Acelerar'}</button>
    <button type="button" class="botao mini" data-act="pular" data-k="palco-pular">Pular</button></div>`;

  function abrirPalco(turno, opcoes) {
    if (palco) palco.fechar();
    palco = VPF.palco.criar(raiz.querySelector('#palco'), turno, ctxPalco, opcoes);
    return palco;
  }

  function passoBot() {
    return acao(VPF.bots.escolher(state));
  }

  async function tocarBots() {
    if (!state || state.fim || state.ativo === 0 || ui.cena || ui.painel !== null) return;
    if (ui.ritmo === 'instantaneo') { correr(); return; }
    const g = (geracao += 1);
    const vivo = () => g === geracao;
    const pausa = (ms) => VPF.palco.esperar(ui.ritmo === 'rapido' ? ms * 0.4 : ms);
    ui.cena = 'vivo';
    render();
    await pausa(650); // tempo de ver o fim do seu turno (compra da mão nova)
    if (!vivo()) return;
    let meus = null;
    // retoma um turno visto pela metade (por exemplo, depois de abrir um painel)
    const aberto = historico[historico.length - 1];
    if (aberto.jogador !== 0) {
      abrirPalco(aberto, { botoes: botoesVivo() });
      for (const p of aberto.passos) await palco.tocar(p, false);
      if (!vivo()) return;
    }
    while (vivo() && !state.fim && state.ativo !== 0) {
      if (!passoBot()) break;
      for (const s of segmentos) {
        if (s.turno.jogador === 0) { meus = (meus || []).concat(s.passo.eventos); continue; }
        if (!palco || palco.turno !== s.turno) {
          render();
          if (palco) await pausa(350);
          if (!vivo()) return;
          abrirPalco(s.turno, { botoes: botoesVivo() });
        }
        await palco.tocar(s.passo);
        if (!vivo()) return;
      }
      render();
      await pausa(60);
    }
    if (!vivo()) return;
    await pausa(state.fim ? 1100 : 800);
    if (!vivo()) return;
    const foto = { de: () => null, mao: new Set() };
    parar();
    render();
    // começo do seu turno: o que os "Toma essa!" tiraram de você
    if (meus) encenarMeu(meus.filter((e) => e.tipo !== 'jogou'), Object.assign(foto, { mao: new Set(humano().mao.map((c) => c.uid)) }));
  }

  // Resolve os turnos dos rivais sem encenar (o histórico fica para rever).
  function correr() {
    parar();
    let n = 0;
    while (!state.fim && state.ativo !== 0 && n++ < 500) if (!passoBot()) break;
    render();
  }

  /* --- rever --- */

  // O último turno de cada rival, na ordem em que jogaram.
  function ultimosRivais() {
    const vistos = new Set();
    const lista = [];
    for (let i = historico.length - 1; i >= 0; i--) {
      const t = historico[i];
      if (t.jogador === 0 || vistos.has(t.jogador)) continue;
      vistos.add(t.jogador);
      lista.unshift(t);
    }
    return lista;
  }

  async function rever(turnos) {
    if (!turnos.length) return;
    parar();
    ui.painel = null;
    ui.cena = 'replay';
    const g = geracao;
    const vivo = () => g === geracao;
    render();
    for (let k = 0; k < turnos.length; k++) {
      abrirPalco(turnos[k], {
        replay: true,
        botoes: `<div class="p-botoes">${k + 1 < turnos.length ? '<button type="button" class="botao mini" data-act="proximo" data-k="proximo">Próximo</button>' : ''}
          <button type="button" class="botao mini" data-act="fechar-replay" data-k="fechar-replay">Fechar</button></div>`
      });
      const esta = palco;
      const foco = raiz.querySelector('#palco button');
      if (foco) foco.focus({ preventScroll: true });
      // "Próximo" corta a espera deste turno
      await new Promise((seguir) => {
        esta.seguir = seguir;
        (async () => {
          for (const p of turnos[k].passos) {
            await esta.tocar(p);
            if (!vivo() || esta.morto) return;
          }
          await VPF.palco.esperar(k + 1 < turnos.length ? 900 : 0);
          if (k + 1 < turnos.length) seguir();
        })();
      });
      if (!vivo()) return;
    }
  }

  function fecharCena() {
    parar();
    render();
    tocarBots();
  }

  function fazer(a) {
    if (!minhaVez()) return;
    const foto = fotografar();
    const ok = acao(a);
    render();
    const meus = segmentos.filter((s) => s.turno.jogador === 0).flatMap((s) => s.passo.eventos);
    if (state.ativo !== 0) tocarBots(); // primeiro: ele redesenha a tela
    if (ok) encenarMeu(meus, foto);
  }

  function jogarTudo() {
    if (!minhaVez()) return;
    const foto = fotografar();
    const eventos = [];
    for (let n = 0; n < 60 && minhaVez() && !state.pendente; n++) {
      const prox = humano().mao
        .filter(jogavel)
        .sort((a, b) => ORDEM_JOGO[defs()[a.id].tipo] - ORDEM_JOGO[defs()[b.id].tipo])[0];
      if (!prox || !acao({ type: 'jogar', uid: prox.uid })) break;
      segmentos.forEach((s) => eventos.push(...s.passo.eventos));
    }
    render();
    encenarMeu(eventos, foto);
  }

  const UMA_VEZ = ['comprar-j', 'comprar-r', 'trocar', 'encerrar', 'confirmar']; // duplo clique não repete

  function clique(ev) {
    const el = ev.target.closest('[data-act]');
    if (!el || el.disabled) return;
    if (ev.detail > 1 && UMA_VEZ.includes(el.dataset.act)) return;
    const v = el.dataset.v;
    switch (el.dataset.act) {
      case 'time': ui.escolhido = v; render(); break;
      case 'comecar': comecar(ui.escolhido); break;
      case 'ajuda': ui.ajuda = !ui.ajuda; render(); break;
      case 'novo':
        if (!state.fim && !root.confirm('Abandonar este campeonato?')) break;
        parar(); state = null; historico = []; ui.painel = null; raiz.innerHTML = ''; render(); break;
      case 'ver': ui.fimFechado = !ui.fimFechado; render(); break;
      case 'pular': correr(); break;
      case 'acelerar':
        ui.ritmo = ui.ritmo === 'rapido' ? 'normal' : 'rapido';
        raiz.querySelector('#ritmo').value = ui.ritmo;
        el.textContent = ui.ritmo === 'rapido' ? 'No ritmo' : 'Acelerar';
        break;
      case 'painel': parar(); ui.painel = Number(v); render(); break;
      case 'fechar-painel': ui.painel = null; render(); tocarBots(); break;
      case 'rever': rever(ultimosRivais()); break;
      case 'rever-turno': rever([historico[Number(v)]]); break;
      case 'proximo': if (palco && palco.seguir) palco.seguir(); break;
      case 'fechar-replay': fecharCena(); break;
      case 'jogar': fazer({ type: 'jogar', uid: Number(v) }); break;
      case 'tudo': jogarTudo(); break;
      case 'comprar-j': fazer({ type: 'comprar', origem: 'janela', index: Number(v) }); break;
      case 'comprar-r': fazer({ type: 'comprar', origem: 'reserva', cardId: v }); break;
      case 'trocar': fazer({ type: 'trocarJanela', index: Number(v) }); break;
      case 'encerrar': fazer({ type: 'encerrar' }); break;
      case 'confirmar': fazer({ type: 'escolher', ids: ui.sel.slice() }); break;
      case 'opcao': {
        const p = state.pendente;
        if (!p) break;
        if (p.min === 1 && p.max === 1) { fazer({ type: 'escolher', ids: [v] }); break; }
        const i = ui.sel.indexOf(v);
        if (i >= 0) ui.sel.splice(i, 1);
        else {
          if (ui.sel.length >= p.max) ui.sel.shift();
          ui.sel.push(v);
        }
        render();
        break;
      }
    }
  }

  function start(el) {
    raiz = el;
    parar();
    state = null;
    raiz.addEventListener('click', clique);
    document.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape') return;
      if (ui.ajuda) { ui.ajuda = false; render(); }
      else if (ui.painel !== null) { ui.painel = null; render(); tocarBots(); }
      else if (ui.cena === 'replay') fecharCena();
    });
    raiz.addEventListener('change', (ev) => {
      if (ev.target.id !== 'ritmo') return;
      ui.ritmo = ev.target.value;
      if (ui.cena === 'vivo' && ui.ritmo === 'instantaneo') correr();
      else tocarBots();
    });
    render();
  }

  VPF.ui = { start };
  // Para testes automáticos.
  VPF.debug = {
    get state() { return state; },
    comecar,
    acao(a) { fazer(a); return state; },
    get historico() { return historico; },
    get cena() { return ui.cena; },
    // Joga o campeonato inteiro com o bot assumindo também a sua cadeira.
    auto() {
      parar();
      for (let n = 0; state && !state.fim && n < 20000; n++) if (!acao(VPF.bots.escolher(state))) break;
      render();
      return state;
    }
  };
})(globalThis);
