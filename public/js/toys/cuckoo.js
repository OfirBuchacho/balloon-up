/* Cuckoo clock. The little doors fly open and the bird shoots straight out over the room: twice "cuckoo", and home again.
   It never aims. If the balloon is in its way it gets hit, if not the bird just says hello. */
(() => {
  const DOOR = 1.16, REACH = 3.0, { ramp, ease, pop, hump } = TOYS, CALLS = [0.42, 1.02];
  const out = t => t < 0 ? 0 : pop(t, 0.14, 0.36) - ease(t, 1.72, 2.05);           // how far the bird is, 0 to 1

  function call(toy, loud) {
    [[784, 0], [622, 0.24]].forEach(([freq, delay]) => {
      Sound.tone({ freq, to: freq * 0.985, dur: 0.24, type: 'sine', gain: 0.20 * loud, delay });
      Sound.tone({ freq: freq * 2, dur: 0.16, type: 'sine', gain: 0.035 * loud, delay });
      Sound.noise({ dur: 0.10, gain: 0.02 * loud, freq: freq * 2.4, delay });
    });
  }

  TOYS.define('cuckoo', {
    solid: [[-1.2, -1.42, 0, 1.2, 1.0, 0.95], [-0.8, 1.0, 0, 0.8, 1.9, 0.95]],
    awake: 2.3, rest: 5, bounce: 0.35, lift: 1.4, max: 6.5,
    near(p, v) {
      const x = p.x + v.x * 0.25, y = p.y + v.y * 0.25 - DOOR, z = p.z + v.z * 0.25;
      return z > 0.6 && z < 5 && Math.hypot(x, y) < 2.4 && [];
    },
    fist(toy, t, o) {
      const k = out(t);
      if (k < 0.08) return;
      o.set(0, DOOR + 0.06, 0.2 + k * REACH); o.r = 0.52;
    },
    cues: [
      [0, (toy, loud) => { Sound.noise({ dur: 0.05, gain: 0.10 * loud, freq: 2400 }); Sound.tone({ freq: 190, to: 120, dur: 0.07, type: 'square', gain: 0.05 * loud }); }],
      [0.14, (toy, loud) => Sound.tone({ freq: 260, to: 900, dur: 0.16, type: 'triangle', gain: 0.06 * loud })],
      [CALLS[0], call], [CALLS[1], call],
      [2.06, (toy, loud) => { Sound.noise({ dur: 0.06, gain: 0.09 * loud, freq: 900 }); Sound.tone({ freq: 150, to: 90, dur: 0.08, type: 'square', gain: 0.05 * loud }); }]
    ],
    thump(toy, loud) { Sound.bounce(1.4); Sound.tone({ freq: 340, to: 150, dur: 0.16, type: 'triangle', gain: 0.16 * loud }); },
    pose(toy, t) {
      const q = toy.part, k = out(t), open = t < 0 ? 0 : ease(t, 0, 0.13) - ease(t, 2.05, 2.22);
      q.DoorL.rotation.y = -open * 2.15; q.DoorR.rotation.y = open * 2.15;
      q.Bird.visible = q.Arm.visible = k > 0.01;
      if (k > 0.01) {
        let nod = 0, beak = 0;
        CALLS.forEach(c => { nod += hump(t, c, c + 0.2) - 0.7 * hump(t, c + 0.24, c + 0.46); beak += hump(t, c, c + 0.22) + hump(t, c + 0.24, c + 0.46); });
        q.Bird.position.z = 0.2 + k * REACH;
        q.Bird.scale.setScalar(0.72 + 0.42 * Math.min(1, k * 1.6));
        q.Bird.rotation.x = -0.28 * nod;
        q.Beak.rotation.x = 0.42 * beak;
        q.Arm.position.z = 0.3; q.Arm.scale.z = Math.max(0.05, k * REACH - 0.35);
      }
      q.Pendulum.rotation.z = 0.24 * Math.sin(TOYS.clock * 2.7);
      const now = new Date(), m = now.getMinutes() + now.getSeconds() / 60;         // it shows the real time
      q.HandM.rotation.z = -m / 60 * 2 * Math.PI;
      q.HandH.rotation.z = -(now.getHours() % 12 + m / 60) / 12 * 2 * Math.PI;
    }
  });
})();
