/* The office copier. When the balloon passes in front of it, it hums, shakes and spits a whole report at it,
   page after page, and the pages carry the balloon away. */
(() => {
  const { ramp, ease, hump } = TOYS, FIRST = 0.55, EACH = 0.15, PAGES = 10, STOP = FIRST + EACH * PAGES, FLY = 1.5;
  const SLOT = new THREE.Vector3(0, 1.45, 1.30), dir = new THREE.Vector3(), side = new THREE.Vector3(), d = new THREE.Vector3();

  /* where the pages go: from the mouth to the place it aims at */
  const way = toy => dir.set(toy.aim[0], toy.aim[1], toy.aim[2]).sub(SLOT).normalize();

  TOYS.define('printer', {
    awake: 3.9, rest: 4, max: 6.2,
    near(p, v) {
      const s = 0.7, x = p.x + v.x * s, y = Math.max(0.7, p.y + v.y * s - 1.3 * s * s), z = p.z + v.z * s;
      return p.y < 5.6 && z > 1.5 && z < 6 && Math.abs(x) < 0.6 + z * 0.55 && y < 5 && [x, y, z];
    },
    blow(toy, t, p, v, dt) {
      if (t < FIRST || t > STOP + 0.35) return false;
      const far = d.copy(p).sub(SLOT).dot(way(toy));
      if (far < 0 || far > 6.5) return false;
      const wide = d.addScaledVector(dir, -far).length(), k = (1 - ramp(wide, 0.7, 1.7)) * (1 - ramp(far, 4, 6.5));
      if (k <= 0) return false;
      v.addScaledVector(dir, 15 * k * dt); v.y += 7.5 * k * dt;
      return true;
    },
    cues: [
      [0, (toy, loud) => { [660, 880].forEach((freq, i) => Sound.tone({ freq, dur: 0.09, type: 'square', gain: 0.04 * loud, delay: i * 0.1 })); Sound.tone({ freq: 70, to: 150, dur: 0.55, type: 'sawtooth', gain: 0.05 * loud }); }],
      ...Array.from({ length: PAGES }, (_, i) => [FIRST + i * EACH, (toy, loud) => {
        Sound.noise({ dur: 0.11, gain: 0.12 * loud, freq: 900, sweepTo: 3600 });
        Sound.tone({ freq: i % 2 ? 150 : 132, dur: 0.10, type: 'sawtooth', gain: 0.04 * loud });
      }]),
      [STOP + 0.4, (toy, loud) => Sound.tone({ freq: 880, dur: 0.22, type: 'triangle', gain: 0.10 * loud })]
    ],
    setup(toy) {
      toy.pages = [];
      for (let i = 0; i < PAGES; i++) { const m = toy.part.Page.clone(); toy.part.Page.parent.add(m); toy.pages.push(m); }
      toy.part.Page.visible = false;
    },
    pose(toy, t) {
      const q = toy.part, on = t >= 0 && t < STOP + 0.4, work = t < 0 ? 0 : ease(t, 0, 0.3) * (1 - ease(t, STOP, STOP + 0.3));
      const beat = Math.sin(t * 2 * Math.PI / EACH);
      q.Body.position.x = 0.012 * work * Math.sin(t * 61); q.Body.rotation.z = 0.006 * work * beat;
      q.Lid.rotation.x = -(0.16 * work * Math.abs(beat) + 0.10 * work);
      q.Calm.visible = q.Off.visible = !on; q.Cross.visible = q.On.visible = on;
      q.Scan.visible = on; q.Scan.position.z = -0.2 + 0.72 * Math.sin(t * 5.2);
      toy.pages.forEach((m, i) => {
        const s = t < 0 ? -1 : t - FIRST - i * EACH;
        m.visible = s >= 0 && s < FLY;
        if (!m.visible) return;
        // out fast, then the air slows it down and it flutters to the floor
        const spread = (i % 5 - 2) * 0.16, out = (1 - Math.exp(-1.9 * s)) * (2.9 + (i % 3) * 0.45), w = i * 1.7;
        way(toy); side.set(dir.z, 0, -dir.x).normalize();
        m.position.copy(SLOT).addScaledVector(dir, out).addScaledVector(side, spread * out + 0.16 * Math.sin(s * 9 + w) * ramp(s, 0.2, 0.7));
        m.position.y = Math.max(0.05 - toy.root.position.y, m.position.y + 0.55 * s - 1.35 * s * s + 0.10 * Math.sin(s * 11 + w));
        const loose = ease(s, 0.12, 0.7);
        m.rotation.set(-Math.asin(dir.y) + loose * 0.8 * Math.sin(s * 8 + w), Math.atan2(dir.x, dir.z) + loose * 1.6 * Math.sin(s * 3 + w), loose * 0.9 * Math.cos(s * 9 + w), 'YXZ');
        m.scale.setScalar(0.55 + 0.45 * ramp(s, 0, 0.14) - ease(s, FLY - 0.3, FLY));
      });
    }
  });
})();
