/* The toaster. The lever goes down by itself, it ticks and glows, and DING: two slices fly up at the balloon,
   turn over in the air and drop back into their slots. */
(() => {
  const { ramp, ease, pop, hump } = TOYS, HOT = 0.50, FLY = 1.10, TOP = 1.26, CRUMBS = 9, MEET = 0.36;
  const slot = i => i ? -0.22 : 0.22;

  /* one slice, u from 0 to 1 along its way: up through the balloon, over, and home */
  function path(toy, i, u, o) {
    const k = Math.sin(Math.PI * u) / Math.sin(Math.PI * MEET), wide = Math.sin(Math.PI * u) * 0.46 * (i ? -1 : 1);
    return o.set(toy.aim[0] * k + wide * 0.5, 0.86 + (toy.aim[1] - 0.86) * 4 * u * (1 - u) / (4 * MEET * (1 - MEET)), slot(i) + toy.aim[2] * k + wide);
  }

  TOYS.define('toaster', {
    solid: [[-0.96, 0, -0.56, 0.96, TOP + 0.03, 0.56]],
    awake: 2.1, rest: 3, bounce: 0.3, lift: 3.2, max: 7,
    near(p, v) {
      const s = HOT + FLY * MEET * 0.8, x = p.x + v.x * s, z = p.z + v.z * s, y = p.y + v.y * s - 1.3 * s * s, flat = Math.hypot(x, z);     // where they will meet
      if (flat > 2.0 || p.y < 1.4 || p.y > 5.8 || y < 1.2) return false;
      return [x, Math.min(4.2, Math.max(2.2, y)), z];
    },
    fist(toy, t, o) {
      const u = (t - HOT) / FLY;
      if (u < 0.04 || u > 0.62) return;
      path(toy, 0, u, o); path(toy, 1, u, o.to);
      o.r = 0.46; o.long = true;
    },
    cues: [
      [0, (toy, loud) => { Sound.noise({ dur: 0.05, gain: 0.16 * loud, freq: 1500 }); Sound.tone({ freq: 240, to: 130, dur: 0.09, type: 'square', gain: 0.06 * loud }); }],
      ...[0.12, 0.22, 0.32, 0.42].map((s, i) => [s, (toy, loud) => Sound.tone({ freq: i % 2 ? 1500 : 1900, dur: 0.025, type: 'square', gain: 0.035 * loud })]),
      [HOT, (toy, loud) => {                                                             // ding!
        [2093, 4186, 5274].forEach((freq, i) => Sound.tone({ freq, dur: 0.75 - i * 0.2, type: 'sine', gain: [0.20, 0.06, 0.03][i] * loud }));
        Sound.tone({ freq: 180, to: 620, dur: 0.16, type: 'triangle', gain: 0.14 * loud });
        Sound.noise({ dur: 0.07, gain: 0.14 * loud, freq: 1100 });
      }],
      [HOT + FLY, (toy, loud) => { Sound.noise({ dur: 0.06, gain: 0.14 * loud, freq: 700 }); Sound.tone({ freq: 170, to: 100, dur: 0.09, type: 'triangle', gain: 0.10 * loud }); }]
    ],
    thump(toy, loud) { Sound.bounce(1.4); Sound.noise({ dur: 0.09, gain: 0.20 * loud, freq: 2400 }); },
    setup(toy) {
      toy.crumbs = [];
      for (let i = 0; i < CRUMBS; i++) { const m = toy.part.Crumb.clone(); toy.part.Crumb.parent.add(m); toy.crumbs.push(m); }
      toy.part.Crumb.visible = false;
    },
    pose(toy, t) {
      const q = toy.part, down = t < 0 ? 0 : ease(t, 0, 0.07) - pop(t, HOT, HOT + 0.12, 2), hot = t >= 0 && t < HOT + 0.25;
      const s = t - HOT, u = s / FLY, away = t >= 0 && u >= 0 && u < 1;
      q.Lever.position.y = -0.52 * Math.max(-0.1, down);
      q.Glow.visible = hot && !(t < HOT && Math.sin(t * 50) < -0.6);
      const shake = t >= 0 && t < HOT ? ramp(t, 0.1, HOT) : 0, kick = t < 0 ? 0 : hump(t, HOT, HOT + 0.16) + 0.5 * hump(t, HOT + FLY, HOT + FLY + 0.14);
      q.Body.position.x = q.Lever.position.x = 0.014 * shake * Math.sin(t * 75);
      q.Body.scale.set(1 + 0.05 * kick, 1 - 0.09 * kick, 1 + 0.05 * kick); q.Lever.scale.y = 1 - 0.09 * kick;
      [q.ToastA, q.ToastB].forEach((m, i) => {
        if (away) {
          path(toy, i, u, m.position);
          const turn = ease(u, 0.08, 0.92) * 2 * Math.PI;
          m.rotation.set((i ? 1 : -1) * turn, 0.5 * hump(u, 0, 1) * (i ? 1 : -1), 0.25 * hump(u, 0, 1));
          m.scale.setScalar(1 + 0.18 * hump(u, 0, 1));
        } else {
          const low = Math.max(0, down);
          m.position.set(q.Body.position.x, 0.94 - 0.24 * low + 0.05 * kick, slot(i)); m.rotation.set(0, 0, 0); m.scale.setScalar(1);
        }
      });
      toy.crumbs.forEach((m, i) => {
        const a = i * 2.4, out = 0.9 + (i % 3) * 0.5;
        m.visible = s > 0 && s < 0.8;
        if (!m.visible) return;
        m.position.set(Math.cos(a) * (0.3 + out * s), Math.max(0.03, TOP + (2.4 + (i % 4) * 0.6) * s - 6 * s * s), Math.sin(a) * (0.15 + out * s));
        m.rotation.set(s * 9 + a, a, s * 7); m.scale.setScalar(1 - ease(s, 0.55, 0.8));
      });
    }
  });
})();
