/* Dados do jogo. Para balancear, mexa só aqui.
   Fonte: "Baralho mínimo para playtest" + planilha "Cartas para comprar". */
(function (root) {
  const CARDS = {
    // Baralho inicial
    substituicao: { nome: 'Substituição', tipo: 'acao', acao: 'substituicao', texto: 'Compre 1 carta e queime 1 da mão.' },
    drible: { nome: 'Drible', tipo: 'drible', atk: 1, torcida: 1 },
    chute: { nome: 'Chute', tipo: 'jogada', atk: 2 },
    carrinho: { nome: 'Carrinho', tipo: 'jogada', def: 2 },

    // Mercado: monte de Jogada
    toque: { nome: 'Toque Simples', tipo: 'jogada', custo: 2, atk: 2, def: 2 },
    passe: { nome: 'Passe Curto', tipo: 'jogada', custo: 3, atk: 3 },
    marcacao: { nome: 'Marcação Individual', tipo: 'jogada', custo: 3, def: 3 },
    zagueiro: { nome: 'Zagueiro Linha de Fundo', tipo: 'jogada', custo: 4, def: 4 },
    falta: { nome: 'Falta Padrão', tipo: 'jogada', custo: 5, atk: 4 },
    pedalada: { nome: 'Pedalada', tipo: 'drible', custo: 4, atk: 2, torcida: 1 },
    elastico: { nome: 'Elástico', tipo: 'drible', custo: 4, def: 2, torcida: 1 },
    corrida: { nome: 'Corrida Lateral', tipo: 'drible', custo: 6, atk: 5, torcida: 1, fadiga: true },

    // Mercado: monte de Jogador
    camisa10: { nome: 'Camisa 10', tipo: 'jogador', custo: 8, atk: 5 },
    xerife: { nome: 'Xerife da Área', tipo: 'jogador', custo: 8, def: 5 },
    foguinho: { nome: 'Foguinho', tipo: 'jogador', custo: 7, atk: 4, torcida: 1 },
    muralha: { nome: 'Muralha', tipo: 'jogador', custo: 9, def: 6 },

    // Exposição fixa e carta ganha
    impedimento: { nome: 'Impedimento', tipo: 'tecnica', custo: 4, texto: 'Anula o puxão. Só defendendo, com a bola no Ataque ou na Grande área.' },
    contusao: { nome: 'Contusão', tipo: 'contusao', custo: 4, texto: 'Não faz nada: só ocupa espaço na mão.' },
    gol: { nome: 'Carta de Gol', tipo: 'acao', acao: 'gol', texto: '+1 de Torcida e compre 1 carta.' },
  };

  const FORMATIONS = {
    '4-4-2': { linhas: [4, 4, 2], atk: 0, def: 0, texto: 'Sem bônus nem penalidade.' },
    '4-3-3': { linhas: [4, 3, 3], custo: 6, atk: 1, def: -1, texto: 'Cartas de Ataque +1, cartas de Defesa −1.' },
    '4-5-1': { linhas: [4, 5, 1], custo: 6, atk: 0, def: 0, contraAtaque: 2, texto: 'Substituição logo após recuperar a posse: +2 de Ataque.' },
  };

  const SETUP = {
    rodadas: 9,
    mao: 5,
    torcidaAoSofrerGol: 3,
    baralhoInicial: { substituicao: 1, drible: 5, chute: 2, carrinho: 2 },
    monteJogada: { toque: 2, passe: 2, marcacao: 2, zagueiro: 1, falta: 1, pedalada: 1, elastico: 1 },
    monteJogador: { camisa10: 1, xerife: 1, foguinho: 1, muralha: 1 },
    vagas: { jogada: 4, jogador: 2 },
    fixas: { impedimento: 1, contusao: 2 },
    formacoesAVenda: ['4-3-3', '4-5-1'],
  };

  const TEAMS = [
    { nome: 'Fornalha', cor: '#1d1d22', cor2: '#ffffff' },
    { nome: 'Gavião', cor: '#c4202b', cor2: '#1d1d22' },
    { nome: 'Almirante', cor: '#ffffff', cor2: '#1d1d22' },
    { nome: 'Hércules', cor: '#ffffff', cor2: '#c4202b' },
    { nome: 'Javali', cor: '#0b5b3b', cor2: '#ffffff' },
    { nome: 'Titã', cor: '#e9e9ee', cor2: '#3a3f4a' },
    { nome: 'Tubarão', cor: '#ffffff', cor2: '#2f7fc1' },
  ];

  // Nomes das zonas do ponto de vista de quem ataca (0 = a própria área)
  const ZONES = ['Grande área própria', 'Defesa', 'Meio-campo', 'Ataque', 'Grande área adversária'];

  root.VPF = Object.assign(root.VPF || {}, { CARDS, FORMATIONS, SETUP, TEAMS, ZONES });
})(globalThis);
