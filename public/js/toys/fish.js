/* The fish on TV. It swims in its picture until the balloon passes in front of the screen: then it leaps out,
   heads the balloon and dives back in. */
(() => {
  const { ramp, ease, hump } = TOYS, OUT = 0.16, BACK = 1.16, MEET = 0.40, DROPS = 14;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), z = new THREE.Vector3(0, 0, 1);
  const swim = c => [1.25 * Math.sin(c * 0.55), 0.10 + 0.32 * Math.sin(c * 0.9 + 1)];    // where it is in the picture

  /* one leap: out of the screen, through the point it aims at, and back in a little further on */
  function path(toy, t, o) {
    const u = ramp(t, OUT, BACK), [x0, y0, tx, ty, tz] = toy.aim, x1 = x0 + (x0 > 0 ? -0.9 : 0.9), top = Math.sin(Math.PI * MEET);
    const k = Math.sin(Math.PI * u) / top, x = x0 + (x1 - x0) * u, y = y0 + (0.1 - y0) * u;
    return o.set(x + (tx - x0 - (x1 - x0) * MEET) * k, y + (ty - y0 - (0.1 - y0) * MEET) * k, tz * k - 0.25);
  }

  TOYS.define('fish', {
    awake: 1.6, rest: 6, bounce: 0.35, lift: 2.6, max: 7,
    near(p, v) {
      const s = OUT + (BACK - OUT) * MEET, x = p.x + v.x * s, y = p.y + v.y * s - 1.3 * s * s, q = p.z + v.z * s;    // where they will meet
      if (q < 0.7 || q > 4 || Math.abs(x) > 3.2 || y < -1.6 || y > 2.8) return false;
      const [x0, y0] = swim(TOYS.clock);
      return [x0, y0, x, y, q];
    },
    fist(toy, t, o) {
      if (t < OUT + 0.06 || t > BACK - 0.1) return;
      path(toy, t + 0.03, o); o.r = 0.48;
    },
    cues: [
      [0, (toy, loud) => [0, 1, 2].forEach(i => Sound.tone({ freq: 380 + i * 160, to: 640 + i * 200, dur: 0.07, type: 'sine', gain: 0.10 * loud, delay: i * 0.05 }))],
      [OUT, splash], [BACK, splash]
    ],
    thump(toy, loud) { Sound.bounce(1.4); Sound.noise({ dur: 0.10, gain: 0.16 * loud, freq: 900 }); },
    setup(toy) {
      toy.drops = [];
      for (let i = 0; i < DROPS; i++) { const m = toy.part.Drop.clone(); toy.part.Drop.parent.add(m); toy.drops.push(m); }
      toy.part.Drop.visible = false;
    },
    pose(toy, t) {
      const q = toy.part, away = t >= OUT && t < BACK;
      q.Fish.visible = away; q.Flat.visible = !away;
      const [x, y] = swim(TOYS.clock), dx = Math.cos(TOYS.clock * 0.55);
      q.Flat.position.set(x, y, 0.045);
      q.Flat.scale.set((dx >= 0 ? 1 : -1) * Math.max(0.25, Math.min(1, Math.abs(dx) * 4)), 1 + 0.03 * Math.sin(TOYS.clock * 7), 1);
      if (t >= 0 && t < OUT) { q.Flat.position.set(toy.aim[0], toy.aim[1], 0.045); q.Flat.scale.multiplyScalar(1 + 0.25 * ramp(t, 0, OUT)); }
      if (away) {
        path(toy, t, a); path(toy, Math.min(BACK, t + 0.02), b);
        q.Fish.position.copy(a);
        if (b.distanceToSquared(a) > 1e-8) q.Fish.quaternion.setFromUnitVectors(z, b.sub(a).normalize());
        q.Fish.rotateY(0.16 * Math.sin(t * 30));
        q.Tail.rotation.y = 0.75 * Math.sin(t * 30 - 0.9);
        q.Fish.scale.setScalar(0.75 + 0.35 * ease(t, OUT, OUT + 0.12));
      }
      // rings on the screen and water in the air, both when it leaves and when it comes home
      const home = t >= BACK, s = t < 0 ? -1 : home ? t - BACK : t - OUT, rx = toy.aim[0] || 0, ry = toy.aim[1] || 0;
      const cx = home ? rx + (rx > 0 ? -0.9 : 0.9) : rx, cy = home ? 0.1 : ry, live = s >= 0 && s < 0.45;
      q.Ring.visible = live;
      if (live) { q.Ring.position.set(cx, cy, 0.05); q.Ring.scale.setScalar(0.35 + s * 2.2); q.Ring.scale.z = 1; }
      toy.drops.forEach((m, i) => {
        const w = i * 2.4, out = 1.4 + (i % 4) * 0.55, up = 1.6 + (i % 5) * 0.5;
        m.visible = s >= 0 && s < 0.62;
        if (!m.visible) return;
        m.position.set(cx + Math.cos(w) * (0.25 + s * 1.7), cy + Math.sin(w) * 0.25 + up * s - 5.5 * s * s, 0.08 + out * s);
        m.scale.setScalar((0.7 + (i % 3) * 0.25) * (1 - ease(s, 0.35, 0.62)));
      });
    }
  });
  function splash(toy, loud) {
    Sound.noise({ dur: 0.30, gain: 0.20 * loud, freq: 1500, sweepTo: 420 });
    Sound.tone({ freq: 300, to: 900, dur: 0.10, type: 'sine', gain: 0.09 * loud, delay: 0.03 });
  }
})();
