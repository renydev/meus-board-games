/* Vem pro Fut: mapa do campeonato (lógica + mapa vertical). Regras: design/REGRAS.md, seções 8 e 9. */
(function (root) {
  const VPF = (root.VPF = root.VPF || {});

  const TOPO = 24;
  const MARCOS = [
    { pontos: 4, id: 'estadual', nome: 'Estadual', premio: 'Mande 1 carta ao banco' },
    { pontos: 8, id: 'copa', nome: 'Copa do Brasil', premio: 'Compre 2 cartas' },
    { pontos: 12, id: 'libertadores', nome: 'Libertadores', premio: '1 carta até 5 de graça' },
    { pontos: 16, id: 'reta', nome: 'Reta Final', premio: '+1 torcida por turno' },
    { pontos: TOPO, id: 'campeao', nome: 'Campeão', premio: 'Fim do campeonato' }
  ];

  /* ---------- lógica (estado é JSON puro) ---------- */

  function hashSemente(seed) {
    const s = String(seed);
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return h >>> 0;
  }

  // mulberry32
  function rng(seed) {
    let a = hashSemente(seed);
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function create(playerIds, seed) {
    const sorte = playerIds.map((_, i) => i + 1);
    const rand = rng(seed);
    for (let i = sorte.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [sorte[i], sorte[j]] = [sorte[j], sorte[i]];
    }
    const jogadores = {};
    playerIds.forEach((id, i) => {
      jogadores[id] = {
        pontos: 0, vitorias: 0, empates: 0, gp: 0, gc: 0,
        graves: 0, marcasTotal: 0, sorteio: sorte[i]
      };
    });
    return { jogadores, ordem: playerIds.slice(), ataques: {} };
  }

  function jogador(prog, id) {
    if (!Object.prototype.hasOwnProperty.call(prog.jogadores, id)) {
      throw new Error('Jogador desconhecido no campeonato: ' + id);
    }
    return prog.jogadores[id];
  }

  // Os pontos só sobem e param no topo; devolve os marcos cruzados nesta chamada.
  function addPontos(prog, id, v) {
    const j = jogador(prog, id);
    const antes = j.pontos;
    j.pontos = Math.min(TOPO, antes + Math.max(0, v || 0));
    const marcos = MARCOS.filter((m) => antes < m.pontos && j.pontos >= m.pontos).map((m) => m.id);
    return { pontos: j.pontos, marcos };
  }

  function addResultado(prog, id, resultado) {
    const j = jogador(prog, id);
    const gp = resultado.gp || 0;
    const gc = resultado.gc || 0;
    if (resultado.vitoria) j.vitorias += 1;
    else if (gp === gc) j.empates += 1;
    j.gp += gp;
    j.gc += gc;
    return addPontos(prog, id, resultado.pontos);
  }

  function registrarAtaque(prog, atacanteId, alvoId) {
    jogador(prog, atacanteId);
    jogador(prog, alvoId);
    const de = (prog.ataques[atacanteId] = prog.ataques[atacanteId] || {});
    de[alvoId] = (de[alvoId] || 0) + 1;
  }

  function registrarMarcas(prog, id, v) {
    jogador(prog, id).marcasTotal += Math.max(0, v || 0);
  }

  function registrarGrave(prog, id) {
    jogador(prog, id).graves += 1;
  }

  // Critérios 1 a 4: pontos, vitórias, saldo, gols pró.
  function compararCampanha(a, b) {
    return b.pontos - a.pontos || b.vitorias - a.vitorias ||
      (b.gp - b.gc) - (a.gp - a.gc) || b.gp - a.gp;
  }

  function tabela(prog) {
    const linhas = prog.ordem.map((id) => Object.assign({ id }, prog.jogadores[id]));
    // Confronto direto (5): só contam ataques entre quem está empatado em 1 a 4.
    linhas.forEach((a) => {
      const feitos = prog.ataques[a.id] || {};
      a.confronto = linhas.reduce(
        (soma, b) => (b !== a && compararCampanha(a, b) === 0 ? soma + (feitos[b.id] || 0) : soma), 0);
    });
    linhas.sort((a, b) =>
      compararCampanha(a, b) ||
      b.confronto - a.confronto ||
      a.graves - b.graves ||
      a.marcasTotal - b.marcasTotal ||
      a.sorteio - b.sorteio);
    return linhas.map((l, i) => ({
      id: l.id, posicao: i + 1, pontos: l.pontos, vitorias: l.vitorias, empates: l.empates,
      gp: l.gp, gc: l.gc, saldo: l.gp - l.gc
    }));
  }

  function lanterna(prog) {
    if (prog.ordem.length < 2) return null;
    const menor = Math.min(...prog.ordem.map((id) => prog.jogadores[id].pontos));
    const ultimos = prog.ordem.filter((id) => prog.jogadores[id].pontos === menor);
    return ultimos.length === 1 ? ultimos[0] : null;
  }

  function campeao(prog) {
    const linha = tabela(prog).find((l) => l.pontos >= TOPO);
    return linha ? linha.id : null;
  }

  /* ---------- visual ---------- */

  const DURACAO = 800; // ms da subida
  // Lembra o que já foi desenhado de cada campeonato, para animar só quem subiu.
  const memoria = new WeakMap();

  const CSS = `
.vpf-mapa{--u:18px;--tinta:#f4efdc;--gramaA:#14452f;--gramaB:#18503a;--ouro:#f2c14e;box-sizing:border-box;width:100%;max-width:440px;min-width:0;padding:10px 8px 8px;background:#0e3022;color:var(--tinta);border:2px solid var(--tinta);border-radius:4px;font-family:"Arial Narrow","Roboto Condensed","Liberation Sans Narrow",Arial,sans-serif;line-height:1.15}
.vpf-mapa *{box-sizing:border-box;margin:0;padding:0}
.vpf-mapa-titulo{display:flex;justify-content:space-between;align-items:baseline;gap:8px;padding:0 2px 8px;font-size:15px;font-weight:700}
.vpf-mapa-titulo small{font-size:12px;font-weight:400;opacity:.8}
.vpf-mapa-campo{position:relative;height:calc(var(--u) * ${TOPO} + 66px);overflow:hidden;background:var(--gramaA);border:2px solid rgba(244,239,220,.75)}
.vpf-mapa-faixa{position:absolute;left:0;right:0;height:calc(var(--u) * 4)}
.vpf-mapa-faixa:nth-of-type(even){background:var(--gramaB)}
.vpf-mapa-marco{position:absolute;left:0;right:0;height:0;border-top:2px solid rgba(244,239,220,.55)}
.vpf-mapa-marco-campeao{border-top:4px double var(--ouro)}
.vpf-mapa-rotulo{position:absolute;left:5px;top:0;width:calc(36% - 6px);transform:translateY(-50%);padding:3px 4px;background:var(--tinta);color:#10251b;border-radius:2px;box-shadow:2px 2px 0 rgba(0,0,0,.35)}
.vpf-mapa-marco-campeao .vpf-mapa-rotulo{background:var(--ouro)}
.vpf-mapa-rotulo b{display:block;font-size:11px}
.vpf-mapa-rotulo b i{font-style:normal;font-size:15px;margin-right:3px}
.vpf-mapa-rotulo span{display:block;font-size:11px}
.vpf-mapa-quem{display:flex;gap:2px;margin-top:2px}
.vpf-mapa-quem u{width:8px;height:8px;border-radius:50%;background:var(--cor);border:1px solid #10251b}
.vpf-mapa-raias{position:absolute;top:0;bottom:0;left:36%;right:2px;display:flex}
.vpf-mapa-raia{position:relative;flex:1;min-width:0}
.vpf-mapa-rastro{position:absolute;left:calc(50% - 3px);width:6px;bottom:18px;height:calc(var(--u) * var(--pontos));background:var(--cor);border-radius:3px;box-shadow:0 0 0 1px rgba(255,255,255,.35)}
.vpf-mapa-peao{position:absolute;z-index:2;left:50%;bottom:calc(18px + var(--u) * var(--pontos));width:36px;height:32px;margin:0 0 -16px -18px;filter:drop-shadow(0 0 1px #fff) drop-shadow(0 3px 2px rgba(0,0,0,.55))}
.vpf-mapa-camisa{display:flex;align-items:center;justify-content:center;width:100%;height:100%;padding-top:3px;background:var(--cor);color:var(--numero);font-size:16px;font-weight:700;clip-path:polygon(30% 0,40% 0,50% 12%,60% 0,70% 0,100% 20%,89% 45%,77% 38%,77% 100%,23% 100%,23% 38%,11% 45%,0 20%)}
.vpf-mapa-ganho{position:absolute;z-index:3;left:50%;bottom:calc(36px + var(--u) * var(--pontos));transform:translateX(-50%);color:var(--ouro);font-size:15px;font-weight:700;text-shadow:0 1px 2px #000;opacity:0;pointer-events:none}
.vpf-mapa-times{display:flex;margin:6px 4px 0 36%;list-style:none}
.vpf-mapa-ficha{flex:1;min-width:0;margin:0 1px;padding:4px 0;text-align:center;border-top:5px solid var(--cor);background:rgba(244,239,220,.1);font-size:11px;overflow-wrap:break-word}
.vpf-mapa-ficha b{display:block;font-size:14px}
.vpf-mapa-ficha strong{display:block;font-size:11px}
.vpf-mapa-ficha span{display:block;opacity:.85}
.vpf-mapa-ficha em{display:inline-block;margin-top:2px;padding:0 3px;border-radius:2px;background:#c8432f;color:#fff;font-style:normal;font-weight:700}
.vpf-mapa-ficha-campeao{background:var(--ouro);color:#10251b}
.vpf-mapa-subiu .vpf-mapa-peao{animation:vpf-mapa-sobe ${DURACAO}ms cubic-bezier(.3,.8,.3,1) var(--atraso) both}
.vpf-mapa-subiu .vpf-mapa-rastro{animation:vpf-mapa-rastro ${DURACAO}ms cubic-bezier(.3,.8,.3,1) var(--atraso) both}
.vpf-mapa-subiu .vpf-mapa-ganho{animation:vpf-mapa-ganho 1400ms ease-out var(--atraso) both}
@keyframes vpf-mapa-sobe{from{bottom:calc(18px + var(--u) * var(--de));transform:scale(1)}50%{transform:scale(1.3) rotate(-7deg)}to{bottom:calc(18px + var(--u) * var(--pontos));transform:scale(1)}}
@keyframes vpf-mapa-rastro{from{height:calc(var(--u) * var(--de))}to{height:calc(var(--u) * var(--pontos))}}
@keyframes vpf-mapa-ganho{0%{opacity:0;margin-bottom:-10px}30%,70%{opacity:1;margin-bottom:0}100%{opacity:0;margin-bottom:12px}}
@media (max-width:360px){.vpf-mapa{--u:17px;padding:8px 4px 6px}.vpf-mapa-peao{width:32px;height:29px;margin-left:-16px}.vpf-mapa-camisa{font-size:14px}}
@media (prefers-reduced-motion:reduce){.vpf-mapa-subiu .vpf-mapa-peao,.vpf-mapa-subiu .vpf-mapa-rastro,.vpf-mapa-subiu .vpf-mapa-ganho{animation:none}}
`;

  function injetarEstilo(doc) {
    if (doc.getElementById('vpf-mapa-estilo')) return;
    const estilo = doc.createElement('style');
    estilo.id = 'vpf-mapa-estilo';
    estilo.textContent = CSS;
    (doc.head || doc.documentElement).appendChild(estilo);
  }

  function no(doc, tag, classe, texto) {
    const el = doc.createElement(tag);
    if (classe) el.className = classe;
    if (texto !== undefined) el.textContent = texto;
    return el;
  }

  // Número escuro em camisa clara, claro em camisa escura (cores hexadecimais).
  function corDoNumero(cor) {
    let h = String(cor).trim().replace('#', '');
    if (h.length === 3) h = h.replace(/./g, '$&$&');
    if (!/^[0-9a-f]{6}$/i.test(h)) return '#fff';
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#10251b' : '#fff';
  }

  const saldoTexto = (n) => (n > 0 ? '+' + n : String(n));
  const alturaDe = (pontos) => `calc(18px + var(--u) * ${pontos})`;

  // Guarda, por jogador, a última subida; um novo desenho no meio dela continua de onde estava.
  function subidas(prog, ids) {
    const agora = Date.now();
    let visto = memoria.get(prog);
    if (!visto) memoria.set(prog, (visto = {}));
    const saida = {};
    ids.forEach((id) => {
      const pontos = prog.jogadores[id].pontos;
      const v = visto[id];
      if (!v) visto[id] = { pontos, de: pontos, inicio: 0 };
      else if (v.pontos !== pontos) visto[id] = { pontos, de: v.pontos, inicio: agora };
      const s = visto[id];
      const passou = agora - s.inicio;
      if (s.pontos > s.de && passou < 1400) saida[id] = { de: s.de, passou };
    });
    return saida;
  }

  function render(containerEl, prog, jogadores) {
    const doc = containerEl.ownerDocument;
    injetarEstilo(doc);

    const times = jogadores.filter((t) => prog.jogadores[t.id]);
    const classificacao = {};
    tabela(prog).forEach((l) => { classificacao[l.id] = l; });
    const ultimo = lanterna(prog);
    const vencedor = campeao(prog);
    const subindo = subidas(prog, times.map((t) => t.id));

    const mapa = no(doc, 'div', 'vpf-mapa');
    mapa.setAttribute('role', 'group');
    mapa.setAttribute('aria-label', 'Mapa do campeonato');

    const titulo = no(doc, 'div', 'vpf-mapa-titulo', 'Subida no campeonato');
    titulo.appendChild(no(doc, 'small', '', `${TOPO} encerra`));
    mapa.appendChild(titulo);

    const campo = no(doc, 'div', 'vpf-mapa-campo');
    for (let base = 0; base < TOPO; base += 4) {
      const faixa = no(doc, 'div', 'vpf-mapa-faixa');
      faixa.style.bottom = alturaDe(base);
      campo.appendChild(faixa);
    }

    MARCOS.forEach((m) => {
      const linha = no(doc, 'div', 'vpf-mapa-marco vpf-mapa-marco-' + m.id);
      linha.style.bottom = alturaDe(m.pontos);
      const rotulo = no(doc, 'div', 'vpf-mapa-rotulo');
      const nome = no(doc, 'b');
      nome.appendChild(no(doc, 'i', '', String(m.pontos)));
      nome.appendChild(no(doc, 'span', '', m.nome));
      nome.lastChild.style.display = 'inline';
      rotulo.appendChild(nome);
      rotulo.appendChild(no(doc, 'span', '', m.premio));
      const chegaram = times.filter((t) => prog.jogadores[t.id].pontos >= m.pontos);
      if (chegaram.length) {
        const quem = no(doc, 'div', 'vpf-mapa-quem');
        chegaram.forEach((t) => {
          const ponto = no(doc, 'u');
          ponto.style.setProperty('--cor', t.cor);
          ponto.setAttribute('title', t.nome);
          quem.appendChild(ponto);
        });
        rotulo.appendChild(quem);
      }
      linha.appendChild(rotulo);
      campo.appendChild(linha);
    });

    const raias = no(doc, 'div', 'vpf-mapa-raias');
    const fichas = no(doc, 'ul', 'vpf-mapa-times');
    times.forEach((t) => {
      const linha = classificacao[t.id];
      const sobe = subindo[t.id];

      const raia = no(doc, 'div', 'vpf-mapa-raia' + (sobe ? ' vpf-mapa-subiu' : ''));
      raia.style.setProperty('--cor', t.cor);
      raia.style.setProperty('--numero', corDoNumero(t.cor));
      raia.style.setProperty('--pontos', String(linha.pontos));
      if (sobe) {
        raia.style.setProperty('--de', String(sobe.de));
        raia.style.setProperty('--atraso', `-${sobe.passou}ms`);
      }
      raia.appendChild(no(doc, 'div', 'vpf-mapa-rastro'));
      const peao = no(doc, 'div', 'vpf-mapa-peao');
      peao.setAttribute('role', 'img');
      peao.setAttribute('aria-label', `${t.nome}: ${linha.pontos} pontos`);
      peao.setAttribute('title', `${t.nome}: ${linha.pontos} pontos`);
      peao.appendChild(no(doc, 'div', 'vpf-mapa-camisa', String(linha.pontos)));
      raia.appendChild(peao);
      if (sobe) raia.appendChild(no(doc, 'div', 'vpf-mapa-ganho', '+' + (linha.pontos - sobe.de)));
      raias.appendChild(raia);

      const ficha = no(doc, 'li', 'vpf-mapa-ficha' + (vencedor === t.id ? ' vpf-mapa-ficha-campeao' : ''));
      ficha.style.setProperty('--cor', t.cor);
      ficha.appendChild(no(doc, 'b', '', linha.posicao + 'º'));
      ficha.appendChild(no(doc, 'strong', '', t.nome));
      ficha.appendChild(no(doc, 'span', '', `${linha.vitorias} V`));
      ficha.appendChild(no(doc, 'span', '', `SG ${saldoTexto(linha.saldo)}`));
      if (ultimo === t.id) {
        const lant = no(doc, 'em', '', 'lanterna');
        lant.setAttribute('title', '+1 de torcida no começo do turno');
        ficha.appendChild(lant);
      }
      fichas.appendChild(ficha);
    });
    campo.appendChild(raias);
    mapa.appendChild(campo);
    mapa.appendChild(fichas);

    containerEl.textContent = '';
    containerEl.appendChild(mapa);
  }

  VPF.progress = {
    TOPO, MARCOS, create, addResultado, addPontos, registrarAtaque, registrarMarcas,
    registrarGrave, tabela, lanterna, campeao, render
  };
})(globalThis);
