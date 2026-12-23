/* A partida em cena: jogadores de botão, bola, cartas na mesa e a coreografia de cada desfecho.
   Recebe um retrato simples do estado (marker, attacker, forms, off, lance) e nunca muda as regras. */
(function (root) {
  const T = root.THREE;
  const { CARDS, FORMATIONS, PLAYS, world: W } = root.VPF;
  const { tween, wait, ease, part, drawn, shell, canvas, toon, ink, v3, FONT, calm } = W;
  const SKIN = ['#8d5a3a', '#c98d62', '#5f3b27', '#e3b089'], HAIR = ['#1a1412', '#2b1a10', '#0f0f12', '#6b431c'];
  const STRIPE = { jogada: '#2b8a4b', drible: '#ffcb2e', jogador: '#b83a12', acao: '#1c5fa8', tecnica: '#1c5fa8', contusao: '#7c2d5e' };
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const dirOf = (p) => (p === 0 ? 1 : -1);
  const BALL_Y = 0.15;

  /* ---------- Jogador de botão ---------- */
  class Player {
    constructor(p, i, team, scene) {
      const skin = SKIN[(i * 3 + p) % 4], hair = HAIR[(i * 5 + p) % 4], keeper = i === 0;
      const shirt = keeper ? (p ? '#ff8a3c' : '#9be03c') : team.cor, shorts = keeper ? '#1d1d22' : team.cor2;
      this.p = p; this.i = i; this.keeper = keeper;
      this.g = new T.Group();
      this.rig = new T.Group();   // tudo que inclina e salta
      this.g.add(this.rig);
      this.rig.add(drawn([
        part(new T.CylinderGeometry(0.25, 0.27, 0.07, 20), team.cor2, 0, 0.035, 0),
        part(new T.CylinderGeometry(0.18, 0.18, 0.03, 20), team.cor, 0, 0.08, 0),
        part(new T.CylinderGeometry(0.125, 0.15, 0.15, 10), shorts, 0, 0.4, 0),
        part(new T.CylinderGeometry(0.17, 0.125, 0.27, 10), shirt, 0, 0.6, 0),
        part(new T.BoxGeometry(0.13, 0.13, 0.03), shorts, 0, 0.62, -0.145),
        part(new T.CylinderGeometry(0.05, 0.05, 0.06, 8), skin, 0, 0.75, 0),
        part(new T.SphereGeometry(0.15, 14, 10), skin, 0, 0.89, 0),
        part(new T.SphereGeometry(0.162, 14, 8, 0, 7, 0, i % 3 ? 1.35 : 1.7), hair, 0, 0.905, -0.02, i % 3 ? -0.35 : -0.5),
        part(new T.SphereGeometry(0.02, 6, 5), '#14110f', -0.055, 0.9, 0.14),
        part(new T.SphereGeometry(0.02, 6, 5), '#14110f', 0.055, 0.9, 0.14),
      ]));
      const limb = (x, y, parts) => { const g = drawn(parts, 0.016); g.position.set(x, y, 0); this.rig.add(g); return g; };
      const leg = (x) => limb(x, 0.36, [
        part(new T.CylinderGeometry(0.052, 0.05, 0.13, 8), skin, 0, -0.06, 0),
        part(new T.CylinderGeometry(0.052, 0.045, 0.13, 8), shirt, 0, -0.18, 0),
        part(new T.BoxGeometry(0.08, 0.06, 0.15), '#16161a', 0, -0.25, 0.03),
      ]);
      const arm = (x) => limb(x, 0.71, [
        part(new T.CapsuleGeometry(0.048, 0.07, 2, 8), shirt, 0, -0.05, 0),
        part(new T.CapsuleGeometry(0.036, 0.12, 2, 8), keeper ? '#f4f4f4' : skin, 0, -0.17, 0),
      ]);
      this.legs = [leg(-0.075), leg(0.075)];
      this.arms = [arm(-0.19), arm(0.19)];
      // Poses: cada animação mexe só nestes números
      this.pose = { kick: 0, tilt: 0, roll: 0, up: 0, spin: 0, cheer: 0, y: 0, run: 0 };
      this.at = v3(); this.face = 0; this.moveId = 0; this.gone = false;
      this.seed = (p * 11 + i) * 1.7;
      scene.add(this.g);
    }
    update(t, dt, ball) {
      const o = this.pose, idle = calm ? 0 : Math.sin(t * 2.2 + this.seed);
      this.g.position.set(this.at.x, 0, this.at.z);
      const want = Math.atan2(ball.x - this.at.x, ball.z - this.at.z);
      let d = want - this.face;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.face += d * (1 - Math.exp(-dt * 7));
      this.g.rotation.y = this.face + o.spin;
      const cheer = o.cheer * Math.abs(Math.sin(t * 8 + this.seed));
      this.rig.position.y = o.y + cheer * 0.35;
      this.rig.rotation.set(o.tilt, 0, o.roll + idle * 0.025);
      const squash = 1 + idle * 0.012;
      this.rig.scale.set(1 / squash, squash, 1 / squash);
      const swing = Math.sin(t * 17 + this.seed) * o.run;
      this.legs[0].rotation.x = swing * 0.8;
      this.legs[1].rotation.x = -swing * 0.8 - o.kick;
      const raise = Math.max(o.up, o.cheer);
      this.arms[0].rotation.set(-swing * 0.7 + o.kick * 0.5, 0, -0.18 - raise * 2.6);
      this.arms[1].rotation.set(swing * 0.7 - o.kick * 0.4, 0, 0.18 + raise * 2.6);
    }
    /** Corre em saltinhos até o ponto e balança ao parar, como peça de botão. */
    run(to, d = 0.7, delay = 0) {
      const id = ++this.moveId, from = this.at.clone(), dist = from.distanceTo(to), hops = Math.max(1, Math.round(dist / 0.7)), o = this.pose;
      if (dist < 0.03) return Promise.resolve();
      return tween(d, (n) => {
        if (id !== this.moveId) return;
        this.at.lerpVectors(from, to, n);
        const s = Math.sin(n * Math.PI);
        o.y = Math.abs(Math.sin(n * Math.PI * hops)) * 0.09 * Math.min(1, dist);
        o.run = s * Math.min(1, dist);
        o.tilt = s * 0.22 * Math.min(1, dist);
      }, ease.io, delay).then(() => { if (id === this.moveId) return this.wobble(0.1 * Math.min(1, dist)); });
    }
    wobble(a) { return tween(0.45, (n) => { this.pose.roll = n >= 1 ? 0 : a * Math.sin(n * 14) * (1 - n); }, ease.lin); }
    /** Arma o chute e solta: a promessa volta no contato com a bola. */
    async kick(power = 1) {
      const o = this.pose;
      await tween(0.17, (n) => { o.kick = -0.95 * n * power; o.tilt = 0.12 * n; }, ease.out);
      await tween(0.07, (n) => { o.kick = -0.95 * power + 2.1 * n * power; o.tilt = 0.12 - 0.3 * n; }, ease.in);
      tween(0.4, (n) => { o.kick = 1.15 * power * (1 - n); o.tilt = -0.18 * (1 - n); });
    }
    /** Carrinho: vai deitado até o ponto e levanta. */
    async tackle(to) {
      const id = ++this.moveId, o = this.pose, from = this.at.clone();
      await tween(0.34, (n) => { if (id === this.moveId) this.at.lerpVectors(from, to, n); o.tilt = -1.05 * Math.min(1, n * 1.8); o.kick = 0.9 * n; o.run = 0; }, ease.out);
      tween(0.4, (n) => { o.tilt = -1.05 * (1 - n); o.kick = 0.9 * (1 - n); }, ease.back, 0.18);
    }
    async fall(side = 1) {
      const o = this.pose;
      await tween(0.4, (n) => { o.roll = side * 1.45 * n; o.y = Math.sin(n * Math.PI) * 0.4; o.spin = side * 2.4 * n; }, ease.out);
      tween(0.55, (n) => { o.roll = side * 1.45 * (1 - n); o.spin = side * 2.4 * (1 - n); }, ease.back, 0.9);
    }
    async dive(z, reach = 1) {
      const id = ++this.moveId, o = this.pose, from = this.at.clone(), to = from.clone().setZ(z);
      const side = Math.sign(z - from.z || 1) * dirOf(this.p) * -1;
      await tween(0.36, (n) => {
        if (id === this.moveId) this.at.lerpVectors(from, to, n);
        o.roll = side * 1.25 * reach * n; o.y = Math.sin(n * Math.PI * 0.75) * 0.5; o.up = n;
      }, ease.out);
      tween(0.6, (n) => { o.roll = side * 1.25 * reach * (1 - n); o.y = 0.35 * (1 - n) * (1 - n); o.up = 1 - n; }, ease.io, 0.7);
    }
  }

  /* ---------- Cartas ---------- */
  const CW = 1.0, CH = 1.36;
  const faces = new Map();
  function faceMat(id, value, role) {
    const key = `${id}|${value}|${role}`;
    if (faces.has(key)) return faces.get(key);
    const d = CARDS[id];
    const map = canvas(320, 435, (g, w, h) => {
      g.fillStyle = '#fdfdf8'; g.fillRect(0, 0, w, h);
      g.fillStyle = STRIPE[d.tipo]; g.fillRect(0, 0, w, 34);
      g.fillStyle = '#14283c'; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
      let size = 54;
      const words = d.nome.split(' ').reduce((l, x) => (l.length && l[l.length - 1].length + x.length < 11 ? (l[l.length - 1] += ` ${x}`) : l.push(x), l), []);
      do g.font = `700 ${size}px ${FONT}`; while (Math.max(...words.map((x) => g.measureText(x).width)) > w - 40 && (size -= 3) > 26);
      words.forEach((x, i) => g.fillText(x, 20, 88 + i * (size + 2)));
      g.fillStyle = role === 'atk' ? '#b83a12' : '#1c5fa8';
      if (value !== '') {
        g.textAlign = 'center'; g.font = `700 190px ${FONT}`; g.fillText(`${value}`, w / 2, h - 76);
        g.font = `600 42px ${FONT}`; g.fillText(role === 'atk' ? 'Ataque' : 'Defesa', w / 2, h - 24);
      }
      g.strokeStyle = '#14283c'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
    });
    const m = new T.MeshBasicMaterial({ map, color: '#d6d6d6' });
    faces.set(key, m);
    return m;
  }
  let backMat = null;
  const back = () => (backMat ??= new T.MeshBasicMaterial({
    color: '#cfcfcf',
    map: canvas(320, 435, (g, w, h) => {
      g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#1b3a59'; g.fillRect(16, 16, w - 32, h - 32);
      g.strokeStyle = '#2a5480'; g.lineWidth = 18;
      g.save(); g.beginPath(); g.rect(16, 16, w - 32, h - 32); g.clip();
      for (let i = -h; i < w; i += 46) { g.beginPath(); g.moveTo(i, h); g.lineTo(i + h, 0); g.stroke(); }
      g.restore();
      g.fillStyle = '#ffcb2e'; g.beginPath(); g.arc(w / 2, h / 2, 74, 0, 7); g.fill();
      g.fillStyle = '#1b3a59'; g.beginPath(); g.arc(w / 2, h / 2, 50, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(w / 2, h / 2, 24, 0, 7); g.fill();
    }),
  }));
  const cardGeo = new T.BoxGeometry(CW, 0.035, CH);
  const cardInk = new T.BoxGeometry(CW + 0.06, 0.05, CH + 0.06);
  const edge = new T.MeshBasicMaterial({ color: '#c9d2d8' });
  function cardMesh(front) {
    const g = new T.Group(), flip = new T.Group();
    const box = new T.Mesh(cardGeo, [edge, edge, front, back(), edge, edge]);
    box.castShadow = true;
    flip.add(box, new T.Mesh(cardInk, ink));
    g.add(flip);
    return { g, flip, box };
  }

  /* ---------- Partida ---------- */
  class Match {
    constructor(world) {
      this.w = world;
      this.players = [[], []];
      this.cards = [[], []];
      this.view = null;
      const b = drawn([part(new T.IcosahedronGeometry(0.15, 2), '#ffffff')], 0.02);
      const spots = new T.IcosahedronGeometry(0.146, 0).attributes.position, seen = new Set();
      for (let i = 0; i < spots.count; i++) {
        const v = v3().fromBufferAttribute(spots, i), k = v.toArray().map((x) => x.toFixed(2)).join();
        if (seen.has(k)) continue;
        seen.add(k);
        const m = new T.Mesh(new T.SphereGeometry(0.052, 7, 5), new T.MeshBasicMaterial({ color: '#16202c' }));
        m.position.copy(v.multiplyScalar(0.82));
        b.add(m);
      }
      this.ball = b;
      b.position.set(0, BALL_Y, 0);
      world.scene.add(b);
      this.tray = new T.Group();
      world.scene.add(this.tray);
      this.piles();
      this.arrow();
      this.rest = false;
      const prev = b.position.clone();
      world.updaters.push((t, dt) => {
        world.panTo = b.position.x;
        this.tray.position.x = world.narrow ? world.shift : 0;
        const dx = b.position.x - prev.x, dz = b.position.z - prev.z;
        b.rotateOnWorldAxis(v3(0, 0, 1), -dx / 0.15);
        b.rotateOnWorldAxis(v3(1, 0, 0), dz / 0.15);
        prev.copy(b.position);
        for (const team of this.players) for (const f of team) f.update(t, dt, b.position);
      });
    }

    setTeams(teams) {
      this.teams = teams;
      for (const f of this.players.flat()) {
        this.w.scene.remove(f.g);
        f.g.traverse((m) => m.geometry?.dispose());
      }
      this.players = [0, 1].map((p) => Array.from({ length: 11 }, (_, i) => new Player(p, i, teams[p], this.w.scene)));
      this.w.setColors(teams);
    }

    /* Onde fica cada um: formação deslocada pela bola, condutor na bola, marcador na frente dele */
    ballSpot(v) { return v3(-4.8 + 2.4 * v.marker, BALL_Y, v.lance === 1 || v.center ? 0 : Math.sin(v.lance * 2.3) * 1.7); }
    layout(v) {
      const ball = this.ballSpot(v), all = [];
      for (const p of [0, 1]) {
        const d = dirOf(p), spots = [[-5.6, clamp(ball.z * 0.25, -0.6, 0.6)]];
        FORMATIONS[v.forms[p]].linhas.forEach((n, l) => {
          for (let i = 0; i < n; i++) spots.push([[-3.9, -1.7, 0.7][l] + (i % 2) * 0.35, ((i + 1) / (n + 1) - 0.5) * 6.4 * d]);
        });
        spots.forEach(([x, z], i) => all.push({ p, i, x: clamp(d * x + (i ? (v.marker - 2) * 1.05 : 0), -5.3, 5.3) * 1, z, off: v.off[p] && i === 10 }));
      }
      for (const a of all) if (a.i === 0) a.x = dirOf(a.p) * -5.6;
      const near = (p) => all.filter((a) => a.p === p && a.i && !a.off).sort((a, b) => Math.hypot(a.x - ball.x, a.z - ball.z) - Math.hypot(b.x - ball.x, b.z - ball.z))[0];
      const d = dirOf(v.attacker), holder = near(v.attacker), marker = near(1 - v.attacker);
      Object.assign(holder, { x: ball.x - d * 0.36, z: ball.z - 0.02, fixed: true });
      Object.assign(marker, { x: clamp(ball.x + d * 0.85, -5.3, 5.3), z: ball.z + 0.12, fixed: true });
      for (let k = 0; k < 14; k++) for (const a of all) for (const b of all) {
        if (a === b || a.fixed || !a.i) continue;
        const dx = a.x - b.x, dz = a.z - b.z || 0.01, dist = Math.hypot(dx, dz), min = b.fixed ? 0.95 : 0.7;
        if (dist < min) { a.x = clamp(a.x + (dx / (dist || 1)) * (min - dist) * 0.6, -5.4, 5.4); a.z = clamp(a.z + (dz / (dist || 1)) * (min - dist) * 0.6, -3.3, 3.3); }
      }
      return { ball, all, holder: holder.i, marker: marker.i };
    }
    get holder() { return this.players[this.view.attacker][this.now.holder]; }
    get guard() { return this.players[1 - this.view.attacker][this.now.marker]; }

    /** Leva todos para as posições do retrato `v`. Com keepBall, a bola fica com quem estiver animando. */
    place(v, d = 0.8, keepBall = false) {
      this.view = v;
      const l = (this.now = this.layout(v)), jobs = [];
      for (const a of l.all) {
        const f = this.players[a.p][a.i];
        if (a.off) { if (!f.gone) { f.gone = true; jobs.push(f.run(v3(f.at.x, 0, 4.1), d * 1.6).then(() => { f.g.visible = false; })); } continue; }
        if (f.gone) { f.gone = false; f.g.visible = true; }
        jobs.push(f.run(v3(a.x, 0, a.z), d, d ? (a.i % 4) * 0.035 : 0));
      }
      if (!keepBall) jobs.push(this.fly(l.ball, d * 0.8, 0.12));
      return Promise.all(jobs);
    }
    /** Bola em arco até o ponto; a altura cresce com a distância. */
    fly(to, d = 0.6, height = 0.3, e = ease.io) {
      const b = this.ball.position, from = b.clone(), id = (this.ballId = (this.ballId ?? 0) + 1);
      return tween(d, (n) => {
        if (id !== this.ballId) return;
        b.lerpVectors(from, to, n);
        b.y += Math.sin(n * Math.PI) * height;
      }, e);
    }

    /* ---------- Seta da jogada: pontos que correm até o destino ---------- */
    arrow() {
      const N = 16, dots = new T.InstancedMesh(new T.SphereGeometry(0.075, 8, 6), new T.MeshBasicMaterial({ color: '#fff' }), N);
      const ring = new T.Mesh(new T.RingGeometry(0.34, 0.46, 40), new T.MeshBasicMaterial({ color: '#fff', transparent: true, side: T.DoubleSide, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      dots.frustumCulled = false;
      dots.visible = ring.visible = false;
      this.w.scene.add(dots, ring);
      this.aimAt = null;
      const o = new T.Object3D(), p = v3();
      this.w.updaters.push((t) => {
        const a = this.aimAt;
        dots.visible = ring.visible = !!a;
        if (!a) return;
        const from = this.ball.position;
        for (let i = 0; i < N; i++) {
          const n = (i / N + (calm ? 0 : t * 0.35)) % 1;
          p.lerpVectors(from, a.to, n);
          o.position.set(p.x, 0.12 + p.y * n + Math.sin(n * Math.PI) * a.h, p.z);
          o.scale.setScalar(Math.min(1, n * 5) * Math.min(1, (1 - n) * 5));
          o.updateMatrix();
          dots.setMatrixAt(i, o.matrix);
        }
        dots.instanceMatrix.needsUpdate = true;
        ring.position.set(a.to.x, 0.05, a.to.z);
        ring.scale.setScalar(calm ? 1 : 1 + 0.14 * Math.sin(t * 5));
        dots.material.color.set(a.color).multiplyScalar(1.4);
        ring.material.color.copy(dots.material.color);
      });
    }
    aim(type) {
      if (!type) return void (this.aimAt = null);
      const v = this.view, d = dirOf(v.attacker), gol = PLAYS[type].gol;
      const m = v.marker + d * (PLAYS[type].casas || 0);
      this.aimAt = {
        to: gol ? v3(d * 5.95, 0.4, 0.45) : v3(-4.8 + 2.4 * m, 0, clamp(-this.ball.position.z * 0.6, -1.4, 1.4)),
        h: { passe: 0.25, lancamento: 1.7, chute: 0.45 }[type], color: v.attacker === 0 ? '#ffcb2e' : '#ff6a3a',
      };
    }

    /* ---------- Cartas na mesa ---------- */
    piles() {
      this.pileAt = [v3(-7.2, 0, 5.15), v3(7.2, 0, 5.15)];
      for (const p of [0, 1]) for (let i = 0; i < 6; i++) {
        const c = cardMesh(back());
        c.g.position.copy(this.pileAt[p]).setY(-0.04 + i * 0.045);
        c.g.rotation.y = Math.sin(i * 5 + p) * 0.06;
        this.w.scene.add(c.g);
      }
    }
    slot(p, i, n) {
      const slim = this.w.narrow, s = slim ? 0.72 : 1;
      // O placar da disputa tem largura fixa em pixels: as cartas começam depois dele
      const px = this.w.project(v3(1, 0, 5.2)).x - this.w.project(v3(0, 0, 5.2)).x;
      const start = slim ? 0.62 : clamp(142 / px, 1.7, 3.2), room = slim ? 1.75 : 6.3 - start;
      const step = Math.min(CW * 1.06 * s, n > 1 ? (room - CW * s) / (n - 1) : 9);
      return { p: v3((p ? 1 : -1) * (start + CW * s * 0.5 + i * step), 0.0 + i * 0.03, 5.2), s, ry: (p ? -1 : 1) * 0.04 + Math.sin(i * 7 + p) * 0.03 };
    }
    /** list: [{uid,id,value}] já com todas as cartas do lado p; origins: uid -> ponto na tela de onde a carta sai */
    async lay(p, list, role, origins = {}) {
      const mine = this.cards[p], fresh = [];
      list.forEach((c) => {
        let m = mine.find((x) => x.uid === c.uid);
        if (!m) { m = { uid: c.uid, ...cardMesh(faceMat(c.id, c.value, role)), isNew: true }; mine.push(m); fresh.push(m); }
        else m.box.material[2] = faceMat(c.id, c.value, role);
      });
      await Promise.all(mine.map((m, i) => {
        const to = this.slot(p, i, mine.length);
        if (!m.isNew) return this.moveCard(m, to, 0.3);
        m.isNew = false;
        const o = origins[m.uid];
        m.g.position.copy(o ? this.w.unproject(o.x, o.y, 1.6) : this.pileAt[p].clone().setY(0.4));
        m.g.position.x -= this.tray.position.x;
        m.g.scale.setScalar(to.s * (o ? 0.8 : 1));
        m.flip.rotation.z = o ? 0 : Math.PI;
        this.tray.add(m.g);
        m.g.visible = false;
        const order = fresh.indexOf(m);
        return this.moveCard(m, to, 0.5, order * 0.11, 0.55).then(() => {
          this.w.shake(0.035);
          this.w.burst(to.p.clone().setX(to.p.x + this.tray.position.x), p ? '#ff6a3a' : '#ffcb2e', 1.05, 0.45);
          tween(0.2, (n) => { m.g.scale.set(to.s * (1 + 0.12 * (1 - n)), to.s, to.s * (1 + 0.12 * (1 - n))); }, ease.out);
        });
      }));
    }
    moveCard(m, to, d, delay = 0, lift = 0.05) {
      const from = m.g.position.clone(), s = m.g.scale.x, ry = m.g.rotation.y, rz = m.flip.rotation.z;
      const arc = lift + from.distanceTo(to.p) * 0.1 * (lift > 0.1 ? 1 : 0);
      return tween(d, (n) => {
        m.g.visible = true;
        m.g.position.lerpVectors(from, to.p, n);
        m.g.position.y += Math.sin(n * Math.PI) * arc;
        m.g.rotation.y = ry + (to.ry - ry) * n;
        m.flip.rotation.z = rz + ((to.rz ?? 0) - rz) * n;
        m.g.scale.setScalar(s + (to.s - s) * n);
      }, ease.io, delay);
    }
    /** Fim do lance: cartas voltam viradas para o monte; as queimadas sobem girando e somem. */
    async sweep(burned = new Set()) {
      const all = this.cards;
      this.cards = [[], []];
      await Promise.all(all.flatMap((side, p) => side.map((m, i) => {
        const done = () => this.tray.remove(m.g);
        if (burned.has(m.uid)) {
          const y = m.g.position.y, s = m.g.scale.x;
          return tween(0.8, (n) => { m.g.position.y = y + n * 1.8; m.g.rotation.y += 0.09 * n; m.g.scale.setScalar(Math.max(0.001, s * (1 - n * n))); }, ease.lin).then(done);
        }
        const to = this.pileAt[p].clone().setY(0.22);
        to.x -= this.tray.position.x;
        return this.moveCard(m, { p: to, s: 1, ry: 0, rz: Math.PI }, 0.45, i * 0.05, 0.4).then(done);
      })));
    }
    /** Compra no Mercado: a carta aparece, mostra a frente e entra no topo do monte. */
    async buy(p, id) {
      const c = cardMesh(faceMat(id, CARDS[id].atk || '', 'atk')), s = this.w.scene;
      const from = v3((p ? 1 : -1) * 4.4, 2.6, 4.4);
      c.g.position.copy(from);
      s.add(c.g);
      await tween(0.35, (n) => { c.g.scale.setScalar(Math.max(0.001, 1.25 * n)); c.g.rotation.x = 0.6; }, ease.back);
      await wait(0.35);
      await tween(0.55, (n) => {
        c.g.position.lerpVectors(from, this.pileAt[p].clone().setY(0.26), n);
        c.g.position.y += Math.sin(n * Math.PI) * 0.7;
        c.g.rotation.x = 0.6 * (1 - n); c.flip.rotation.z = Math.PI * n; c.g.scale.setScalar(1.25 - 0.25 * n);
      });
      this.w.burst(this.pileAt[p], '#ffcb2e', 1.2);
      s.remove(c.g);
    }

    /* ---------- Coreografias ---------- */
    /** Ameaça: o condutor balança, o marcador aperta. */
    feint(p) {
      const me = p === this.view.attacker, f = me ? this.holder : this.guard, o = f.pose;
      if (!me) return tween(0.45, (n) => { o.tilt = 0.4 * Math.sin(n * Math.PI); o.kick = 0.5 * Math.sin(n * Math.PI); o.y = 0.12 * Math.sin(n * Math.PI); }, ease.lin);
      const b = this.ball.position, z = b.z, id = (this.ballId = (this.ballId ?? 0) + 1);
      return tween(0.55, (n) => {
        const s = Math.sin(n * Math.PI * 2) * (1 - n * 0.4);
        o.roll = s * 0.28; o.run = Math.sin(n * Math.PI) * 0.6;
        if (id === this.ballId) b.z = n >= 1 ? z : z + s * 0.24;
      }, ease.lin);
    }
    async pass(type, next, say) {
      const from = this.holder, long = type === 'lancamento', l = this.layout(next), late = this.guard;
      this.aim(null);
      await from.kick(long ? 1.15 : 0.8);
      this.w.shake(long ? 0.05 : 0.025);
      this.w.burst(this.ball.position, '#ffffff', 0.6, 0.35);
      const d = long ? 0.95 : 0.6;
      this.w.beam(this.ball.position.clone(), l.ball.clone(), next.attacker ? '#ff6a3a' : '#ffcb2e', d, long ? 3.6 : 0.5);
      late.tackle(late.at.clone().lerp(from.at, 0.5));
      const go = this.fly(l.ball, d, long ? 1.8 : 0.25, long ? ease.lin : ease.out);
      const move = wait(0.12).then(() => this.place(next, d * 1.05, true));
      await go;
      this.w.burst(l.ball, next.attacker ? '#ff6a3a' : '#ffcb2e', 1.3);
      this.w.excite[next.attacker] = Math.max(this.w.excite[next.attacker], 0.45);
      say?.(l.ball);
      await move;
    }
    async steal(next, say) {
      const thief = this.guard, loser = this.holder, at = this.ball.position.clone();
      this.aim(null);
      await thief.tackle(at.clone().setY(0));
      this.w.shake(0.09);
      this.w.burst(at, '#7fc4ff', 1.6);
      loser.fall(thief.p ? 1 : -1);
      say?.(at);
      this.w.excite[thief.p] = Math.max(this.w.excite[thief.p], 0.6);
      await this.fly(at.clone().add(v3(dirOf(thief.p) * 0.55, 0, 0.25)), 0.45, 0.7);
      await wait(0.25);
      await this.place(next, 0.7);
    }
    async shoot(goal, next, say) {
      const p = this.view.attacker, d = dirOf(p), shooter = this.holder, keeper = this.players[1 - p][0], w = this.w;
      const corner = (this.view.lance % 2 ? 1 : -1) * 0.66;
      this.aim(null);
      w.go(p === 0 ? 'gol1' : 'gol0', 0.75);
      await wait(0.6);
      await shooter.kick(1.3);
      w.shake(0.1);
      const target = v3(d * (goal ? 6.35 : 5.45), goal ? 0.72 : 0.5, corner);
      w.beam(this.ball.position.clone(), target, p ? '#ff6a3a' : '#ffcb2e', 0.42, 0.7);
      keeper.dive(goal ? -corner * 0.9 : corner, goal ? 1 : 0.8);
      await this.fly(target, 0.42, 0.25, ease.lin);
      if (!goal) {
        w.shake(0.12);
        w.burst(target, '#7fc4ff', 1.5);
        w.excite[1 - p] = 1;
        say?.(target);
        await this.fly(v3(d * 5.2, BALL_Y, corner * 0.8), 0.5, 0.4);
        await wait(0.6);
        w.go('mesa', 0.9);
        return this.place(next, 0.9);
      }
      const side = p === 0 ? 1 : 0;
      w.bulge(side, corner);
      w.shake(0.26);
      w.excite[p] = 1.6;
      w.confetti(v3(d * 5.2, 1, 0), [this.teams[p].cor, this.teams[p].cor2, '#ffcb2e'], 120);
      say?.(target);
      this.fly(v3(d * 6.3, BALL_Y, corner * 0.8), 0.5, 0, ease.in);
      const crew = this.players[p].filter((f) => f.i && !f.gone);
      crew.sort((a, b) => a.at.distanceTo(shooter.at) - b.at.distanceTo(shooter.at)).slice(0, 6).forEach((f, i) => {
        f.pose.cheer = 1;
        if (f !== shooter) f.run(shooter.at.clone().add(v3(Math.cos(i * 1.25) * 0.75, 0, Math.sin(i * 1.25) * 0.75)), 0.7);
      });
      await wait(1.25);
      w.go('festa', 1);
      w.confetti(v3(0, 4, -3), [this.teams[p].cor, this.teams[p].cor2, '#ffcb2e'], 220, 1.2);
      await wait(1.5);
      for (const f of crew) tween(0.4, (n) => { f.pose.cheer = Math.min(f.pose.cheer, 1 - n); });
      w.go('mesa', 1);
      await this.place(next, 1);
    }
    /** Falta: carrinho, queda e o cartão subindo acima do faltoso. */
    async foul(red, next, say) {
      const bad = this.guard, hurt = this.holder, s = this.w.scene;
      this.aim(null);
      await bad.tackle(hurt.at.clone().add(v3(dirOf(hurt.p) * 0.3, 0, 0)));
      this.w.shake(0.14);
      this.w.burst(hurt.at, '#ffffff', 1.5);
      hurt.fall(1);
      say?.(hurt.at);
      const g = new T.Group(), geo = new T.BoxGeometry(0.42, 0.6, 0.04);
      const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: new T.Color(red ? '#e0202b' : '#ffd21e').multiplyScalar(1.25) }));
      g.add(m, new T.Mesh(shell(geo, 0.03), ink));
      g.position.copy(bad.at);
      s.add(g);
      await tween(0.45, (n) => { g.position.y = 0.6 + 1.25 * n; g.scale.setScalar(Math.max(0.001, 1.35 * n)); g.rotation.y = (1 - n) * 9; }, ease.back);
      await wait(0.75);
      await tween(0.25, (n) => { g.scale.setScalar(Math.max(0.001, 1.35 * (1 - n))); }, ease.in);
      s.remove(g);
      await this.place(next, 0.6);
    }
    /** Impedimento: a bandeira sobe na linha e a jogada morre. */
    async offside(next, say) {
      const d = dirOf(this.view.attacker), x = this.ball.position.x + d * 1.1, s = this.w.scene;
      this.aim(null);
      await this.holder.kick(0.9);
      this.fly(v3(x + d * 0.6, BALL_Y, 0.4), 0.5, 0.4);
      const flag = drawn([part(new T.CylinderGeometry(0.03, 0.03, 1.3, 6), '#e8e2d0', 0, 0.65, 0), part(new T.BoxGeometry(0.55, 0.4, 0.03), '#ff6a3a', 0.28, 1.1, 0), part(new T.BoxGeometry(0.28, 0.2, 0.04), '#ffcb2e', 0.14, 1.2, 0)], 0.025);
      const line = new T.Mesh(new T.PlaneGeometry(0.09, 7), new T.MeshBasicMaterial({ color: new T.Color('#ffcb2e').multiplyScalar(1.5), transparent: true }));
      line.rotation.x = -Math.PI / 2;
      line.position.set(x, 0.03, 0);
      flag.position.set(x, 0, 3.6);
      s.add(flag, line);
      await tween(0.4, (n) => { flag.scale.setScalar(Math.max(0.001, 1.3 * n)); line.scale.y = Math.max(0.001, n); }, ease.back);
      this.w.shake(0.06);
      say?.(v3(x, 0.8, 1.5));
      await tween(0.95, (n) => { flag.rotation.z = Math.sin(n * 20) * 0.35 * (1 - n * 0.5); line.material.opacity = 1 - n * 0.6; }, ease.lin);
      s.remove(flag, line);
      await this.place(next, 0.7);
    }
    /** Segurar: toca de lado entre três companheiros. */
    async hold(next, say) {
      const p = this.view.attacker, h = this.holder;
      this.aim(null);
      const mates = this.players[p].filter((f) => f.i && f !== h && !f.gone).sort((a, b) => a.at.distanceTo(h.at) - b.at.distanceTo(h.at)).slice(0, 2);
      let from = h;
      say?.(this.ball.position);
      for (const to of [...mates, h]) {
        await from.kick(0.5);
        await this.fly(to.at.clone().add(v3(dirOf(p) * 0.3, BALL_Y, 0)), 0.32, 0.08, ease.out);
        from = to;
      }
      await this.place(next, 0.4);
    }
    async clear(next, say) {
      this.aim(null);
      await this.holder.kick(1.1);
      this.w.shake(0.04);
      const move = this.place(next, 0.8, true);
      say?.(this.ball.position);
      await this.fly(this.now.ball, 0.8, 1.5, ease.lin);
      await move;
    }
  }
  root.VPF.Match = Match;
})(globalThis);
