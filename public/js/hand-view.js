/* Balloon Up! - first-person arms (three.js r128, classic script).
   One HandView per local player. It has its own little scene and camera, so the hand keeps
   its size whatever FOV the player picked and never pokes into walls or furniture.

     const hv = new HandView(gltf);              // gltf = parsed hand.glb, may feed several HandViews
     hv.setLook({...}); hv.setColor(0x4c7df0);
     hv.hit('slap');                             // at the moment the slap is released
     hv.update(dt, state);                       // once per frame
     renderer.render(scene, cam); hv.render(renderer, cam);

   Poses live in view space: x right, y away from the eye, z up (metres), for a 16:9 screen.
   Hand angles are degrees: pitch lifts the fingers, yaw turns them left, roll 0 = palm down,
   90 = thumb up, 180 = palm up. The left arm uses the same numbers, mirrored. */
class HandView {
  constructor(gltf) {
    const V3 = THREE.Vector3, Q = THREE.Quaternion;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(52, 16 / 9, 0.012, 8);
    this.holder = new THREE.Group();                 // follows the player's camera, so the light stays put in the world
    this.scene.add(this.holder);

    // --- own copy of the arms: shared vertex data, private skeleton, materials and colours ---
    const model = gltf.scene.clone(true);
    this.holder.add(model);
    const bones = {}, skins = [];
    model.traverse(o => { if (o.isBone) bones[o.name] = o; if (o.isSkinnedMesh) skins.push(o); });
    let skeleton = null;
    this.mats = {}; this.parts = [];
    for (const m of skins) {
      if (!skeleton) skeleton = new THREE.Skeleton(m.skeleton.bones.map(b => bones[b.name]), m.skeleton.boneInverses);
      const src = m.geometry, g = new THREE.BufferGeometry();
      if (!src.attributes.normal) src.computeVertexNormals();     // the file ships without normals; facets come from flat shading
      for (const k in src.attributes) g.setAttribute(k, src.attributes[k]);
      g.setIndex(src.index);
      if (!src.userData.raw) {                                    // the same colours for maps that draw without sRGB output
        const c = src.attributes.color, a = new Float32Array(c.count * 3), lin = new Float32Array(c.count * 3), t = new THREE.Color();
        const get = (i, k) => { const v = c.array[i * c.itemSize + k]; return c.normalized ? v / (c.array instanceof Uint16Array ? 65535 : 255) : v; };
        for (let i = 0; i < c.count; i++) {
          t.setRGB(get(i, 0), get(i, 1), get(i, 2)); lin.set([t.r, t.g, t.b], i * 3);
          t.convertLinearToSRGB(); a.set([t.r, t.g, t.b], i * 3);
        }
        src.userData.lin = new THREE.BufferAttribute(lin, 3);
        src.userData.raw = new THREE.BufferAttribute(a, 3);
      }
      m.geometry = g; m.userData.colors = src.userData;
      m.material = m.material.clone();
      m.material.flatShading = true;
      m.frustumCulled = false; m.castShadow = m.receiveShadow = false;
      m.bind(skeleton, m.bindMatrix);
      this.mats[m.material.name] = m.material;
      this.parts.push(m);
    }

    // --- light: the room's own sun and sky, plus a soft fill from above the eye so the hand never goes black ---
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.fill = new THREE.DirectionalLight(0xffffff, .1);
    this.fill.position.set(-1.2, 2.2, 1.6);
    this.holder.add(this.fill, this.fill.target);
    this.scene.add(this.hemi, this.sun);

    // --- bones and constants per side ---
    this.L1 = bones.fore_R.position.y; this.L2 = bones.hand_R.position.y;
    this.side = ['R', 'L'].map(n => {
      const s = n === 'R' ? 1 : -1, b = k => bones[k + '_' + n], up = new V3(0, 0, 1);
      const fingers = [1, 2, 3, 4].map(k => {
        const a = b('f' + k + 'a'), c = b('f' + k + 'b'), axis = up.clone().cross(c.position.clone().normalize()).normalize();
        return { a, c, axis };
      });
      const ta = b('ta'), tb = b('tb'), d = tb.position.clone().normalize();
      return { s, arm: b('arm'), fore: b('fore'), hand: b('hand'), fingers, ta, tb, bend: d.cross(new V3(s, .15, -.55)).normalize() };
    });
    this._ = { v: Array.from({ length: 8 }, () => new V3()), q: Array.from({ length: 6 }, () => new Q()), Y: new V3(0, 1, 0), Z: new V3(0, 0, 1) };

    this.poses();
    this.color = 0xff8a34;
    this.setLook({ srgb: true, hemiSky: 0xfff3e2, hemiGround: 0xc98850, hemiInt: .72, sunColor: 0xffe9c8, sunInt: .78, sunDir: [-6, 19, 12] });
    this.reset();
  }

