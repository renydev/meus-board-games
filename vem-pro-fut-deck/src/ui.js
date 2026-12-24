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
  const PERFIL = { ofensivo: 'corre para os Resultados', equilibrado: 'joga equilibrado', sabotador: 'vive de "Toma essa!"' };
  const ORDEM_JOGO = { jogador: 0, formacao: 1, tecnico: 2, ataque: 3, drible: 4 };

  let raiz, state = null, timer = null;
  let nomeTimes = {};
  const ui = {
    escolhido: 'fornalha', ritmo: 'normal', sel: [], ajuda: false, aviso: '',
    marcaLog: 0, inicioBot: 0, fimFechado: false
  };

  const defs = () => VPF.cards.DEFS;
  const times = () => VPF.cards.TIMES;
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const humano = () => state.jogadores[0];
  const minhaVez = () => state && !state.fim && state.ativo === 0;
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
    return `<${tag} class="carta t-${d.tipo}${o.classe ? ' ' + o.classe : ''}"${attrs}>
      <span class="faixa">${TIPO[d.tipo]}${setor}</span>${custo}
      <strong>${esc(d.nome)}</strong>${placar}
      <span class="efeito">${esc(d.texto)}</span>
      ${d.torcida ? `<span class="grito">+${d.torcida} <small>torcida</small></span>` : ''}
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
        <li><b>Jogue a mão toda.</b> Cada carta dá <b>torcida</b>, o dinheiro do jogo. Só a Lesão pode ficar na mão.</li>
        <li><b>Contrate</b> cartas na Janela de Transferências (8 cartas, disputadas pelos 4) ou no Mercado fixo. Elas vão para o seu descarte e voltam em turnos futuros.</li>
        <li><b>Resultados</b> (Empate, Vitória, Goleada) fazem você subir no mapa na hora. Depois só sujam a mão. Máximo de 1 por turno.</li>
        <li><b>Encerre o turno.</b> Torcida que sobrar se perde. Você completa a mão até 5.</li>
      </ol>
      <p><b>Jogadores</b> ficam em campo (até 3) e dão vantagens. Só há 1 <b>Formação</b>: a nova troca a antiga. <b>"Toma essa!"</b> atrapalha o próximo turno de um rival: a torcida perdida vira dívida, e o turno pode começar negativo.</p>
      <p><b>Lesão:</b> jogar dá 1 de torcida e 1 marca. Na 5ª marca, uma carta sorteada vai para o <b>banco de reserva</b> (4 vagas; Lesão não ocupa vaga).</p>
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
      return `<article class="rival${state.ativo === i && !state.fim ? ' vez' : ''}">
        ${escudo(j.timeId)}
        <div><strong>${ordem[j.id]}º ${esc(nomeTimes[j.id])}${i === 0 ? ' (você)' : ''}</strong>
        <span><b>${p.pontos}</b> pts · marcas ${j.marcas}/5 · banco ${v.usadas}/${v.total}</span>
        ${i && campo ? `<span class="campo-rival" title="${esc(campo)}">${esc(campo)}</span>` : ''}
        ${i ? `<span class="estilo">${PERFIL[j.perfil]}</span>` : ''}
        ${j.ataquePendente ? '<em>Toma essa! pendente</em>' : ''}</div>
      </article>`;
    }).join('');
  }

  function dica() {
    if (state.fim) return 'Campeonato encerrado.';
    if (!minhaVez()) {
      const j = state.jogadores[state.ativo];
      const ult = [...state.log].reverse().find((l) => l.jogador === state.ativo);
      return `<b>Vez do ${esc(j.nome)}.</b> ${ult ? esc(ult.texto) : ''}
        <button type="button" class="botao mini" data-act="pular" data-k="pular">Pular rivais</button>`;
    }
    const j = humano();
    if (state.pendente) return esc(state.pendente.texto);
    const jogaveis = j.mao.filter((c) => c.id !== 'lesao' && defs()[c.id].tipo !== 'resultado');
    if (jogaveis.length) return '<b>Sua vez.</b> Jogue as cartas: toque em cada uma ou use <b>Jogar tudo</b>.';
    const compras = VPF.engine.legalActions(state).filter((a) => a.type === 'comprar').length;
    const lesao = j.mao.some((c) => c.id === 'lesao')
      ? ' A <b>Lesão</b> é opcional: jogue (+1 torcida, +1 marca) ou segure.' : '';
    if (compras) return `<b>Você tem ${j.torcida} de torcida.</b> Contrate na Janela ou no Mercado fixo, ou encerre.${lesao}`;
    return `<b>Nada mais para contratar.</b> Encerre o turno.${lesao}`;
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
        rodape: res ? 'sai no fim do turno' : (c.id === 'lesao' && pode ? 'jogar é opcional' : '')
      });
    }).join('');
  }

  function janela() {
    const vez = minhaVez() && !state.pendente;
    const j = humano();
    const troca = VPF.engine.custoTroca(state, 0);
    return state.janela.map((c, i) => {
      if (!c) return '<div class="carta vaga">Vaga reposta no fim do turno</div>';
      const preco = VPF.engine.custo(state, c.id, 0);
      const compra = vez && j.torcida >= preco;
      const troco = vez && !j.trocouJanela && (!troca || j.torcida >= troca);
      return `<div class="oferta">${carta(c.id, { preco, classe: compra ? 'pode' : '' })}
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
      return `<li class="t-${d.tipo}"><strong>${esc(d.nome)}</strong><span>${esc(d.texto)}</span></li>`;
    };
    const vazias = (n, t) => Array.from({ length: Math.max(0, n) }, () => `<li class="livre">${t}</li>`).join('');
    const atk = j.ataquePendente;
    const marcas = [1, 2, 3, 4, 5].map((n) => `<i class="${n <= j.marcas ? 'on' : ''}"></i>`).join('');
    return `
      <div class="marcas" aria-label="${j.marcas} de 5 marcas de lesão">Marcas de lesão ${marcas}</div>
      ${atk ? `<p class="alerta">"Toma essa!" à sua espera: ${atk.e === 'ataqueTorcida' ? '−' + atk.v + ' de torcida' : 'descartar ' + atk.v} no seu próximo turno.</p>` : ''}
      <div class="gramado">
        <div><h3>Em campo (${j.campo.length}/3)</h3><ul>${j.campo.map(ficha).join('')}${vazias(3 - j.campo.length, 'posição livre')}</ul></div>
        <div><h3>Formação</h3><ul>${j.formacao ? ficha(j.formacao) : vazias(1, 'sem formação')}</ul>
          <h3>Seu time</h3><p class="passiva">${esc(times().find((t) => t.id === j.timeId).texto)}</p></div>
        <div class="banco"><h3>Banco de reserva (${v.usadas}/${v.total})</h3><ul>${j.banco.map(ficha).join('')}${vazias(v.total - v.usadas, 'vaga livre')}</ul></div>
      </div>
      <p class="pilhas">Baralho ${j.baralho.length} · descarte ${j.descarte.length} · na mesa ${j.mesa.length}</p>`;
  }

  function registro() {
    return state.log.slice(-60).reverse().map((l) =>
      `<li>${escudo(state.jogadores[l.jogador].timeId, 'mini')}<small>R${l.rodada}</small> ${esc(l.texto)}</li>`).join('');
  }

  function barra() {
    const j = humano();
    const vez = minhaVez() && !state.pendente;
    const temJogavel = vez && j.mao.some((c) => c.id !== 'lesao' && defs()[c.id].tipo !== 'resultado');
    const podeFim = vez && !temJogavel;
    const t = state.ativo === 0 ? j.torcida : 0;
    return `<div class="torcida" aria-live="polite"><b>${t}</b><span>torcida</span></div>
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
          <section><h2>Janela de Transferências <small>disputada pelos 4</small></h2><div id="janela" class="mercado"></div></section>
          <section><h2>Mercado fixo <small>sempre à venda</small></h2><div id="fixo" class="mercado"></div></section>
          <section><h2>Seu clube</h2><div id="clube"></div></section>
        </main>
        <section class="registro"><h2>Lance a lance</h2><ol id="log"></ol></section>
      </div>
      <footer id="barra" class="barra"></footer>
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
      $('janela').innerHTML = janela();
      $('fixo').innerHTML = mercado();
      $('clube').innerHTML = meuClube();
      $('log').innerHTML = registro();
      $('barra').innerHTML = barra();
      $('camada').innerHTML = escolha() + telaFim() + (ui.ajuda ? ajuda() : '');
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
    const dialogo = achar('.veu .folha, .escolha');
    let el = foco && achar(`[data-k="${foco}"]`);
    if (dialogo && !(el && dialogo.contains(el))) el = dialogo.querySelector('button:not(:disabled)');
    else if (foco && (!el || el.disabled)) {
      el = achar('#mao button') || achar('#barra button:not(:disabled)');
    }
    if (el && !el.disabled) el.focus({ preventScroll: true });
  }

  /* ---------- fluxo ---------- */

  function comecar(timeId, seed) {
    clearTimeout(timer);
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
    Object.assign(ui, { sel: [], aviso: '', marcaLog: 0, inicioBot: 0, fimFechado: false, ajuda: false });
    raiz.innerHTML = '';
    render();
    root.scrollTo && root.scrollTo(0, 0);
    tocarBots();
  }

  // Resumo do que os rivais fizeram contra você desde o seu último turno.
  function avisar() {
    const novos = state.log.slice(ui.marcaLog).filter((l) =>
      /Você/.test(l.texto) && /Toma essa|marca|imune/.test(l.texto));
    ui.aviso = novos.map((l) => esc(l.texto)).join(' ');
  }

  function acao(a) {
    const eraHumano = minhaVez();
    const marca = state.log.length;
    const r = VPF.engine.apply(state, a);
    if (!r.ok) {
      ui.aviso = esc(r.erro);
    } else {
      ui.sel = [];
      if (eraHumano) ui.aviso = '';
      if (a.type === 'encerrar' && eraHumano) ui.marcaLog = marca;
      if (!eraHumano && minhaVez()) avisar();
    }
    return r.ok;
  }

  function passoBot() {
    const antes = state.ativo;
    if (!acao(VPF.bots.escolher(state))) return false;
    if (state.ativo !== antes) ui.inicioBot = Date.now();
    return true;
  }

  function tocarBots() {
    clearTimeout(timer);
    if (!state || state.fim || state.ativo === 0) return;
    if (ui.ritmo === 'instantaneo') { correr(); return; }
    if (!ui.inicioBot) ui.inicioBot = Date.now();
    // cada turno de rival leva no máximo uns 3 segundos
    const espera = ui.ritmo === 'rapido' ? 70 : (Date.now() - ui.inicioBot < 2000 ? 300 : 70);
    timer = setTimeout(() => {
      if (!passoBot()) return;
      render();
      tocarBots();
    }, espera);
  }

  function correr() {
    clearTimeout(timer);
    let n = 0;
    while (!state.fim && state.ativo !== 0 && n++ < 500) if (!passoBot()) break;
    ui.inicioBot = 0;
    render();
  }

  function fazer(a) {
    acao(a);
    render();
    if (state.ativo !== 0) { ui.inicioBot = 0; tocarBots(); }
  }

  function jogarTudo() {
    for (let n = 0; n < 60 && minhaVez() && !state.pendente; n++) {
      const prox = humano().mao
        .filter((c) => c.id !== 'lesao' && defs()[c.id].tipo !== 'resultado')
        .sort((a, b) => ORDEM_JOGO[defs()[a.id].tipo] - ORDEM_JOGO[defs()[b.id].tipo])[0];
      if (!prox || !acao({ type: 'jogar', uid: prox.uid })) break;
    }
    render();
  }

  function clique(ev) {
    const el = ev.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const v = el.dataset.v;
    switch (el.dataset.act) {
      case 'time': ui.escolhido = v; render(); break;
      case 'comecar': comecar(ui.escolhido); break;
      case 'ajuda': ui.ajuda = !ui.ajuda; render(); break;
      case 'novo':
        if (!state.fim && !root.confirm('Abandonar este campeonato?')) break;
        clearTimeout(timer); state = null; raiz.innerHTML = ''; render(); break;
      case 'ver': ui.fimFechado = !ui.fimFechado; render(); break;
      case 'pular': correr(); break;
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
    state = null;
    raiz.addEventListener('click', clique);
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && ui.ajuda) { ui.ajuda = false; render(); }
    });
    raiz.addEventListener('change', (ev) => {
      if (ev.target.id !== 'ritmo') return;
      ui.ritmo = ev.target.value;
      tocarBots();
    });
    render();
  }

  VPF.ui = { start };
  // Para testes automáticos.
  VPF.debug = {
    get state() { return state; },
    comecar,
    acao(a) { fazer(a); return state; },
    // Joga o campeonato inteiro com o bot assumindo também a sua cadeira.
    auto() {
      clearTimeout(timer);
      for (let n = 0; state && !state.fim && n < 20000; n++) if (!acao(VPF.bots.escolher(state))) break;
      render();
      return state;
    }
  };
})(globalThis);
