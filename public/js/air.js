/* Balloon Up! - energy, the thing everybody plays for, and the items in the room that give it. (In the code it's called air.)
   Every player has a tank of four puffs. A dash, a second jump in the air and a dive cost one, a super slap two.
   Only the first puff comes back by itself. The rest has to be collected:
     snack   a small bag of crisps on the floor, white glow     one puff
   and the tokens, small round toys with a sign on it. What they give lasts for some seconds (LASTS), the badge shows how long:
     gold    a doughnut   the tank is full and stays full. It hangs high, a second jump away
     jump    a shoe       second jumps for nothing
     dash    a flash      dashes and dives for nothing
     slap    a hand       every hit is a super slap, at once and for nothing
   Where the items are is the referee's decision. Who takes one is decided on the computer of whoever took it.

   AIR.has(pl, n), AIR.spend(pl, n), AIR.gain(pl, n)     n in puffs
   AIR.free(pl, 'jump')                                  does he have it for nothing at the moment?
   AIR.reset()                                           a new match
   AIR.step(dt)                                          every simulation step */
const AIR = (() => {
  const FULL = 4, START = 2, BREATH = 5;                // puffs in a full tank, at the start, and seconds for the first to come back
  const KINDS = ['snack', 'gold', 'jump', 'dash', 'slap'], LASTS = { gold: 6, jump: 12, dash: 8, slap: 8 };      // seconds
  const RARE = { gold: 0.28, jump: 0.2, dash: 0.2, slap: 0.12 };        // how likely the next one is one of these, if there is none yet
  const REACH = 0.72, GOLD_Y = 3.15, REFILL = 1.7;      // m from the body, m above the floor, seconds until the next one appears
  const air = { FULL, list: [], on: true };
  const gone = new Set();                               // taken here, the referee may not know yet
  let ids = 0, news = 0, heard = 0, wait = 0, remind = 0;

  /* ---------- the tank ---------- (pl.boost: 0 empty, 1 full) */
  air.has = (pl, n = 1) => pl.boost * FULL > n - 0.001;
  air.puffs = pl => Math.floor(pl.boost * FULL + 0.001);
  air.start = pl => { pl.boost = START / FULL; pl.gift = { gold: 0, jump: 0, dash: 0, slap: 0 }; };
  air.free = (pl, what) => pl.gift[what] > 0;
  air.spend = (pl, n = 1) => {
    if (!air.has(pl, n)) return false;
    if (air.free(pl, 'gold')) return true;
    pl.boost = Math.max(0, pl.boost - n / FULL);
    return true;
  };
  air.gain = (pl, n = 1) => { pl.boost = Math.min(1, pl.boost + n / FULL); pl.gained = true; };
  air.breathe = (pl, dt) => { if (pl.boost < 1 / FULL) pl.boost = Math.min(1 / FULL, pl.boost + dt / BREATH / FULL); };

  /* ---------- how they look ---------- */
  const root = new THREE.Group(), spot = new THREE.CircleGeometry(0.27, 18), shred = new THREE.TetrahedronGeometry(0.075);
  const white = new THREE.MeshBasicMaterial({ color: 0xfff4d8 });
  const GLOW = { snack: 0xffffff, gold: 0xffc400, jump: 0x2fd8ff, dash: 0x7dea2c, slap: 0xff2e2e };
  let looks = {};                                       // for the room we're in: another room, another light
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const at = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
  /* The signs on the tokens and on the badges: pieces with their corners, from -1 to 1. hole: the piece is cut out of the one before */
  const bar = (x, y, w, h, turn = 0) => [[-w, -h], [w, -h], [w, h], [-w, h]].map(([a, b]) => [x + a * Math.cos(turn) - b * Math.sin(turn), y + a * Math.sin(turn) + b * Math.cos(turn)]);
  const round = (q, n = 12) => Array.from({ length: n }, (_, i) => [Math.cos(i * 2 * Math.PI / n) * q, Math.sin(i * 2 * Math.PI / n) * q]);
  const SIGNS = {
    gold: [{ p: round(0.92), hole: round(0.34, 8) }],
    jump: [{ p: [[-0.42, 0.42], [0.02, 0.42], [0.08, 0.05], [0.72, -0.18], [0.92, -0.42], [0.92, -0.52], [-0.42, -0.52]] }, { p: bar(0.25, -0.74, 0.70, 0.11) },
      { p: [[-0.52, 0.22], [-0.52, 0.02], [-1.0, 0.62]] }, { p: [[-0.52, -0.04], [-0.52, -0.22], [-0.98, 0.18]] }, { p: [[-0.52, -0.28], [-0.52, -0.44], [-0.86, -0.18]] }],
    dash: [{ p: [[0.28, 1.0], [-0.60, -0.12], [-0.08, -0.12], [-0.30, -1.0], [0.60, 0.22], [0.08, 0.22]] }],
    slap: [{ p: [[-0.50, 0.10], [0.50, 0.10], [0.46, -0.60], [0.28, -0.90], [-0.28, -0.90], [-0.48, -0.55]] }, { p: bar(-0.41, 0.42, 0.105, 0.34, 0.10) }, { p: bar(-0.14, 0.56, 0.11, 0.44, 0.03) },
      { p: bar(0.14, 0.54, 0.11, 0.42, -0.03) }, { p: bar(0.41, 0.38, 0.105, 0.30, -0.12) }, { p: bar(-0.70, -0.24, 0.12, 0.36, 0.75) }]
  };
  /* The same sign for the page */
  air.sign = kind => '<svg viewBox="-1.1 -1.1 2.2 2.2"><path fill="currentColor" fill-rule="evenodd" d="' +
    SIGNS[kind].map(q => [q.p, q.hole].filter(Boolean).map(p => 'M' + p.map(([x, y]) => x.toFixed(2) + ' ' + (-y).toFixed(2)).join('L') + 'Z').join('')).join('') + '"/></svg>';
  air.GLOW = GLOW; air.LASTS = LASTS;

  /* A round toy: a fat ring in the colour it glows in, a darker face, and a thick white sign on both sides */
  const SIZE = 0.155;                                   // m from the middle of a token to its edge
  const INK = { gold: 0xe08600, jump: 0x0b8fc6, dash: 0x349a08, slap: 0xc91512 };
  air.INK = INK;
  function token(kind) {
    const tube = SIZE * 0.26, list = [[new THREE.TorusGeometry(SIZE - tube, tube, 8, 18), GLOW[kind], at(0, 0, 0)], [new THREE.CylinderGeometry(SIZE - tube, SIZE - tube, tube * 1.1, 18), INK[kind], at(0, 0, 0, Math.PI / 2)]];
    const k = SIZE * 0.55, small = new THREE.Matrix4().makeScale(k, k, k), v2 = p => p.map(([x, y]) => new THREE.Vector2(x, y));
    SIGNS[kind].forEach(q => {
      const f = new THREE.Shape(v2(q.p));
      if (q.hole) f.holes.push(new THREE.Path(v2(q.hole)));
      const g = new THREE.ExtrudeGeometry(f, { depth: 0.22, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.1, bevelSegments: 1 });
      [0, Math.PI].forEach(turn => list.push([g, 0xffffff, at(0, 0, 0, 0, turn, 0).multiply(at(0, 0, tube * 0.55)).multiply(small)]));
    });
    return list;
  }
  /* A bag of ridged crisps, lying on its back */
  function snack() {
    const bag = new THREE.BoxGeometry(0.25, 0.33, 0.13, 4, 8, 2), p = bag.attributes.position;
    const puff = (x, y) => (1 - Math.pow(Math.abs(y), 3) * 0.85) * (1 - x * x * 0.45);
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * puff(p.getX(i) / 0.125, p.getY(i) / 0.165));       // full in the middle, flat at the ends
    const list = [[bag, 0xffc21c, at(0, 0, 0)], [box(0.262, 0.035, 0.03), 0xe5382b, at(0, 0.172, 0)], [box(0.262, 0.035, 0.03), 0xe5382b, at(0, -0.172, 0)], [box(0.235, 0.075, 0.03), 0xe5382b, at(0, 0.075, 0.046, -0.16)]];
    [[-0.035, -0.045, 0.3], [0.045, -0.065, -0.5]].forEach(([x, y, turn], k) => {
      list.push([new THREE.CylinderGeometry(0.052, 0.052, 0.014, 9), 0xf59a23, at(x, y, 0.066 + k * 0.008, Math.PI / 2)]);
      [-0.026, 0, 0.026].forEach(o => list.push([box(0.075 - Math.abs(o), 0.009, 0.008), 0xffe08a, at(x - Math.sin(turn) * o, y + Math.cos(turn) * o, 0.076 + k * 0.008, 0, 0, turn)]));
    });
    const down = at(0, 0, 0, -Math.PI / 2).multiply(new THREE.Matrix4().makeScale(0.8, 0.8, 0.95));
    return list.map(([g, c, m]) => [g, c, down.clone().multiply(m)]);
  }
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
    const lies = kind === 'snack', c = ART.tint(GLOW[kind]);
    return looks[kind] = {
      shape: melt(lies ? snack() : token(kind)),
      skin: new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.55, emissive: c, emissiveIntensity: lies ? 0.02 : 0.2 }),
      halo: new THREE.SpriteMaterial({ map: fade(), color: c, transparent: true, opacity: lies ? 0.25 : 1, depthWrite: false }),
      floor: new THREE.MeshBasicMaterial({ map: fade(), color: c, transparent: true, opacity: lies ? 1 : 0.75, depthWrite: false }),
      bits: new THREE.MeshBasicMaterial({ color: c })
    };
  }
  function build(m) {
    const g = new THREE.Group(), l = look(m.kind), body = new THREE.Mesh(l.shape, l.skin), s = new THREE.Mesh(spot, l.floor);
    s.rotation.x = -Math.PI / 2; s.position.set(m.x, m.base + 0.03, m.z);
    m.halo = new THREE.Sprite(l.halo); m.halo.position.set(m.x, m.y, m.z);
    body.position.set(m.x, m.y, m.z);
    g.add(m.halo, body, s);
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
    const kind = draw(), gold = kind === 'gold', lies = kind === 'snack';
    for (let i = 0; i < 24; i++) {
      const x = (Math.random() - 0.5) * (ROOM.w - 2.4), z = (Math.random() - 0.5) * (ROOM.d - 2.4), base = top(x, z);
      if (base > (gold || lies ? 0.1 : 1.5)) continue;
      let room = 7 + Math.random() * 3;                 // far from the others and from everybody, so it's worth a run
      air.list.forEach(m => { room = Math.min(room, Math.hypot(m.x - x, m.z - z)); });
      activeOnes().forEach(pl => { room = Math.min(room, Math.hypot(pl.pos.x - x, pl.pos.z - z) * 1.2); });
      if (room > most) { most = room; best = { x: mm(x), z: mm(z), base: mm(base), y: mm(base + (gold ? GOLD_Y : lies ? 0.065 : 1)), kind }; }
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
    if (LASTS[kind]) pl.gift[kind] = LASTS[kind];
    air.gain(pl, kind === 'gold' ? FULL : kind === 'snack' ? 1 : 0);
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
    if (!air.told && mode !== '2v2' && state === 'playing' && begun() && roundPause <= 0) {
      air.told = true;                                  // once, in the first match after opening the game
      HUD.say('GRAB THE SNACKS', 'Energy for a dash, a second jump and a super slap', '', 4500);
    }
    if (begun() && roundPause <= 0) mine().forEach(pl => {
      for (const k in pl.gift) pl.gift[k] = Math.max(0, pl.gift[k] - dt);          // the time stands still between two serves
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
      const lies = m.kind === 'snack', beat = Math.sin(air.clock * 3.5 + m.id);
      m.body.position.y = lies ? m.y : m.y + Math.sin(air.clock * 2 + m.id * 1.7) * 0.06;
      m.body.rotation.y = lies ? m.id * 2.4 : air.clock * 1.6 + m.id;
      if (!lies) m.body.rotation.z = Math.sin(air.clock * 2.6 + m.id) * 0.16;          // it wobbles like a toy
      m.halo.scale.setScalar(grow * (lies ? 0.6 + beat * 0.06 : 0.66 + beat * 0.07));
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
