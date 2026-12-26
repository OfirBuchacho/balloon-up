/* The giant teddy. It loves the balloon: it looks after it all the time, and when the balloon is in front of it
   it claps its hands, three times. What is between its paws pops out. */
(() => {
  const { ramp, ease, hump, toward } = TOYS, CLAPS = [0.36, 0.78, 1.20], NECK = [0, 2.72, 0.05];
  const SHOULDER = new THREE.Vector3(1.02, 2.28, 0.18), LONG = 1.40, PALM = 0.30;
  const d = new THREE.Vector3(), tip = new THREE.Vector3(), m4 = new THREE.Matrix4(), side = new THREE.Vector3(), up = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);

  /* 1 with the paws together, 0 wide open */
  function shut(t) {
    let k = 0;
    CLAPS.forEach(c => { k = Math.max(k, Math.pow(ramp(t, c - 0.15, c), 2) * (1 - ease(t, c + 0.04, c + 0.20))); });
    return k;
  }
  const busy = t => t < 0 ? 0 : ease(t, 0, 0.2) * (1 - ease(t, 1.5, 1.85));

  TOYS.define('teddy', {
    awake: 1.9, rest: 3.5, bounce: 0.3, lift: 3.0, max: 7,
    near(p, v) {
      const s = CLAPS[0], x = p.x + v.x * s, y = p.y + v.y * s - 1.3 * s * s, z = p.z + v.z * s;
      return z > 0.9 && z < 3.5 && Math.abs(x) < 1.9 && y > 0.9 && y < 4.7 && [Math.max(1.5, Math.min(3.4, y)), Math.max(1.35, Math.min(2.0, z))];
    },
    fist(toy, t, o) {                                                                // the moment the paws meet
      const c = CLAPS.find(q => t > q - 0.07 && t < q + 0.09);
      if (c === undefined) return;
      const k = ramp(t, c - 0.07, c + 0.09);
      o.set(-0.40, toy.aim[0] - 0.12 + 0.35 * k, toy.aim[1] - 0.45 + 0.75 * k); o.to.copy(o); o.to.x = 0.40;
      o.r = 0.48; o.long = true;
    },
    cues: [
      [0, (toy, loud) => [392, 523].forEach((freq, i) => Sound.tone({ freq, to: freq * 1.12, dur: 0.14, type: 'triangle', gain: 0.10 * loud, delay: i * 0.11 }))],
      ...CLAPS.map((s, i) => [s, (toy, loud) => {
        Sound.noise({ dur: 0.07, gain: 0.30 * loud, freq: 1100 + i * 150 }); Sound.noise({ dur: 0.05, gain: 0.16 * loud, freq: 2600 });
        Sound.tone({ freq: 210, to: 120, dur: 0.08, type: 'sine', gain: 0.20 * loud });
      }]),
      [1.42, (toy, loud) => [659, 784, 659, 880].forEach((freq, i) => Sound.tone({ freq, to: freq * 0.9, dur: 0.09, type: 'triangle', gain: 0.08 * loud, delay: i * 0.10 }))]
    ],
    setup(toy) {
      const make = m => { const c = m.clone(); m.parent.add(c); return c; };
      toy.left = make(toy.part.Arm); toy.yaw = toy.pitch = 0; toy.blink = 3;
    },
    pose(toy, t, p, dt) {
      const q = toy.part, now = TOYS.clock, b = busy(t), k = t < 0 ? 0 : shut(t), high = toy.aim[0] || 2.4, reach = toy.aim[1] || 1.6;
      // the head follows the balloon wherever it is, as far as a neck goes
      const z = Math.max(0.8, p.z - NECK[2]), close = p.y < 20;
      toy.yaw = toward(toy.yaw, close ? Math.max(-1.0, Math.min(1.0, Math.atan2(p.x, z))) : 0, 6, dt);
      toy.pitch = toward(toy.pitch, close ? Math.max(-0.35, Math.min(0.55, Math.atan2(p.y - 3.3, Math.hypot(p.x, z)))) : 0, 6, dt);
      const bob = b * Math.abs(Math.sin(t * 7.5));
      const lean = b * (reach - 1.35) * 0.42;                                         // further away: it bends forward
      q.Head.position.set(0, NECK[1] + 0.05 * bob + 0.012 * Math.sin(now * 1.6) - 0.10 * lean, NECK[2] + 0.95 * lean);
      q.Head.rotation.set(-toy.pitch, toy.yaw, 0.10 * b * Math.sin(t * 7.5) + 0.03 * Math.sin(now * 0.7), 'YXZ');
      toy.blink -= dt;
      if (toy.blink < -0.13) toy.blink = 2 + 2.5 * Math.abs(Math.sin(now * 5.1));
      const happy = b > 0.5 || toy.blink < 0;
      q.Happy.visible = happy; q.Open.visible = !happy; q.Laugh.visible = b > 0.4; q.Smile.visible = !q.Laugh.visible;
      const breath = 1 + 0.010 * Math.sin(now * 1.6);
      q.Body.rotation.x = 0.32 * lean;
      q.Body.scale.set(breath * (1 + 0.02 * bob), 1 - 0.02 * bob + 0.006 * Math.sin(now * 1.6), breath * (1 + 0.02 * bob));
      // the arms: on its lap, wide open, and together
      [[q.Arm, 1], [toy.left, -1]].forEach(([arm, s]) => {
        const lap = [0.92, 1.05, 1.35], wide = [1.75, high + 0.15, reach - 0.15], meet = [PALM, high, reach];
        tip.set(...lap.map((a, i) => { const open = wide[i] + (meet[i] - wide[i]) * k; return a + (open - a) * b; }));
        d.copy(tip).sub(SHOULDER); d.z -= 0.8 * lean; const len = d.length() / LONG; d.normalize();
        d.x *= s;
        up.copy(Y).addScaledVector(d, -d.y).normalize(); side.crossVectors(up, d);
        arm.position.set(SHOULDER.x * s, SHOULDER.y, SHOULDER.z + 0.8 * lean);
        arm.quaternion.setFromRotationMatrix(m4.makeBasis(side, up, d));
        arm.scale.set(1, 1, Math.min(1.35, Math.max(0.85, len)));
        arm.children.forEach(c => { c.scale.x = s; });
      });
      const c = CLAPS.find(x => t > x && t < x + 0.20);
      q.Clap.visible = c !== undefined;
      if (q.Clap.visible) { const u = ramp(t, c, c + 0.20); q.Clap.position.set(0, high + 0.05, reach + 0.36); q.Clap.scale.setScalar(0.45 + 0.9 * u); q.Clap.rotation.z = c * 3; }
    }
  });
})();
