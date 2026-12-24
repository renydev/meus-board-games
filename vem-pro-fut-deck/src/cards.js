/* Vem pro Fut: cartas (só dados). Formato e lista de efeitos: design/CONTRATO.md.
   O `texto` descreve efeitos e passivos; a torcida base da carta é o campo `torcida`. */
(function (root) {
  const VPF = (root.VPF = root.VPF || {});

  const DEFS = {};
  const JANELA = [];
  const add = (id, tipo, custo, torcida, nome, texto, extra) => {
    DEFS[id] = Object.assign({ id, nome, texto, tipo, custo, torcida, efeitos: [] }, extra);
  };
  // Carta da Janela: `vit` é a vaga (vitrine) em que ela aparece.
  let vit = 0;
  const jan = (qtd, id, ...resto) => { add(id, ...resto); DEFS[id].vitrine = vit; JANELA.push({ id, qtd }); };

  // Atalhos de efeitos
  const tor = (v) => ({ e: 'torcida', v });
  const comprar = (v) => ({ e: 'comprarCartas', v });
  const paraBanco = (v) => ({ e: 'paraBanco', v });
  const reciclar = (v) => ({ e: 'reciclar', v });
  const troca = () => ({ e: 'trocaBanco' });
  const ganhar = (custoMax) => ({ e: 'ganharCarta', custoMax });
  const ponto = (v) => ({ e: 'ponto', v });
  const marca = (v) => ({ e: 'marca', v });
  const curar = (v) => ({ e: 'curar', v });
  const atkTorcida = (v) => ({ e: 'ataqueTorcida', v });
  const atkDescarte = (v) => ({ e: 'ataqueDescarte', v });
  const atkPreco = (v) => ({ e: 'ataquePreco', v });
  const atkSuspende = () => ({ e: 'ataqueSuspende' });
  const atkTopo = (v) => ({ e: 'ataqueTopo', v });
  const atkLesao = (id) => ({ e: 'ataqueLesao', id });
  const lesaoEu = (id) => ({ e: 'ganharLesao', id });
  const queimar = (v, filtro, extra) => Object.assign({ e: 'queimar', v, filtro }, extra);
  const emprestar = () => ({ e: 'emprestar' });
  const topo = (v) => ({ e: 'jogarTopo', v });
  const apostar = () => ({ e: 'apostar' });
  const por = (oQue, v, max) => ({ e: 'torcida', v, por: oQue, max });
  const se = (se, efeito) => Object.assign({ se }, efeito);
  const ou = (...opcoes) => ({ e: 'escolha', opcoes: opcoes.map(([texto, ...efeitos]) => ({ texto, efeitos })) });

  const DEF = { setor: 'defesa' }, MEIO = { setor: 'meio' }, ATA = { setor: 'ataque' };

  // ---------- Cartas iniciais ----------
  add('lesao', 'lesao', 0, 1, 'Lesão', 'Jogue e leve 1 marca, ou segure: ocupa vaga na mão.', { marcas: 1 });
  // Departamento médico: outras Lesões, que só entram no baralho por efeitos de cartas.
  add('fisgada', 'lesao', 0, 2, 'Fisgada na Coxa', 'Jogue e leve 2 marcas, ou segure.', { marcas: 2 });
  add('tornozelo', 'lesao', 0, 0, 'Tornozelo Torcido', 'Peso morto: jogar não dá marca, só tira da mão.', { marcas: 0 });
  add('joelho', 'lesao', 0, 0, 'Cirurgia no Joelho', 'Jogue: leve 2 marcas e ela vai direto para o banco (sem ocupar vaga).',
    { marcas: 2, destino: 'banco' });
  add('drible-bonito', 'drible', 0, 1, 'Drible Bonito', 'A galera aplaude.');
  add('drible-enfeite', 'drible', 0, 1, 'Drible Enfeite', 'Não serve pra nada, mas é lindo.');
  add('toma-essa', 'ataque', 0, 1, 'Chega pra Lá', 'Um rival começa o turno com −1 torcida.',
    { efeitos: [atkTorcida(1)] });

  // ---------- Reserva ----------
  add('pedalada', 'drible', 3, 2, 'Pedalada', 'Perna pra lá, perna pra cá.');
  add('lencol', 'drible', 6, 3, 'Lençol', 'Por cima do marcador.');
  add('empate', 'resultado', 3, 0, 'Empate 1×1', '1 ponto no campeonato.',
    { resultado: { pontos: 1, gp: 1, gc: 1, vitoria: false } });
  add('vitoria', 'resultado', 6, 0, 'Vitória 2×1', '3 pontos no campeonato.',
    { resultado: { pontos: 3, gp: 2, gc: 1, vitoria: true } });
  add('goleada', 'resultado', 9, 0, 'Goleada 4×0', '4 pontos no campeonato.',
    { resultado: { pontos: 4, gp: 4, gc: 0, vitoria: true } });

  // ---------- Vitrine 1: Elenco Cheio ----------
  vit = 1;
  jan(3, 'categoria-base', 'tecnico', 3, 2, 'Categoria de Base',
    'Ganhe de graça uma carta de custo até 3.', { efeitos: [ganhar(3)] });
  jan(3, 'grito-massa', 'drible', 3, 2, 'Grito da Massa',
    '+1 torcida a cada 4 cartas suas acima de 10 (máx. 3).', { efeitos: [por('blocoDe5', 1, 3)] });
  jan(2, 'rodizio', 'tecnico', 4, 2, 'Rodízio do Elenco',
    'Compre 1 carta. Com 16 cartas ou mais, compre mais 1.', { efeitos: [comprar(1), se({ cartasMin: 16 }, comprar(1))] });
  jan(2, 'elenco-numeroso', 'formacao', 4, 1, 'Elenco Numeroso',
    'Com 16 cartas ou mais: mão completa com 1 a mais.', { passivo: [{ p: 'cartaExtra', v: 1, se: { cartasMin: 16 } }] });
  jan(2, 'olheiro', 'tecnico', 4, 0, 'Olheiro na Várzea',
    'Ganhe de graça uma carta de custo até 4.', { efeitos: [ganhar(4)] });
  jan(1, 'contratacao-bombastica', 'tecnico', 7, 1, 'Cheque do Presidente',
    'Ganhe de graça uma carta de custo até 6.', { efeitos: [ganhar(6)] });
  jan(1, 'tres-cinco-dois', 'formacao', 5, 1, '3-5-2 Povoado',
    '+1 torcida por turno.', { passivo: [{ p: 'torcidaTurno', v: 1 }] });
  jan(1, 'carrossel', 'formacao', 8, 2, 'Carrossel Tropical',
    'Mão completa com 1 carta a mais.', { passivo: [{ p: 'cartaExtra', v: 1 }] });

  // ---------- Vitrine 2: Enxuto ----------
  vit = 2;
  jan(2, 'fisio', 'tecnico', 2, 1, 'Sessão de Fisio',
    'Queime 1 Lesão (sai do jogo). Cure 1 marca.', { efeitos: [queimar(1, 'lesao'), curar(1)] });
  jan(3, 'faxina', 'drible', 3, 1, 'Faxina de Primeira',
    'Queime 1 carta de custo 0 (sai do jogo). Compre 1 carta.', { efeitos: [queimar(1, 'inicial'), comprar(1)] });
  jan(2, 'barca', 'tecnico', 4, 2, 'Barca de Dispensa',
    'Queime até 3 cartas de custo 0.', { efeitos: [queimar(3, 'inicial')] });
  jan(1, 'venda', 'tecnico', 4, 0, 'Venda pro Exterior',
    'Queime 1 carta da mão. Ganhe torcida = custo dela + 1 (máx. 5).', { efeitos: [queimar(1, null, { onde: 'mao', rende: true })] });
  jan(3, 'time-entrosado', 'drible', 4, 3, 'Time Entrosado',
    'Com 12 cartas ou menos: +1 torcida e compre 1 carta.', { efeitos: [se({ cartasMax: 12 }, tor(1)), se({ cartasMax: 12 }, comprar(1))] });
  jan(1, 'onze-ideal', 'formacao', 4, 1, 'Onze Ideal',
    'Com 12 cartas ou menos: +2 torcida por turno.', { passivo: [{ p: 'torcidaTurno', v: 2, se: { cartasMax: 12 } }] });
  jan(2, 'peneira', 'tecnico', 3, 1, 'Lista de Dispensa',
    'Mande até 2 cartas da mão ou descarte ao banco.', { efeitos: [paraBanco(2)] });
  jan(1, 'poupar-titular', 'tecnico', 4, 1, 'Poupar o Titular',
    'Escolha: cure 2 marcas ou mande 1 carta ao banco.',
    { efeitos: [ou(['Cure 2 marcas', curar(2)], ['1 carta ao banco', paraBanco(1)])] });

  // ---------- Vitrine 3: Craques ----------
  vit = 3;
  jan(1, 'nando-relogio', 'jogador', 3, 1, 'Nando Relógio',
    'Trocar a Janela é grátis.', { setor: 'meio', passivo: [{ p: 'trocaGratis' }] });
  jan(2, 'duda-motorzinho', 'jogador', 5, 1, 'Duda Motorzinho',
    '+1 torcida por turno.', { setor: 'meio', passivo: [{ p: 'torcidaTurno', v: 1 }] });
  jan(1, 'chico-prancheta', 'jogador', 4, 1, 'Chico Prancheta',
    'Ações do Técnico custam 1 a menos.', { setor: 'meio', passivo: [{ p: 'desconto', tipo: 'tecnico', v: 1 }] });
  jan(1, 'maestro-tiao', 'jogador', 7, 2, 'Maestro Tião',
    'Mão completa com 1 carta a mais.', { setor: 'meio', passivo: [{ p: 'cartaExtra', v: 1 }] });
  jan(1, 'zeca-firula', 'jogador', 3, 1, 'Zeca Firula',
    'Seu 1º drible de cada turno dá +1 torcida.',
    { setor: 'ataque', passivo: [{ p: 'torcidaPorTipo', tipo: 'drible', v: 1 }] });
  jan(2, 'tonho-paredao', 'jogador', 3, 1, 'Tonho Paredão',
    'Imune ao 1º ataque de cada rodada.', { setor: 'defesa', passivo: [{ p: 'imune' }] });
  jan(2, 'caneta', 'drible', 4, 2, 'Caneta',
    'Com atacante em campo: +1 torcida.', { efeitos: [se(ATA, tor(1))] });
  jan(1, 'capita-bracadeira', 'jogador', 5, 1, 'Capitã Braçadeira',
    'Ao entrar com 3 em campo: compre 2 cartas.', { setor: 'meio', efeitos: [se({ jogadoresMin: 3 }, comprar(2))] });
  jan(1, 'juninho-decisivo', 'jogador', 7, 2, 'Juninho Decisivo',
    'Com 3 em campo: +1 ponto no começo do turno.', { setor: 'ataque', passivo: [{ p: 'pontoTurno', v: 1, se: { jogadoresMin: 3 } }] });
  jan(3, 'panelinha', 'drible', 4, 1, 'Panelinha',
    '+1 torcida por jogador seu em campo (máx. 2).', { efeitos: [por('jogadores', 1, 2)] });
  jan(2, 'coletiva', 'tecnico', 4, 1, 'Coletiva do Craque',
    'Ganhe de graça carta de custo até 5. Com 3 em campo: +1 ponto.', { efeitos: [ganhar(5), se({ jogadoresMin: 3 }, ponto(1))] });

  // ---------- Vitrine 4: Pontos Corridos ----------
  vit = 4;
  jan(4, 'fair-play', 'tecnico', 3, 2, 'Fair Play',
    'Sem nenhum Resultado seu: +1 ponto.', { efeitos: [se({ semResultado: true }, ponto(1))] });
  jan(3, 'show-de-bola', 'drible', 4, 2, 'Show de Bola',
    'Se for a 4ª carta (ou mais) do turno: +1 ponto.', { efeitos: [se({ jogadasMin: 4 }, ponto(1))] });
  jan(2, 'projeto-longo', 'formacao', 4, 1, 'Projeto de Longo Prazo',
    'Sem nenhum Resultado seu: +1 ponto por turno.', { passivo: [{ p: 'pontoTurno', v: 1, se: { semResultado: true } }] });
  jan(2, 'jogo-da-torcida', 'tecnico', 5, 1, 'Jogo da Torcida',
    'Escolha: +3 torcida ou +1 ponto.',
    { efeitos: [ou(['+3 torcida', tor(3)], ['+1 ponto', ponto(1)])] });
  jan(1, 'bicicleta', 'drible', 6, 3, 'Bicicleta no Ângulo',
    '+1 ponto no campeonato.', { efeitos: [ponto(1)] });
  jan(1, 'toinho-matador', 'jogador', 7, 2, 'Toinho Matador',
    'Ao entrar com meia em campo: +1 ponto.', { setor: 'ataque', efeitos: [se(MEIO, ponto(1))] });
  jan(2, 'massagem', 'tecnico', 2, 1, 'Spray Milagroso',
    'Cure até 2 marcas.', { efeitos: [curar(2)] });

  // ---------- Vitrine 5: Roda a Bola ----------
  vit = 5;
  jan(3, 'tabelinha', 'drible', 3, 2, 'Tabelinha',
    'Compre 1 carta.', { efeitos: [comprar(1)] });
  jan(2, 'ole', 'drible', 4, 2, 'Olé!',
    'Com 7 cartas ou mais jogadas no turno: +3 torcida.', { efeitos: [se({ jogadasMin: 7 }, tor(3))] });
  jan(2, 'corta-luz', 'drible', 4, 2, 'Corta-Luz',
    'Compre 1 carta.', { efeitos: [comprar(1)] });
  jan(2, 'prelecao', 'tecnico', 4, 1, 'Preleção Inflamada',
    'Compre 2 cartas.', { efeitos: [comprar(2)] });
  jan(1, 'de-letra', 'drible', 6, 2, 'De Letra',
    'Escolha: +2 torcida ou compre 2 cartas.',
    { efeitos: [ou(['+2 torcida', tor(2)], ['Compre 2 cartas', comprar(2)])] });
  jan(1, 'leo-foguete', 'jogador', 6, 2, 'Léo Foguete',
    'Dribles custam 1 a menos. Ao entrar: compre 1 carta.',
    { setor: 'ataque', efeitos: [comprar(1)], passivo: [{ p: 'desconto', tipo: 'drible', v: 1 }] });
  jan(2, 'treino-fechado', 'tecnico', 4, 1, 'Treino Fechado',
    'Troque até 3 cartas da mão por outras do baralho.', { efeitos: [reciclar(3)] });
  jan(1, 'biel-garcom', 'jogador', 5, 2, 'Biel Garçom',
    '+1 torcida por turno se houver zagueiro em campo.',
    { setor: 'ataque', passivo: [{ p: 'torcidaTurno', v: 1, se: DEF }] });
  jan(1, 'quadrado-magico', 'formacao', 4, 1, '4-2-2-2 Quadrado',
    'Seu 1º drible de cada turno dá +1 torcida.', { passivo: [{ p: 'torcidaPorTipo', tipo: 'drible', v: 1 }] });

  // ---------- Vitrine 6: No Escuro ----------
  vit = 6;
  jan(3, 'chute-escuro', 'drible', 3, 1, 'Chute de Olhos Fechados',
    'Jogue a carta do topo do seu baralho.', { efeitos: [topo(1)] });
  jan(3, 'palpite', 'tecnico', 2, 1, 'Palpite da Rodada',
    'Adivinhe o tipo da carta do topo. Acertou: +3 torcida e ela vem para a mão.', { efeitos: [apostar()] });
  jan(2, 'vai-que-e-tua', 'tecnico', 5, 1, 'Vai que é Tua!',
    'Jogue 2 cartas do topo do baralho.', { efeitos: [topo(2)] });
  jan(1, 'raca-cega', 'formacao', 4, 1, 'Raça Cega',
    'Cartas jogadas do topo do baralho dão +1 torcida a mais.', { passivo: [{ p: 'bonusTopo', v: 1 }] });
  jan(2, 'ginga-de-varzea', 'drible', 2, 1, 'Ginga de Várzea',
    'Troque até 1 carta da mão por outra do baralho.', { efeitos: [reciclar(1)] });
  jan(1, 'no-sacrificio', 'tecnico', 5, 2, 'No Sacrifício',
    'Leve 2 marcas. Compre 2 cartas.', { efeitos: [marca(2), comprar(2)] });
  jan(2, 'carretilha', 'drible', 5, 3, 'Carretilha',
    'Ganhe 1 Fisgada na Coxa (vai ao descarte).', { efeitos: [lesaoEu('fisgada')] });

  // ---------- Vitrine 7: Casca-Grossa ----------
  vit = 7;
  jan(3, 'sangue-quente', 'drible', 3, 2, 'Sangue Quente',
    '+3 torcida por "Toma essa!" sofrido neste turno (máx. +6).', { efeitos: [por('sofridos', 3, 6)] });
  jan(2, 'couro-grosso', 'jogador', 5, 1, 'Couro Grosso',
    'No começo do turno: compre 1 carta por "Toma essa!" sofrido (máx. 2).', { setor: 'defesa', passivo: [{ p: 'compraPorSofrido', v: 1, max: 2 }] });
  jan(2, 'volta-por-cima', 'tecnico', 5, 2, 'Volta por Cima',
    'Compre 1 carta. Se sofreu "Toma essa!" neste turno: +1 ponto.', { efeitos: [comprar(1), se({ sofridosMin: 1 }, ponto(1))] });
  jan(3, 'var', 'tecnico', 3, 1, 'Chama o VAR',
    'Na sua mão, anula sozinha 1 "Toma essa!" por rodada (e continua na mão).', { reacao: true });
  jan(1, 'bira-cadeado', 'jogador', 4, 1, 'Bira Cadeado',
    '+1 vaga no banco. Ao entrar: mande até 1 carta ao banco.',
    { setor: 'defesa', efeitos: [paraBanco(1)], passivo: [{ p: 'vagaBanco', v: 1 }] });
  jan(1, 'cida-folego', 'jogador', 4, 1, 'Cida Fôlego',
    'No começo do turno, cure 1 marca.', { setor: 'defesa', passivo: [{ p: 'curaTurno', v: 1 }] });
  jan(1, 'retranca', 'formacao', 3, 1, 'Retranca 5-4-1',
    'Imune ao 1º ataque de cada rodada.', { passivo: [{ p: 'imune' }] });
  jan(1, 'departamento-medico', 'formacao', 4, 1, '4-4-2 Cadenciado',
    'Cure 1 marca por turno. Banco +1 vaga.',
    { passivo: [{ p: 'curaTurno', v: 1 }, { p: 'vagaBanco', v: 1 }] });
  jan(1, 'mexida', 'tecnico', 3, 1, 'Mexida no Time',
    'Troque 1 carta da mão com o banco.', { efeitos: [troca()] });
  jan(1, 'substituicao-dupla', 'tecnico', 6, 2, 'Substituição Dupla',
    'Troque com o banco. Compre 1 carta.', { efeitos: [troca(), comprar(1)] });

  // ---------- Vitrine 8: Toma essa! ----------
  vit = 8;
  jan(3, 'vaia', 'ataque', 2, 2, 'Vaia Ensaiada',
    'Um rival começa o turno com −2 torcida.', { efeitos: [atkTorcida(2)] });
  jan(2, 'cai-cai', 'ataque', 4, 2, 'Cai-Cai',
    'Um rival descarta 1 carta no próximo turno.', { efeitos: [atkDescarte(1)] });
  jan(1, 'apagao', 'ataque', 7, 3, 'Apagão no Estádio',
    'Um rival descarta 2 cartas no próximo turno.', { efeitos: [atkDescarte(2)] });
  jan(2, 'gandula', 'ataque', 3, 2, 'Gandula Malandro',
    'Um rival descarta a melhor das 2 cartas do topo do baralho dele.', { efeitos: [atkTopo(2)] });
  jan(2, 'carrinho', 'ataque', 4, 2, 'Carrinho por Trás',
    'Um rival ganha 1 Tornozelo Torcido.', { efeitos: [atkLesao('tornozelo')] });
  jan(2, 'atravessador', 'ataque', 3, 2, 'Atravessador',
    'Um rival paga +2 na 1ª compra da Janela do próximo turno.', { efeitos: [atkPreco(2)] });
  jan(2, 'cartao-amarelo', 'ataque', 3, 2, 'Cartão Amarelo',
    'O craque mais caro de um rival (ou a formação) fica suspenso no próximo turno.', { efeitos: [atkSuspende()] });
  jan(1, 'entrada-criminosa', 'ataque', 6, 3, 'Sola na Canela',
    'Um rival ganha 1 Cirurgia no Joelho. Você leva 1 marca.', { efeitos: [atkLesao('joelho'), marca(1)] });
  jan(1, 'emprestimo', 'ataque', 4, 2, 'Empréstimo de Perna de Pau',
    'Passe 1 carta de custo 0 da sua mão para o descarte de um rival.', { efeitos: [emprestar()] });
  jan(1, 'dito-xerife', 'jogador', 5, 2, 'Dito Xerife',
    'Seus ataques rendem +1 torcida (o 1º do turno).',
    { setor: 'defesa', passivo: [{ p: 'torcidaPorTipo', tipo: 'ataque', v: 1 }] });
  jan(1, 'ataque-total', 'formacao', 6, 1, '4-2-4 Pra Cima',
    'Com atacante em campo: +2 torcida por turno.', { passivo: [{ p: 'torcidaTurno', v: 2, se: ATA }] });

  VPF.cards = {
    DEFS,
    // cor: identifica o time no mapa; cor2: segunda cor do uniforme.
    TIMES: [
      { id: 'fornalha', nome: 'Fornalha', cor: '#1d1d22', cor2: '#ffffff',
        texto: 'Com 3 marcas ou mais, seu 1º "Toma essa!" do turno dá +1 torcida.',
        passivo: [{ p: 'torcidaPorTipo', tipo: 'ataque', v: 1, se: { marcasMin: 3 } }] },
      { id: 'gaviao', nome: 'Gavião', cor: '#c4202b', cor2: '#1d1d22',
        texto: 'Formações custam 1 a menos.', passivo: [{ p: 'desconto', tipo: 'formacao', v: 1 }] },
      { id: 'almirante', nome: 'Almirante', cor: '#ffffff', cor2: '#1d1d22',
        texto: 'Trocar a Janela é grátis.', passivo: [{ p: 'trocaGratis' }] },
      { id: 'hercules', nome: 'Hércules', cor: '#f28c8c', cor2: '#c4202b',
        texto: 'Banco de reserva com 5 vagas.', passivo: [{ p: 'vagaBanco', v: 1 }] },
      { id: 'javali', nome: 'Javali', cor: '#3fae5a', cor2: '#ffffff',
        texto: 'Jogadores custam 1 a menos.', passivo: [{ p: 'desconto', tipo: 'jogador', v: 1 }] },
      { id: 'tita', nome: 'Titã', cor: '#8b63d6', cor2: '#ffffff',
        texto: 'No começo do turno, cure 1 marca.', passivo: [{ p: 'curaTurno', v: 1 }] },
      { id: 'tubarao', nome: 'Tubarão', cor: '#2f8fd8', cor2: '#ffffff',
        texto: 'Imune ao 1º ataque de cada rodada.', passivo: [{ p: 'imune' }] }
    ],
    INICIAL: [
      { id: 'lesao', qtd: 2 }, { id: 'drible-bonito', qtd: 3 },
      { id: 'drible-enfeite', qtd: 3 }, { id: 'toma-essa', qtd: 2 }
    ],
    RESERVA: ['pedalada', 'lencol', 'empate', 'vitoria', 'goleada'],
    JANELA,
    // nome da estratégia de cada vaga da Janela (índice 0..7)
    VITRINES: ['Elenco Cheio', 'Enxuto', 'Craques', 'Pontos Corridos', 'Roda a Bola', 'No Escuro', 'Casca-Grossa', 'Toma essa!'],
    // Lesões disponíveis no departamento médico (além das 2 de cada baralho inicial)
    LESOES: { lesao: 0, fisgada: 6, tornozelo: 6, joelho: 4 }
  };
})(globalThis);
