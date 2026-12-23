/* Dados do jogo. Para balancear, mexa só aqui.
   Ataque:  mov = tipo do movimento; casas = destinos possíveis [zonas à frente, corredores para o lado];
            passos = quantas vezes repete com a mesma carta; nota = o que o desenho da carta não mostra.
   Defesa:  para = tipos de movimento que a carta barra quando está marcando uma casa. */
(function (root) {
  const RETO = [[1, 0]], TOQUE = [[1, 0], [0, -1], [0, 1]], DIAGONAL = [[1, 0], [1, -1], [1, 1]];

  const CARDS = {
    // Baralho inicial
    toque: { nome: 'Toque', tipo: 'jogada', mov: 'toque', casas: TOQUE, texto: '1 casa para a frente ou para o lado.' },
    drible: { nome: 'Drible', tipo: 'drible', mov: 'drible', casas: RETO, torcida: 1, texto: '1 casa para a frente.' },
    lancamento: { nome: 'Lançamento', tipo: 'jogada', mov: 'lancamento', casas: [[2, 0]], nota: 'Pelo alto', texto: '2 casas para a frente, por cima da marcação do meio.' },
    chute: { nome: 'Chute', tipo: 'chute', chute: true, texto: 'Finaliza com força: da área ou, pelo meio, de longe.' },
    carrinho: { nome: 'Carrinho', tipo: 'defesa', para: ['toque'], texto: 'Barra Toque.' },
    marcacao: { nome: 'Marcação', tipo: 'defesa', para: ['drible'], texto: 'Barra Drible.' },
    substituicao: { nome: 'Substituição', tipo: 'acao', acao: 'substituicao', texto: 'Compre 2 cartas e queime 1 da mão.' },

    // Mercado: Jogadas
    diagonal: { nome: 'Passe em Diagonal', tipo: 'jogada', custo: 2, mov: 'toque', casas: DIAGONAL, texto: '1 casa para a frente, reto ou na diagonal.' },
    tabela: { nome: 'Tabela', tipo: 'jogada', custo: 3, mov: 'toque', casas: TOQUE, passos: 2, nota: '2 vezes', texto: 'Dois Toques seguidos.' },
    virada: { nome: 'Virada de Jogo', tipo: 'jogada', custo: 3, mov: 'lancamento', casas: [[0, -2], [0, 2], [0, -1], [0, 1], [1, -1], [1, 1], [1, -2], [1, 2]], texto: 'Outro corredor, na mesma zona ou na próxima.' },
    pedalada: { nome: 'Pedalada', tipo: 'drible', custo: 3, mov: 'drible', casas: RETO, torcida: 1, seduz: 2, nota: 'Venceu marcação: +2', texto: '1 casa para a frente. Se passar por uma marcação, compre 2 cartas.' },
    elastico: { nome: 'Elástico', tipo: 'drible', custo: 4, mov: 'drible', casas: DIAGONAL, torcida: 1, texto: '1 casa para a frente, reto ou na diagonal.' },
    corrida: { nome: 'Corrida Lateral', tipo: 'drible', custo: 4, mov: 'drible', casas: RETO, passos: 2, torcida: 1, fadiga: true, nota: '2 vezes e queima', texto: 'Dois Dribles seguidos. Queima após o uso.' },
    olheiro: { nome: 'Cabeça Erguida', tipo: 'acao', custo: 2, acao: 'espiar', compra: 1, texto: 'No ataque: veja uma marcação do rival e compre 1 carta.' },
    bote: { nome: 'Bote Certo', tipo: 'defesa', custo: 4, para: ['toque', 'drible'], texto: 'Barra Toque e Drible.' },
    linha: { nome: 'Linha Alta', tipo: 'defesa', custo: 3, para: ['toque', 'lancamento'], texto: 'Barra Toque e Lançamento.' },

    // Mercado: Jogadores
    camisa10: { nome: 'Camisa 10', tipo: 'jogador', custo: 6, mov: 'toque', casas: [...TOQUE, [1, -1], [1, 1]], compra: 1, nota: 'Compre 1 carta', texto: '1 casa para a frente, para o lado ou na diagonal. Compre 1 carta.' },
    foguinho: { nome: 'Foguinho', tipo: 'jogador', custo: 6, chute: true, longe: true, texto: 'Chute em que o goleiro cobre só 1 canto, até de longe.' },
    xerife: { nome: 'Xerife da Área', tipo: 'jogador', custo: 6, para: ['toque', 'drible', 'lancamento'], texto: 'Barra qualquer movimento.' },
    muralha: { nome: 'Muralha', tipo: 'jogador', custo: 5, goleiro: true, texto: 'Num chute do rival, cobre 1 canto a mais. Sempre sobra um aberto.' },

    // Sempre à venda e carta ganha
    impedimento: { nome: 'Impedimento', tipo: 'defesa', custo: 2, para: ['lancamento'], texto: 'Barra Lançamento.' },
    contusao: { nome: 'Contusão', tipo: 'contusao', custo: 3, texto: 'Não barra ninguém. Só serve de blefe.' },
    gol: { nome: 'Carta de Gol', tipo: 'acao', acao: 'gol', texto: '+1 de Torcida e compre 1 carta.' },
  };

  const FORMATIONS = {
    '4-4-2': { linhas: [4, 4, 2], custo: 4, matador: true, texto: 'Na área, finaliza com força mesmo sem a carta Chute.' },
    '4-3-3': { linhas: [4, 3, 3], custo: 4, pontas: true, texto: 'Dos lados, chuta nos 3 cantos.' },
    '5-3-2': { linhas: [5, 3, 2], custo: 4, marcas: 1, texto: 'Marca 1 casa a mais.' },
    '4-5-1': { linhas: [4, 5, 1], custo: 4, contra: 1, texto: 'Ao roubar a bola, compra 1 carta a mais.' },
    '3-5-2': { linhas: [3, 5, 2], custo: 4, posse: 1, texto: 'Ao parar a jogada com a bola, compra 1 carta a mais.' },
  };

  const MOVES = { toque: { nome: 'Toque', de: 'Carrinho' }, drible: { nome: 'Drible', de: 'Marcação' }, lancamento: { nome: 'Lançamento', de: 'Impedimento' } };

  const SETUP = {
    lances: 18,          // 5 minutos cada
    acrescimos: 6,       // gol de ouro
    maoInicial: 5,
    cartaSemSaida: 1,    // compensa quem não dá a saída
    maoMaxima: 7,
    compraPorLance: 2,   // quem perdeu a bola não compra
    compraSemJogar: 1,   // parou sem jogar nenhuma carta
    compraFalta: 1,      // quem sofreu a falta
    marcas: 3,
    alcance: 2,          // até quantas zonas à frente da bola dá para marcar
    enrolar: 2,          // lances seguidos sem avançar até perder a bola
    faltasMax: 2,        // a segunda expulsa: marca 1 casa a menos
    torcidaDesarme: 1,
    torcidaAoSofrerGol: 3,
    baralhoInicial: { toque: 2, drible: 2, lancamento: 1, chute: 1, carrinho: 2, marcacao: 1, substituicao: 1 },
    monteJogada: { diagonal: 2, tabela: 2, virada: 1, pedalada: 1, elastico: 2, corrida: 1, olheiro: 1, bote: 2, linha: 1 },
    monteJogador: { camisa10: 1, foguinho: 1, xerife: 1, muralha: 1 },
    vagas: { jogada: 4, jogador: 2 },
    fixas: { impedimento: 3, contusao: 2 },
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

  root.VPF = Object.assign(root.VPF || {}, { CARDS, FORMATIONS, MOVES, SETUP, TEAMS });
})(globalThis);