  /* ---------- colours and light ---------- */
  setColor(hex) {
    this.color = hex;
    const m = this.mats.Shirt;
    m.color.set(hex);
    if (this.srgb) m.color.convertSRGBToLinear();
  }
  /* A T-shirt has sleeves, a tank top leaves the whole arm bare */
  wear(look) { for (const m of this.parts) if (m.material.name === 'Shirt') m.visible = look.top !== 'tank'; }
  /* srgb: true when the renderer outputs sRGB. Light colours are used as given, like the lights of the main scene.
     sunDir: Vector3 or [x, y, z], pointing from the room towards the light. */
  setLook(k) {
    this.srgb = !!k.srgb;
    for (const m of this.parts) m.geometry.setAttribute('color', this.srgb ? m.userData.colors.lin : m.userData.colors.raw);
    this.setColor(this.color);
    const dim = k.dim !== undefined ? k.dim : this.srgb ? .74 : 1;                // seen from above and close by, full light would wash the skin out
    this.hemi.color.set(k.hemiSky); this.hemi.groundColor.set(k.hemiGround); this.hemi.intensity = k.hemiInt * dim;
    this.sun.color.set(k.sunColor); this.sun.intensity = k.sunInt * dim;
    const d = Array.isArray(k.sunDir) ? k.sunDir : [k.sunDir.x, k.sunDir.y, k.sunDir.z];
    this.sun.position.set(d[0], d[1], d[2]).normalize();
    this.fill.color.set(k.sunColor); this.fill.intensity = k.fillInt !== undefined ? k.fillInt : (this.srgb ? .10 : .26) * (k.sunInt + k.hemiInt);
  }

