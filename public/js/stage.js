/* Balloon Up! - what stands behind the menus: the living room itself, with the players in it.
   The menus leave a free area (an element with the class "spot") and the picture is framed so that the players
   stand in it, on any screen. These are players of its own, so nothing here touches the game or its rules. */
const STAGE = (() => {
  const stage = {};
  const cam = new THREE.PerspectiveCamera(50, 1, 0.05, 90);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const group = new THREE.Group(), cast = [];
  let ball = null, last = 0;
  group.visible = false;

  /* at: where the middle of the group stands. eye: the camera, from there. w, h: how much of the room has to fit in the free area.
     On a tall screen (a phone) the players stand in front of the empty wall, so the name of the game stays readable. */
  const SHOTS = {
    play: { wide: { at: [2.4, 3.0], eye: [0.3, 1.45, 4.6], w: 3.0, h: 3.9 }, tall: { at: [-7.7, 2.3], eye: [0.1, 1.6, 6.1], w: 2.6, h: 3.4 } },
    duel: { wide: { at: [2.4, 2.8], eye: [0.4, 1.45, 5.0], w: 3.9, h: 3.9 }, tall: { at: [-7.7, 2.3], eye: [0.1, 1.6, 6.1], w: 3.4, h: 3.4 } },
    four: { wide: { at: [2.4, 2.8], eye: [0.4, 1.45, 5.0], w: 4.7, h: 3.9 }, tall: { at: [-7.7, 2.3], eye: [0.1, 1.6, 6.1], w: 5.6, h: 3.4 } },
    room: { wide: { at: [0, 1.0], eye: [0, 1.9, 7.0], w: 9.6, h: 2.9 }, tall: { at: [0, 1.4], eye: [0, 1.9, 6.8], w: 3.5, h: 3.0 } }
  };
  /* The places of a room: side 1 on the left, side 2 on the right */
  const PLACES = {
    wide: [[[-3.7, 0.2], [-1.9, -0.2]], [[1.9, -0.2], [3.7, 0.2]]],
    tall: [[[-1.2, 0.3], [-0.42, -0.8]], [[0.42, -0.8], [1.2, 0.3]]]
  };

  function player(i) {
    if (!cast[i]) {
      const rig = ART.newPlayer(), body = new THREE.Group();
      rig.root.rotation.y = Math.PI;
      body.add(rig.root);
      group.add(body);
      cast[i] = { rig, body, hex: -1, srgb: null, look: '' };
    }
    return cast[i];
  }
  function balloonToo() {
    if (ball && ball.geometry === balloon.geometry) return ball;
    if (ball) group.remove(ball);
    ball = new THREE.Mesh(balloon.geometry, balloon.material);
    ball.castShadow = true;
    const string = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.007, 0.7, 3), new THREE.MeshBasicMaterial({ color: 0xfff1d6 }));
    string.position.y = -0.96;
    ball.add(string);
    group.add(ball);
    return ball;
  }
  function put(i, color, look, x, z, yaw, dt, how) {
    const c = player(i), hex = PALETTE[color].hex;
    if (c.srgb !== ART.srgb) { c.srgb = ART.srgb; c.rig.setLook(ART.srgb); c.hex = -1; }
    const parts = Object.values(look).join(' ');
    if (c.hex !== hex || c.look !== parts) {
      if (c.hex >= 0 && c.seen) c.rig.hit('scoop');          // a new shirt: he shows it
      c.rig.setColor(c.hex = hex);
      c.rig.wear(look);
      c.look = parts;
    }
    c.body.visible = true;
    c.body.position.set(x, 0, z);
    c.body.rotation.y = Math.PI + yaw;
    c.rig.update(dt, Object.assign({ speed: 0, side: 0, pitch: 0, boosting: false, onGround: true, vy: 0, charging: false, charge: 0, diveT: -1, upT: -1 }, how));
  }

  /* A moment before the slap: one arm points at the balloon, the other is drawn back. Side 1 stands on the left and
     side 2 on the right, with the balloon between them. Alone he stands on the right, so that both hands are seen. */
  const STAND = { 1: [[0.25, 0, -0.85]], 2: [[-0.85, 0, 1.15], [0.85, 0, -0.85]],
    4: [[-0.72, 0.4, 1.15], [0.72, 0.4, -0.85], [-1.55, -0.45, 1.15], [1.55, -0.45, -0.85]] };
  function ready(who, at, now, dt) {
    const n = who.length, t = calm ? 0 : now, b = balloonToo();
    who.forEach((p, i) => { const [x, z, yaw] = STAND[n][i]; put(i, p.color, p.look || CLOSET.first(i + 1), at[0] + x, at[1] + z, yaw, dt,
      { charging: true, charge: 0.86 + 0.09 * Math.sin(t * 1.5 + i * 1.9), pitch: 0.5 }); });
    b.visible = true;
    b.position.set(at[0] + (n > 1 ? 0 : -0.5) + Math.sin(t * 0.7) * 0.05, 2.85 + Math.sin(t * 1.5) * 0.09, at[1] - 0.2);
    b.rotation.z = Math.sin(t * 1.1) * 0.06;
  }

  /* Everybody in the room, each at his place, and the name tags of the page above their heads */
  function gathering(shot, shape, dt) {
    [1, 2].forEach(t => {
      const side = room.players.filter(p => p.team === t), tags = document.querySelectorAll('#side' + t + ' .seat');
      PLACES[shape][t - 1].forEach(([x, z], i) => {
        const k = t === 1 ? i : 1 - i, p = side[k], n = (t - 1) * 2 + k;           // the first of a side stands on the outside
        if (p) put(n, p.color, p.look || CLOSET.first(p.num), shot.at[0] + x, shot.at[1] + z, -x * 0.07, dt * (1 + n * 0.04), {});
        if (!tags[k]) return;
        const tight = shape === 'tall' && Math.abs(x) < 1;                     // the two in the middle of a phone: smaller tags, a line higher
        tags[k].classList.toggle('tight', tight);
        spots.push([tags[k], shot.at[0] + x, p ? 2.12 : 1.1, shot.at[1] + z, tight && p ? 36 : 0]);
      });
    });
  }
  const spots = [], v = new THREE.Vector3();
  function placeTags(w, h) {
    spots.splice(0).forEach(([el, x, y, z, lift]) => {
      v.set(x, y, z).project(cam);
      const half = el.offsetWidth / 2 + 6, px = Math.max(half, Math.min(w - half, (v.x * 0.5 + 0.5) * w)), to = 'translate(' + Math.round(px) + 'px,' + Math.round((0.5 - v.y * 0.5) * h - lift) + 'px) translate(-50%,-100%)';
      if (el.style.transform !== to) el.style.transform = to;
    });
  }

  /* The free area of the menu that is open now, or the whole window */
  function freeArea(w, h) {
    for (const el of document.querySelectorAll('.menu:not(.hidden) .spot')) {
      const r = el.getBoundingClientRect();
      if (r.width > 40 && r.height > 40) return r;
    }
    return { left: w * 0.5, width: w * 0.5, bottom: h * 0.95, height: h * 0.9 };
  }
  function frame(shot, w, h) {
    const r = freeArea(w, h), scale = Math.min(r.width / shot.w, r.height / shot.h), [x, z] = shot.at, [ex, ey, ez] = shot.eye;
    const far = Math.hypot(ex, ez);
    cam.aspect = w / h;
    cam.fov = Math.max(26, Math.min(62, 2 * Math.atan(h / scale / 2 / far) * 180 / Math.PI));
    cam.position.set(x + ex, ey, z + ez);
    cam.lookAt(x, ey, z);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    // The camera stays level and the picture is shifted instead, like a photographer of houses does it
    v.set(x, 0, z).project(cam);
    const m = cam.projectionMatrix.elements;
    m[8] -= ((r.left + r.width / 2) / w * 2 - 1) - v.x;
    m[9] -= (1 - (r.bottom - r.height * 0.03) / h * 2) - v.y;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }

  /* Draws the picture behind the menu. False: the models aren't here, and the menu keeps its plain background. */
  stage.draw = (w, h) => {
    const loaded = ART.has('living') && ART.hasPlayer();
    if (document.body.classList.contains('plain') === loaded) document.body.classList.toggle('plain', !loaded);
    if (!loaded) return false;
    if (currentMapKey !== 'living') buildMap('living');
    const now = performance.now() / 1000, dt = Math.min(0.05, Math.max(0, now - last)), shape = w > h ? 'wide' : 'tall';
    last = now;
    cast.forEach(c => { c.seen = c.body.visible; c.body.visible = false; });
    if (ball) ball.visible = false;
    const inRoom = room && !document.getElementById('lobbyRoom').classList.contains('hidden') && !document.getElementById('lobbyMenu').classList.contains('hidden');
    const shot = SHOTS[inRoom ? 'room' : menuStep === 'local' && mode !== 'free' ? (mode === '2v2' ? 'four' : 'duel') : 'play'][shape];
    if (inRoom) gathering(shot, shape, dt);
    else ready(mine.slice(0, menuStep === 'local' ? localCount() : 1), shot.at, now, dt);
    frame(shot, w, h);

    const shown = players.map(p => p.body.visible), was = balloon.visible;
    players.forEach(p => { p.body.visible = false; });
    balloon.visible = false;
    ART.showBalloonParts(false);
    extraMeshes.forEach(m => { m.visible = true; });
    if (!group.parent) scene.add(group);
    group.visible = true;
    renderer.setViewport(0, 0, w, h);
    renderer.setScissor(0, 0, w, h);
    renderer.render(scene, cam);
    group.visible = false;
    extraMeshes.forEach(m => { m.visible = extrasEnabled; });
    players.forEach((p, i) => { p.body.visible = shown[i]; });
    balloon.visible = was;
    ART.showBalloonParts(was);
    placeTags(w, h);
    return true;
  };
  return stage;
})();
