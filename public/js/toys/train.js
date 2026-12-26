/* A toy train. The balloon comes near: choo choo, and off it goes, once around its track. The steam from the
   chimney carries the balloon up, the plough picks it up from the floor, and players can ride on the wagons. */
(() => {
  const { ramp, ease, hump } = TOYS, R = 2.0, L = 0.9, LAP = 4 * L + 2 * Math.PI * R, GO = 0.55, STOP = 6.2;
  const START = 0.4, GAP = [0, 1.33, 2.50], TOPS = [1.40, 0.86, 0.86], PUFFS = 12, LIFE = 1.3;
  const out = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();

  /* the same track as in art/toys/train.py: up the right side, around, and down the left side */
  function along(s, o) {
    s = ((s % LAP) + LAP) % LAP;
    if (s < 2 * L) { o.set(R, 0, L - s); o.turn = Math.PI; return o; }
    s -= 2 * L;
    if (s < Math.PI * R) { const k = s / R; o.set(R * Math.cos(k), 0, -L - R * Math.sin(k)); o.turn = Math.PI + k; return o; }
    s -= Math.PI * R;
    if (s < 2 * L) { o.set(-R, 0, -L + s); o.turn = 0; return o; }
    const k = (s - 2 * L) / R; o.set(-R * Math.cos(k), 0, L + R * Math.sin(k)); o.turn = k; return o;
  }
  /* how far it has come: slowly off, steady, and slowly into its station */
  function gone(t) {
    const u = ramp(t, GO, STOP), e = 0.16;
    const f = u < e ? u * u / (2 * e) : u > 1 - e ? (1 - e) - (1 - u) * (1 - u) / (2 * e) : u - e / 2;
    return LAP * f / (1 - e);
  }
  const HOME = LAP / 2 + L + START;                                                    // on the left side, the one that looks at the room
  const car = (i, t, o) => along(HOME + (t < 0 ? 0 : gone(t)) - GAP[i], o);
  const half = [0.50, 0.46, 0.46];

  TOYS.define('train', {
    solid: GAP.map((g, i) => { const o = along(HOME - g, new THREE.Vector3()); return [o.x - half[i], 0, o.z - half[i], o.x + half[i], TOPS[i], o.z + half[i]]; }),
    awake: 6.8, rest: 4, bounce: 0.3, lift: 3.4, max: 6.5,
    near: (p, v) => Math.abs(p.x + v.x * 0.5) < 3.9 && Math.abs(p.z + v.z * 0.5) < 4.6 && p.y < 5 && [],
    move(toy, t, i, o) { if (t >= 0) { car(i, t, o); along(HOME - GAP[i], a); o.sub(a); } },
    fist(toy, t, o) {                                                                    // the front of the engine
      if (t < GO + 0.2 || t > STOP - 0.2) return;
      car(0, t + 0.16, o); o.y = 0.62; o.r = 0.50;
    },
    blow(toy, t, p, v, dt) {                                                             // up with the steam
      if (t < GO || t > STOP + 0.2) return false;
      car(0, t, a); const x = p.x - a.x, z = p.z - a.z, high = p.y - 1.5, k = (1 - ramp(Math.hypot(x, z), 0.8, 1.7)) * (1 - ramp(high, 2.2, 4.2));
      if (high < -0.2 || k <= 0) return false;
      v.y += 13 * k * dt; v.x += x * 1.5 * k * dt; v.z += z * 1.5 * k * dt;
      return true;
    },
    ride(toy, t, q, pl, dt) {
      if (!pl.onGround || t < GO) return;
      for (let i = 0; i < 3; i++) {
        car(i, t - dt, a);
        if (Math.abs(q.y - TOPS[i]) > 0.08 || Math.abs(q.x - a.x) > half[i] + 0.25 || Math.abs(q.z - a.z) > half[i] + 0.25) continue;
        const from = a.turn; car(i, t, b);
        const w = Math.atan2(Math.sin(b.turn - from), Math.cos(b.turn - from)), x = q.x - a.x, z = q.z - a.z;
        q.x = b.x + x * Math.cos(w) + z * Math.sin(w); q.z = b.z - x * Math.sin(w) + z * Math.cos(w);
        return;
      }
    },
    cues: [
      ...[0, 0.36].map((s, i) => [s, (toy, loud) => {                                    // choo choo
        [622, 740, 932].forEach(freq => Sound.tone({ freq, to: freq * 0.96, dur: i ? 0.42 : 0.24, type: 'triangle', gain: 0.075 * loud }));
        Sound.noise({ dur: i ? 0.40 : 0.22, gain: 0.07 * loud, freq: 1900 });
      }]),
      ...Array.from({ length: 21 }, (_, i) => [GO + (i < 4 ? i * 0.36 : 1.44 + (i - 4) * 0.25), (toy, loud) => {
        Sound.noise({ dur: 0.10, gain: (i % 4 ? 0.075 : 0.12) * loud, freq: i % 2 ? 520 : 680 });
      }]),
      [STOP + 0.05, (toy, loud) => { Sound.noise({ dur: 0.5, gain: 0.10 * loud, freq: 2600, sweepTo: 900 }); Sound.tone({ freq: 1568, dur: 0.4, type: 'sine', gain: 0.06 * loud, delay: 0.12 }); }]
    ],
    thump(toy, loud) { Sound.bounce(1.4); Sound.tone({ freq: 330, to: 520, dur: 0.12, type: 'triangle', gain: 0.14 * loud }); },
    setup(toy) {
      toy.puffs = [];
      for (let i = 0; i < PUFFS; i++) { const m = toy.part.Puff.clone(); toy.part.Puff.parent.add(m); toy.puffs.push(m); }
      toy.part.Puff.visible = false;
    },
    pose(toy, t) {
      const q = toy.part, far = t < 0 ? 0 : gone(t), roll = t > GO && t < STOP ? 1 : 0;
      ['Engine', 'WagonA', 'WagonB'].forEach((name, i) => {
        car(i, t, out);
        const jolt = t < 0 ? 0 : hump(t, 0, 0.3) + hump(t, 0.36, 0.7);
        q[name].position.set(out.x, 0.012 * roll * Math.abs(Math.sin(t * 17 + i * 2)) + (i ? 0 : 0.03 * jolt), out.z);
        q[name].rotation.set(0, out.turn, 0.012 * roll * Math.sin(t * 13 + i));
        q[name].scale.set(1, i ? 1 : 1 + 0.05 * jolt, 1);
      });
      const w = -far / 0.19;
      q.Rod.position.set(0, 0.315 + 0.085 * Math.sin(w), 0.085 * Math.cos(w));
      toy.puffs.forEach((m, i) => {
        // two with the whistle, the others along the way
        const from = i < 2 ? i * 0.36 : GO + 0.1 + (i - 2) * 0.55, s = t < 0 ? -1 : t - from;
        m.visible = s >= 0 && s < LIFE;
        if (!m.visible) return;
        car(0, from, out);
        const x = Math.sin(out.turn) * 0.36, z = Math.cos(out.turn) * 0.36, u = s / LIFE;
        m.position.set(out.x + x + 0.10 * Math.sin(i * 2 + s * 3), 1.55 + 2.5 * u - 0.7 * u * u, out.z + z + 0.10 * Math.cos(i * 3 + s * 3));
        m.rotation.y = i + s; m.scale.setScalar((0.5 + 1.5 * ease(u, 0, 0.6)) * (1 - ease(u, 0.55, 1)) + 0.01);
      });
    }
  });
})();
