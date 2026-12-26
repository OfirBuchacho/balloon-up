/* A giant cat asleep in its basket. It hears the balloon, opens its eyes and follows it with its head.
   When the balloon comes within reach it gets a paw.
   With { basket: false } in MAPS it lies on something that is already soft, such as a bed. */
(() => {
  const { ramp, ease, hump, toward } = TOYS;
  const HEAD = [0, 0.92, 0.62], SHOULDER = new THREE.Vector3(0.40, 0.62, 0.62), HIT = 0.30, REACH = 3.3;
  const REST = new THREE.Vector3(0, -0.13, 1).normalize(), BACK = new THREE.Vector3(0.35, 1.0, -0.15).normalize();
  const d = new THREE.Vector3(), ahead = new THREE.Vector3(0, 0, 1), tmp = new THREE.Vector3();

  /* the paw: which way it points and how long it is */
  function paw(toy, t, dir) {
    if (t < 0) { dir.copy(REST); return 0.86; }
    tmp.set(toy.aim[0], toy.aim[1], toy.aim[2]).sub(SHOULDER);
    const far = Math.min(REACH, tmp.length() + 0.35), up = ease(t, 0, 0.17), hit = ease(t, 0.19, HIT + 0.02), home = ease(t, 0.62, 1.05);
    tmp.normalize();
    dir.copy(REST).lerp(BACK, up * (1 - home)).lerp(tmp, hit * (1 - home)).normalize();
    return 0.86 + (0.25 * up * (1 - hit) + (far - 0.86) * hit) * (1 - home) - 0.35 * hump(t, 0.36, 0.62) * (1 - home);
  }

  TOYS.define('cat', {
    solid: spec => [[-0.72, 0.40, -1.3, 0.72, 1.5, 0.85]].concat(spec.basket === false ? [] : [[-1.62, 0, -1.62, 1.62, 0.52, 1.62]]),
    awake: 1.25, rest: 4.5, bounce: 0.3, lift: 2.4, max: 7,
    near(p, v) {
      const s = HIT, x = p.x + v.x * s, y = p.y + v.y * s, z = p.z + v.z * s;          // where it will be when the paw gets there
      d.set(x, y, z).sub(SHOULDER);
      return d.length() < REACH && d.z > -0.5 && y > 0.5 && [x, y, z];
    },
    fist(toy, t, o) {
      if (t < 0.17 || t > 0.60) return;
      const len = paw(toy, t, d);
      o.copy(SHOULDER).addScaledVector(d, len); o.r = 0.40;
    },
    cues: [
      [0, (toy, loud) => {                                                              // "mrrow!"
        Sound.tone({ freq: 420, to: 760, dur: 0.13, type: 'sawtooth', gain: 0.055 * loud });
        Sound.tone({ freq: 760, to: 430, dur: 0.24, type: 'sawtooth', gain: 0.050 * loud, delay: 0.12 });
        Sound.tone({ freq: 850, to: 1300, dur: 0.13, type: 'sine', gain: 0.05 * loud });
        Sound.tone({ freq: 1300, to: 800, dur: 0.22, type: 'sine', gain: 0.04 * loud, delay: 0.12 });
      }],
      [0.19, (toy, loud) => Sound.noise({ dur: 0.20, gain: 0.12 * loud, freq: 500, sweepTo: 2600 })]
    ],
    setup(toy) { toy.part.Basket.visible = toy.spec.basket !== false; toy.alert = 0; toy.yaw = 0; toy.pitch = 0; toy.blink = 3; },
    pose(toy, t, p, dt) {
      const q = toy.part, now = TOYS.clock;
      const close = Math.hypot(p.x - HEAD[0], p.y - HEAD[1], p.z - HEAD[2]);
      toy.alert = toward(toy.alert, t >= 0 || close < 5.6 ? 1 : 0, t >= 0 || close < 5.6 ? 9 : 1.6, dt);
      const a = toy.alert, breath = Math.sin(now * 1.7);
      q.Body.scale.set(1 + 0.012 * breath * (1 - a), 1 + 0.035 * breath, 1);
      // the head comes up and turns after the balloon
      const y = p.y - HEAD[1] - 0.6, z = Math.max(0.6, p.z - HEAD[2]);
      const wantYaw = Math.max(-1.1, Math.min(1.1, Math.atan2(p.x, z))), wantPitch = Math.max(-0.35, Math.min(0.95, Math.atan2(y, Math.hypot(p.x, z))));
      toy.yaw = toward(toy.yaw, a > 0.4 ? wantYaw : 0.25, 11, dt);
      toy.pitch = toward(toy.pitch, a > 0.4 ? wantPitch * 0.75 : 0, 11, dt);
      q.Head.position.set(HEAD[0], HEAD[1] - 0.26 * (1 - a) + 0.01 * breath, HEAD[2] + 0.10 * (1 - a));
      q.Head.rotation.set(0.42 * (1 - a) - toy.pitch, toy.yaw, 0.10 * (1 - a), 'YXZ');
      toy.blink -= dt;
      if (toy.blink < -0.12) toy.blink = 1.5 + 2.5 * Math.abs(Math.sin(now * 7.3));
      const open = a > 0.45 && toy.blink > 0;
      q.EyesOpen.visible = q.PupilL.visible = q.PupilR.visible = open;
      q.EyesShut.visible = !open;
      const wide = 0.55 + 0.75 * ramp(6 - close, 0, 3.5);                               // the pupils grow before it hits
      q.PupilL.scale.x = q.PupilR.scale.x = wide;
      // the paw
      const len = paw(toy, t, d);
      q.Arm.position.copy(SHOULDER); q.Arm.quaternion.setFromUnitVectors(ahead, d); q.Arm.scale.set(1, 1, len);
      q.Mitt.position.copy(SHOULDER).addScaledVector(d, len); q.Mitt.quaternion.copy(q.Arm.quaternion);
      // the tail lies around the basket and flicks
      const lash = a * 0.55 * Math.sin(now * 5) + (1 - a) * 0.10 * Math.sin(now * 0.9);
      q.Tail1.position.set(0.18, 0.52, -1.18); q.Tail1.rotation.set(0.06, 2.05 + lash * 0.35, 0, 'YXZ');
      tailOn(q.Tail1, q.Tail2, -0.62 + lash * 0.6); tailOn(q.Tail2, q.Tail3, -0.72 + lash * 0.9);
    }
  });
  function tailOn(a, b, bend) {
    tmp.set(0, 0, 0.62).applyQuaternion(a.quaternion);
    b.position.copy(a.position).add(tmp);
    b.rotation.set(a.rotation.x * 0.8, a.rotation.y + bend, 0, 'YXZ');
  }
})();
