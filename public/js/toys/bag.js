/* A punching bag that hits back. It leans away from the balloon, gives it an angry look, and swings.
   It hangs on its chain from the ceiling, so zero is up there. */
(() => {
  const { ramp, ease, toward } = TOYS;
  const HANG = 0.22, TOP = 4.75, LOW = 7.62, MID = 6.0, R = 0.60;                  // all measured down from the ceiling
  const LEAN = 0.40, HIT = 0.72, BACK = -0.17, OVER = 0.40;

  /* how far it swings towards the balloon: away from it first, then through it, and slowly to rest */
  function swing(t) {
    if (t < 0) return 0;
    if (t < LEAN) return BACK * ease(t, 0, LEAN - 0.04);
    if (t < HIT) return BACK + (OVER - BACK) * Math.pow(ramp(t, LEAN, HIT), 1.35);
    const s = t - HIT;
    return OVER * Math.cos(s * 3.4) * Math.exp(-0.75 * s) * (1 - ease(t, 4.4, 5.6));
  }
  const at = (toy, t, far, o) => { const a = swing(t), s = Math.sin(a) * (far - HANG); return o.set(toy.aim[0] * s, -HANG - Math.cos(a) * (far - HANG), toy.aim[1] * s); };

  TOYS.define('bag', {
    solid: [[-0.5, -LOW, -0.5, 0.5, -TOP, 0.5]],
    awake: 5.6, rest: 1.5, bounce: 0.25, lift: 2.6, max: 7,
    near(p, v) {
      const s = 0.62, x = p.x + v.x * s, z = p.z + v.z * s, y = p.y + v.y * s - 1.3 * s * s, far = Math.hypot(x, z);     // where it will be when the bag gets there
      if (far < 0.35 || far > 2.9 || y < -8.3 || y > -4.0) return false;
      return [x / far, z / far];
    },
    move(toy, t, i, o) {
      if (t < 0) return;
      at(toy, t, MID, o); o.y += MID;
    },
    fist(toy, t, o) {
      if (t > 1.5) return;                                                         // after that it only sways, and is simply in the way
      at(toy, t, LOW - 0.55, o); at(toy, t, TOP + 0.55, o.to);
      o.r = R; o.long = true;
    },
    cues: [
      [0, (toy, loud) => {                                                          // the chain creaks
        Sound.tone({ freq: 210, to: 330, dur: 0.30, type: 'sawtooth', gain: 0.035 * loud });
        [0, 0.09, 0.2].forEach(delay => Sound.noise({ dur: 0.04, gain: 0.07 * loud, freq: 3200, delay }));
      }],
      [LEAN, (toy, loud) => Sound.noise({ dur: 0.32, gain: 0.16 * loud, freq: 260, sweepTo: 1300 })],
      [1.65, creak], [2.6, creak], [3.5, creak]
    ],
    thump(toy, loud) {
      Sound.bounce(1.9);
      Sound.tone({ freq: 150, to: 52, dur: 0.24, type: 'sine', gain: 0.42 * loud });
      Sound.noise({ dur: 0.10, gain: 0.26 * loud, freq: 420 });
    },
    setup(toy) { toy.yaw = 0; },
    pose(toy, t, p, dt) {
      const q = toy.part, a = swing(t), now = TOYS.clock, still = t < 0 ? 1 : ease(t, 4.4, 5.6);
      const x = t < 0 ? 0 : toy.aim[0], z = t < 0 ? 1 : toy.aim[1];
      // leaning towards (x, z) is a turn around the axis across it
      q.Chain.rotation.set(-a * z + 0.010 * still * Math.sin(now * 1.1), 0, a * x + 0.012 * still * Math.sin(now * 0.8));
      const close = Math.hypot(p.x, p.z) < 6, want = t >= 0 ? Math.atan2(x, z) : close ? Math.atan2(p.x, p.z) : 0;
      let d = (want - toy.yaw) % (2 * Math.PI);                                     // the short way round
      if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI;
      toy.yaw = toward(toy.yaw, toy.yaw + d, t >= 0 ? 12 : 2.5, dt);
      q.Bag.rotation.y = toy.yaw;
      q.Awake.visible = t >= 0 && t < 4.6; q.Asleep.visible = !q.Awake.visible;
    }
  });
  function creak(toy, loud) { Sound.tone({ freq: 190, to: 240, dur: 0.22, type: 'sawtooth', gain: 0.018 * loud }); }
})();
