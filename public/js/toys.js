/* Balloon Up! - things in the room that wake up when the balloon comes close.
   A map lists its toys in MAPS, for example:  toys: [{ kind: 'jack', at: [5.6, 0, 4.6], turn: 20 }]
   Every kind is two files: what it does in js/toys/<kind>.js, how it looks in models/toys/<kind>.glb.

   Whoever runs the balloon's physics (this computer, or the host online) decides when a toy wakes up
   and tells the others once. From then on everything the toy does is worked out from the time that has
   passed, so all players see the same thing. A toy can hit the balloon, but it is nobody's touch:
   whose turn it is, and who gets the point, doesn't change. */
const TOYS = (() => {
  const kinds = {};                       // by name: what the toy does, and its model once it's here
  const list = [];                        // the toys of the map we're in
  const toys = { on: true, list, clock: 0 };

  /* ---------- a kind of toy ----------
     solid     boxes players and balloon bump into: [x0, y0, z0, x1, y1, z1]
     awake     how many seconds it moves, rest: how many until it can wake up again
     near      (p, v, toy) is the balloon close enough? false, or a short list of numbers to aim with
     pose      (toy, t, p, dt) puts every part in its place. t: seconds since it woke up, -1 asleep
     fist      (toy, t, out) the ball that hits: out.set(x, y, z), out.r its size, 0 when there is none
     bounce, lift, max   how springy the hit is, the least speed upwards after it, the most speed at all
     cues      [[second, (toy, loud) => ...]] sounds, and whatever else has to happen at that moment
     All positions are in the toy's own space: x to the right of whoever looks at it, y up, z towards him. */
  toys.define = (name, def) => { kinds[name] = def; };
  toys.kind = name => kinds[name];

  /* ---------- small motions ---------- */
  const clamp01 = x => Math.max(0, Math.min(1, x));
  toys.ramp = (t, a, b) => clamp01((t - a) / (b - a));
  toys.ease = (t, a, b) => { const x = toys.ramp(t, a, b); return x * x * (3 - 2 * x); };
  toys.pop = (t, a, b, over = 1.7) => { const x = toys.ramp(t, a, b) - 1; return 1 + (over + 1) * x * x * x + over * x * x; };   // shoots a little too far, then settles
  toys.hump = (t, a, b) => Math.sin(Math.PI * toys.ramp(t, a, b));
  toys.toward = (now, want, rate, dt) => now + (want - now) * (1 - Math.exp(-rate * dt));

  /* ---------- loading ---------- */
  function script(url) {
    return new Promise((done, fail) => {
      const s = document.createElement('script');
      s.src = url; s.onload = done; s.onerror = () => fail(new Error(url));
      document.head.appendChild(s);
    });
  }
  toys.start = () => {
    const names = new Set();
    Object.values(MAPS).forEach(m => (m.toys || []).forEach(t => names.add(t.kind)));
    toys.ready = Promise.all([...names].map(name =>
      Promise.all([script('js/toys/' + name + '.js'), ART.model('models/toys/' + name + '.glb')])
        .then(([, g]) => { kinds[name].model = g.scene; })
        .catch(e => console.warn('Balloon Up: a toy is missing, the room does without it.', e && e.message || e))
    ));
    return toys.ready;
  };

  /* ---------- putting them in the room (called by buildMap) ---------- */
  function mount(o, spec) {
    const W = ROOM.w / 2, D = ROOM.d / 2, u = spec.at;
    if (spec.wall) {
      const [x, z, turn] = { B: [u, -D, 0], F: [u, D, Math.PI], L: [-W, u, Math.PI / 2], R: [W, u, -Math.PI / 2] }[spec.wall];
      o.position.set(x, spec.y, z); o.rotation.y = turn;
    } else {
      o.position.set(u[0], u[1], u[2]); o.rotation.y = (spec.turn || 0) * Math.PI / 180;
    }
    o.updateMatrixWorld(true);
  }
  toys.place = key => {
    list.length = 0;                                                // the old ones left with their map
    if (!toys.on) return;
    (MAPS[key].toys || []).forEach((spec, id) => {
      const def = kinds[spec.kind];
      if (!def || !def.model) return;                               // didn't load: leave it out altogether
      const root = new THREE.Group(), body = def.model.clone(), part = {};
      body.traverse(o => {
        part[o.name] = o;
        o.userData = { shared: true };                              // clearMap must not free the model itself
        if (!o.isMesh) return;
        o.castShadow = o.receiveShadow = !o.material.isMeshBasicMaterial;
      });
      root.add(body);
      mount(root, spec);
      scene.add(root); trackMap(root);
      const c = new THREE.Vector3();
      (def.solid || []).forEach(([x0, y0, z0, x1, y1, z1]) => {
        const box = new THREE.Box3();
        for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) box.expandByPoint(c.set(x, y, z).applyMatrix4(root.matrixWorld));
        obstacles.push({ min: box.min, max: box.max, toy: true });
      });
      const toy = { id, def, root, part, t: -1, rest: 1.5, aim: [], inverse: root.matrixWorld.clone().invert(), loud: 1, was: fist(), is: fist() };
      if (def.setup) def.setup(toy);
      def.pose(toy, -1, c.set(0, 99, 99), 0);
      list.push(toy);
    });
  };
  function fist() { const f = new THREE.Vector3(); f.r = 0; return f; }

  /* ---------- waking up ---------- */
  function wake(toy, aim, t) { toy.t = t; toy.aim = aim; toy.told = false; }
  /* The host's news: a toy woke up, or hit the balloon */
  toys.news = d => {
    const toy = list.find(q => q.id === d.id);
    if (!toy) return;
    if (d.hit) thump(toy, d.hit);
    else wake(toy, d.aim, Math.min(0.25, halfRTT / 1000));          // it is already one trip old
  };
  function tell(news) { if (online && isHost && socket) socket.emit('event', Object.assign({ t: 'toy' }, news)); }

  /* ---------- every simulation step ---------- */
  const p = new THREE.Vector3(), v = new THREE.Vector3(), f = new THREE.Vector3(), n = new THREE.Vector3(), speed = new THREE.Vector3(), turnBack = new THREE.Quaternion();
  function look(toy) {                                              // the balloon as the toy sees it
    turnBack.copy(toy.root.quaternion).invert();
    p.copy(balloon.position).applyMatrix4(toy.inverse);
    v.copy(balloonVel).applyQuaternion(turnBack);
  }
  toys.step = dt => {
    if (!list.length) return;
    const decides = !online || isHost, live = roundPause <= 0 && (state === 'playing' || (online && state === 'paused'));
    toys.clock += dt;
    for (const toy of list) {
      const def = toy.def;
      look(toy);
      if (toy.t < 0) {
        toy.rest -= dt;
        const aim = decides && live && toy.rest <= 0 && def.near(p, v, toy);
        if (aim) { wake(toy, aim.map(x => Math.round(x * 1000) / 1000), 0); tell({ id: toy.id, aim: toy.aim }); }
      }
      if (toy.t >= 0) {
        const before = toy.t;
        toy.t += dt;
        toy.loud = loudness(toy);
        (def.cues || []).forEach(([at, act]) => { if ((before < at && toy.t >= at) || (before === 0 && at === 0)) act(toy, toy.loud); });
        if (decides && live && def.fist) strike(toy, before, dt);
        if (toy.t >= def.awake) { toy.t = -1; toy.rest = def.rest; }
      }
      def.pose(toy, toy.t, p, dt);
    }
  };
  function loudness(toy) {                                          // further away is quieter
    const ears = online ? [myPlayer()] : mode === '1v1' ? [p1, p2] : [p1];
    const d = Math.min(...ears.map(pl => pl.pos.distanceTo(toy.root.position)));
    return 1 / (1 + (d / 10) * (d / 10));
  }

  /* The fist against the balloon, along the way it made in this step */
  function strike(toy, before, dt) {
    const def = toy.def, a = toy.was, b = toy.is;
    a.r = b.r = 0;
    def.fist(toy, before, a); def.fist(toy, Math.min(toy.t, def.awake), b);
    if (!b.r) return;
    if (!a.r) { a.copy(b); a.r = b.r; }
    speed.copy(b).sub(a).divideScalar(dt).clampLength(0, 15);
    const steps = Math.max(1, Math.ceil(a.distanceTo(b) / 0.15));
    for (let i = 1; i <= steps; i++) {
      f.lerpVectors(a, b, i / steps);
      n.copy(p).sub(f);
      const d = n.length(), reach = b.r + BALLOON_R;
      if (d >= reach) continue;
      if (d < 1e-3) n.set(0, 1, 0); else n.divideScalar(d);
      p.copy(f).addScaledVector(n, reach + 0.005);
      const closing = v.dot(n) - speed.dot(n);
      if (closing < 0) v.addScaledVector(n, -closing * (1 + def.bounce)).clampLength(0, def.max);
      if (closing < -1.5) {                                         // a real hit, not just leaning on it
        v.y = Math.max(v.y, def.lift);
        balloonAngVel.x += v.z * 0.7; balloonAngVel.z -= v.x * 0.7;
        lastSlapAt = -99;                                           // whatever happens now is not a player's spike
        restTimer = strandedFor = 0;
      }
      balloon.position.copy(p).applyMatrix4(toy.root.matrixWorld);
      balloonVel.copy(v).applyQuaternion(toy.root.quaternion);
      const W = ROOM.w / 2 - BALLOON_R, D = ROOM.d / 2 - BALLOON_R;
      balloon.position.x = Math.max(-W, Math.min(W, balloon.position.x));
      balloon.position.z = Math.max(-D, Math.min(D, balloon.position.z));
      balloon.position.y = Math.max(BALLOON_R * 1.12, Math.min(ROOM.h - BALLOON_R * 1.12, balloon.position.y));
      if (closing < -1.5 && !toy.told) {                            // seen and heard once each time it wakes up
        toy.told = true;
        const hit = Math.round(Math.min(2, 0.8 + v.length() * 0.12) * 100) / 100;
        thump(toy, hit); tell({ id: toy.id, hit });
      }
      return;
    }
  }
  function thump(toy, power) {
    spawnImpact(balloon.position, power);
    if (toy.def.thump) toy.def.thump(toy, loudness(toy)); else Sound.bounce(power);
  }

  return toys;
})();
