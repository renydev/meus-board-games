/* Vem pro Fut: ícones das mecânicas. O `texto` das cartas continua por extenso (dados e testes);
   aqui ele vira ícones só na hora de desenhar. */
(function (root) {
  const VPF = (root.VPF = root.VPF || {});

  const DESENHOS = {
    torcida: '<path d="M2 5h3l8-4v13l-8-4H2z"/><path d="M4 11h3l1 4H5z"/>',
    carta: '<rect x="1" y="4" width="8" height="11" rx="1" opacity=".55"/><rect x="6" y="1" width="9" height="12" rx="1"/>',
    ponto: '<path d="M4 1h8v2h3v2c0 2-1.500 3.200-3.300 3.200A4 4 0 0 1 9 10.900V12h2v3H5v-3h2v-1.100A4 4 0 0 1 4.300 8.200C2.500 8.200 1 7 1 5V3h3z"/>',
    marca: '<path d="M6 1h4v5h5v4h-5v5H6v-5H1V6h5z"/>',
    cura: '<path d="M8 14.500S1 10 1 5.500C1 3.500 2.600 2 4.500 2 6 2 7.400 3 8 4.200 8.600 3 10 2 11.500 2 13.400 2 15 3.500 15 5.500 15 10 8 14.500 8 14.500z"/>',
    queima: '<path d="M8 0c1 3 5.500 5 5.500 9.500a5.500 5.500 0 0 1-11 0C2.500 7 3.500 5.500 5 4.500c0 1.500.500 2.500 1.500 2.800C6 5 6.500 2 8 0z"/>',
    banco: '<path d="M1 3h14v4H1zM1 9h14v2.500H1zM2.500 11.500h2.500V15H2.500zM11 11.500h2.500V15H11z"/>',
    descarte: '<path d="M6 1h4v5h3.500L8 12 2.500 6H6zM2 13h12v2.500H2z"/>',
    rival: '<circle cx="8" cy="8" r="6.200" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="8" cy="8" r="2.600"/>',
    escudo: '<path d="M8 0l7 2.500V8c0 4-3.500 6.800-7 8-3.500-1.200-7-4-7-8V2.500z"/>'
  };

  const NOMES = {
    torcida: 'torcida', carta: 'comprar carta', ponto: 'ponto no campeonato', marca: 'marca de lesão',
    cura: 'curar marca', queima: 'queimar (sai do jogo)', banco: 'banco de reserva',
    descarte: 'descarte', rival: 'atinge um rival', escudo: 'imune'
  };

  const svg = (k) => `<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">${DESENHOS[k]}</svg>`;

  // ícone sozinho, no lugar de uma palavra
  const icone = (k, rotulo) =>
    `<span class="ic ic-${k}" role="img" aria-label="${rotulo || NOMES[k]}" title="${NOMES[k]}">${svg(k)}</span>`;

  // ícone com número, lido como uma coisa só
  const ficha = (k, valor, rotulo) =>
    `<span class="ficha ic-${k}" role="img" aria-label="${rotulo}" title="${rotulo}">${svg(k)}<b>${valor}</b></span>`;

  // A ordem importa: as frases com número vêm antes das palavras soltas.
  const REGRAS = [
    [/([+−]\d+) (?:de )?torcida/g, (m, v) => ficha('torcida', v, `${v} torcida`)],
    [/[Cc]ompre mais (\d+)/g, (m, n) => ficha('carta', '+' + n, `compre mais ${n}`)],
    [/[Cc]ompre (\d+) cartas?/g, (m, n) => ficha('carta', '+' + n, `compre ${n} carta(s)`)],
    [/([+−]\d+) pontos?(?: no campeonato)?/g, (m, v) => ficha('ponto', v, `${v} ponto no campeonato`)],
    [/(\d+) pontos? no campeonato/g, (m, n) => ficha('ponto', '+' + n, `${n} ponto no campeonato`)],
    [/[Cc]ure até (\d+) marcas?/g, (m, n) => ficha('cura', 'até −' + n, `cure até ${n} marca(s)`)],
    [/[Cc]ure (\d+) marcas?/g, (m, n) => ficha('cura', '−' + n, `cure ${n} marca(s)`)],
    [/[Ll]ev[ae] (\d+) marcas?/g, (m, n) => ficha('marca', '+' + n, `leve ${n} marca(s)`)],
    [/(\d+) marcas?/g, (m, n) => ficha('marca', n, `${n} marca(s)`)],
    [/\bmarcas?\b/g, () => icone('marca', 'marca')],
    [/[Qq]ueime/g, () => icone('queima', 'queime')],
    [/\b[Bb]anco\b/g, () => icone('banco', 'banco')],
    [/\bdescarta\b/g, (m) => icone('descarte', ' ') + ' ' + m],
    [/\bdescarte\b/g, (m) => icone('descarte', ' ') + ' ' + m],
    [/\b[Uu]m rival\b/g, (m) => icone('rival', ' ') + ' ' + m],
    [/\bImune\b/g, (m) => icone('escudo', ' ') + ' ' + m],
    [/\btorcida\b/g, () => icone('torcida', 'torcida')]
  ];

  // Recebe texto já escapado e devolve HTML. Cada trecho trocado é guardado fora,
  // para uma regra seguinte não mexer dentro do que outra já desenhou.
  function formatar(texto) {
    const guardados = [];
    let s = String(texto);
    REGRAS.forEach(([re, f]) => {
      s = s.replace(re, (...m) => `\u0001${guardados.push(f(...m)) - 1}\u0001`);
    });
    const soltar = (t) => t.replace(/\u0001(\d+)\u0001/g, (m, i) => soltar(guardados[i]));
    return soltar(s);
  }

  const torcida = (n) => ficha('torcida', '+' + n, `+${n} torcida`);

  const legenda = () => Object.keys(DESENHOS)
    .map((k) => `<li class="ic-${k}">${svg(k)}<span>${NOMES[k]}</span></li>`).join('');

  VPF.icones = { formatar, torcida, legenda, NOMES };
  if (typeof module !== 'undefined') module.exports = VPF.icones;
})(globalThis);
