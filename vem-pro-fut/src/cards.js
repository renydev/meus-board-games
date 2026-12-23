/* Dados do jogo. Para balancear, mexa só aqui.
   Toda carta tem Ataque e Defesa. "extra" soma pontos numa situação:
   passe, lancamento, chute (atacando); goleiro (defendendo chute); falta (atacando após sofrer falta). */
(function (root) {
  const CARDS = {
    // Baralho inicial
    drible: { nome: 'Drible', tipo: 'drible', atk: 2, def: 1, torcida: 1 },
    chute: { nome: 'Chute', tipo: 'jogada', atk: 2, def: 1, extra: { chute: 2 } },
    carrinho: { nome: 'Carrinho', tipo: 'jogada', atk: 1, def: 3 },
    substituicao: { nome: 'Substituição', tipo: 'acao', acao: 'substituicao', texto: 'Compre 2 cartas e queime 1 da mão.' },

    // Mercado: Jogadas
    toque: { nome: 'Toque Simples', tipo: 'jogada', custo: 2, atk: 2, def: 2, tabela: 1 },
    passe: { nome: 'Passe Curto', tipo: 'jogada', custo: 3, atk: 3, def: 1, extra: { passe: 2 } },
    marcacao: { nome: 'Marcação Individual', tipo: 'jogada', custo: 3, atk: 1, def: 4 },
    zagueiro: { nome: 'Zagueiro Linha de Fundo', tipo: 'jogada', custo: 4, atk: 1, def: 4, extra: { goleiro: 2 } },
    falta: { nome: 'Falta Padrão', tipo: 'jogada', custo: 4, atk: 3, def: 1, extra: { falta: 4 } },
    pedalada: { nome: 'Pedalada', tipo: 'drible', custo: 4, atk: 4, def: 1, torcida: 1 },
    elastico: { nome: 'Elástico', tipo: 'drible', custo: 4, atk: 3, def: 3, torcida: 1 },
    corrida: { nome: 'Corrida Lateral', tipo: 'drible', custo: 5, atk: 5, def: 1, torcida: 1, extra: { lancamento: 2 }, fadiga: true },

    // Mercado: Jogadores
    camisa10: { nome: 'Camisa 10', tipo: 'jogador', custo: 7, atk: 5, def: 2, compra: 1 },
    xerife: { nome: 'Xerife da Área', tipo: 'jogador', custo: 7, atk: 2, def: 6 },
    foguinho: { nome: 'Foguinho', tipo: 'jogador', custo: 7, atk: 4, def: 2, torcida: 1, extra: { chute: 3 } },
    muralha: { nome: 'Muralha', tipo: 'jogador', custo: 6, atk: 1, def: 4, extra: { goleiro: 4 } },

    // Sempre à venda e carta ganha
    impedimento: { nome: 'Impedimento', tipo: 'tecnica', custo: 3, atk: 0, def: 1, texto: 'Rouba a bola de um passe ou lançamento que entraria na sua área.' },
    contusao: { nome: 'Contusão', tipo: 'contusao', custo: 3, atk: 0, def: 0, texto: 'Não vale nada.' },
    gol: { nome: 'Carta de Gol', tipo: 'acao', acao: 'gol', texto: '+1 de Torcida e compre 1 carta.' },
  };

  const FORMATIONS = {
    '4-4-2': { linhas: [4, 4, 2], custo: 4, chute: 1, texto: 'Seus chutes ganham +1.' },
    '4-3-3': { linhas: [4, 3, 3], custo: 4, atk: 1, def: -1, texto: '+1 atacando, −1 defendendo.' },
    '5-3-2': { linhas: [5, 3, 2], custo: 4, atk: -1, def: 1, texto: '+1 defendendo, −1 atacando.' },
    '4-5-1': { linhas: [4, 5, 1], custo: 4, contra: 2, texto: 'Seu contra-ataque ganha mais +2.' },
    '3-5-2': { linhas: [3, 5, 2], custo: 4, segurar: 1, texto: 'Segurar a bola compra 1 carta a mais.' },
  };

  // Jogadas do ataque. "rival" é a vantagem inicial da defesa.
  const PLAYS = {
    passe: { nome: 'Passe', casas: 1, rival: 0 },
    lancamento: { nome: 'Lançamento', casas: 2, rival: 2 },
    chute: { nome: 'Chute', gol: true, rival: { 3: 3, 4: 1 } }, // por zona de quem ataca
  };

  const SETUP = {
    lances: 18,          // 5 minutos cada
    acrescimos: 6,       // gol de ouro
    maoInicial: 5,
    cartaSemSaida: 1,    // compensa quem não dá a saída
    maoMaxima: 7,
    compraPorLance: 2,
    compraSegurar: 2,
    compraEmbalo: 1,     // quem avança compra a mais no próximo lance
    contraAtaque: 2,
    bonusFalta: 2,
    faltasMax: 2,        // a segunda expulsa: 1 carta a menos por lance
    torcidaDesarme: 1,
    torcidaAoSofrerGol: 3,
    baralhoInicial: { drible: 5, chute: 2, carrinho: 2, substituicao: 1 },
    monteJogada: { toque: 2, passe: 2, marcacao: 2, zagueiro: 1, falta: 1, pedalada: 1, elastico: 1, corrida: 1 },
    monteJogador: { camisa10: 1, xerife: 1, foguinho: 1, muralha: 1 },
    vagas: { jogada: 4, jogador: 2 },
    fixas: { impedimento: 2, contusao: 2 },
  };

  const TEAMS = [
    { nome: 'Fornalha', cor: '#1d1d22', cor2: '#ffffff' },
    { nome: 'Gavião', cor: '#c4202b', cor2: '#1d1d22' },
    { nome: 'Almirante', cor: '#ffffff', cor2: '#1d1d22' },
    { nome: 'Hércules', cor: '#ffffff', cor2: '#c4202b' },
    { nome: 'Javali', cor: '#0b5b3b', cor2: '#ffffff' },
    { nome: 'Titã', cor: '#ffffff', cor2: '#6b4fa0' },
    { nome: 'Tubarão', cor: '#ffffff', cor2: '#2f7fc1' },
  ];

  root.VPF = Object.assign(root.VPF || {}, { CARDS, FORMATIONS, PLAYS, SETUP, TEAMS });
})(globalThis);
