/* Injected into the page after the game has started: control of the clock, the drawing and the input state. */
window.T = (() => {
  const realRender = renderer.render,
    realTick = tick,
    realFrame = renderFrame;
  const kit = {
    log: null,
    quiet() {
      renderer.render = (s, c) => {
        if (kit.log)
          kit.log.push({
            main: s === scene,
            bodies: players.map(p => p.body.visible && !(p.rig && p.rig.ghosted)),
            ghosts: players.map(p => !!(p.body.visible && p.rig && p.rig.ghosted)),
            cam: [c.position.x, c.position.y, c.position.z],
          });
      };
    },
    loud() {
      renderer.render = realRender;
    },
    /* no real-time simulation or drawing: the test advances the game itself */
    freeze() {
      tick = () => {};
      renderFrame = () => {};
      kit.quiet();
    },
    thaw() {
      tick = realTick;
      renderFrame = realFrame;
      lastStep = performance.now();
    },
    frame() {
      realFrame();
    },
    step(n = 1, dt = 1 / 60) {
      for (let i = 0; i < n; i++) {
        stepGame(dt);
        realFrame();
      }
    },
    /* park the balloon where it cannot interfere */
    pin(x = -9, y = 7, z = 6) {
      balloonGravity = 0;
      balloonDrag = 9;
      balloonVel.set(0, 0, 0);
      balloonAngVel.set(0, 0, 0);
      balloon.position.set(x, y, z);
      kit.fresh();
    },
    /* nobody has touched it, and it isn't lying on the floor */
    fresh() {
      balloonDown = null;
      drift.set(0, 0, 0);
      lastToucher = teamTouches = 0;
    },
    free(diff = 'normal') {
      balloonGravity = DIFFICULTY[diff].gravity;
      balloonDrag = DIFFICULTY[diff].drag;
    },
    ball(x, y, z, vx = 0, vy = 0, vz = 0) {
      balloonDown = null;
      drift.set(0, 0, 0);
      balloon.position.set(x, y, z);
      balloonVel.set(vx, vy, vz);
      balloonAngVel.set(0, 0, 0);
    },
    put(pl, x, y, z, yaw = 0, pitch = 0) {
      pl.pos.set(x, y, z);
      pl.vy = 0;
      pl.onGround = true;
      pl.yaw = yaw;
      pl.pitch = pitch;
      pl.diveTimer = pl.getUpTimer = pl.diveCd = 0;
      pl.boost = 1;
      pl.boosting = false;
      pl.dashTimer = pl.dashRest = 0;
      pl.slapTimer = 0;
      pl.charging = false;
      pl.charge = 0;
      realFrame();
    },
    eye(pl) {
      return new THREE.Vector3(pl.pos.x, pl.pos.y + PLAYER.height, pl.pos.z);
    },
    /* balloon at distance d along the player's aim */
    ahead(pl, d) {
      const cp = Math.cos(pl.pitch),
        e = kit.eye(pl);
      return [e.x - Math.sin(pl.yaw) * cp * d, e.y + Math.sin(pl.pitch) * d, e.z - Math.cos(pl.yaw) * cp * d];
    },
    aim(pl) {
      const d = balloon.position.clone().sub(kit.eye(pl));
      pl.yaw = Math.atan2(-d.x, -d.z);
      pl.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
      realFrame();
    },
    /* turn until the crosshair (centre of the camera, wherever it stands) is on the balloon */
    crosshair(pl, cam) {
      let off = 9;
      for (let i = 0; i < 40; i++) {
        realFrame();
        const d = balloon.position.clone().sub(cam.position);
        const f = new THREE.Vector3();
        cam.getWorldDirection(f);
        off = d.clone().normalize().angleTo(f);
        if (off < 0.004) break;
        pl.yaw = Math.atan2(-d.x, -d.z);
        pl.pitch = Math.max(-1.35, Math.min(1.35, Math.atan2(d.y, Math.hypot(d.x, d.z))));
        if (T.settle) T.settle();
      }
      realFrame();
      return off;
    },
    snap() {
      const P = p => ({
        x: p.pos.x,
        y: p.pos.y,
        z: p.pos.z,
        yaw: p.yaw,
        pitch: p.pitch,
        vy: p.vy,
        ground: p.onGround,
        boost: p.boost,
        boosting: p.boosting,
        dive: p.diveTimer,
        up: p.getUpTimer,
        charging: p.charging,
        charge: p.charge,
        active: p.active,
        slap: p.slapTimer,
      });
      return {
        state,
        mode,
        online,
        isHost,
        myNum,
        matchMode,
        map: currentMapKey,
        hits: fpHits,
        air: fpAirTime,
        s: [score1, score2],
        pause: roundPause,
        last: lastToucher,
        time: timeLeft,
        p: players.map(P),
        b: { x: balloon.position.x, y: balloon.position.y, z: balloon.position.z, vx: balloonVel.x, vy: balloonVel.y, vz: balloonVel.z },
      };
    },
    shown(id) {
      const e = document.getElementById(id);
      if (!e) return false;
      const c = getComputedStyle(e);
      if (c.display === 'none' || c.visibility === 'hidden') return false;
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && !e.closest('.hidden');
    },
    /* picture statistics of what was just drawn, in a rectangle given in fractions of the canvas (origin bottom-left) */
    look(x = 0, y = 0, w = 1, h = 1) {
      const gl = renderer.getContext(),
        W = gl.drawingBufferWidth,
        H = gl.drawingBufferHeight,
        pw = Math.max(1, Math.floor(W * w)),
        ph = Math.max(1, Math.floor(H * h)),
        a = new Uint8Array(pw * ph * 4);
      gl.readPixels(Math.floor(W * x), Math.floor(H * y), pw, ph, gl.RGBA, gl.UNSIGNED_BYTE, a);
      let s = 0,
        q = 0,
        n = 0;
      const seen = new Set(),
        grid = new Array(64).fill(0),
        cnt = new Array(64).fill(0);
      for (let j = 0; j < ph; j += 3)
        for (let i = 0; i < pw; i += 3) {
          const k = (j * pw + i) * 4,
            l = (a[k] + a[k + 1] + a[k + 2]) / 3;
          s += l;
          q += l * l;
          n++;
          seen.add(((a[k] >> 4) << 8) | ((a[k + 1] >> 4) << 4) | (a[k + 2] >> 4));
          const g = Math.floor((j * 8) / ph) * 8 + Math.floor((i * 8) / pw);
          grid[g] += l;
          cnt[g]++;
        }
      return {
        mean: s / n,
        sd: Math.sqrt(Math.max(0, q / n - (s / n) ** 2)),
        colours: seen.size,
        grid: grid.map((v, i) => Math.round(v / Math.max(1, cnt[i]))),
      };
    },
    /* really visible: the object and everything above it */
    vis(o) {
      for (let q = o; q; q = q.parent) if (!q.visible) return false;
      return true;
    },
    draw() {
      kit.loud();
      realFrame();
      const r = kit.look();
      kit.quiet();
      return r;
    },
  };
  /* The items hang at random places. The suites that aren't about them play without. */
  if (typeof AIR !== 'undefined') AIR.on = false;
  /* Classic matches, except where the party is what is tested */
  const classic = document.querySelector('.partyBtn[data-party="0"]');
  if (classic) classic.click();
  return kit;
})();
