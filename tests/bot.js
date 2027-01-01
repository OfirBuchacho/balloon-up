/* Injected into a page: somebody who plays, and a notebook of what he sees on his screen. */
window.BOT = {
  rows: [],
  hits: [],
  points: [],
  refused: 0,
  jumps: [],
  on: false,
  /* skill: how often he goes for the balloon when it's his to save. pass: how often he also hits it when it's his partner's turn */
  play({ skill = 0.8, pass = 0.3, seed = 1 } = {}) {
    let s = seed * 7919 + 17,
      turn = '',
      go = true,
      want = 0;
    const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
    for (let i = 0; i < 9; i++) rnd();
    const bot = this;
    bot.on = AIR.on = true;
    const abs = () => performance.timeOrigin + performance.now();
    // ---- the notebook ----
    const tell = tellHit;
    tellHit = (power, scooped, mighty) => {
      bot.hits.push({ at: abs(), t: NET.now(), r: round, by: myNum, id: claims + 1 });
      tell(power, scooped, mighty);
    };
    const no = NET.on.no;
    NET.on.no = (from, d) => {
      bot.refused++;
      bot.why = (bot.why || []).concat(d.late ? 'late' : 'turn');
      no(from, d);
    };
    const point = showPoint;
    showPoint = d => {
      bot.points.push({ at: abs(), r: d.r, side: d.side, why: d.why, by: d.by, s: d.s.join() });
      point(d);
    };
    let last = null;
    const frame = renderFrame;
    renderFrame = () => {
      frame();
      const p = asSeen(() => balloon.position.clone()),
        now = abs();
      if (round && state !== 'ended') {
        if (last && last.r === round && now - last.at < 120 && roundPause <= 0 && !balloonDown) {
          const dt = (now - last.at) / 1000,
            more = p.distanceTo(last.p) - (Math.max(balloonVel.length(), last.v) * dt + 0.03);
          if (more > 0.25) bot.jumps.push(+more.toFixed(2));
        }
        bot.rows.push([now, round, p.x, p.y, p.z, lastToucher, roundPause > 0 || balloonDown ? 1 : 0, score1, score2, touches]);
      }
      // how much his own hits are corrected afterwards: what he saw should stand
      const own = bot.hits[bot.hits.length - 1];
      if (own && own.r === round && lastToucher === myNum && now - own.at < 900) own.off = Math.max(own.off || 0, +drift.length().toFixed(3));
      last = { p, at: now, r: round, v: balloonVel.length() };
    };
    // ---- the player ----
    const stop = () => {
      keys[binds.forward] = false;
    };
    setInterval(() => {
      const me = myPlayer();
      if (!bot.on || state !== 'playing' || !begun() || roundPause > 0) {
        stop();
        return;
      }
      const b = asSeen(() => balloon.position.clone()),
        now = turnOf(myNum),
        key = round + ':' + touches + now;
      if (key !== turn) {
        turn = key;
        go = now === 'you' || now === 'any' ? rnd() < skill : now === 'may' && rnd() < pass;
        want = rnd() * 0.9;
      }
      const eye = new THREE.Vector3(me.pos.x, me.pos.y + PLAYER.height, me.pos.z),
        d = b.clone().sub(eye),
        far = d.length();
      const lead = Math.min(1.2, Math.max(0, (b.y - 1.6) / 3)),
        W = ROOM.w / 2 - 1,
        D = ROOM.d / 2 - 1,
        cl = (v, m) => Math.max(-m, Math.min(m, v));
      const to = go ? [cl(b.x + balloonVel.x * lead, W), cl(b.z + balloonVel.z * lead, D)] : [me.team === 1 ? 6 : -6, me.num > 2 ? -3 : 3];
      const gx = to[0] - me.pos.x,
        gz = to[1] - me.pos.z,
        gap = Math.hypot(gx, gz);
      if (go && far < 3.4) {
        me.yaw = Math.atan2(-d.x, -d.z);
        me.pitch = Math.max(-1.35, Math.min(1.35, Math.atan2(d.y, Math.hypot(d.x, d.z))));
        keys[binds.forward] = Math.hypot(d.x, d.z) > 1.3;
      } else {
        me.yaw = Math.atan2(-gx, -gz);
        me.pitch = 0;
        keys[binds.forward] = gap > 0.8;
      }
      if (go && gap > 4 && AIR.has(me, 2)) tryDash(me);
      if (go && far < SLAP_RANGE * 0.95) {
        if (!me.charging) startCharge(me);
        if (me.charging && (me.charge >= want || b.y < 1.4)) {
          setCamera(myCamera(), me);
          myCamera().updateMatrixWorld();
          releaseSlap(me, myCamera());
        }
      } else if (me.charging && far > 4) {
        me.charging = false;
        me.charge = 0;
      }
    }, 16);
  },
};
