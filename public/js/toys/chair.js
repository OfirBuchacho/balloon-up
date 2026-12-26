/* An office chair. The balloon comes close and round it goes: the back rest hits like a bat.
   Whoever stands on the seat goes round with it, and off it if he isn't in the middle. */
(() => {
  const { ramp, ease, hump } = TOYS, FROM = 0.12, TO = 2.5, TURNS = 3, UP = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3();
  const angle = (toy, t) => {                                                       // starts fast, slows down, and stops where it began
    const u = ramp(t, FROM, TO), k = 1 - Math.pow(1 - u, 2.3);
    return (toy.aim[0] || 0) * TURNS * 2 * Math.PI * (k - 0.018 * Math.sin(Math.PI * Math.min(1, ramp(t, 0, FROM))));
  };

  TOYS.define('chair', {
    awake: 2.7, rest: 3.5, bounce: 0.25, lift: 3.0, max: 7,
    near(p, v, toy) {
      const s = 0.3, x = p.x + v.x * s, y = p.y + v.y * s, z = p.z + v.z * s, far = Math.hypot(x, z);
      if (far > 2.3 || y < 1.0 || y > 3.9) return false;
      // the way round that sends the balloon back towards the middle of the room
      const c = toy.root.position, wx = balloon.position.x, wz = balloon.position.z, tx = wz - c.z, tz = -(wx - c.x);
      return [tx * -wx + tz * (1.5 - wz) >= 0 ? 1 : -1];
    },
    fist(toy, t, o) {
      if (t < FROM || t > 2.0) return;
      const a = angle(toy, t);
      o.set(-0.62, 2.55, -0.74).applyAxisAngle(UP, a); o.to.set(0.62, 2.55, -0.74).applyAxisAngle(UP, a);
      o.r = 0.55; o.long = true;
    },
    ride(toy, t, q, pl, dt) {
      const far = Math.hypot(q.x, q.z);
      if (!pl.onGround || Math.abs(q.y - 1.7) > 0.06 || far > 1.05) return;
      const a = angle(toy, t) - angle(toy, t - dt), out = 1 + Math.min(0.06, Math.abs(a) * 0.12) * (far > 0.12 ? 1 : 0);
      const x = (q.x * Math.cos(a) + q.z * Math.sin(a)) * out, z = (-q.x * Math.sin(a) + q.z * Math.cos(a)) * out;
      q.x = x; q.z = Math.max(-0.2, z);                                             // the back rest is behind him
    },
    cues: [
      [0, (toy, loud) => Sound.tone({ freq: 320, to: 460, dur: 0.12, type: 'sawtooth', gain: 0.03 * loud })],
      ...[0.16, 0.36, 0.58, 0.84, 1.16, 1.6].map((s, i) => [s, (toy, loud) => {
        Sound.noise({ dur: 0.20 + i * 0.03, gain: (0.15 - i * 0.018) * loud, freq: 420, sweepTo: 1700 - i * 170 });
        Sound.tone({ freq: 520 - i * 40, to: 600 - i * 45, dur: 0.06, type: 'triangle', gain: 0.03 * loud });
      }]),
      [2.42, (toy, loud) => Sound.tone({ freq: 250, to: 180, dur: 0.16, type: 'sawtooth', gain: 0.03 * loud })]
    ],
    thump(toy, loud) { Sound.bounce(1.6); Sound.tone({ freq: 230, to: 90, dur: 0.18, type: 'triangle', gain: 0.24 * loud }); },
    pose(toy, t) {
      const q = toy.part, a = t < 0 ? 0 : angle(toy, t), fast = t < 0 ? 0 : 1 - ramp(t, 0.9, 1.7);
      q.Top.rotation.y = a;
      q.Top.rotation.z = t < 0 ? 0 : 0.03 * fast * Math.sin(t * 24);
      q.Top.position.y = t < 0 ? 0 : 0.03 * hump(t, 2.3, 2.7);
      q.Lines.visible = t > FROM + 0.04 && fast > 0.05;
      if (q.Lines.visible) { q.Lines.rotation.y = a - (toy.aim[0] || 1) * 0.5; q.Lines.scale.set(toy.aim[0] || 1, 1, 1); }
    }
  });
})();