  /* ---------- pose table ----------
     w wrist, a [pitch, yaw, roll], s shoulder, p elbow direction, c finger curl (index..little), f finger spread,
     t thumb [towards the fingers, under the palm, bend], e how much the pose sticks to the screen edge [side, bottom] */
  poses() {
    const q = new THREE.Quaternion(), r = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), D = Math.PI / 180;
    const P = o => {
      q.setFromAxisAngle(Z, o.a[1] * D).multiply(r.setFromAxisAngle(X, o.a[0] * D)).multiply(r.setFromAxisAngle(Y, o.a[2] * D));
      return Float64Array.from([...o.w, q.x, q.y, q.z, q.w, ...o.s, ...(o.p || [.55, -.25, -.80]), ...o.c, o.f || 0, ...(o.t || [8, 6, 12]), ...(o.e || [1, 1])]);
    };
    this.P = {
      rest:   P({ w: [.392, .45, -.238], a: [10, 22, 40], s: [.34, -.06, -.40], c: [20, 26, 32, 38], t: [6, 8, 18] }),
      restL:  P({ w: [.375, .43, -.330], a: [4, 20, 42], s: [.34, -.08, -.46], c: [22, 28, 34, 40], t: [6, 8, 18] }),
      run:    P({ w: [.360, .47, -.225], a: [16, 24, 58], s: [.34, -.05, -.40], c: [42, 48, 52, 56], t: [14, 18, 26] }),
      runL:   P({ w: [.360, .45, -.275], a: [16, 24, 58], s: [.34, -.05, -.43], c: [42, 48, 52, 56], t: [14, 18, 26] }),
      ch0:    P({ w: [.335, .47, -.180], a: [48, 14, 22], s: [.36, -.02, -.34], c: [10, 12, 15, 19], f: 1, t: [0, 0, 8] }),
      ch1:    P({ w: [.316, .395, -.085], a: [92, -12, -6], s: [.42, -.10, -.30], p: [.80, -.20, -.55], c: [6, 4, 7, 12], f: 5, t: [-10, -6, 2] }),
      chL:    P({ w: [.385, .50, -.262], a: [30, 12, 14], s: [.36, -.02, -.40], c: [12, 14, 18, 22], f: 2, t: [0, 0, 8] }),
      dive:   P({ w: [.150, .60, -.120], a: [16, 9, -8], s: [.30, .10, -.40], c: [5, 3, 5, 9], f: 3, t: [-6, 0, 4], e: [0, 0] }),
      catch:  P({ w: [.210, .53, -.235], a: [40, 6, -10], s: [.32, .04, -.46], c: [2, 0, 2, 6], f: 4, t: [-6, 0, 4], e: [.3, .6] }),
      push:   P({ w: [.250, .46, -.330], a: [46, 8, -10], s: [.34, 0, -.50], c: [0, 0, 0, 4], f: 4, t: [-6, 0, 4], e: [.6, 1] })
    };
    /* The two swings. The first key is wherever the hand happens to be; after `out` seconds the hand drifts back to the live pose. */
    this.SW = {
      slap: { at: .070, out: .165, end: .45, keys: [
        [.034, P({ w: [.245, .47, .000], a: [94, -20, -14], s: [.36, .02, -.32], p: [.80, -.20, -.50], c: [8, 6, 9, 14], f: 4, t: [-10, -4, 0], e: [.5, .3] })],
        [.070, P({ w: [.036, .585, -.060], a: [66, 14, 6], s: [.27, .14, -.34], p: [.70, -.15, -.65], c: [4, 2, 4, 8], f: 4, t: [-8, -2, 0], e: [0, 0] })],
        [.105, P({ w: [-.055, .620, -.110], a: [30, 30, 12], s: [.22, .18, -.36], p: [.65, -.10, -.70], c: [10, 9, 11, 15], f: 2, t: [0, 0, 4], e: [0, 0] })],
        [.170, P({ w: [-.115, .540, -.235], a: [-8, 44, 20], s: [.20, .12, -.42], p: [.60, -.10, -.75], c: [20, 22, 25, 30], t: [4, 6, 12], e: [0, .4] })],
        [.270, P({ w: [.060, .450, -.330], a: [-10, 34, 34], s: [.26, .02, -.46], c: [26, 30, 34, 40], t: [6, 8, 16], e: [.3, 1] })]] },
      scoop: { at: .100, out: .185, end: .48, keys: [
        [.045, P({ w: [.165, .47, -.300], a: [-14, 12, 128], s: [.32, .02, -.44], p: [.70, -.10, -.60], c: [14, 14, 16, 20], f: 1, t: [-6, 0, 4], e: [0, .5] })],
        [.100, P({ w: [.030, .575, -.170], a: [14, 8, 176], s: [.26, .12, -.42], p: [.65, 0, -.70], c: [10, 9, 11, 15], f: 3, t: [-8, 0, 2], e: [0, 0] })],
        [.150, P({ w: [-.005, .600, -.060], a: [40, 8, 184], s: [.24, .14, -.38], p: [.65, 0, -.70], c: [8, 8, 10, 14], f: 3, t: [-8, 0, 2], e: [0, 0] })],
        [.215, P({ w: [.070, .530, -.030], a: [58, 0, 172], s: [.28, .08, -.36], p: [.70, -.1, -.65], c: [16, 18, 20, 26], f: 1, t: [0, 0, 8], e: [0, 0] })],
        [.330, P({ w: [.270, .450, -.190], a: [34, 4, 110], s: [.34, 0, -.40], c: [24, 28, 32, 38], t: [6, 8, 16], e: [.8, .8] })]] }
    };
    const n = this.P.rest.length;
    this.N = n;
    this.base = [new Float64Array(n), new Float64Array(n)];
    this.now = [new Float64Array(n), new Float64Array(n)];
    this.keys = Array.from({ length: 6 }, () => new Float64Array(n));   // the swing being played
    this.tmp = new Float64Array(n); this.tmp2 = new Float64Array(n);
  }

  reset() {
    this.swing = null; this.swingT = 9;
    this.wCharge = this.wRun = this.wBoost = this.wDive = this.wUp = 0;
    this.lastCharge = 0; this.lastDive = this.lastUp = 0;
    this.phase = 0; this.clock = 0; this.on = 0; this.step = 1;
    this.lagX = this.lagZ = this.lagR = 0; this.lift = 0; this.dip = this.dipV = 0;
    this.air = false; this.fallV = 0;
    this.now[0].set(this.P.rest); this.now[1].set(this.P.restL);
    this.state = 'Idle';
  }

  hit(kind) {
    const w = this.swing = this.SW[kind === 'scoop' ? 'scoop' : 'slap'], K = this.keys;
    this.swingT = 0;
    // The first key is wherever the hand is now; each key turns the short way from the one before it.
    for (let i = 0; i <= w.keys.length; i++) {
      K[i].set(i ? w.keys[i - 1][1] : this.now[0]);
      if (i && this.dot(K[i - 1], K[i]) < 0) for (let n = 3; n < 7; n++) K[i][n] *= -1;
    }
  }

  dot(a, b) { return a[3] * b[3] + a[4] * b[4] + a[5] * b[5] + a[6] * b[6]; }
  unit(a) { const l = Math.sqrt(this.dot(a, a)) || 1; a[3] /= l; a[4] /= l; a[5] /= l; a[6] /= l; }

  /* blend b into a; hand angles are a quaternion at 3..6, `sg` picks the way round */
  mix(a, b, k, sg = this.dot(a, b) < 0 ? -1 : 1) {
    if (k <= 0) return a;
    for (let i = 0; i < this.N; i++) a[i] += ((i > 2 && i < 7 ? sg * b[i] : b[i]) - a[i]) * k;
    this.unit(a);
    return a;
  }

  /* smooth curve through the swing keys, without overshoot */
  curve(t, out) {
    const T = this.swing.keys, K = this.keys, m = T.length, time = i => i ? T[i - 1][0] : 0;
    if (t >= time(m)) { out.set(K[m]); return out; }
    let i = 0; while (i < m - 1 && time(i + 1) <= t) i++;
    const t0 = time(i), h = time(i + 1) - t0, x = (t - t0) / h, x2 = x * x, x3 = x2 * x;
    const a = K[i], b = K[i + 1], z = i ? K[i - 1] : null, c = i + 2 <= m ? K[i + 2] : null, hz = i ? t0 - time(i - 1) : 0, hc = c ? time(i + 2) - time(i + 1) : 0;
    const slope = (d0, d1, h0, h1) => { if (d0 * d1 <= 0) return 0; const v = (d0 * h1 + d1 * h0) / (h0 + h1); return Math.sign(v) * Math.min(Math.abs(v), 3 * Math.abs(d0), 3 * Math.abs(d1)); };
    for (let n = 0; n < this.N; n++) {
      const d1 = (b[n] - a[n]) / h;
      const m0 = z ? slope((a[n] - z[n]) / hz, d1, hz, h) : d1 * .6;      // leaves the start pose at once: an explosive start
      const m1 = c ? slope(d1, (c[n] - b[n]) / hc, h, hc) : 0;
      out[n] = (2 * x3 - 3 * x2 + 1) * a[n] + (x3 - 2 * x2 + x) * h * m0 + (3 * x2 - 2 * x3) * b[n] + (x3 - x2) * h * m1;
    }
    this.unit(out);
    return out;
  }

  /* s: { speed, boosting, onGround, vy, charging, charge, diveT, upT, pitch, yawRate, pitchRate } */
  update(dt, s) {
    dt = Math.min(dt, .1);
    const P = this.P, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
    const go = (v, goal, sec) => v + clamp(goal - v, -dt / sec, dt / sec), near = r => 1 - Math.exp(-dt * r);
    const diving = s.diveT >= 0, rising = s.upT >= 0, speed = diving || rising ? 0 : (s.speed || 0);
    this.clock += dt;

    // --- how much of each layer is on ---
    const grounded = s.onGround ? 1 : 0;
    this.wRun = go(this.wRun, speed > .2 ? clamp(speed / 5.4, .25, 1) : 0, .16);
    this.wBoost = go(this.wBoost, speed > .2 && s.boosting ? 1 : 0, .18);
    this.step = go(this.step, grounded, .10);                    // no footsteps in the air
    this.wCharge = go(this.wCharge, s.charging ? 1 : 0, s.charging ? .11 : .20);
    this.wDive = go(this.wDive, diving ? 1 : 0, diving ? .085 : .12);
    this.wUp = go(this.wUp, rising ? 1 : 0, rising ? .08 : .16);
    if (s.charging) this.lastCharge = s.charge || 0;
    if (diving) this.lastDive = s.diveT;
    if (rising) this.lastUp = s.upT;
    this.phase = (this.phase + dt * (speed / 5.4) / .40 * (s.boosting ? .75 : 1)) % 1;

    // --- live pose of each hand ---
    const c = this.lastCharge, k = 1 - (1 - c) * (1 - c), wc = ease(this.wCharge), wr = ease(this.wRun);
    for (let i = 0; i < 2; i++) {
      const b = this.base[i], L = i === 1;
      b.set(L ? P.restL : P.rest);
      this.mix(b, L ? P.runL : P.run, wr);
      if (wc > 0) {
        this.tmp.set(L ? P.chL : P.ch0);
        if (!L) this.mix(this.tmp, P.ch1, k);
        this.mix(b, this.tmp, wc);
      }
      if (this.wDive > 0) {                                           // reach out, then hands down for the landing
        this.tmp.set(P.dive);
        const r = ease(this.lastDive / .30);
        this.tmp[1] += .035 * r; this.tmp[2] += L ? -.012 : .008;
        this.mix(this.tmp, P.catch, ease((this.lastDive - .36) / .17));
        this.mix(b, this.tmp, ease(this.wDive));
      }
      if (this.wUp > 0) {                                             // push the floor away
        this.tmp.set(P.catch);
        this.mix(this.tmp, P.push, ease(this.lastUp / .20));
        this.mix(this.tmp, L ? P.restL : P.rest, ease((this.lastUp - .20) / .24));
        this.mix(b, this.tmp, ease(this.wUp));
      }
      this.now[i].set(b);
    }

    // --- the swing runs on top and hands over to the live pose ---
    this.swingT += dt;
    let on = 0;
    if (this.swing) {
      const w = this.swing, t = this.swingT;
      if (t >= w.end) this.swing = null;
      else {
        const last = this.keys[w.keys.length], sg = this.dot(this.now[0], last) < 0 ? -1 : 1;     // unwind the way the last key points
        this.curve(t, this.tmp2);
        on = 1 - ease((t - w.out) / (w.end - w.out));
        this.mix(this.now[0], this.tmp2, on, sg);
      }
    }
    this.on = go(this.on, on, .035);                                  // the small extras below fade out, they never switch off
    this.state = on > 0 ? (this.swing === this.SW.scoop ? 'Scoop' : 'Slap') : diving ? 'Dive' : rising ? 'GetUp' : s.charging ? 'Charge' : speed > .2 ? 'Run' : 'Idle';

    // --- small extra motion: weight of the hands against turning, jumping and landing ---
    this.lagX += (clamp((s.yawRate || 0) * .0085, -.042, .042) - this.lagX) * near(13);
    this.lagZ += (clamp(-(s.pitchRate || 0) * .0075, -.032, .032) - this.lagZ) * near(13);
    this.lift += ((grounded || diving ? 0 : clamp(-(s.vy || 0) * .0062, -.030, .036)) - this.lift) * near(11);
    if (!s.onGround) { this.air = true; this.fallV = Math.min(this.fallV, s.vy || 0); }
    else if (this.air) { this.air = false; if (!diving) this.dipV -= clamp(-this.fallV * .085, 0, .62); this.fallV = 0; }
    for (let n = Math.max(1, Math.ceil(dt * 240)), h = dt / n; n > 0; n--) { this.dipV += (-this.dip * 420 - this.dipV * 30) * h; this.dip += this.dipV * h; }
  }

  /* write one arm into the skeleton */
  arm(i, tanV, tanH) {
    const { v, q, Y, Z } = this._, o = this.now[i], S = this.side[i], sg = S.s, calm = i === 0 ? 1 - .85 * this.on : 1, D = Math.PI / 180;
    // running: hands pump in turn, twice as many little bounces as strides; standing still there is only breath
    const ph = (this.phase + (i ? .5 : 0)) * Math.PI * 2, run = this.wRun * this.step * calm * (1 - .55 * this.wCharge) * (1 - this.wDive), big = 1 + .75 * this.wBoost;
    const swing = Math.sin(ph) * run * big, hop = Math.cos(ph * 2) * run;
    const shake = clampTop(this.lastCharge) * this.wCharge * calm * (i ? 0 : 1), tm = this.clock * 6.2832;
    const breath = Math.sin(this.clock * 1.9 + i) * .0026 * (1 - run);
    const w = v[0].set(
      o[0] - .012 * swing * (1 - .4 * i) + shake * .0032 * Math.sin(tm * 15.3) + this.lagX * sg * calm,
      o[1] + .034 * swing,
      o[2] + .0155 * swing + .0055 * hop * big + breath + shake * .0028 * Math.sin(tm * 18.1 + 1) + (this.lagZ + this.lift + this.dip) * calm);
    const h = q[0].set(o[3], o[4], o[5], o[6]);
    if (run) h.premultiply(q[1].setFromAxisAngle(v[7].set(1, 0, 0), swing * 7 * D));
    if (this.lagX) h.premultiply(q[1].setFromAxisAngle(Z, -this.lagX * sg * 2.2 * calm));

    // keep the pose attached to the edges of this screen shape (numbers were written for 16:9)
    const dx = o[21] * (tanH - .867) * (tanH > .867 ? .72 : .80), dz = -o[22] * (tanV - .4877);
    w.x += dx * w.y; w.z += dz * w.y;
    const sh = v[1].set(o[7] + dx * w.y, o[8], o[9] + dz * w.y + (this.dip + this.lift) * .5 * calm);
    sh.z = Math.min(sh.z, -(Math.max(0, sh.y) * tanV + .16));         // the end of the sleeve always stays below the screen

    // two-bone arm: the shoulder follows when the hand reaches further than the arm is long
    const L1 = this.L1, L2 = this.L2, d = v[2].subVectors(w, sh), max = (L1 + L2) * .985;
    let len = d.length();
    if (len > max) { sh.addScaledVector(d, (len - max) / len); d.subVectors(w, sh); len = max; }
    d.multiplyScalar(1 / len);
    const pole = v[3].set(o[10], o[11], o[12]); pole.addScaledVector(d, -pole.dot(d)).normalize();
    const a = (L1 * L1 - L2 * L2 + len * len) / (2 * len), e = Math.sqrt(Math.max(0, L1 * L1 - a * a));
    const el = v[4].copy(sh).addScaledVector(d, a).addScaledVector(pole, e);
    const qa = q[2].setFromUnitVectors(Y, v[5].subVectors(el, sh).normalize());
    const df = v[5].subVectors(w, el).normalize();
    const qf = q[3].setFromUnitVectors(v[6].copy(Y).applyQuaternion(h), df).multiply(h);     // the forearm turns with the hand, the wrist only bends
    this.wrist = this.wrist || [0, 0]; this.wrist[i] = v[6].angleTo(df) / D;

    // local rotations; the left arm is the mirror image
    const put = (bone, qq) => { bone.quaternion.copy(qq); if (sg < 0) { bone.quaternion.y *= -1; bone.quaternion.z *= -1; } };
    S.arm.position.set(sh.x * sg, sh.y, sh.z);
    put(S.arm, qa);
    put(S.fore, q[4].copy(qa).conjugate().multiply(qf));
    put(S.hand, q[4].copy(qf).conjugate().multiply(h));
    const spread = [1, .33, -.33, -1];
    for (let f = 0; f < 4; f++) {
      const F = S.fingers[f], c = o[13 + f] * D;
      F.a.quaternion.setFromAxisAngle(F.axis, c).premultiply(q[4].setFromAxisAngle(Z, spread[f] * o[17] * D * sg));
      F.c.quaternion.setFromAxisAngle(F.axis, c * 1.15);
    }
    S.ta.quaternion.setFromAxisAngle(Z, -o[18] * D * sg).multiply(q[4].setFromAxisAngle(Y, -o[19] * D * sg));
    S.tb.quaternion.setFromAxisAngle(S.bend, o[20] * D);
    function clampTop(x) { x = (x - .72) / .28; return x > 0 ? x : 0; }
  }

  /* fits the arms to a screen shape; render() calls it, tests may too */
  layout(aspect) {
    const tanV = Math.max(.4877, .60 / aspect);
    this.cam.fov = 2 * Math.atan(tanV) * 180 / Math.PI;
    this.cam.aspect = aspect;
    this.cam.updateProjectionMatrix();
    this.arm(0, tanV, tanV * aspect);
    this.arm(1, tanV, tanV * aspect);
  }

  render(renderer, cam) {
    this.layout(cam.aspect);
    cam.getWorldQuaternion(this.holder.quaternion);
    this.cam.quaternion.copy(this.holder.quaternion);
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.scene, this.cam);
    renderer.autoClear = auto;
  }
}
