/* A box with a doll on a spring. The crank turns, a little tune, and out it jumps, leaning towards the balloon.
   A player who stands on the box at that moment flies up with it. */
(() => {
  const { ramp, ease, hump } = TOYS, POP = 0.62, DOWN = 3.05, LONG = 1.75, TOP = 1.0;
  const TUNE = [[523, 0], [587, 0.12], [659, 0.24], [784, 0.36], [659, 0.48]];
  const axis = new THREE.Vector3(), dir = new THREE.Vector3(), at = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);

  /* how long the spring is, and how far it leans: both swing past their place and settle */
  function spring(t) {
    const s = t - POP;
    if (s < 0) return 0;
    return LONG * (1 - Math.exp(-2.6 * s) * Math.cos(12.5 * s)) * (1 - ease(t, DOWN, DOWN + 0.45));
  }
  function lean(t) {
    const s = t - POP;
    if (s < 0) return 0;
    return (1 - Math.exp(-2.2 * s) * Math.cos(8.5 * s)) * (1 - ease(t, DOWN - 0.2, DOWN + 0.35));
  }
  /* walks up the four coils; every coil leans a little more than the one below it */
  function climb(toy, t, each) {
    const L = spring(t), k = lean(t), [ax, az] = toy.aim, amount = Math.hypot(ax, az);
    const sway = 0.10 * Math.sin((t - POP) * 5.2) * (L > 0.2 ? 1 : 0);
    axis.set(az, 0, -ax);                                                        // turning around it tips the top towards the aim
    if (amount > 1e-3) axis.divideScalar(amount); else axis.set(1, 0, 0);
    at.set(0, TOP - 0.12, 0);
    for (let i = 0; i < 4; i++) {
      const a = (amount * k + sway) * (i + 1) / 2.6;
      dir.copy(up).applyAxisAngle(axis, a);
      each(i, a, L / 4);
      at.addScaledVector(dir, L / 4);
    }
    return (amount * k + sway) * 1.75;
  }

  TOYS.define('jack', {
    solid: [[-0.78, 0, -0.78, 0.78, 1.16, 0.78]],
    awake: 4.0, rest: 6, bounce: 0.3, lift: 3.4, max: 7,
    near(p, v) {
      const s = 0.8, x = p.x + v.x * s, z = p.z + v.z * s, y = p.y + v.y * s - 1.3 * s * s, flat = Math.hypot(x, z);   // where it will be when the lid opens
      if (p.y < 1.2 || p.y > 6 || Math.hypot(p.x, p.z) > 3 || flat > 2.5) return false;
      const a = Math.min(0.5, Math.atan2(flat, Math.max(1.2, y - 0.6)) * 0.62);
      return flat > 0.05 ? [x / flat * a, z / flat * a] : [0, 0];
    },
    fist(toy, t, o) {
      if (spring(t) < 0.25) return;
      const a = climb(toy, t, () => {});
      dir.copy(up).applyAxisAngle(axis, a);
      o.copy(at).addScaledVector(dir, 0.95); o.r = 0.60;
    },
    cues: [
      ...TUNE.map(([freq, s]) => [s, (toy, loud) => {
        Sound.tone({ freq: freq * 2, dur: 0.16, type: 'triangle', gain: 0.11 * loud });
        Sound.tone({ freq: freq * 4, dur: 0.08, type: 'sine', gain: 0.03 * loud });
      }]),
      [POP, (toy, loud) => {
        Sound.noise({ dur: 0.07, gain: 0.16 * loud, freq: 700 });
        Sound.tone({ freq: 120, to: 620, dur: 0.20, type: 'sawtooth', gain: 0.07 * loud });
        [0, 1, 2, 3].forEach(i => Sound.tone({ freq: 520 - i * 70, to: 260 - i * 30, dur: 0.17, type: 'triangle', gain: 0.10 * loud * Math.pow(0.7, i), delay: 0.16 + i * 0.17 }));
        launch(toy);
      }],
      [DOWN + 0.5, (toy, loud) => { Sound.noise({ dur: 0.08, gain: 0.12 * loud, freq: 420 }); Sound.tone({ freq: 160, to: 80, dur: 0.10, type: 'square', gain: 0.05 * loud }); }]
    ],
    thump(toy, loud) { Sound.bounce(1.5); Sound.tone({ freq: 200, to: 520, dur: 0.20, type: 'triangle', gain: 0.18 * loud }); },
    pose(toy, t) {
      const q = toy.part, L = t < 0 ? 0 : spring(t), wind = t < 0 ? 0 : ramp(t, 0, POP), shake = t < 0 ? 0 : hump(t, 0, POP) * Math.sin(t * 62);
      q.Crank.rotation.x = wind * Math.PI * 4;
      q.Box.rotation.z = shake * 0.022; q.Box.position.y = Math.abs(shake) * 0.02;
      const open = t < 0 ? 0 : TOYS.pop(t, POP - 0.02, POP + 0.22, 2.2) - ease(t, DOWN + 0.32, DOWN + 0.52);
      q.Lid.rotation.x = -2.15 * open; q.Lid.rotation.z = shake * 0.03;
      const inside = L > 0.02;
      for (let i = 1; i <= 4; i++) q['Coil' + i].visible = inside;
      q.Doll.visible = inside;
      if (!inside) return;
      const tip = climb(toy, t, (i, a, len) => {
        const c = q['Coil' + (i + 1)];
        c.position.copy(at); c.quaternion.setFromAxisAngle(axis, a); c.scale.set(1, Math.max(0.02, len), 1);
      });
      q.Doll.position.copy(at).y -= 0.04;
      q.Doll.quaternion.setFromAxisAngle(axis, tip);
      const s = 0.62 + 0.38 * ramp(L, 0.05, 0.9);                                  // squeezed while it's still in the box
      q.Doll.scale.set(s, s * (1 + 0.10 * Math.sin((t - POP) * 12.5) * Math.exp(-2.2 * (t - POP))), s);
    }
  });

  /* whoever this computer moves and stands on the lid goes up with it */
  function launch(toy) {
    const o = toy.root.position;
    (online ? [myPlayer()] : mode === '1v1' ? [p1, p2] : [p1]).forEach(pl => {
      if (Math.abs(pl.pos.x - o.x) > 1.05 || Math.abs(pl.pos.z - o.z) > 1.05 || Math.abs(pl.pos.y - o.y - 1.16) > 0.25) return;
      pl.vy = 9.2; pl.pos.y += 0.05; pl.onGround = false;
      Sound.jump();
    });
  }
})();
