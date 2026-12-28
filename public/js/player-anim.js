/* Balloon Up! - player model + animation controller (three.js r128).
   Every clip is split into a lower-body and an upper-body half, so a player can
   charge and slap with the arms while the legs keep running or jumping.
   Feed it the same values the game already keeps for each player. */
class PlayerAnim {
  /* gltf: the parsed player.glb. Each player gets a copy that shares the
     geometry but owns its bones and its colours. */
  constructor(gltf) {
    this.root = new THREE.Group();
    this.model = PlayerAnim.copy(gltf.scene);
    this.root.add(this.model);
    this.own = [];                                   // materials that belong to this player only
    const mats = {};
    this.model.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      // The file ships without normals (facets come from flat shading), but r128 needs them to receive shadows
      if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
      o.frustumCulled = false;                       // the skeleton moves far from the rest box
      const n = o.material.name;
      if (!mats[n]) { mats[n] = o.material.clone(); this.own.push(mats[n]); }
      o.material = mats[n];
    });
    /* The clothes: in the file every choice is a part of its own. What he wears is sewn together into one mesh for each
       material, because a mesh for every part would be twice as much work for the graphics card. */
    this.pieces = [];                                // { part, geometry, material }, part is null for what everybody has
    const names = Object.keys(PlayerAnim.LOOKS).flatMap(g => PlayerAnim.LOOKS[g].map(n => PlayerAnim.PART[g] + '_' + n)), loose = [];
    this.model.traverse(o => {
      if (!o.isMesh) return;
      let part = null;
      for (let q = o; q && q !== this.model; q = q.parent) if (names.includes(q.name)) part = q.name;
      this.pieces.push({ part, geometry: o.geometry, material: o.material });
      loose.push(o);
    });
    this.worn = this.own.map(material => {
      const like = loose.find(o => o.material === material), mesh = new THREE.SkinnedMesh(like.geometry, material);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.bind(like.skeleton, like.bindMatrix);
      return mesh;
    });
    loose.forEach(o => o.parent.remove(o));
    this.model.add(...this.worn);
    this.wear();
    this.shirt = mats.Shirt;
    this.hair = mats.Hair;
    this.hairHex = this.hair ? this.hair.color.clone().convertLinearToSRGB().getHex() : 0;
    this.shirtHex = 0xffffff;
    this.srgb = true;
    this.ghosted = false;

    this.mixer = new THREE.AnimationMixer(this.model);
    this.clips = {};
    const halves = gltf.halves || (gltf.halves = PlayerAnim.split(gltf.animations));
    for (const h of halves) {
      const part = clip => { const a = this.mixer.clipAction(clip); a.play(); a.weight = 0; return a; };
      this.clips[h.name] = { lo: part(h.lo), up: part(h.up), dur: h.dur };
    }
    /* from the floor up; used to twist the hips and tilt the head after the clips have played */
    this.chain = ['root', 'hips', 'spine', 'chest', 'head'].map(n => this.model.getObjectByName(n));
    this.clean = this.chain.map(b => b.quaternion.clone());     // the pose as the clips left it
    this.reset();
  }

  reset() {
    this.base = { Idle: 1, Run: 0, Boost: 0, Jump: 0, Fall: 0, Land: 0, Dive: 0, GetUp: 0 };
    this.over = { None: 1, Charge: 0, Slap: 0, Scoop: 0 };
    this.idleT = this.stride = this.fallT = 0;
    this.jumpT = this.landT = this.swingT = 9;
    this.swing = 'Slap';
    this.stand = 1;
    this.turn = this.nod = 0;
    this.wasAir = false;
    this.state = 'Idle';
  }

  /* What there is to choose from. The first of each is what somebody wears who hasn't chosen anything. */
  static fit(look) {
    const out = {};
    for (const g in PlayerAnim.LOOKS) out[g] = look && PlayerAnim.LOOKS[g].includes(look[g]) ? look[g] : PlayerAnim.LOOKS[g][0];
    return out;
  }
  wear(look) {
    this.look = PlayerAnim.fit(look);
    const on = Object.keys(this.look).map(g => PlayerAnim.PART[g] + '_' + this.look[g]);
    for (const mesh of this.worn) {
      const list = this.pieces.filter(p => p.material === mesh.material && (!p.part || on.includes(p.part)));
      mesh.visible = list.length > 0;                // a bald man has no hair to draw
      if (list.length) mesh.geometry = PlayerAnim.sew(list);
    }
  }
  /* Several parts as one geometry. All the parts hang on the same bones, and all the players share the result. */
  static sew(list) {
    const key = list.map(p => p.geometry.uuid).join(' '), done = PlayerAnim.sewn.get(key);
    if (done) return done;
    const out = new THREE.BufferGeometry(), all = list.map(p => p.geometry), index = [];
    for (const name in all[0].attributes) {
      const first = all[0].attributes[name], array = new first.array.constructor(all.reduce((n, g) => n + g.attributes[name].array.length, 0));
      let at = 0;
      for (const g of all) { array.set(g.attributes[name].array, at); at += g.attributes[name].array.length; }
      out.setAttribute(name, new THREE.BufferAttribute(array, first.itemSize, first.normalized));
    }
    let from = 0;
    for (const g of all) { for (const i of g.index.array) index.push(i + from); from += g.attributes.position.count; }
    out.setIndex(index);
    out.userData.parts = list.map(p => p.part).filter(Boolean);
    PlayerAnim.sewn.set(key, out);
    return out;
  }

  /* A skinned model can't be cloned with .clone(): the copy would keep the original's bones */
  static copy(source) {
    const twin = source.clone(), map = new Map();
    (function pair(a, b) { map.set(a, b); a.children.forEach((c, i) => pair(c, b.children[i])); })(source, twin);
    let bones = null, rig = null;
    source.traverse(o => {
      if (!o.isSkinnedMesh) return;
      // shirt, body and hair hang on the same bones, so one skeleton serves them all
      if (!rig || bones.length !== o.skeleton.bones.length || bones.some((b, i) => b !== o.skeleton.bones[i])) {
        bones = o.skeleton.bones;
        rig = new THREE.Skeleton(bones.map(b => map.get(b)), o.skeleton.boneInverses.map(m => m.clone()));
      }
      map.get(o).bind(rig, o.bindMatrix);
    });
    return twin;
  }

  static split(animations) {
    const lower = t => /^(root|hips|leg_|shin_|foot_|toe_)/.test(t.name);
    return animations.map(c => ({
      name: c.name, dur: c.duration,
      lo: new THREE.AnimationClip(c.name + '_lo', c.duration, c.tracks.filter(lower)),
      up: new THREE.AnimationClip(c.name + '_up', c.duration, c.tracks.filter(t => !lower(t)))
    }));
  }

  /* srgb: does the renderer output sRGB (new maps) or raw values (maps that still use the old look)? */
  setLook(srgb) { this.srgb = srgb; this.setColor(this.shirtHex); this.setHair(this.hairHex); }
  setColor(hex) {
    this.shirtHex = hex;
    this.shirt.color.set(hex);
    if (this.srgb) this.shirt.color.convertSRGBToLinear();
  }
  setHair(hex) {
    if (!this.hair) return;
    this.hairHex = hex;
    this.hair.color.set(hex);
    if (this.srgb) this.hair.color.convertSRGBToLinear();
  }
  /* In first person my own body isn't drawn, but it still throws its shadow on the room */
  ghost(on) {
    if (this.ghosted === on) return;
    this.ghosted = on;
    for (const m of this.own) { m.colorWrite = !on; m.depthWrite = !on; }
  }

  hit(kind) { this.swing = kind === 'scoop' ? 'Scoop' : 'Slap'; this.swingT = 0; }

  /* s: { speed, side, pitch, boosting, onGround, vy, charging, charge (0-1), diveT, upT }
     side: angle between where the player faces and where he travels (radians, + is to his left)
     diveT / upT: seconds since the dive / the get-up started, -1 when off */
  update(dt, s) {
    const RUN = 5.4, diving = s.diveT >= 0, rising = s.upT >= 0, moving = s.speed > 0.2;
    // --- what the legs are doing ---
    if (!s.onGround && !this.wasAir) { this.jumpT = 0; this.fallT = 0; }
    if (s.onGround && this.wasAir && !diving) this.landT = 0;
    this.wasAir = !s.onGround;
    let b;
    if (diving) b = 'Dive';
    else if (rising) b = 'GetUp';
    else if (!s.onGround) b = s.vy > 0 ? 'Jump' : 'Fall';
    else if (!moving && this.landT < this.clips.Land.dur) b = 'Land';
    else b = moving ? (s.boosting ? 'Boost' : 'Run') : 'Idle';
    const fade = { Idle: .14, Run: .10, Boost: .12, Jump: .05, Fall: .16, Land: .06, Dive: .05, GetUp: .03 }[b];
    const soft = moving && s.onGround && this.landT < .13 && !diving;    // landing on the run: just a dip
    let sum = 0;
    for (const k in this.base) {
      let goal = k === b ? 1 : 0;
      if (soft) goal = k === b ? .55 : (k === 'Land' ? .45 : 0);
      const w = this.base[k], m = dt / fade;
      this.base[k] = w + Math.max(-m, Math.min(m, goal - w));
      sum += this.base[k];
    }
    // --- what the arms are doing ---
    this.swingT += dt;
    const long = this.clips[this.swing].dur * .80;
    let o = 'None';
    if (!diving && !rising) {
      if (this.swingT < (moving ? .36 : long)) o = this.swing;
      else if (s.charging) o = 'Charge';
    }
    const quick = { None: .15, Charge: .10, Slap: .035, Scoop: .06 }[o];
    let os = 0;
    for (const k in this.over) {
      const goal = k === o ? 1 : 0, w = this.over[k], m = dt / quick;
      this.over[k] = w + Math.max(-m, Math.min(m, goal - w));
      os += this.over[k];
    }
    const still = (b === 'Idle' || b === 'Land') ? 1 : 0, sm = dt / .12;
    this.stand += Math.max(-sm, Math.min(sm, still - this.stand));
    // --- which way the hips point: sideways up to a point, past that he runs backwards ---
    let turn = moving && s.onGround && !diving && !rising ? s.side || 0 : 0, way = 1;
    if (Math.abs(turn) > 1.9) { way = -1; turn -= Math.sign(turn) * Math.PI; }
    turn = Math.max(-1.2, Math.min(1.2, turn));
    this.turn += (turn - this.turn) * (1 - Math.exp(-dt * 14));
    const nod = diving || rising ? 0 : s.pitch || 0;
    this.nod += (nod - this.nod) * (1 - Math.exp(-dt * 18));
    // --- clocks ---
    this.idleT += dt; this.jumpT += dt; this.fallT += dt; this.landT += dt;
    if (moving && !diving) {
      this.stride += way * dt * (s.speed / RUN) / this.clips.Run.dur * (s.boosting ? .75 : 1);
      this.stride -= Math.floor(this.stride);
    }
    const time = {
      Idle: this.idleT, Run: this.stride * this.clips.Run.dur, Boost: this.stride * this.clips.Boost.dur,
      Jump: this.jumpT, Fall: this.fallT, Land: this.landT, Dive: diving ? s.diveT : 9, GetUp: rising ? s.upT : 9,
      Charge: s.charging ? s.charge * this.clips.Charge.dur : this.lastCharge || 0, Slap: this.swingT, Scoop: this.swingT
    };
    if (s.charging) this.lastCharge = time.Charge;
    const arms = 1 - this.over.None / os;
    for (const k in this.clips) {
      const c = this.clips[k], loops = k === 'Idle' || k === 'Fall';
      const t = loops ? time[k] % c.dur : Math.min(time[k], c.dur - 1e-4);
      c.lo.time = c.up.time = t;
      if (k in this.base) {
        const w = this.base[k] / sum;
        c.lo.weight = w * (1 - arms * this.stand);
        c.up.weight = w * (1 - arms);
      } else {
        const w = this.over[k] / os;
        c.lo.weight = w * this.stand;
        c.up.weight = w;
      }
    }
    // The mixer skips anything that didn't change, so last step's twist has to be undone by hand
    this.chain.forEach((b, i) => b.quaternion.copy(this.clean[i]));
    this.mixer.update(0);
    this.chain.forEach((b, i) => this.clean[i].copy(b.quaternion));
    this.aim(this.turn, this.nod);
    this.state = o !== 'None' ? o : b;
  }

  /* The legs follow the way he travels while the chest and the head keep facing the aim */
  aim(turn, nod) {
    if (Math.abs(turn) < 1e-3 && Math.abs(nod) < 1e-3) return;
    const { P, Pi, Y, X, UP, SIDE } = PlayerAnim.tmp, yaw = PlayerAnim.YAW, tilt = PlayerAnim.TILT;
    P.identity();
    for (let i = 0; i < this.chain.length; i++) {
      const q = this.chain[i].quaternion;
      Y.setFromAxisAngle(UP, yaw[i] * turn);
      X.setFromAxisAngle(SIDE, -tilt[i] * nod).multiply(Y);     // in the space of the whole character
      Pi.copy(P).invert();
      q.premultiply(P).premultiply(X).premultiply(Pi);
      P.multiply(q);
    }
  }
}
PlayerAnim.sewn = new Map();
PlayerAnim.PART = { hair: 'Hair', top: 'Top', legs: 'Legs', feet: 'Feet' };             // how the parts are called in player.glb
PlayerAnim.LOOKS = { hair: ['curls', 'quiff', 'buzz', 'bald'], top: ['shirt', 'tank'], legs: ['long', 'short'], feet: ['shoes', 'sandals'] };
PlayerAnim.YAW = [1, 0, -.36, -.36, -.28];                       // root, hips, spine, chest, head: adds up to 0 at the head
PlayerAnim.TILT = [0, 0, .10, .14, .50];                         // looking up or down is mostly the head
PlayerAnim.tmp = {
  P: new THREE.Quaternion(), Pi: new THREE.Quaternion(), X: new THREE.Quaternion(), Y: new THREE.Quaternion(),
  UP: new THREE.Vector3(0, 1, 0), SIDE: new THREE.Vector3(1, 0, 0)
};
