/* Balloon Up! - the art layer.
   Loads the models made in Blender and dresses the running game with them: players,
   balloon, room, light and the hands you see in first person. The rules, the physics
   and the colliders all stay in index.html. If a model can't be loaded the game keeps
   its original look, so it always starts and plays. */
const ART = (() => {
  const model = {};                       // parsed .glb files by name
  const art = {
    ok: false,                            // true once every model is in place
    srgb: false,                          // colour space of the map we're in
    look: 'night'
  };

  /* ---------- light and colour of each look ----------
     night: the original look, still used by maps that haven't been rebuilt yet.
     day:   the new look. Colours are handled in linear space and shown as sRGB.
            Every finished map brings its own light, see rooms below. */
  const NIGHT = { srgb: false, bg: 0x1a1626, fog: [20, 60],
                  hemi: [0xffe0b3, 0x5a3d26, 0.5], hand: [0xffe0b3, 0x5a3d26, 0.72], sun: [0xffc98a, 0.62, [0, 8, 1]] };
  const BALLOON = 0xf2476a;
  const dayLook = light => ({
    srgb: true, bg: light.background, fog: light.fog,
    hemi: [light.hemi.sky, light.hemi.ground, light.hemi.intensity], hand: light.hand,
    sun: [light.sun.color, light.sun.intensity, light.sun.dir]
  });
  let L = NIGHT;                          // the look we're in
  /* A colour as the current look needs it */
  art.color = (target, hex) => {
    target.set(hex);
    if (art.srgb) target.convertSRGBToLinear();
    return target;
  };
  art.tint = hex => art.color(new THREE.Color(), hex);

  let sun = null;
  function aimSun(dir) {
    if (!sun) {
      sun = new THREE.DirectionalLight(0xffffff, 0);
      scene.add(sun, sun.target);
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.normalBias = 0.03;
      sun.shadow.bias = -0.0006;
    }
    sun.position.set(dir[0], dir[1], dir[2]).setLength(24);
    // The shadow camera is fitted around the room, so no shadow detail is wasted outside it
    sun.updateMatrixWorld();
    const view = new THREE.Matrix4().lookAt(sun.position, sun.target.position, new THREE.Vector3(0, 1, 0));
    view.setPosition(sun.position).invert();
    const box = new THREE.Box3(), p = new THREE.Vector3();
    for (const x of [-ROOM.w / 2, ROOM.w / 2]) for (const y of [0, 8]) for (const z of [-ROOM.d / 2, ROOM.d / 2])
      box.expandByPoint(p.set(x, y, z).applyMatrix4(view));
    const c = sun.shadow.camera;
    c.left = box.min.x; c.right = box.max.x; c.bottom = box.min.y; c.top = box.max.y;
    c.near = Math.max(0.5, -box.max.z - 1); c.far = -box.min.z + 1;
    c.updateProjectionMatrix();
  }

  /* Called by buildMap before the map is built */
  art.enter = key => {
    const day = art.has(key);
    L = day ? dayLook(rooms[key].light) : NIGHT;
    art.look = day ? 'day' : 'night';
    art.srgb = L.srgb;
    renderer.outputEncoding = L.srgb ? THREE.sRGBEncoding : THREE.LinearEncoding;
    scene.background.set(L.bg);              // neither of these goes through the colour conversion
    scene.fog.color.set(L.bg);
    scene.fog.near = L.fog[0]; scene.fog.far = L.fog[1];

    aimSun(L.sun[2]);
    ambient.visible = lamp.visible = windowLight.visible = tvGlow.visible = !day;
    art.color(hemi.color, L.hemi[0]); art.color(hemi.groundColor, L.hemi[1]); hemi.intensity = L.hemi[2];
    sun.visible = day;
    if (day) { sun.color.set(L.sun[0]); sun.intensity = L.sun[1]; }      // tuned with the room as it is, unconverted
    art.shadows(settings.shadows, settings.quality);

    repaint();
    players.forEach(pl => { if (pl.rig) pl.rig.setLook(art.srgb); });
    Object.values(hands).forEach(dressHand);
    if (balloon.material.name === 'Balloon') {
      art.color(balloon.material.color, BALLOON);
      balloon.material.emissive.set(day ? 0 : 0x5a1020);          // the old maps are dim, so it glows a little there
    }
    trail.forEach(t => art.color(t.mesh.material.color, BALLOON));
    if (string) art.color(string.material.color, 0xfff1d6);
  };
  art.shadows = (on, quality) => {
    lamp.castShadow = on;
    if (!sun) return;
    sun.castShadow = on;
    const size = quality === 'low' ? 1024 : 2048;
    if (sun.shadow.mapSize.x !== size) {
      sun.shadow.mapSize.set(size, size);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    }
  };

  /* The same model has to look right in both looks, so its vertex colours exist in two forms */
  const painted = new Set();
  function twoTone(root) {
    root.traverse(o => {
      const g = o.geometry, a = g && g.attributes.color;
      if (!a || g.userData.lin) return;
      const max = a.array instanceof Uint8Array ? 255 : a.array instanceof Uint16Array ? 65535 : 1;
      const raw = new Uint8Array(a.count * a.itemSize);
      for (let i = 0; i < raw.length; i++) {
        const v = a.isInterleavedBufferAttribute ? a.data.array[Math.floor(i / a.itemSize) * a.data.stride + a.offset + i % a.itemSize] / max : a.array[i] / max;
        const alpha = a.itemSize === 4 && i % 4 === 3;
        raw[i] = Math.round(255 * (alpha ? v : v <= .0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - .055));
      }
      g.userData.lin = a;
      g.userData.raw = new THREE.BufferAttribute(raw, a.itemSize, true);
      painted.add(g);
    });
  }
  function repaint() { painted.forEach(g => g.setAttribute('color', art.srgb ? g.userData.lin : g.userData.raw)); }

  /* ---------- loading ---------- */
  function load(name, url) {
    return new Promise((done, fail) => new THREE.GLTFLoader().load(url, g => { model[name] = g; done(g); }, undefined, fail));
  }
  function loadLight(url) {
    return new Promise((done, fail) => new THREE.TextureLoader().load(url, t => {
      t.flipY = false;
      t.encoding = THREE.sRGBEncoding;
      done(t);
    }, undefined, fail));
  }
  /* A model for somebody else, coloured for both looks */
  art.model = url => load(url, url).then(g => { twoTone(g.scene); repaint(); return g; });
  /* Each model stands on its own: whatever arrives is used, whatever doesn't falls back */
  function tryLoad(what) { return what.then(() => true, err => { console.warn('Balloon Up: a model is missing, using the original look for it.', err && err.message || err); return false; }); }

  /* ---------- maps ----------
     A finished map is two files in public/models: <key>.glb and <key>_light.jpg. The light it was
     baked with and its loading-screen camera travel inside the .glb, so a new map needs no code here:
     put `art: true` in its line in MAPS. Until its files arrive the map shows its original look. */
  const rooms = {};                       // by map key: { shell, room, extra, glow, light }
  const asked = {};
  art.has = key => !!rooms[key];
  art.preview = key => art.has(key) ? rooms[key].light.preview : null;
  art.prepare = key => {
    if (!MAPS[key] || !MAPS[key].art || !THREE.GLTFLoader) return Promise.resolve(false);
    if (!asked[key]) asked[key] = tryLoad(Promise.all([load(key, 'models/' + key + '.glb'), loadLight('models/' + key + '_light.jpg')])
      .then(([g, t]) => { rooms[key] = dressRoom(g, t); }))
      .then(ok => {
        if (ok && currentMapKey === key) redress();
        return ok;
      });
    return asked[key];
  };
  /* Rebuild the world we're standing in with what has arrived, even if a match has already begun */
  function redress() {
    buildMap(currentMapKey);
    extraMeshes.forEach(m => { m.visible = extrasEnabled; });
  }
  art.redress = redress;
  /* The colliders were already placed by the map's own builder in index.html */
  art.addMap = key => {
    const r = rooms[key];
    [r.shell, r.room, r.extra, r.glow].forEach(m => {
      if (!m) return;
      m.userData.shared = true;                                  // clearMap must not free the model itself
      scene.add(m); trackMap(m);
    });
    if (r.extra) extraMeshes.push(r.extra);
  };

  art.start = () => {
    if (!THREE.GLTFLoader || typeof PlayerAnim === 'undefined') { art.ready = Promise.resolve(false); return; }
    art.ready = Promise.all([
      tryLoad(load('player', 'models/player.glb').then(g => { twoTone(g.scene); players.forEach(dressPlayer); })),
      tryLoad(load('elements', 'models/elements.glb').then(g => { twoTone(g.scene); dressBalloon(); })),
      tryLoad(load('hand', 'models/hand.glb')),
      art.prepare(currentMapKey)
    ]).then(got => {
      art.ok = got.every(Boolean);
      redress();
      // The other finished maps come in one by one in the background, so they're here before they're picked
      Object.keys(MAPS).reduce((before, key) => before.then(() => art.prepare(key)), Promise.resolve());
      return art.ok;
    });
  };

  /* ---------- players ---------- */
  function dressPlayer(pl) {
    const was = pl.body.userData.colorMat.color.getHex();
    pl.rig = new PlayerAnim(model.player);
    pl.rig.root.rotation.y = Math.PI;                 // the model looks along +Z, the game walks along -Z
    pl.body.clear();
    pl.body.rotation.x = 0;
    pl.body.add(pl.rig.root);
    pl.body.userData = { colorMat: { color: { setHex: h => pl.rig.setColor(h), getHex: () => pl.rig.shirtHex } } };
    pl.rig.setColor(was);
    pl.move = { x: pl.pos.x, y: pl.pos.y, z: pl.pos.z, vx: 0, vz: 0, vy: 0, seen: 0 };
  }
  /* Another copy of the player, for the picture behind the menus, the closet and the portraits */
  art.hasPlayer = () => !!model.player;
  art.newPlayer = () => (model.player ? new PlayerAnim(model.player) : null);

  /* What the animation needs to know about a player, worked out from how he really moved.
     Reading it from the position works the same for me and for players on the network. */
  function motion(pl, dt) {
    const m = pl.move, dx = pl.pos.x - m.x, dy = pl.pos.y - m.y, dz = pl.pos.z - m.z;
    m.x = pl.pos.x; m.y = pl.pos.y; m.z = pl.pos.z;
    const jumped = Math.hypot(dx, dz) > 1.2;                      // put back in place for a new serve: not a run
    const k = 1 - Math.exp(-dt * 26), inv = dt > 0 ? 1 / dt : 0;
    m.vx += ((jumped ? 0 : dx * inv) - m.vx) * k;
    m.vz += ((jumped ? 0 : dz * inv) - m.vz) * k;
    const away = online && pl.num !== myNum, net = away && pl.net;
    const s = Math.sin(pl.yaw), c = Math.cos(pl.yaw);
    const ahead = -m.vx * s - m.vz * c, right = m.vx * c - m.vz * s;
    let vy = pl.vy, ground = pl.onGround, dive = pl.diveTimer > 0, up = pl.getUpTimer > 0;
    if (away) {
      m.vy += (dy * inv - m.vy) * k;
      vy = m.vy;
      ground = net ? !!net.g : Math.abs(m.vy) < .4;
      dive = !!net && net.dv === 1;
      up = !!net && net.dv === 2;
    }
    pl.diveClock = dive ? (pl.diveClock >= 0 ? pl.diveClock + dt : 0) : -1;
    pl.upClock = up ? (pl.upClock >= 0 ? pl.upClock + dt : 0) : -1;
    const speed = Math.hypot(ahead, right);
    return {
      speed: speed < .35 ? 0 : speed, side: Math.atan2(-right, ahead), pitch: pl.pitch || 0,
      boosting: away ? (net ? !!net.b : speed > PLAYER.speed * 1.35) : pl.boosting, onGround: ground, vy,
      charging: pl.charging, charge: pl.charge, diveT: pl.diveClock, upT: pl.upClock
    };
  }

  /* Every simulation step: move the bodies, the hands and the balloon's string */
  art.animate = dt => {
    players.forEach(pl => {
      if (!pl.rig || (online && !pl.active) || (!online && mode === 'free' && pl !== p1)) return;
      const s = pl.anim = motion(pl, dt);
      pl.rig.update(dt, s);
      const h = hands[pl.num];
      if (h) {
        s.yawRate = turnRate(h, 'yaw', pl.yaw, dt);
        s.pitchRate = turnRate(h, 'pitch', pl.pitch, dt);
        h.view.update(dt, s);
      }
    });
    updateString(dt);
    updateMark();
  };
  function turnRate(h, key, now, dt) {
    let d = now - (h[key] === undefined ? now : h[key]);
    h[key] = now;
    d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI;
    return dt > 0 ? d / dt : 0;
  }
  /* A swing starts the moment the button is let go, whether or not it meets the balloon */
  art.swing = (pl, kind) => {
    if (pl.rig) pl.rig.hit(kind);
    if (hands[pl.num]) hands[pl.num].view.hit(kind);
    pl.swings = ((pl.swings || 0) + 1) % 1000;                    // travels with my state, so everyone sees it
    pl.swingKind = kind;
    if (pl.move) pl.move.seen = performance.now();
  };
  /* ...and the same for a swing that arrived from the network, by either of its two roads */
  art.remoteSwing = (pl, kind) => {
    if (!pl.rig || performance.now() - pl.move.seen < 260) return;
    pl.move.seen = performance.now();
    pl.rig.hit(kind || (scoopFactor(pl) > 0 ? 'scoop' : 'slap'));
  };

  /* ---------- first-person hands ---------- */
  const hands = {};                                              // by player number, made on first use
  function dressHand(h) {
    h.view.setLook({ srgb: art.srgb, hemiSky: L.hand[0], hemiGround: L.hand[1], hemiInt: L.hand[2],
                     sunColor: L.sun[0], sunInt: L.sun[1], sunDir: L.sun[2] });
  }
  art.hand = pl => {
    if (!model.hand || typeof HandView === 'undefined') return null;
    let h = hands[pl.num];
    if (!h) {
      h = hands[pl.num] = { view: new HandView(model.hand) };
      dressHand(h);
    }
    if (pl.rig && h.shirt !== pl.rig.shirtHex) { h.shirt = pl.rig.shirtHex; h.view.setColor(h.shirt); }
    if (pl.rig && h.look !== pl.rig.look) { h.look = pl.rig.look; h.view.wear(h.look); }
    return h.view;
  };

  art.resetHands = () => Object.values(hands).forEach(h => { h.yaw = h.pitch = undefined; h.view.reset(); });

  /* ---------- balloon ---------- */
  let string = null, mark = null;
  const node = name => model.elements && model.elements.scene.getObjectByName(name);
  function dressBalloon() {
    const src = node('Balloon');
    if (!src) return;
    if (!src.geometry.attributes.normal) src.geometry.computeVertexNormals();
    balloon.geometry = src.geometry;
    balloon.material = src.material;
    balloon.scale.set(1, 1, 1);
    knot.visible = false;
    makeString();
    makeMark();
  }

  /* The string: a chain of points that hangs from the knot and trails behind the balloon */
  const LINKS = 6, LINK = 0.11, cord = [];
  function makeString() {
    for (let i = 0; i <= LINKS; i++) cord.push({ p: new THREE.Vector3(0, -99, 0), q: new THREE.Vector3(0, -99, 0) });
    const g = new THREE.BufferGeometry(), index = [];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((LINKS + 1) * 9), 3).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < LINKS; i++) for (let k = 0; k < 3; k++) {
      const a = i * 3 + k, b = i * 3 + (k + 1) % 3;
      index.push(a, b, a + 3, b, b + 3, a + 3);
    }
    g.setIndex(index);
    string = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xfff1d6 }));
    string.frustumCulled = false;
    string.castShadow = true;
    scene.add(string);
  }
  art.showBalloonParts = on => { if (string) string.visible = on; if (mark) mark.visible = on; };
  const top = new THREE.Vector3(), step = new THREE.Vector3();
  function updateString(dt) {
    if (!string) return;
    string.visible = balloon.visible;
    top.set(0, -1.24 * BALLOON_R, 0).applyQuaternion(balloon.quaternion).add(balloon.position);
    if (cord[0].p.distanceToSquared(top) > 4) cord.forEach((c, i) => { c.p.copy(top); c.p.y -= i * LINK; c.q.copy(c.p); });
    const n = Math.max(1, Math.min(4, Math.round(dt * 120))), h = dt / n;
    for (let s = 0; s < n; s++) {
      for (let i = 1; i <= LINKS; i++) {
        const c = cord[i];
        step.copy(c.p).sub(c.q).multiplyScalar(Math.exp(-h * 3.5));
        c.q.copy(c.p);
        c.p.add(step);
        c.p.y -= 9 * h * h;
      }
      cord[0].p.copy(top);
      for (let it = 0; it < 5; it++) for (let i = 1; i <= LINKS; i++) {
        const a = cord[i - 1].p, b = cord[i].p;
        step.copy(b).sub(a);
        const d = step.length() || 1e-6, fix = (d - LINK) / d;
        if (i === 1) b.addScaledVector(step, -fix);
        else { a.addScaledVector(step, fix / 2); b.addScaledVector(step, -fix / 2); }
        if (b.y < .02) b.y = .02;
      }
    }
    const pos = string.geometry.attributes.position, r = .011;
    for (let i = 0; i <= LINKS; i++) {
      const p = cord[i].p, w = i === LINKS ? r * .6 : r;
      pos.setXYZ(i * 3, p.x + w, p.y, p.z);
      pos.setXYZ(i * 3 + 1, p.x - w * .5, p.y, p.z + w * .87);
      pos.setXYZ(i * 3 + 2, p.x - w * .5, p.y, p.z - w * .87);
    }
    pos.needsUpdate = true;
  }

  /* A soft round shadow straight under the balloon: where it is going to come down */
  function makeMark() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d'), soft = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    soft.addColorStop(0, 'rgba(255,255,255,1)');
    soft.addColorStop(.45, 'rgba(255,255,255,.8)');
    soft.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = soft;
    g.fillRect(0, 0, 64, 64);
    mark = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x140500, map: new THREE.CanvasTexture(c), transparent: true, opacity: 0, depthWrite: false,
                                    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    mark.renderOrder = 1;
    scene.add(mark);
  }
  function updateMark() {
    if (!mark) return;
    const b = balloon.position;
    let y = 0;
    for (const o of obstacles) {
      if (o.extra && !extrasEnabled) continue;
      if (b.x > o.min.x && b.x < o.max.x && b.z > o.min.z && b.z < o.max.z && o.max.y <= b.y && o.max.y > y) y = o.max.y;
    }
    const gap = Math.max(0, b.y - 1.12 * BALLOON_R - y), k = Math.max(0, 1 - gap / 9);
    mark.visible = balloon.visible;
    mark.position.set(b.x, y + .035, b.z);
    mark.scale.setScalar((.62 - .10 * k) * 2 * BALLOON_R);
    mark.material.opacity = .30 + .34 * k * k;
  }

  return art;
})();
