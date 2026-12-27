/* Balloon Up! - air, the thing everybody plays for.
   Every player has a tank of four puffs. A dash, a second jump in the air and a dive cost one, a super slap two.
   Only the first puff comes back by itself. The rest has to be collected: little balloons hang around the room and
   pop when somebody runs through them. The gold ones hang high, a second jump away, and hold two.
   Where the little balloons are is the referee's decision. Who pops one is decided on the computer of whoever popped it.

   AIR.has(pl, n), AIR.spend(pl, n), AIR.gain(pl, n)     n in puffs
   AIR.reset()                                           a new match
   AIR.step(dt)                                          every simulation step */
const AIR = (() => {
  const FULL = 4, START = 2, BREATH = 5;                // puffs in a full tank, at the start, and seconds for the first to come back
  const REACH = 0.72, GOLD_Y = 3.15, REFILL = 1.7;      // m from the body, m above the floor, seconds until the next one appears
  const air = { FULL, list: [], on: true };
  const gone = new Set();                               // popped here, the referee may not know yet
  let ids = 0, news = 0, heard = 0, wait = 0, remind = 0;

  /* ---------- the tank ---------- (pl.boost: 0 empty, 1 full) */
  air.has = (pl, n = 1) => pl.boost * FULL > n - 0.001;
  air.puffs = pl => Math.floor(pl.boost * FULL + 0.001);
  air.start = pl => { pl.boost = START / FULL; };
  air.spend = (pl, n = 1) => {
    if (!air.has(pl, n)) return false;
    pl.boost = Math.max(0, pl.boost - n / FULL);
    return true;
  };
  air.gain = (pl, n = 1) => { pl.boost = Math.min(1, pl.boost + n / FULL); pl.gained = true; };
  air.breathe = (pl, dt) => { if (pl.boost < 1 / FULL) pl.boost = Math.min(1 / FULL, pl.boost + dt / BREATH / FULL); };

  /* ---------- how they look ---------- */
  const root = new THREE.Group(), skins = [], ball = new THREE.IcosahedronGeometry(0.32, 1), knot = new THREE.ConeGeometry(0.07, 0.11, 5);
  const cord = new THREE.CylinderGeometry(0.009, 0.009, 0.42, 4), spot = new THREE.CircleGeometry(0.24, 14), shred = new THREE.TetrahedronGeometry(0.075);
  const shade = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false });
  const white = new THREE.MeshBasicMaterial({ color: 0xfff4d8 });
  function skin(gold) {
    if (!skins[+gold]) {
      const c = ART.tint(gold ? 0xffc21c : 0x9b5cff);
      skins[+gold] = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: gold ? 0.5 : 0.4, roughness: 0.4, flatShading: true });
    }
    return skins[+gold];
  }
  function build(m) {
    const g = new THREE.Group(), body = new THREE.Group(), b = new THREE.Mesh(ball, skin(m.gold)), k = new THREE.Mesh(knot, skin(m.gold)), c = new THREE.Mesh(cord, white), s = new THREE.Mesh(spot, shade);
    b.scale.y = 1.15; k.position.y = -0.40; c.position.y = -0.65;
    body.add(b, k, c);
    s.rotation.x = -Math.PI / 2; s.position.set(m.x, m.base + 0.03, m.z);
    body.position.set(m.x, m.y, m.z);
    g.add(body, s);
    root.add(g);
    m.g = g; m.body = body; m.age = 0;
  }
  /* What is left of one that popped, and the puff behind somebody who dashes or jumps */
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
  function place() {
    let best = null, most = -1;
    const gold = !air.list.some(m => m.gold) && Math.random() < 0.5;
    for (let i = 0; i < 24; i++) {
      const x = (Math.random() - 0.5) * (ROOM.w - 2.4), z = (Math.random() - 0.5) * (ROOM.d - 2.4), base = top(x, z);
      if (base > (gold ? 0.1 : 1.5)) continue;
      let room = 7 + Math.random() * 3;                 // far from the others and from everybody, so it's worth a run
      air.list.forEach(m => { room = Math.min(room, Math.hypot(m.x - x, m.z - z)); });
      activeOnes().forEach(pl => { room = Math.min(room, Math.hypot(pl.pos.x - x, pl.pos.z - z) * 1.2); });
      if (room > most) { most = room; best = { x: mm(x), z: mm(z), base: mm(base), y: mm(base + (gold ? GOLD_Y : 1.15)), gold }; }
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
    if (online && isHost) NET.send('air', { m: room.match, n: ++news, l: air.list.map(m => [m.id, m.x, m.y, m.z, m.base, m.gold ? 1 : 0]) });
  }
  NET.on.air = (from, d) => {
    if (isHost || from !== NET.host || !thisMatch(d) || d.n <= heard) return;
    heard = d.n;
    air.list.filter(m => !d.l.some(q => q[0] === m.id)).forEach(drop);
    d.l.forEach(([id, x, y, z, base, gold]) => {
      if (!gone.has(id) && !air.list.some(m => m.id === id)) hang({ id, x, y, z, base, gold: !!gold });
    });
  };
  NET.on.pop = (from, d) => {
    if (!thisMatch(d)) return;
    const m = air.list.find(q => q.id === d.id);
    gone.add(d.id);
    if (m) { pop(m, false); if (isHost) tell(); }
  };
  function pop(m, own) {
    air.burst(m.x, m.y, m.z, skin(m.gold), m.gold ? 12 : 8);
    Sound.pop(own ? 1 : 0.35, m.gold);
    drop(m);
  }

  air.reset = () => {
    air.list.slice().forEach(drop);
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
      HUD.say('POP THE LITTLE BALLOONS', 'Air for a dash, a second jump and a super slap', '', 4500);
    }
    if (begun() && roundPause <= 0) mine().forEach(pl => {
      for (const m of air.list.slice()) {
        const y = Math.max(pl.pos.y + 0.2, Math.min(pl.pos.y + 1.9, m.y));
        if (Math.hypot(m.x - pl.pos.x, m.y - y, m.z - pl.pos.z) > REACH) continue;
        gone.add(m.id);
        air.gain(pl, m.gold ? 2 : 1);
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
      m.body.rotation.y = air.clock * 0.7 + m.id;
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
