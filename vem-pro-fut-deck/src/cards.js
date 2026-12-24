/* Vem pro Fut: cartas (só dados). Formato e lista de efeitos: design/CONTRATO.md.
   O `texto` descreve efeitos e passivos; a torcida base da carta é o campo `torcida`. */
(function (root) {
  const VPF = (root.VPF = root.VPF || {});

  const DEFS = {};
  const JANELA = [];
  const add = (id, tipo, custo, torcida, nome, texto, extra) => {
    DEFS[id] = Object.assign({ id, nome, texto, tipo, custo, torcida, efeitos: [] }, extra);
  };
  const jan = (qtd, id, ...resto) => { add(id, ...resto); JANELA.push({ id, qtd }); };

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
  const atkMarca = (v) => ({ e: 'ataqueMarca', v });
  const se = (se, efeito) => Object.assign({ se }, efeito);
  const ou = (...opcoes) => ({ e: 'escolha', opcoes: opcoes.map(([texto, ...efeitos]) => ({ texto, efeitos })) });

  const DEF = { setor: 'defesa' }, MEIO = { setor: 'meio' }, ATA = { setor: 'ataque' };

  // ---------- Cartas iniciais ----------
  add('lesao', 'lesao', 0, 1, 'Lesão', 'Jogue e leve 1 marca, ou segure: ocupa vaga na mão.');
  add('drible-bonito', 'drible', 0, 1, 'Drible Bonito', 'A galera aplaude.');
  add('drible-enfeite', 'drible', 0, 1, 'Drible Enfeite', 'Não serve pra nada, mas é lindo.');
  add('toma-essa', 'ataque', 0, 1, 'Toma essa!', 'Um rival começa o turno com −1 torcida.',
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

  // ---------- Janela: dribles (10) ----------
  jan(2, 'ginga-de-varzea', 'drible', 2, 1, 'Ginga de Várzea',
    'Troque até 1 carta da mão por outra do baralho.', { efeitos: [reciclar(1)] });
  jan(2, 'caneta', 'drible', 4, 2, 'Caneta',
    'Com atacante em campo: +1 torcida.', { efeitos: [se(ATA, tor(1))] });
  jan(2, 'corta-luz', 'drible', 4, 1, 'Corta-Luz',
    'Compre 1 carta.', { efeitos: [comprar(1)] });
  jan(2, 'carretilha', 'drible', 5, 3, 'Carretilha',
    'Leve 1 marca.', { efeitos: [marca(1)] });
  jan(1, 'de-letra', 'drible', 6, 2, 'De Letra',
    'Escolha: +2 torcida ou compre 2 cartas.',
    { efeitos: [ou(['+2 torcida', tor(2)], ['Compre 2 cartas', comprar(2)])] });
  jan(1, 'bicicleta', 'drible', 8, 3, 'Bicicleta no Ângulo',
    '+1 ponto no campeonato.', { efeitos: [ponto(1)] });

  // ---------- Janela: jogadores (14) ----------
  jan(2, 'tonho-paredao', 'jogador', 3, 1, 'Tonho Paredão',
    'Imune ao 1º ataque de cada rodada.', { setor: 'defesa', passivo: [{ p: 'imune' }] });
  jan(1, 'bira-cadeado', 'jogador', 4, 1, 'Bira Cadeado',
    '+1 vaga no banco. Ao entrar: mande até 1 carta ao banco.',
    { setor: 'defesa', efeitos: [paraBanco(1)], passivo: [{ p: 'vagaBanco', v: 1 }] });
  jan(1, 'dito-xerife', 'jogador', 5, 2, 'Dito Xerife',
    'Seus ataques rendem +1 torcida (o 1º do turno).',
    { setor: 'defesa', passivo: [{ p: 'torcidaPorTipo', tipo: 'ataque', v: 1 }] });
  jan(1, 'cida-folego', 'jogador', 4, 1, 'Cida Fôlego',
    'No começo do turno, cure 1 marca.', { setor: 'defesa', passivo: [{ p: 'curaTurno', v: 1 }] });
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
  jan(1, 'biel-garcom', 'jogador', 5, 2, 'Biel Garçom',
    '+1 torcida por turno se houver zagueiro em campo.',
    { setor: 'ataque', passivo: [{ p: 'torcidaTurno', v: 1, se: DEF }] });
  jan(1, 'leo-foguete', 'jogador', 6, 2, 'Léo Foguete',
    'Dribles custam 1 a menos. Ao entrar: compre 1 carta.',
    { setor: 'ataque', efeitos: [comprar(1)], passivo: [{ p: 'desconto', tipo: 'drible', v: 1 }] });
  jan(1, 'toinho-matador', 'jogador', 7, 2, 'Toinho Matador',
    'Ao entrar com meia em campo: +1 ponto.', { setor: 'ataque', efeitos: [se(MEIO, ponto(1))] });

  // ---------- Janela: formações (6) ----------
  jan(1, 'retranca', 'formacao', 3, 1, 'Retranca 5-4-1',
    'Imune ao 1º ataque de cada rodada.', { passivo: [{ p: 'imune' }] });
  jan(1, 'quadrado-magico', 'formacao', 4, 1, '4-2-2-2 Quadrado',
    'Seu 1º drible de cada turno dá +1 torcida.', { passivo: [{ p: 'torcidaPorTipo', tipo: 'drible', v: 1 }] });
  jan(1, 'tres-cinco-dois', 'formacao', 5, 1, '3-5-2 Povoado',
    '+1 torcida por turno.', { passivo: [{ p: 'torcidaTurno', v: 1 }] });
  jan(1, 'departamento-medico', 'formacao', 4, 1, '4-4-2 Cadenciado',
    'Cure 1 marca por turno. Banco +1 vaga.',
    { passivo: [{ p: 'curaTurno', v: 1 }, { p: 'vagaBanco', v: 1 }] });
  jan(1, 'ataque-total', 'formacao', 6, 1, '4-2-4 Pra Cima',
    'Com atacante em campo: +2 torcida por turno.', { passivo: [{ p: 'torcidaTurno', v: 2, se: ATA }] });
  jan(1, 'carrossel', 'formacao', 8, 2, 'Carrossel Tropical',
    'Mão completa com 1 carta a mais.', { passivo: [{ p: 'cartaExtra', v: 1 }] });

  // ---------- Janela: ações do técnico (18) ----------
  jan(2, 'massagem', 'tecnico', 2, 1, 'Spray Milagroso',
    'Cure até 2 marcas.', { efeitos: [curar(2)] });
  jan(2, 'mexida', 'tecnico', 3, 1, 'Mexida no Time',
    'Troque 1 carta da mão com o banco.', { efeitos: [troca()] });
  jan(2, 'peneira', 'tecnico', 3, 1, 'Lista de Dispensa',
    'Mande até 2 cartas da mão ou descarte ao banco.', { efeitos: [paraBanco(2)] });
  jan(2, 'treino-fechado', 'tecnico', 4, 1, 'Treino Fechado',
    'Troque até 3 cartas da mão por outras do baralho.', { efeitos: [reciclar(3)] });
  jan(2, 'olheiro', 'tecnico', 4, 0, 'Olheiro na Várzea',
    'Ganhe de graça uma carta de custo até 4.', { efeitos: [ganhar(4)] });
  jan(2, 'prelecao', 'tecnico', 5, 1, 'Preleção Inflamada',
    'Compre 2 cartas.', { efeitos: [comprar(2)] });
  jan(1, 'poupar-titular', 'tecnico', 4, 1, 'Poupar o Titular',
    'Escolha: cure 2 marcas ou mande 1 carta ao banco.',
    { efeitos: [ou(['Cure 2 marcas', curar(2)], ['1 carta ao banco', paraBanco(1)])] });
  jan(1, 'no-sacrificio', 'tecnico', 5, 2, 'No Sacrifício',
    'Leve 2 marcas. Compre 2 cartas.', { efeitos: [marca(2), comprar(2)] });
  jan(1, 'substituicao-dupla', 'tecnico', 6, 2, 'Substituição Dupla',
    'Troque com o banco. Compre 1 carta.', { efeitos: [troca(), comprar(1)] });
  jan(2, 'jogo-da-torcida', 'tecnico', 6, 1, 'Jogo da Torcida',
    'Escolha: +3 torcida ou +1 ponto.',
    { efeitos: [ou(['+3 torcida', tor(3)], ['+1 ponto', ponto(1)])] });
  jan(1, 'contratacao-bombastica', 'tecnico', 7, 1, 'Cheque do Presidente',
    'Ganhe de graça uma carta de custo até 6.', { efeitos: [ganhar(6)] });

  // ---------- Janela: "Toma essa!" (12) ----------
  jan(3, 'vaia', 'ataque', 2, 1, 'Vaia Ensaiada',
    'Um rival começa o turno com −2 torcida.', { efeitos: [atkTorcida(2)] });
  jan(2, 'catimba', 'ataque', 3, 2, 'Catimba',
    'Um rival começa o turno com −1 torcida.', { efeitos: [atkTorcida(1)] });
  jan(2, 'carrinho', 'ataque', 4, 1, 'Carrinho por Trás',
    'Um rival leva 1 marca agora.', { efeitos: [atkMarca(1)] });
  jan(2, 'cai-cai', 'ataque', 4, 2, 'Cai-Cai',
    'Um rival descarta 1 carta no próximo turno.', { efeitos: [atkDescarte(1)] });
  jan(1, 'cera', 'ataque', 5, 2, 'Cera do Goleiro',
    'Escolha: rival com −3 torcida ou você cura 2.',
    { efeitos: [ou(['Rival −3 torcida', atkTorcida(3)], ['Cure 2 marcas', curar(2)])] });
  jan(1, 'entrada-criminosa', 'ataque', 6, 2, 'Sola na Canela',
    'Um rival leva 2 marcas agora. Você leva 1.', { efeitos: [atkMarca(2), marca(1)] });
  jan(1, 'apagao', 'ataque', 7, 2, 'Apagão no Estádio',
    'Um rival descarta 2 cartas no próximo turno.', { efeitos: [atkDescarte(2)] });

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
    JANELA
  };
})(globalThis);
