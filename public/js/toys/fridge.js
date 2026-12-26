/* Somebody lives in the fridge. The door flies open, a penguin takes a deep breath and blows:
   cold wind and snow, and off goes the balloon. Then the door shuts again. */
(() => {
  const { ramp, ease, pop, hump } = TOYS, OPEN = 0.10, BLOW = 0.62, STOP = 2.15, SHUT = 2.75, FLAKES = 16, WINDS = 9;
  const HOME = new THREE.Vector3(0.18, 2.70, 0.35), MOUTH = new THREE.Vector3(0.18, 3.90, 0.95), HINGE = [-1.64, 1.18], WIDE = 3.2;
  const dir = new THREE.Vector3(), d = new THREE.Vector3(), side = new THREE.Vector3(), over = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0);
  const way = toy => dir.set(toy.aim[0], toy.aim[1], toy.aim[2]).sub(MOUTH).normalize();
  const swing = t => t < 0 ? 0 : 2.0 * (pop(t, OPEN, OPEN + 0.34, 1.1) - ease(t, SHUT - 0.30, SHUT));               // how far the door is open

  TOYS.define('fridge', {
    awake: 3.1, rest: 5, bounce: 0.2, lift: 1.5, max: 6.8,
    near(p, v, toy) {
      const s = 0.7, x = p.x + v.x * s, y = p.y + v.y * s - 1.3 * s * s, z = p.z + v.z * s;
      if (z < 1.7 || z > 6.5 || Math.abs(x) > 1.6 + z * 0.3 || p.y < 1.4 || p.y > 8.5) return false;
      toy.high = Math.max(3, Math.min(6.1, p.y));
      return [x, Math.max(2.2, Math.min(7.5, y)), z];
    },
    /* the door itself, as high as the balloon */
    fist(toy, t, o) {
      if (t < OPEN + 0.03 || t > OPEN + 0.40) return;
      const a = swing(t), y = toy.high || 4.5;
      o.set(HINGE[0], y, HINGE[1]); o.to.set(HINGE[0] + WIDE * Math.cos(a), y, HINGE[1] + 0.1 + WIDE * Math.sin(a));
      o.r = 0.22; o.long = true;
    },
    blow(toy, t, p, v, dt) {
      if (t < BLOW || t > STOP + 0.1) return false;
      const far = d.copy(p).sub(MOUTH).dot(way(toy));
      if (far < 0 || far > 8) return false;
      const wide = d.addScaledVector(dir, -far).length(), k = (1 - ramp(wide, 1.0, 2.6)) * (1 - ramp(far, 4.5, 8));
      if (k <= 0) return false;
      v.addScaledVector(dir, 14 * k * dt); v.y += 6.5 * k * dt;
      return true;
    },
    cues: [
      [OPEN, (toy, loud) => { Sound.noise({ dur: 0.10, gain: 0.16 * loud, freq: 500 }); Sound.tone({ freq: 130, to: 260, dur: 0.24, type: 'sawtooth', gain: 0.04 * loud }); [880, 1175, 1568].forEach((freq, i) => Sound.tone({ freq, dur: 0.35, type: 'sine', gain: 0.05 * loud, delay: 0.12 + i * 0.06 })); }],
      [0.40, (toy, loud) => { Sound.noise({ dur: 0.22, gain: 0.10 * loud, freq: 700, sweepTo: 1800 }); }],        // breathes in
      [BLOW, (toy, loud) => { Sound.noise({ dur: 0.85, gain: 0.26 * loud, freq: 700, sweepTo: 2600 }); Sound.noise({ dur: 0.80, gain: 0.22 * loud, freq: 2400, sweepTo: 600, delay: 0.72 }); Sound.tone({ freq: 700, to: 1250, dur: 0.7, type: 'sine', gain: 0.025 * loud }); }],
      [SHUT, (toy, loud) => { Sound.noise({ dur: 0.10, gain: 0.24 * loud, freq: 240 }); Sound.tone({ freq: 110, to: 60, dur: 0.14, type: 'sine', gain: 0.22 * loud }); }]
    ],
    setup(toy) {
      const many = (m, n) => { const list = []; for (let i = 0; i < n; i++) { const c = m.clone(); m.parent.add(c); list.push(c); } m.visible = false; return list; };
      toy.flakes = many(toy.part.Flake, FLAKES); toy.winds = many(toy.part.Wind, WINDS);
    },
    pose(toy, t) {
      const q = toy.part, a = swing(t), open = a > 0.02, out = t < 0 ? 0 : ease(t, 0.28, 0.55) * (1 - ease(t, STOP + 0.05, STOP + 0.35));
      q.Door.rotation.y = -a;
      q.Inside.visible = q.Food.visible = q.Bulb.visible = q.Penguin.visible = open;                    // nobody sees them behind a closed door
      if (t >= SHUT) q.Body.position.x = 0.02 * Math.sin((t - SHUT) * 60) * (1 - ramp(t, SHUT, SHUT + 0.25)); else q.Body.position.x = 0;
      const blows = t >= BLOW && t < STOP;
      if (open) {
        const breath = hump(t, 0.36, BLOW + 0.06), lean = blows ? 1 : 0, turn = Math.max(-0.75, Math.min(0.75, Math.atan2(toy.aim[0] - HOME.x, toy.aim[2] - HOME.z)));
        q.Penguin.position.set(HOME.x, HOME.y + 0.10 * hump(t, 0.28, 0.5), HOME.z - 0.55 + 0.75 * out);
        q.Penguin.rotation.set(-0.16 * breath + 0.12 * lean + 0.02 * Math.sin(t * 45) * lean, turn * out, 0.05 * Math.sin(t * 9), 'YXZ');
        q.Penguin.scale.set(1 + 0.16 * breath, 1 + 0.05 * breath, 1 + 0.16 * breath);
        q.Blow.visible = blows || breath > 0.2; q.Beak.visible = !q.Blow.visible;
        const flap = blows ? 0.75 + 0.25 * Math.sin(t * 38) : t > STOP ? 0.9 + 0.5 * Math.sin(t * 20) : 0.18 + 0.4 * breath;       // waves goodbye
        q.WingL.position.set(-0.40, 1.02, 0); q.WingL.rotation.set(0, 0, -flap);
        q.WingR.position.set(0.40, 1.02, 0); q.WingR.rotation.set(0, 0, flap);
      }
      if (t >= 0) { way(toy); side.set(dir.z, 0, -dir.x).normalize(); over.crossVectors(dir, side).normalize(); }
      const stream = (m, i, n, life, fast, wide) => {                                // they leave one after the other, all the while it blows
        const from = BLOW + (STOP - life * 0.6 - BLOW) * i / (n - 1), s = t - from;
        m.visible = t >= 0 && s > 0 && s < life;
        if (!m.visible) return -1;
        const w = i * 2.4, r = (0.10 + wide * ((i * 7) % 5 + 1) / 5) * Math.min(1, 0.25 + s * 1.6), slow = (1 - Math.exp(-1.1 * s)) / 1.1;
        m.position.copy(MOUTH).addScaledVector(dir, fast * slow).addScaledVector(side, Math.cos(w + s * 2) * r).addScaledVector(over, Math.sin(w + s * 2) * r);
        return s / life;
      };
      toy.flakes.forEach((m, i) => {
        const u = stream(m, i, FLAKES, 1.0, 6.2 + (i % 3), 1.5);
        if (u < 0) return;
        m.position.y -= 0.5 * u * u; m.rotation.set(u * 3 + i, u * 4 + i * 2, u * 5);
        m.scale.setScalar((0.7 + (i % 3) * 0.35) * Math.min(1, u * 6) * (1 - ease(u, 0.7, 1)));
      });
      toy.winds.forEach((m, i) => {
        const u = stream(m, i, WINDS, 0.7, 8, 0.9);
        if (u < 0) return;
        m.quaternion.setFromUnitVectors(X, dir); m.scale.set(1.5 * hump(u, 0, 1) + 0.05, hump(u, 0, 1) + 0.05, hump(u, 0, 1) + 0.05);
      });
    }
  });
})();
