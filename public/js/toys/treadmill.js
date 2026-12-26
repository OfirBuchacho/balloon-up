/* A treadmill that switches itself on when the balloon comes near. Whatever touches the belt goes out at the back:
   the balloon flies off it, players are carried along, and can run against it. */
(() => {
  const { ramp, ease } = TOYS, BELT = 0.67, BACK = -2.75, FRONT = 0.55, ARROWS = 6, SPEED = 4.4;
  const run = t => t < 0 ? 0 : ease(t, 0.45, 0.95) * (1 - ease(t, 5.2, 6.0));                // 0 stands still, 1 full speed
  const onBelt = (q, wide) => Math.abs(q.x) < 0.98 + wide && q.z > BACK - 0.4 && q.z < FRONT + wide;

  TOYS.define('treadmill', {
    awake: 6.0, rest: 2, max: 7,
    near: (p, v) => Math.abs(p.x + v.x * 0.5) < 2.6 && p.z + v.z * 0.5 > -4.2 && p.z + v.z * 0.5 < 2.2 && p.y < 3.8 && [],
    blow(toy, t, p, v) {
      const k = run(t);
      if (k < 0.35 || v.y > 2 || !onBelt(p, 0.2) || p.y > BELT + 0.5 + 0.10) return false;
      v.z = -5.2 * k; v.y = 4.4; v.x *= 0.6;
      return 1.3;                                                                             // how hard it sounds
    },
    ride(toy, t, q, pl, dt) {
      if (pl.onGround && Math.abs(q.y - BELT) < 0.06 && onBelt(q, 0.1)) q.z -= SPEED * run(t) * dt;
    },
    cues: [
      ...[0, 0.16, 0.32].map((s, i) => [s, (toy, loud) => Sound.tone({ freq: i < 2 ? 880 : 1320, dur: i < 2 ? 0.08 : 0.16, type: 'square', gain: 0.045 * loud })]),
      [0.45, (toy, loud) => Sound.tone({ freq: 48, to: 104, dur: 0.6, type: 'sawtooth', gain: 0.055 * loud })],          // the motor
      ...Array.from({ length: 10 }, (_, i) => [0.95 + i * 0.42, (toy, loud) => Sound.tone({ freq: i % 2 ? 104 : 101, dur: 0.6, type: 'sawtooth', gain: 0.045 * loud })]),
      [5.15, (toy, loud) => Sound.tone({ freq: 104, to: 40, dur: 0.80, type: 'sawtooth', gain: 0.045 * loud })],
      [5.95, (toy, loud) => Sound.tone({ freq: 660, to: 520, dur: 0.18, type: 'square', gain: 0.035 * loud })]
    ],
    thump(toy, loud) { Sound.bounce(1.4); Sound.noise({ dur: 0.16, gain: 0.14 * loud, freq: 600, sweepTo: 2200 }); },
    setup(toy) {
      toy.way = 0; toy.arrows = [];
      for (let i = 0; i < ARROWS; i++) { const m = toy.part.Arrow.clone(); toy.part.Arrow.parent.add(m); toy.arrows.push(m); }
      toy.part.Arrow.visible = false;
    },
    pose(toy, t, p, dt) {
      const q = toy.part, k = run(t), on = t >= 0 && t < 5.9, long = FRONT - BACK - 0.35;
      toy.way = (toy.way + k * SPEED * dt) % long;
      toy.arrows.forEach((m, i) => m.position.set(0, BELT, FRONT - 0.34 - (toy.way + i * long / ARROWS) % long));
      q.On.visible = q.Heart.visible = on && !(t < 0.45 && t % 0.16 > 0.09);                    // it blinks while it counts down
      q.Off.visible = !q.On.visible; q.Lights.visible = q.On.visible;
      const beat = Math.pow(Math.max(0, Math.sin(t * 9)), 4);
      q.Heart.scale.setScalar(0.85 + 0.35 * beat);
      q.Body.position.y = 0.006 * k * Math.sin(t * 70);
    }
  });
})();
