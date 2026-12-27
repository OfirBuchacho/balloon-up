/* Balloon Up! - energy, the thing everybody plays for, and the items in the room that give it. (In the code it's called air.)
   Every player has a tank of four puffs. A dash, a second jump in the air and a dive cost one, a super slap two.
   Only the first puff comes back by itself. The rest has to be collected:
     snack   a bag of crisps       one puff
     gold    a golden doughnut     two puffs. It hangs high, a second jump away
     jump    a shoe with wings     three second jumps for nothing
     dash    a flash               three dashes for nothing
     slap    a red hand            the next hit is a super slap, at once and for nothing
   Where the items are is the referee's decision. Who takes one is decided on the computer of whoever took it.

   AIR.has(pl, n), AIR.spend(pl, n), AIR.gain(pl, n)     n in puffs
   AIR.free(pl, 'jump')                                  uses up a gift, if he has one
   AIR.reset()                                           a new match
   AIR.step(dt)                                          every simulation step */
const AIR = (() => {
  const FULL = 4, START = 2, BREATH = 5;                // puffs in a full tank, at the start, and seconds for the first to come back
  const KINDS = ['snack', 'gold', 'jump', 'dash', 'slap'], GIFT = { jump: 3, dash: 3, slap: 1 };
  const RARE = { gold: 0.28, jump: 0.2, dash: 0.2, slap: 0.12 };        // how likely the next one is one of these, if there is none yet
  const REACH = 0.72, GOLD_Y = 3.15, REFILL = 1.7;      // m from the body, m above the floor, seconds until the next one appears
  const air = { FULL, list: [], on: true };
  const gone = new Set();                               // taken here, the referee may not know yet
  let ids = 0, news = 0, heard = 0, wait = 0, remind = 0;

  /* ---------- the tank ---------- (pl.boost: 0 empty, 1 full) */
  air.has = (pl, n = 1) => pl.boost * FULL > n - 0.001;
  air.puffs = pl => Math.floor(pl.boost * FULL + 0.001);
  air.start = pl => { pl.boost = START / FULL; pl.gift = { jump: 0, dash: 0, slap: 0 }; };
  air.free = (pl, what) => pl.gift[what] > 0 && !!pl.gift[what]--;
  air.spend = (pl, n = 1) => {
    if (!air.has(pl, n)) return false;
    pl.boost = Math.max(0, pl.boost - n / FULL);
    return true;
  };
  air.gain = (pl, n = 1) => { pl.boost = Math.min(1, pl.boost + n / FULL); pl.gained = true; };
  air.breathe = (pl, dt) => { if (pl.boost < 1 / FULL) pl.boost = Math.min(1 / FULL, pl.boost + dt / BREATH / FULL); };

  /* ---------- how they look ---------- */
  const root = new THREE.Group(), spot = new THREE.CircleGeometry(0.42, 18), shred = new THREE.TetrahedronGeometry(0.075);
  const white = new THREE.MeshBasicMaterial({ color: 0xfff4d8 });
  const GLOW = { gold: 0xffc400, jump: 0x2fd8ff, dash: 0x7dea2c, slap: 0xff2e2e };
  let looks = {};                                       // for the room we're in: another room, another light
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const at = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
  const PARTS = {                                       // [shape, colour, place]
    snack() {
      const bag = new THREE.BoxGeometry(0.46, 0.60, 0.24, 4, 6, 2), p = bag.attributes.position;
      for (let i = 0; i < p.count; i++) {               // full in the middle, flat at both ends
        const y = p.getY(i) / 0.30, x = p.getX(i) / 0.23;
        p.setZ(i, p.getZ(i) * (1 - Math.pow(Math.abs(y), 3) * 0.85) * (1 - x * x * 0.45));
        p.setX(i, p.getX(i) * (0.92 + 0.08 * y * y));
      }
      const crisp = new THREE.CylinderGeometry(0.115, 0.115, 0.03, 8), label = new THREE.CylinderGeometry(0.16, 0.16, 0.02, 10);
      return [[bag, 0xee4f9b, at(0, 0, 0)], [box(0.48, 0.07, 0.05), 0xfff1d6, at(0, 0.32, 0)], [box(0.48, 0.07, 0.05), 0xfff1d6, at(0, -0.32, 0)]]
        .concat(...[1, -1].map(k => [[label, 0xfff1d6, at(0, 0, 0.115 * k, Math.PI / 2)], [crisp, 0xffb52e, at(0, 0, 0.13 * k, Math.PI / 2 + 0.12)]]));
    },
    gold() {
      const list = [[new THREE.TorusGeometry(0.22, 0.125, 7, 12), 0xe9951f, at(0, 0, 0)]];
      [1, -1].forEach(k => {
        list.push([new THREE.TorusGeometry(0.22, 0.115, 6, 12), 0xffd52e, at(0, 0, 0.035 * k)]);
        for (let i = 0; i < 8; i++) { const a = i * 0.785 + k * 0.2, q = 0.2 + 0.05 * (i % 2); list.push([box(0.07, 0.024, 0.024), 0xffffff, at(Math.cos(a) * q, Math.sin(a) * q, 0.147 * k, 0, 0, a * 2.3)]); }
      });
      return list;
    },
    jump() {
      const list = [[box(0.60, 0.08, 0.24), 0xffffff, at(0, -0.20, 0)], [box(0.32, 0.17, 0.21), 0x25b9e6, at(-0.13, -0.08, 0)], [box(0.26, 0.11, 0.20), 0x25b9e6, at(0.15, -0.11, 0, 0, 0, -0.18)],
        [box(0.22, 0.20, 0.19), 0x25b9e6, at(-0.17, 0.08, 0)], [box(0.24, 0.05, 0.21), 0xffffff, at(-0.17, 0.18, 0)], [box(0.05, 0.03, 0.17), 0xffffff, at(0.02, 0.02, 0, 0, 0, -0.5)], [box(0.05, 0.03, 0.17), 0xffffff, at(0.09, -0.02, 0, 0, 0, -0.4)]];
      [1, -1].forEach(k => [[0.36, 0.13, 0.95], [0.29, 0.05, 0.75], [0.21, -0.02, 0.5]].forEach(([len, y, turn]) => list.push([box(len, 0.075, 0.03), 0xffffff, at(-0.20 - len * 0.36, y + len * 0.28, 0.14 * k, 0, 0.35 * k, -turn)])));
      return list;
    },
    dash() {
      const f = new THREE.Shape([[0.10, 0.40], [-0.22, -0.04], [-0.03, -0.04], [-0.12, -0.40], [0.22, 0.09], [0.03, 0.09]].map(([x, y]) => new THREE.Vector2(x, y)));
      return [[new THREE.ExtrudeGeometry(f, { depth: 0.12, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 }), 0x8df03a, at(0, 0, -0.06)]];
    },
    slap() {
      const red = 0xf03a34, list = [[box(0.34, 0.32, 0.13), red, at(0, -0.04, 0)], [box(0.13, 0.24, 0.12), red, at(-0.23, 0.02, 0, 0, 0, 0.75)], [box(0.36, 0.11, 0.17), 0xfff1d6, at(0, -0.25, 0)]];
      [[-0.145, 0.24], [-0.05, 0.30], [0.05, 0.28], [0.145, 0.20]].forEach(([x, len], i) => list.push([box(0.075, len, 0.11), red, at(x, 0.12 + len / 2, 0, 0, 0, (1.5 - i) * 0.13)]));
      return list;
    }
  };
  /* All the parts as one shape, with the colours in it: a single thing to draw */
  function melt(parts) {
    const pos = [], col = [], v = new THREE.Vector3();
    parts.forEach(([shape, hex, place]) => {
      const p = (shape.index ? shape.toNonIndexed() : shape).attributes.position, c = ART.tint(hex);
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(place); pos.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }
  let soft = null;                                      // a round light that fades out
  function fade() {
    if (soft) return soft;
    const c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = c.height = 64;
    const f = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    [[0, 1], [0.35, 0.75], [0.7, 0.22], [1, 0]].forEach(([k, a]) => f.addColorStop(k, 'rgba(255,255,255,' + a + ')'));
    x.fillStyle = f; x.fillRect(0, 0, 64, 64);
    return soft = new THREE.CanvasTexture(c);
  }
  function look(kind) {
    if (looks[kind]) return looks[kind];
    const glow = GLOW[kind] && ART.tint(GLOW[kind]), c = glow || ART.tint(0xee4f9b);
    return looks[kind] = {
      shape: melt(PARTS[kind]()),
      skin: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.55, emissive: c, emissiveIntensity: glow ? 0.2 : 0.08 }),
      halo: glow && new THREE.SpriteMaterial({ map: fade(), color: glow, transparent: true, opacity: 1, depthWrite: false }),
      floor: new THREE.MeshBasicMaterial({ map: fade(), color: glow || 0x000000, transparent: true, opacity: glow ? 0.75 : 0.35, depthWrite: false }),
      bits: new THREE.MeshBasicMaterial({ color: c })
    };
  }
  function build(m) {
    const g = new THREE.Group(), l = look(m.kind), body = new THREE.Mesh(l.shape, l.skin), s = new THREE.Mesh(spot, l.floor);
    s.rotation.x = -Math.PI / 2; s.position.set(m.x, m.base + 0.03, m.z);
    if (l.halo) { s.scale.setScalar(1.7); m.halo = new THREE.Sprite(l.halo); m.halo.position.set(m.x, m.y, m.z); g.add(m.halo); }
    body.position.set(m.x, m.y, m.z);
    g.add(body, s);
    root.add(g);
    m.g = g; m.body = body; m.age = 0;
  }
  /* What flies off one that is taken, and the puff behind somebody who dashes or jumps */
  const bits = [];
  for (let i = 0; i < 28; i++) {
    const o = new THREE.Mesh(shred, white);
    o.visible = false; o.life = 0; o.v = new THREE.Vector3();
    root.add(o); bits.push(o);
  }
  air.burst = (x, y, z, mat, n = 7, force = 3) => {
    bits.filter(o => o.life <= 0).slice(0, n).forEach(o => {
      o.life = 0.45; o.visible = true; o.material = mat || white;
      o.position.set(x, y, z);
      o.v.set(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize().multiplyScalar(force * (0.6 + Math.random() * 0.6));
    });
  };

  /* ---------- where they hang ---------- */
  function top(x, z) {                                  // the height of whatever stands there
    let h = 0;
    for (const b of obstacles) {
      if (b.extra && !extrasEnabled) continue;
      if (x > b.min.x - 0.55 && x < b.max.x + 0.55 && z > b.min.z - 0.55 && z < b.max.z + 0.55) h = Math.max(h, b.max.y);
    }
    return h;
  }
  function draw() {                                     // which one comes next: one of each special kind at most
    let k = Math.random();
    for (const kind in RARE) if ((k -= RARE[kind]) < 0) return air.list.some(m => m.kind === kind) ? 'snack' : kind;
    return 'snack';
  }
  function place() {
    let best = null, most = -1;
    const kind = draw(), gold = kind === 'gold';
    for (let i = 0; i < 24; i++) {
      const x = (Math.random() - 0.5) * (ROOM.w - 2.4), z = (Math.random() - 0.5) * (ROOM.d - 2.4), base = top(x, z);
      if (base > (gold ? 0.1 : 1.5)) continue;
      let room = 7 + Math.random() * 3;                 // far from the others and from everybody, so it's worth a run
      air.list.forEach(m => { room = Math.min(room, Math.hypot(m.x - x, m.z - z)); });
      activeOnes().forEach(pl => { room = Math.min(room, Math.hypot(pl.pos.x - x, pl.pos.z - z) * 1.2); });
      if (room > most) { most = room; best = { x: mm(x), z: mm(z), base: mm(base), y: mm(base + (gold ? GOLD_Y : 1.1)), kind }; }
    }
    return best && most > 2 ? Object.assign(best, { id: ++ids }) : null;
  }
  const activeOnes = () => online ? activePlayers() : activeLocalPlayers();
  const mine = () => online ? [myPlayer()] : activeLocalPlayers();
  const wanted = () => Math.min(7, 3 + activeOnes().length);

  /* ---------- the news about them ---------- */
  function hang(m) { build(m); air.list.push(m); }
  function drop(m) { root.remove(m.g); air.list.splice(air.list.indexOf(m), 1); }
  function tell() {
    remind = 1.5;
    if (online && isHost) NET.send('air', { m: room.match, n: ++news, l: air.list.map(m => [m.id, m.x, m.y, m.z, m.base, KINDS.indexOf(m.kind)]) });
  }
  NET.on.air = (from, d) => {
    if (isHost || from !== NET.host || !thisMatch(d) || d.n <= heard) return;
    heard = d.n;
    air.list.filter(m => !d.l.some(q => q[0] === m.id)).forEach(drop);
    d.l.forEach(([id, x, y, z, base, kind]) => {
      if (!gone.has(id) && !air.list.some(m => m.id === id)) hang({ id, x, y, z, base, kind: KINDS[kind] });
    });
  };
  NET.on.pop = (from, d) => {
    if (!thisMatch(d)) return;
    const m = air.list.find(q => q.id === d.id);
    gone.add(d.id);
    if (m) { pop(m, false); if (isHost) tell(); }
  };
  function take(pl, kind) {
    if (GIFT[kind]) { pl.gift[kind] = GIFT[kind]; pl.gained = true; }
    else air.gain(pl, kind === 'gold' ? 2 : 1);
  }
  function pop(m, own) {
    air.burst(m.x, m.y, m.z, look(m.kind).bits, m.kind === 'snack' ? 8 : 14);
    Sound.take(own ? 1 : 0.35, m.kind);
    drop(m);
  }

  air.reset = () => {
    air.list.slice().forEach(drop);
    looks = {};
    gone.clear();
    ids = news = heard = wait = remind = 0;
    if (!root.parent) scene.add(root);
    players.forEach(pl => { air.start(pl); pl.over = 0; });
  };

  /* ---------- every simulation step ---------- */
  air.step = dt => {
    air.clock = (air.clock || 0) + dt;
    if (air.on && begun() && (!online || isHost)) {
      wait -= dt; remind -= dt;
      const few = air.list.length < wanted();
      if (few && wait <= 0) {
        const m = place(), first = ids < wanted();      // at the start they are all there at once
        if (m) hang(m);
        wait = first ? 0 : REFILL;
        if (m) tell();
      } else if (!few) wait = Math.max(wait, REFILL);
      if (online && remind <= 0) tell();                // somebody may have missed it while he was loading
    }
    if (!air.told && state === 'playing' && begun() && roundPause <= 0) {
      air.told = true;                                  // once, in the first match after opening the game
      HUD.say('GRAB THE SNACKS', 'Energy for a dash, a second jump and a super slap', '', 4500);
    }
    if (begun() && roundPause <= 0) mine().forEach(pl => {
      for (const m of air.list.slice()) {
        const y = Math.max(pl.pos.y + 0.2, Math.min(pl.pos.y + 1.9, m.y));
        if (Math.hypot(m.x - pl.pos.x, m.y - y, m.z - pl.pos.z) > REACH) continue;
        gone.add(m.id);
        take(pl, m.kind);
        pop(m, true);
        if (online) { NET.send('pop', { m: room.match, id: m.id }); if (isHost) tell(); }
      }
    });
    players.forEach(pl => {                             // everybody's dash is seen, wherever he plays
      const now = !!pl.active && (online && pl !== myPlayer() ? !!(pl.net && pl.net.b) : pl.boosting);
      if (now && !pl.puffed) air.burst(pl.pos.x, pl.pos.y + 0.7, pl.pos.z, white, 6, 2.2);
      pl.puffed = now;
    });
    air.list.forEach(m => {
      m.age += dt;
      const grow = Math.min(1, m.age / 0.35);
      m.body.scale.setScalar(grow * (1.2 - 0.2 * grow));
      m.body.position.y = m.y + Math.sin(air.clock * 2 + m.id * 1.7) * 0.07;
      m.body.rotation.y = air.clock * 1.4 + m.id;
      if (m.halo) m.halo.scale.setScalar(grow * (1.5 + Math.sin(air.clock * 3.5 + m.id) * 0.14));
    });
    bits.forEach(o => {
      if (o.life <= 0) return;
      o.life -= dt;
      o.v.y -= 6 * dt;
      o.position.addScaledVector(o.v, dt);
      o.rotation.x += 9 * dt; o.rotation.y += 7 * dt;
      o.scale.setScalar(Math.max(0.01, o.life / 0.45));
      if (o.life <= 0) o.visible = false;
    });
  };
  /* Behind the menus the room is a stage, without them */
  air.show = on => { root.visible = on; };
  return air;
})();
