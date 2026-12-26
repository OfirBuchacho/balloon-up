/* An alarm clock with two bells. It sleeps on the drawers and shows the real time. When the balloon comes close it goes off,
   hops about in a panic, jumps at the balloon with its head first, turns over in the air and lands where it stood. */
(() => {
  const { ramp, ease, hump } = TOYS, LEAP = 0.72, FLY = 1.05, MEET = 0.42, MID = 0.98, DOWN = LEAP + FLY;
  const at = new THREE.Vector3();

  /* the middle of the clock along its jump, u from 0 to 1 */
  function path(toy, u, o) {
    const k = Math.sin(Math.PI * u) / Math.sin(Math.PI * MEET), up = 4 * u * (1 - u) / (4 * MEET * (1 - MEET));
    return o.set(toy.aim[0] * k, MID + (toy.aim[1] - MID) * up, toy.aim[2] * k);
  }

  TOYS.define('alarm', {
    solid: [[-0.78, 0, -0.42, 0.78, 1.9, 0.42]],
    awake: 2.6, rest: 5, bounce: 0.35, lift: 2.8, max: 7,
    near(p, v) {
      const s = LEAP + FLY * MEET * 0.8, x = p.x + v.x * s, y = p.y + v.y * s - 1.3 * s * s, z = p.z + v.z * s;           // where they will meet
      if (Math.abs(x) > 3.4 || z < -0.6 || z > 3.6 || p.y < -1.6 || p.y > 5.8 || Math.hypot(p.x, p.z) > 5.5) return false;
      return [x, Math.max(1.9, Math.min(4.6, y)), Math.max(0, z)];
    },
    move(toy, t, i, o) { if (t > LEAP + 0.05 && t < DOWN - 0.05) o.y = 60; },               // nothing solid is left behind while it's in the air
    fist(toy, t, o) {
      const u = (t - LEAP) / FLY;
      if (u < 0.05 || u > 0.75) return;
      path(toy, u, o); o.r = 0.80;
    },
    cues: [
      ...[0, 0.33, 0.66, 0.99, 1.32].map((s, n) => [s, (toy, loud) => {                       // rrrring
        for (let i = 0; i < 6; i++) Sound.tone({ freq: i % 2 ? 2350 : 2790, dur: 0.055, type: 'triangle', gain: (n < 2 ? 0.085 : 0.05) * loud, delay: i * 0.055 });
      }]),
      ...[0.20, 0.42].map(s => [s, (toy, loud) => Sound.tone({ freq: 210, to: 150, dur: 0.06, type: 'square', gain: 0.05 * loud })]),
      [LEAP, (toy, loud) => Sound.tone({ freq: 240, to: 840, dur: 0.24, type: 'triangle', gain: 0.12 * loud })],
      [DOWN, (toy, loud) => { Sound.noise({ dur: 0.06, gain: 0.16 * loud, freq: 520 }); Sound.tone({ freq: 190, to: 90, dur: 0.12, type: 'square', gain: 0.06 * loud }); Sound.tone({ freq: 2350, dur: 0.5, type: 'sine', gain: 0.05 * loud }); }]
    ],
    thump(toy, loud) { Sound.bounce(1.5); Sound.tone({ freq: 2350, dur: 0.6, type: 'sine', gain: 0.10 * loud }); Sound.tone({ freq: 2790, dur: 0.5, type: 'sine', gain: 0.06 * loud }); },
    pose(toy, t) {
      const q = toy.part, rings = t >= 0 && t < DOWN - 0.1, u = (t - LEAP) / FLY, now = new Date();
      const tilt = rings ? Math.sin(t * 62) : 0, flying = t >= LEAP && u < 1;
      if (flying) path(toy, u, at); else at.set(0, MID, 0);
      const hop = t < 0 ? 0 : 0.30 * hump(t, 0.02, 0.21) + 0.34 * hump(t, 0.23, 0.42) + 0.10 * hump(t, DOWN + 0.06, DOWN + 0.24);
      const crouch = t < 0 ? 0 : hump(t, 0.46, LEAP + 0.04) + 0.8 * hump(t, DOWN, DOWN + 0.2);
      q.Clock.position.set(at.x + 0.10 * (hump(t, 0.02, 0.42) - hump(t, 0.23, 0.6)) * (t >= 0 ? 1 : 0), at.y - MID + hop, at.z);
      q.Clock.scale.set(1 + 0.12 * crouch, 1 - 0.20 * crouch, 1 + 0.12 * crouch);
      // one turn, leaning into the jump; it goes around its middle, not its feet
      const spin = flying ? ease(u, 0.10, 0.92) * 2 * Math.PI : 0, lean = toy.aim[0] ? -Math.sign(toy.aim[0]) : 0;
      q.Clock.rotation.set(0, 0, 0.05 * tilt * (flying ? 0 : 1) + spin * lean);
      if (flying) { q.Clock.position.x += Math.sin(q.Clock.rotation.z) * MID; q.Clock.position.y += MID - Math.cos(q.Clock.rotation.z) * MID; }
      q.Hammer.rotation.z = rings ? 0.42 * Math.sign(tilt) : 0;
      q.BellL.rotation.z = q.BellR.rotation.z = rings ? 0.07 * Math.sin(t * 90) : 0;
      q.Awake.visible = t >= 0; q.Asleep.visible = t < 0;
      q.Ring.visible = rings && (t * 16 % 2) < 1.3; q.Ring.scale.setScalar(1 + 0.05 * tilt);
      const m = now.getMinutes() + now.getSeconds() / 60;
      q.HandM.position.y = q.HandH.position.y = MID;
      q.HandM.rotation.z = -m / 60 * 2 * Math.PI - (rings ? t * 9 : 0);                       // the hands go wild while it rings
      q.HandH.rotation.z = -(now.getHours() % 12 + m / 60) / 12 * 2 * Math.PI + (rings ? t * 4 : 0);
    }
  });
})();
