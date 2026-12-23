/* Mundo 3D: fila de animações, câmera, luz e o estádio-maquete.
   Técnica: Three.js em tempo real, sombreamento toon em degraus, contorno de tinta (casca invertida) e bloom.
   Não conhece as regras do jogo. Medidas: o campo tem 12 × 7 unidades, com o centro na origem. */
(function (root) {
  const T = root.THREE;
  const FIELD = { x: 6, z: 3.5 };
  const INK = '#0d1826';
  const calm = root.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

  /* ---------- Fila de animações: uma só, movida pelo quadro da cena ---------- */
  const ease = {
    io: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
    out: (t) => 1 - (1 - t) ** 3,
    in: (t) => t * t,
    lin: (t) => t,
    back: (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2,
  };
  const clock = { speed: 1, skipping: false };
  const queue = new Set();
  const instant = () => clock.skipping || document.hidden || calm;

  /** Anima de 0 a 1 em `d` segundos. Pulando, com a aba oculta ou com movimento reduzido, vai direto ao fim. */
  function tween(d, step, e = ease.io, delay = 0) {
    return new Promise((ok) => {
      if (d <= 0 || instant()) { step(1); return ok(); }
      queue.add({ t: -delay, d, step, e, ok });
    });
  }
  const wait = (d) => tween(d, () => {}, ease.lin);
  function flush() {
    for (const q of [...queue]) { queue.delete(q); q.step(1); q.ok(); }
  }
  function tick(dt) {
    for (const q of [...queue]) {
      q.t += dt * clock.speed;
      if (q.t < 0) continue;
      const n = Math.min(1, q.t / q.d);
      q.step(q.e(n));
      if (n >= 1) { queue.delete(q); q.ok(); }
    }
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

  /* ---------- Desenho: toon com cor por vértice + contorno ---------- */
  const steps = new T.DataTexture(new Uint8Array([95, 165, 255]), 3, 1, T.RedFormat);
  steps.minFilter = steps.magFilter = T.NearestFilter;
  steps.needsUpdate = true;
  const toon = new T.MeshToonMaterial({ vertexColors: true, gradientMap: steps });
  const ink = new T.MeshBasicMaterial({ color: INK, side: T.BackSide });
  const glow = (color, k = 1) => new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(k) });

  /** Pinta e posiciona uma geometria para depois juntar tudo numa malha só. */
  function part(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (rx) g.rotateX(rx);
    if (ry) g.rotateY(ry);
    if (rz) g.rotateZ(rz);
    g.translate(x, y, z);
    const c = new T.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    g.setAttribute('color', new T.BufferAttribute(a, 3));
    g.deleteAttribute('uv');
    return g;
  }
  /** Casca do contorno: a mesma forma, inflada pelas normais suavizadas. */
  function shell(geo, w) {
    let g = geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k);
    g = T.mergeVertices(g, 1e-3);
    g.computeVertexNormals();
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * w, p.getY(i) + n.getY(i) * w, p.getZ(i) + n.getZ(i) * w);
    return g;
  }
  function drawn(parts, w = 0.02, shadow = true) {
    const geo = T.mergeGeometries(parts);
    const g = new T.Group(), m = new T.Mesh(geo, toon);
    m.castShadow = shadow;
    m.receiveShadow = true;
    g.add(m);
    if (w) g.add(new T.Mesh(shell(geo, w), ink));
    return g;
  }
  function canvas(w, h, paint) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    paint(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }
  const FONT = 'Bahnschrift, "DIN Condensed", "Roboto Condensed", "Arial Narrow", sans-serif';
  const v3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);

  /* ---------- Câmera ---------- */
  const VIEWS = {
    abertura: { p: v3(-9.5, 4.6, 10.5), t: v3(0, 0.9, -0.6) },
    mesa: { p: v3(0, 12.1, 12.9), t: v3(0, 0, 1.35) },
    disputa: { p: v3(0, 11.1, 12.5), t: v3(0, 0, 1.75) },
    gol1: { p: v3(0.2, 3.3, 5.6), t: v3(5, 0.5, -0.1) },
    gol0: { p: v3(-0.2, 3.3, 5.6), t: v3(-5, 0.5, -0.1) },
    festa: { p: v3(0, 3.6, 7.6), t: v3(0, 1, -2) },
  };
  const LEVELS = [ // a qualidade cai sozinha se a máquina não acompanhar
    { pr: 1.75, bloom: true, shadow: true }, { pr: 1.25, bloom: true, shadow: true },
    { pr: 1, bloom: false, shadow: true }, { pr: 0.8, bloom: false, shadow: false },
  ];

  class World {
    constructor(el) {
      this.el = el;
      this.time = 0;
      this.updaters = [];
      this.scene = new T.Scene();
      this.scene.background = new T.Color('#101c2c');
      this.scene.fog = new T.Fog('#16263a', 30, 75);
      this.cam = new T.PerspectiveCamera(34, 1, 0.1, 140);
      this.cur = { p: VIEWS.abertura.p.clone(), t: VIEWS.abertura.t.clone() };
      this.view = 'abertura';
      this.moveId = 0;
      this.shakeA = 0;
      this.pan = 0; this.panTo = 0;
      this.look = { x: 0, y: 0, tx: 0, ty: 0 };
      this.free = null;     // área da tela livre da interface
      this.freeNow = null;
      this.r = new T.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
      this.r.toneMapping = T.ACESFilmicToneMapping;
      this.r.toneMappingExposure = 1.25;
      this.r.shadowMap.enabled = true;
      this.r.shadowMap.type = T.PCFSoftShadowMap;
      el.append(this.r.domElement);

      this.comp = new T.EffectComposer(this.r, new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 }));
      this.comp.addPass(new T.RenderPass(this.scene, this.cam));
      this.bloom = new T.UnrealBloomPass(new T.Vector2(4, 4), 0.32, 0.45, 1.3);
      this.comp.addPass(this.bloom);
      this.comp.addPass(new T.OutputPass());

      this.lights();
      this.stadium();
      this.crowd();
      this.sparks();
      this.level = 0;
      this.fps = 60; this.lag = 0; this.settle = 2;
      this.setLevel(0);
      addEventListener('resize', () => this.resize());
      addEventListener('pointermove', (e) => {
        this.look.tx = e.clientX / innerWidth - 0.5;
        this.look.ty = e.clientY / innerHeight - 0.5;
      }, { passive: true });
      let last = performance.now();
      const loop = (now) => {
        const dt = Math.min(0.05, (now - last) / 1000);
        this.measure((now - last) / 1000);
        last = now;
        this.frame(dt);
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
      // Janela coberta: o navegador para de desenhar. O relógio reserva mantém a partida andando.
      setInterval(() => {
        const idle = performance.now() - last;
        if (idle < 500) return;
        last += idle;
        tick(idle / 1000);
      }, 250);
    }

    setLevel(n) {
      const l = LEVELS[(this.level = n)];
      this.r.setPixelRatio(Math.min(devicePixelRatio, l.pr));
      this.bloom.enabled = l.bloom;
      this.sun.castShadow = l.shadow;
      this.lag = 0; this.settle = 2;
      this.resize();
    }
    measure(dt) {
      if (dt > 0.5) return; // voltou de aba oculta
      this.fps += (1 / Math.max(dt, 0.001) - this.fps) * 0.05;
      if (this.settle > 0) { this.settle -= dt; this.fps = Math.max(this.fps, 50); return; }
      this.lag = this.fps < 36 ? this.lag + dt : 0;
      if (this.lag > 1 && this.level < LEVELS.length - 1) this.setLevel(this.level + 1);
    }
    resize() {
      const w = this.el.clientWidth || innerWidth, h = this.el.clientHeight || innerHeight;
      this.r.setSize(w, h);
      this.comp.setPixelRatio(this.r.getPixelRatio());
      this.comp.setSize(w, h);
      this.size = { w, h };
      if (!this.free) this.setFree({ x: 0, y: 0, w, h }, true);
    }
    /** Enquadra a cena no pedaço da tela que a interface deixa livre. */
    setFree(rect, now = false) {
      this.free = rect;
      if (now || !this.freeNow) this.freeNow = { ...rect };
    }
    get narrow() { return this.freeNow.w / this.freeNow.h < 1.45; }

    go(name, d = 1) {
      this.view = name;
      const from = { p: this.cur.p.clone(), t: this.cur.t.clone() }, to = VIEWS[name], id = ++this.moveId;
      return tween(d, (n) => {
        if (id !== this.moveId) return;
        this.cur.p.lerpVectors(from.p, to.p, n);
        this.cur.t.lerpVectors(from.t, to.t, n);
      });
    }
    shake(a) { if (!instant()) this.shakeA = Math.max(this.shakeA, a); }

    pose(dt) {
      const k = 1 - Math.exp(-dt * 6), f = this.freeNow, l = this.look, c = this.cam;
      for (const key of ['x', 'y', 'w', 'h']) f[key] += (this.free[key] - f[key]) * k;
      l.x += (l.tx - l.x) * k; l.y += (l.ty - l.y) * k;
      this.pan += (this.panTo - this.pan) * (1 - Math.exp(-dt * 3));
      const table = this.view === 'mesa' || this.view === 'disputa';
      const aspect = Math.max(0.3, f.w / Math.max(1, f.h));
      // Tela estreita: chega mais perto e segue a bola em vez de encolher o campo inteiro
      const far = table ? (this.narrow ? Math.max(1, 1.25 / aspect) : Math.max(0.92, 1.9 / aspect)) : Math.max(1, 1.25 / aspect);
      const shift = table ? this.pan * (this.narrow ? 0.72 : 0.13) : 0;
      this.shift = shift;
      const off = this.cur.p.clone().sub(this.cur.t).multiplyScalar(far);
      const spin = calm ? 0 : (this.view === 'abertura' ? Math.sin(this.time * 0.12) * 0.35 : 0) - l.x * 0.07;
      off.applyAxisAngle(v3(0, 1, 0), spin);
      if (!calm) off.y *= 1 - l.y * 0.06;
      c.position.copy(this.cur.t).add(off);
      c.position.x += shift;
      c.lookAt(this.cur.t.x + shift, this.cur.t.y, this.cur.t.z);
      if (this.shakeA > 0.001) {
        c.position.x += Math.sin(this.time * 71) * this.shakeA;
        c.position.y += Math.sin(this.time * 93) * this.shakeA;
        this.shakeA *= Math.exp(-dt * 6);
      }
      c.aspect = aspect;
      c.setViewOffset(f.w, f.h, -f.x, -f.y, this.size.w, this.size.h);
      c.updateMatrixWorld();
    }
    /** Ponto do mundo -> pixel da tela */
    project(p) {
      const q = p.clone().project(this.cam);
      return { x: ((q.x + 1) / 2) * this.size.w, y: ((1 - q.y) / 2) * this.size.h };
    }
    /** Pixel da tela -> ponto do mundo na altura y */
    unproject(x, y, height = 2.2) {
      const ray = new T.Raycaster();
      ray.setFromCamera(new T.Vector2((x / this.size.w) * 2 - 1, 1 - (y / this.size.h) * 2), this.cam);
      return ray.ray.intersectPlane(new T.Plane(v3(0, 1, 0), -height), v3()) ?? v3(0, height, 7);
    }

    frame(dt) {
      this.time += dt;
      tick(dt);
      this.pose(dt);
      for (const u of this.updaters) u(this.time, dt);
      this.comp.render(dt);
    }

    /* ---------- Luz ---------- */
    lights() {
      this.scene.add(new T.HemisphereLight('#a9c8ff', '#2a3340', 1.5));
      const s = (this.sun = new T.DirectionalLight('#fff0d2', 2.8));
      s.position.set(-5, 13, 7);
      s.castShadow = true;
      s.shadow.mapSize.set(2048, 2048);
      Object.assign(s.shadow.camera, { left: -10, right: 10, top: 9, bottom: -9, near: 1, far: 32 });
      s.shadow.bias = -0.0006;
      s.shadow.normalBias = 0.03;
      s.shadow.radius = 2;
      this.scene.add(s);
    }

    /* ---------- Estádio ---------- */
    stadium() {
      const S = this.scene;
      const slab = (x, z, r, depth, color, y, w) => {
        const s = new T.Shape();
        s.moveTo(-x + r, -z); s.lineTo(x - r, -z); s.absarc(x - r, -z + r, r, -Math.PI / 2, 0);
        s.lineTo(x, z - r); s.absarc(x - r, z - r, r, 0, Math.PI / 2);
        s.lineTo(-x + r, z); s.absarc(-x + r, z - r, r, Math.PI / 2, Math.PI);
        s.lineTo(-x, -z + r); s.absarc(-x + r, -z + r, r, Math.PI, Math.PI * 1.5);
        const g = drawn([part(new T.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 14 }), color, 0, 0, 0, -Math.PI / 2)], w, false);
        g.position.y = y;
        S.add(g);
        return g;
      };
      // Tabuleiro de botão: madeira, filete dourado e a mesa escura embaixo
      slab(9.6, 6.6, 2.2, 0.34, '#74421f', -0.42, 0.05);
      slab(9.75, 6.75, 2.3, 0.1, '#e0a92e', -0.5, 0.05);
      slab(9.6, 6.6, 2.2, 0.5, '#3b2417', -1, 0.05);
      const floor = new T.Mesh(new T.PlaneGeometry(160, 160), new T.MeshBasicMaterial({ color: '#0f1b2a' }));
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -1.02;
      S.add(floor);
      // Veios da madeira e nomes das zonas, pintados na borda da frente
      const names = ['Sua área', 'Sua defesa', 'Meio-campo', 'Ataque', 'Área rival'];
      const board = new T.Mesh(new T.PlaneGeometry(12.6, 0.62), new T.MeshBasicMaterial({
        transparent: true, depthWrite: false,
        map: canvas(2520, 124, (g, w, h) => {
          g.font = `700 74px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffe9bd';
          names.forEach((n, i) => g.fillText(n, w / 2 + (i - 2) * 480, h / 2));
        }),
      }));
      board.rotation.x = -Math.PI / 2;
      board.position.set(0, -0.06, 4.12);
      S.add(board);

      // Gramado
      const px = 128, W = 13.2, H = 7.9;
      const grass = new T.Mesh(new T.BoxGeometry(W, 0.14, H), [0, 1, 2, 3, 4, 5].map((i) => new T.MeshToonMaterial({
        gradientMap: steps, color: i === 2 ? '#ffffff' : '#1c6335',
        map: i === 2 ? canvas(W * px, H * px, (g, w, h) => {
          g.fillStyle = '#2f9550'; g.fillRect(0, 0, w, h);
          for (let k = 0; k < 10; k += 2) { g.fillStyle = '#278446'; g.fillRect((0.6 + k * 1.2) * px, 0, 1.2 * px, h); }
          for (let k = 0; k < 2600; k++) {
            g.fillStyle = k % 2 ? 'rgba(255,255,220,.05)' : 'rgba(0,40,20,.07)';
            g.fillRect(Math.random() * w, Math.random() * h, 3, 10);
          }
          g.translate(w / 2, h / 2); g.scale(px, px);
          g.strokeStyle = '#f4fff2'; g.lineWidth = 0.06;
          g.strokeRect(-6, -3.5, 12, 7);
          g.beginPath(); g.moveTo(0, -3.5); g.lineTo(0, 3.5); g.stroke();
          g.beginPath(); g.arc(0, 0, 1.05, 0, 7); g.stroke();
          g.fillStyle = '#f4fff2';
          for (const x of [0, -4.75, 4.75]) { g.beginPath(); g.arc(x, 0, 0.08, 0, 7); g.fill(); }
          for (const d of [-1, 1]) {
            g.strokeRect(d < 0 ? -6 : 4.3, -2, 1.7, 4);
            g.strokeRect(d < 0 ? -6 : 5.3, -1.2, 0.7, 2.4);
            for (const z of [-3.5, 3.5]) { g.beginPath(); g.arc(d * 6, z, 0.22, d < 0 ? (z < 0 ? 0 : -Math.PI / 2) : (z < 0 ? Math.PI / 2 : Math.PI), d < 0 ? (z < 0 ? Math.PI / 2 : 0) : (z < 0 ? Math.PI : Math.PI * 1.5)); g.stroke(); }
          }
        }) : null,
      })));
      grass.position.y = -0.07;
      grass.receiveShadow = true;
      S.add(grass);

      // Arquibancadas: fundo e atrás dos gols. A frente fica aberta para a câmera.
      const tiers = [], seat = ['#2a4a6b', '#23405e'];
      this.seats = [];
      for (let k = 0; k < 6; k++) {
        const y = 0.35 + k * 0.36, z = -4.75 - k * 0.52;
        tiers.push(part(new T.BoxGeometry(14.2, y + 0.4, 0.52), seat[k % 2], 0, (y - 0.4) / 2, z));
        for (let x = -6.8; x <= 6.81; x += 0.4) this.seats.push([x + (k % 2) * 0.12, y, z, 0]);
      }
      for (const d of [-1, 1]) for (let k = 0; k < 4; k++) {
        const y = 0.35 + k * 0.36, x = d * (7.65 + k * 0.46);
        tiers.push(part(new T.BoxGeometry(0.46, y + 0.4, 6.2), seat[(k + 1) % 2], x, (y - 0.4) / 2, -1.1));
        for (let z = -3.9; z <= 1.8; z += 0.4) this.seats.push([x, y, z + (k % 2) * 0.1, d]);
      }
      // Muro com faixa e cobertura do fundo
      tiers.push(part(new T.BoxGeometry(14.8, 3.7, 0.25), '#e8e2d0', 0, 1.45, -7.9));
      tiers.push(part(new T.BoxGeometry(14.8, 0.35, 0.3), '#e0a92e', 0, 2.95, -7.86));
      for (let x = -7; x <= 7; x += 2) tiers.push(part(new T.BoxGeometry(0.16, 1.7, 0.16), '#c9c2ae', x, 4, -7.8));
      tiers.push(part(new T.BoxGeometry(15.2, 0.14, 2.6), '#e8e2d0', 0, 4.75, -7.1, 0.14));
      S.add(drawn(tiers, 0.035));

      // Placas de publicidade
      const ads = ['Vem pro Fut', 'Bola de botão', 'Resenha', 'Pastel do Zé', 'Vem pro Fut', 'Rádio Pelada'];
      ads.forEach((name, i) => {
        const m = new T.Mesh(new T.BoxGeometry(2.05, 0.36, 0.06), new T.MeshBasicMaterial({
          map: canvas(512, 90, (g, w, h) => {
            g.fillStyle = ['#ffcb2e', '#1c5fa8', '#b83a12'][i % 3]; g.fillRect(0, 0, w, h);
            g.fillStyle = i % 3 ? '#fff' : INK; g.font = `700 60px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
            g.fillText(name, w / 2, h / 2 + 4);
          }), color: '#c8c8c8',
        }));
        m.position.set((i - 2.5) * 2.14, 0.18, -4.15);
        S.add(m);
      });

      // Refletores com feixe de luz
      const lamp = glow('#fff3cf', 2.6);
      const beam = new T.ShaderMaterial({
        transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
        vertexShader: 'varying float d;void main(){d=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: 'varying float d;void main(){gl_FragColor=vec4(vec3(1.,.93,.72)*.13*pow(clamp(d,0.,1.),2.4),1.);}',
      });
      for (const d of [-1, 1]) {
        const g = new T.Group();
        g.add(drawn([
          part(new T.CylinderGeometry(0.1, 0.17, 6.6, 8), '#7b8a99', 0, 2.9, 0),
          part(new T.BoxGeometry(1.7, 1, 0.16), '#44525f', 0, 6.5, 0, 0.35),
        ], 0.03));
        for (let i = 0; i < 8; i++) {
          const b = new T.Mesh(new T.SphereGeometry(0.15, 10, 8), lamp);
          b.position.set(((i % 4) - 1.5) * 0.4, 6.32 + Math.floor(i / 4) * 0.42, 0.06 + Math.floor(i / 4) * 0.16);
          g.add(b);
        }
        const cone = new T.Mesh(new T.CylinderGeometry(0.6, 3.6, 10, 24, 1, true), beam);
        cone.geometry.translate(0, -5, 0);
        cone.position.set(0, 6.5, 0.2);
        cone.rotation.x = -0.85;
        g.add(cone);
        g.position.set(d * 8.7, 0, -6.4);
        g.rotation.y = -d * 0.75;
        S.add(g);
      }

      // Placar eletrônico, desenhado num canvas
      this.panel = document.createElement('canvas');
      this.panel.width = 1024; this.panel.height = 256;
      this.panelTex = new T.CanvasTexture(this.panel);
      this.panelTex.colorSpace = T.SRGBColorSpace;
      const screen = new T.Mesh(new T.PlaneGeometry(5.2, 1.3), new T.MeshBasicMaterial({ map: this.panelTex, color: new T.Color(1.5, 1.5, 1.5) }));
      screen.position.set(0, 5.75, -6.9);
      S.add(screen);
      const frame = drawn([part(new T.BoxGeometry(5.5, 1.6, 0.25), '#2a3644', 0, 5.75, -7.05), part(new T.BoxGeometry(0.2, 1, 0.2), '#2a3644', -1.8, 4.9, -7.1), part(new T.BoxGeometry(0.2, 1, 0.2), '#2a3644', 1.8, 4.9, -7.1)], 0.04);
      S.add(frame);

      this.city();
      this.goals();
    }

    /** Morro com casinhas acesas e céu de fim de tarde, ao fundo. */
    city() {
      const sky = new T.Mesh(new T.CylinderGeometry(58, 58, 46, 48, 1, true, Math.PI * 0.5, Math.PI), new T.MeshBasicMaterial({
        side: T.BackSide, fog: false,
        map: canvas(2048, 768, (g, w, h) => {
          const s = g.createLinearGradient(0, 0, 0, h);
          s.addColorStop(0, '#13233c'); s.addColorStop(0.35, '#33507a'); s.addColorStop(0.55, '#a8686a'); s.addColorStop(0.68, '#e79a5b');
          g.fillStyle = s; g.fillRect(0, 0, w, h);
          g.fillStyle = '#ffdf9e'; g.beginPath(); g.arc(w * 0.62, h * 0.6, 44, 0, 7); g.fill();
          for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,255,240,${0.2 + Math.random() * 0.6})`; g.fillRect(Math.random() * w, Math.random() * h * 0.3, 2, 2); }
          [['#5b5273', 0.56, 90], ['#3a4260', 0.62, 60], ['#1f2c45', 0.7, 42]].forEach(([c, y, a], k) => {
            g.fillStyle = c; g.beginPath(); g.moveTo(0, h);
            for (let x = 0; x <= w; x += 8) g.lineTo(x, h * y - a * (Math.sin(x * 0.004 * (k + 1) + k * 2) + 0.55 * Math.sin(x * 0.011 + k)));
            g.lineTo(w, h); g.fill();
          });
        }),
      }));
      sky.position.set(0, 8, 0);
      this.scene.add(sky);

      const paint = ['#d8734a', '#e2b04e', '#5d9ea8', '#c9c0a9', '#a7576a', '#7f9b62'], houses = [], lit = [];
      let seed = 7;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let row = 0; row < 5; row++) for (let i = 0; i < 30; i++) {
        const w = 1 + rnd() * 0.9, h = 1 + rnd() * 1.1, x = (i - 14.5) * 1.55 + rnd() * 0.6;
        const y = -1 + row * (1.15 + 0.8 * Math.sin(x * 0.16 + 1)), z = -14 - row * 1.8 + rnd() * 0.6;
        houses.push(part(new T.BoxGeometry(w, h + 3, 1.5), paint[Math.floor(rnd() * 6)], x, y + h / 2 - 1.5, z));
        houses.push(part(new T.BoxGeometry(w + 0.16, 0.14, 1.66), '#6b3a2c', x, y + h + 0.05, z));
        for (let k = -1; k <= 1; k += 2) if (rnd() < 0.55) lit.push(part(new T.PlaneGeometry(0.24, 0.3), '#ffd070', x + k * w * 0.23, y + h * 0.55, z + 0.77));
      }
      this.scene.add(drawn(houses, 0.04, false));
      this.scene.add(new T.Mesh(T.mergeGeometries(lit), new T.MeshBasicMaterial({ vertexColors: true, color: new T.Color(1.25, 1.25, 1.25) })));

      // Uma pipa no céu
      const kite = drawn([part(new T.BoxGeometry(0.75, 0.75, 0.04), '#ffcb2e', 0, 0, 0, 0, 0, Math.PI / 4), part(new T.BoxGeometry(0.36, 0.36, 0.06), '#b83a12', 0, 0, 0, 0, 0, Math.PI / 4)], 0.04, false);
      const tail = new T.InstancedMesh(new T.BoxGeometry(0.2, 0.1, 0.02), glow('#e8e2d0', 0.8), 7), o = new T.Object3D();
      tail.frustumCulled = false;
      this.scene.add(kite, tail);
      this.updaters.push((t) => {
        if (calm) t = 1;
        kite.position.set(-9.5 + Math.sin(t * 0.4) * 1.4, 8.6 + Math.sin(t * 0.7) * 0.5, -11);
        kite.rotation.z = Math.sin(t * 0.9) * 0.3;
        for (let i = 0; i < 7; i++) {
          o.position.copy(kite.position).add(v3(Math.sin(t * 2 - i * 0.7) * 0.12 * i, -0.65 - i * 0.26, 0));
          o.rotation.z = Math.sin(t * 2 - i) * 0.6;
          o.updateMatrix();
          tail.setMatrixAt(i, o.matrix);
        }
        tail.instanceMatrix.needsUpdate = true;
      });
    }

    /* Gols com rede que estufa */
    goals() {
      this.nets = [];
      const U = 14, V = 10;
      for (const d of [-1, 1]) {
        const post = [part(new T.CylinderGeometry(0.05, 0.05, 1.1, 8), '#ffffff', d * 6, 0.55, -1), part(new T.CylinderGeometry(0.05, 0.05, 1.1, 8), '#ffffff', d * 6, 0.55, 1), part(new T.CylinderGeometry(0.05, 0.05, 2.1, 8), '#ffffff', d * 6, 1.1, 0, Math.PI / 2)];
        this.scene.add(drawn(post, 0.022));
        const at = (u, v, b) => { // v: travessão -> fundo -> chão
          const z = (u - 0.5) * 2, k = v < 0.35 ? v / 0.35 : 1, y = v < 0.35 ? 1.1 - v * 0.2 : 1.03 * (1 - (v - 0.35) / 0.65);
          const push = b.a * Math.exp(-((z - b.z) ** 2) * 3.2 - (y - 0.5) ** 2 * 5);
          return [d * (6 + k * 0.45 + (v >= 0.35 ? 0.16 * (v - 0.35) : 0) + push), y, z];
        };
        const geo = new T.BufferGeometry(), arr = new Float32Array((U * (V + 1) + V * (U + 1)) * 6);
        geo.setAttribute('position', new T.BufferAttribute(arr, 3).setUsage(T.DynamicDrawUsage));
        const net = { a: 0, z: 0, draw() {
          let i = 0;
          const put = (p) => { arr.set(p, i); i += 3; };
          for (let v = 0; v <= V; v++) for (let u = 0; u < U; u++) { put(at(u / U, v / V, net)); put(at((u + 1) / U, v / V, net)); }
          for (let u = 0; u <= U; u++) for (let v = 0; v < V; v++) { put(at(u / U, v / V, net)); put(at(u / U, (v + 1) / V, net)); }
          geo.attributes.position.needsUpdate = true;
        } };
        net.draw();
        const lines = new T.LineSegments(geo, new T.LineBasicMaterial({ color: '#eef6ff', transparent: true, opacity: 0.7 }));
        lines.frustumCulled = false;
        this.scene.add(lines);
        this.nets.push(net);
      }
    }
    /** side: 0 = gol da esquerda, 1 = gol da direita */
    bulge(side, z) {
      const n = this.nets[side];
      n.z = z;
      return tween(1.1, (t) => { n.a = t >= 1 ? 0 : 0.75 * Math.exp(-t * 3.4) * Math.cos(t * 13); n.draw(); }, ease.lin);
    }

    /* ---------- Torcida ---------- */
    crowd() {
      const n = this.seats.length;
      const body = T.mergeGeometries([part(new T.CapsuleGeometry(0.105, 0.14, 2, 7), '#ffffff', 0, 0.18, 0)]);
      const head = part(new T.SphereGeometry(0.085, 8, 6), '#ffffff', 0, 0.44, 0);
      const whole = T.mergeGeometries([body, head]);
      this.fans = new T.InstancedMesh(body, toon, n);
      this.heads = new T.InstancedMesh(head, toon, n);
      const line = new T.InstancedMesh(shell(whole, 0.018), ink, n);
      this.heads.instanceMatrix = line.instanceMatrix = this.fans.instanceMatrix; // um cálculo só para os três
      this.excite = [0, 0];
      const skins = ['#8d5a3a', '#c68a5e', '#5f3b27', '#e0aa80'], c = new T.Color();
      this.seats.forEach((s, i) => {
        s.side = s[3] ? (s[3] < 0 ? 0 : 1) : s[0] < 0 ? 0 : 1;
        s.r = (i * 0.618) % 1;
        this.heads.setColorAt(i, c.set(skins[(i * 7) % 4]));
        this.fans.setColorAt(i, c.set('#888888'));
      });
      for (const m of [this.fans, this.heads, line]) { m.frustumCulled = false; this.scene.add(m); }
      const o = new T.Object3D();
      this.updaters.push((t, dt) => {
        for (const p of [0, 1]) this.excite[p] *= Math.exp(-dt * 0.55);
        const ola = calm ? 99 : ((t * 5) % 60) - 10;
        this.seats.forEach((s, i) => {
          const e = Math.min(1, this.excite[s.side]);
          const wave = Math.max(0, 1 - Math.abs(s[0] - ola) * 0.8);
          const hop = calm ? 0 : e * 0.34 * Math.abs(Math.sin(t * (7 + s.r * 3) + s.r * 9)) + wave * 0.22 + 0.018 * Math.sin(t * 2 + s.r * 20);
          o.position.set(s[0], s[1] + hop, s[2]);
          o.rotation.set(0, s[3] * -Math.PI / 2, calm ? 0 : Math.sin(t * (2 + s.r) + s.r * 12) * (0.05 + e * 0.16));
          o.updateMatrix();
          this.fans.setMatrixAt(i, o.matrix);
        });
        this.fans.instanceMatrix.needsUpdate = true;
      });

      // Bandeirões
      this.flags = [-5.4, -2.4, 2.4, 5.4].map((x, i) => {
        const geo = new T.PlaneGeometry(1.3, 0.8, 12, 1), m = new T.Mesh(geo, new T.MeshBasicMaterial({ side: T.DoubleSide }));
        const base = geo.attributes.position.array.slice(), g = new T.Group();
        const pole = drawn([part(new T.CylinderGeometry(0.025, 0.025, 1.9, 6), '#c9c2ae', -0.66, -0.3, 0)], 0.015, false);
        g.add(m, pole);
        g.position.set(x, 2.9, -6.9);
        this.scene.add(g);
        this.updaters.push((t) => {
          if (calm) return;
          const e = Math.min(1, this.excite[i < 2 ? 0 : 1]), a = geo.attributes.position;
          for (let k = 0; k < a.count; k++) { const u = (base[k * 3] + 0.65) / 1.3; a.setZ(k, Math.sin(u * 6 - t * 5 + i) * 0.16 * u); }
          a.needsUpdate = true;
          g.rotation.z = Math.sin(t * (1.4 + e * 4) + i * 1.7) * (0.1 + e * 0.3);
          g.position.y = 2.9 + e * 0.25 * Math.abs(Math.sin(t * 6 + i));
        });
        return m.material;
      });
    }
    setColors(teams) {
      const c = new T.Color();
      this.seats.forEach((s, i) => this.fans.setColorAt(i, c.set(s.r < 0.68 ? teams[s.side].cor : s.r < 0.9 ? teams[s.side].cor2 : '#d9d2bd')));
      this.fans.instanceColor.needsUpdate = true;
      this.flags.forEach((m, i) => {
        const t = teams[i < 2 ? 0 : 1];
        m.map?.dispose();
        m.map = canvas(208, 128, (g, w, h) => {
          g.fillStyle = t.cor; g.fillRect(0, 0, w, h);
          g.fillStyle = t.cor2;
          if (i % 2) g.fillRect(0, h * 0.36, w, h * 0.28);
          else { g.beginPath(); g.arc(w / 2, h / 2, h * 0.3, 0, 7); g.fill(); }
        });
        m.needsUpdate = true;
      });
      this.teams = teams;
    }
    setPanel(text, sub) {
      const g = this.panel.getContext('2d'), key = text + sub;
      if (this.panelKey === key) return;
      this.panelKey = key;
      g.fillStyle = '#0a1420'; g.fillRect(0, 0, 1024, 256);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#ffcb2e';
      let size = 118;
      do g.font = `700 ${size}px ${FONT}`; while (g.measureText(text).width > 960 && (size -= 6) > 40);
      g.fillText(text, 512, 102);
      g.fillStyle = '#cfe0ee'; g.font = `600 58px ${FONT}`; g.fillText(sub, 512, 206);
      this.panelTex.needsUpdate = true;
    }

    /* ---------- Partículas ---------- */
    sparks() {
      const N = 220;
      this.bits = new T.InstancedMesh(new T.PlaneGeometry(0.13, 0.09), new T.MeshBasicMaterial({ side: T.DoubleSide }), N);
      this.bits.frustumCulled = false;
      this.bits.visible = false;
      const list = Array.from({ length: N }, () => ({ p: v3(), v: v3(), life: 0, s: 0 })), o = new T.Object3D(), c = new T.Color();
      this.scene.add(this.bits);
      this.confetti = (at, colors, n = N, power = 1) => {
        if (instant()) return;
        list.slice(0, n).forEach((b, i) => {
          b.p.copy(at);
          b.v.set((Math.random() - 0.5) * 7 * power, (4 + Math.random() * 6) * power, (Math.random() - 0.5) * 6 * power);
          b.life = 2.2 + Math.random() * 1.2; b.s = Math.random() * 9;
          this.bits.setColorAt(i, c.set(colors[i % colors.length]));
        });
        this.bits.instanceColor.needsUpdate = true;
        this.bits.visible = true;
      };
      this.updaters.push((t, dt) => {
        if (!this.bits.visible) return;
        let alive = false;
        list.forEach((b, i) => {
          b.life -= dt;
          if (b.life > 0) {
            alive = true;
            b.v.y -= 9 * dt; b.v.multiplyScalar(Math.exp(-dt * 1.4));
            b.p.addScaledVector(b.v, dt);
            if (b.p.y < 0.03) { b.p.y = 0.03; b.v.set(0, 0, 0); }
          }
          o.position.copy(b.p);
          o.rotation.set(b.s + t * 6, b.s * 2 + t * 4, 0);
          o.scale.setScalar(Math.max(0, Math.min(1, b.life * 2)));
          o.updateMatrix();
          this.bits.setMatrixAt(i, o.matrix);
        });
        this.bits.instanceMatrix.needsUpdate = true;
        this.bits.visible = alive;
      });
    }
    /** Anel de impacto no chão */
    burst(at, color, size = 1, d = 0.6) {
      const m = new T.Mesh(new T.RingGeometry(0.82, 1, 48), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(1.7), transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(at.x, Math.max(0.03, at.y + 0.03), at.z);
      this.scene.add(m);
      return tween(d, (n) => { m.scale.setScalar(0.1 + size * n); m.material.opacity = 1 - n; }, ease.out)
        .then(() => { this.scene.remove(m); m.geometry.dispose(); m.material.dispose(); });
    }
    /** Rastro de luz ao longo de uma curva */
    beam(from, to, color, d = 0.5, lift = 0.6) {
      const curve = new T.QuadraticBezierCurve3(from, from.clone().lerp(to, 0.5).add(v3(0, lift, 0)), to);
      const mat = new T.ShaderMaterial({
        transparent: true, depthWrite: false, blending: T.AdditiveBlending,
        uniforms: { c: { value: new T.Color(color) }, k: { value: 0 } },
        vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: 'uniform vec3 c;uniform float k;varying vec2 u;void main(){float h=smoothstep(k*1.6-.75,k*1.6-.1,u.x)*step(u.x,k*1.6);gl_FragColor=vec4(c*h*2.,h);}',
      });
      const m = new T.Mesh(new T.TubeGeometry(curve, 36, 0.05, 6), mat);
      this.scene.add(m);
      return tween(d, (n) => (mat.uniforms.k.value = n), ease.lin).then(() => { this.scene.remove(m); m.geometry.dispose(); mat.dispose(); });
    }
  }

  root.VPF.world = { World, FIELD, FONT, calm, clock, tween, wait, ease, flush, instant, part, drawn, shell, canvas, toon, ink, glow, v3 };
})(globalThis);
