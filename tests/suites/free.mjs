import { openPage, playLocal, waitPlaying, pause, hold, click, near, r2 } from '../lib.mjs';
export default async function (env, R) {
  const p = await openPage(env, { loud: true }),
    S = () => p.evaluate(() => T.snap());
  R.ok('the menu opens on LOCAL / ONLINE', await p.evaluate(() => T.shown('mainMenu') && T.shown('homeStep') && !T.shown('localStep')));
  await p.click('.modeCard[data-place="local"]');
  R.ok(
    'LOCAL opens the match setup',
    await p.evaluate(() => T.shown('localStep') && T.shown('settingsStep') && T.shown('playBtn') && !T.shown('formatRow')),
  );
  await p.click('#menuBackBtn');
  R.ok('BACK returns to the first step', await p.evaluate(() => T.shown('homeStep') && !T.shown('playBtn')));
  await p.click('.modeCard[data-place="local"]');
  await p.click('.modeCard[data-mode="free"]');
  await p.click('.mapBtn[data-map="living"]');
  await p.click('.diffBtn[data-diff="hard"]');
  R.ok('balloon weight applies', await p.evaluate(() => balloonGravity === DIFFICULTY.hard.gravity));
  await p.click('.diffBtn[data-diff="normal"]');
  await p.click('#colorRow1 .swatch:nth-child(3)');
  R.ok('player colour can be picked', await p.evaluate(() => mine[0].color === 2));
  await p.click('#playBtn');
  await p.waitForFunction(() => T.shown('mapLoading'), null, { timeout: 15000 });
  R.ok(
    'the loading screen shows the map name and its picture',
    await p.evaluate(
      () =>
        /Living Room/.test(document.getElementById('mapName').textContent) &&
        document.getElementById('mapShot').src.startsWith('data:image') &&
        document.getElementById('mapShot').src.length > 4000,
    ),
    await p.evaluate(() => document.getElementById('mapShot').src.length),
  );
  await waitPlaying(p);
  await p.evaluate(() => T.freeze());
  let s = await S();
  R.ok('free play starts', s.state === 'playing' && s.mode === 'free' && s.map === 'living');
  R.ok(
    'HUD: counters and crosshair on, scoreboard off',
    await p.evaluate(() => T.shown('hudFree') && T.shown('ch1') && T.shown('dash1') && !T.shown('scoreboard') && !T.shown('mainMenu')),
  );
  const alone = await p.evaluate(() => {
    T.log = [];
    T.frame();
    const b = T.log.find(x => x.main).bodies;
    T.log = null;
    return b;
  });
  R.ok('nobody else stands in the room in free play', !alone[1] && !alone[2] && !alone[3], alone);
  // ---- moving ----
  const YAW = 0.6,
    go = async (codes, n = 30) => {
      await p.evaluate(y => {
        T.pin();
        T.put(p1, 0, 0, 4, y);
      }, YAW);
      await hold(p, codes, n);
      const q = await S(),
        dx = q.p[0].x,
        dz = q.p[0].z - 4,
        f = dx * -Math.sin(YAW) + dz * -Math.cos(YAW),
        r = dx * Math.cos(YAW) + dz * -Math.sin(YAW);
      return { f: r2(f), r: r2(r), q };
    };
  await p.evaluate(() => {
    extrasEnabled = false;
  });
  let g;
  g = await go(['KeyW'], 20);
  R.ok('W walks forward at 5.4 m/s', near(g.f, 1.8, 0.05) && near(g.r, 0, 0.02), g.f + ' m');
  g = await go(['KeyS'], 20);
  R.ok('S walks back', near(g.f, -1.8, 0.05) && near(g.r, 0, 0.02), g.f + ' m');
  g = await go(['KeyD'], 20);
  R.ok('D strafes right', near(g.r, 1.8, 0.05) && near(g.f, 0, 0.02), g.r + ' m');
  g = await go(['KeyA'], 20);
  R.ok('A strafes left', near(g.r, -1.8, 0.05), g.r + ' m');
  g = await go(['KeyW', 'KeyD'], 20);
  R.ok('diagonal is not faster', near(Math.hypot(g.f, g.r), 1.8, 0.05), r2(Math.hypot(g.f, g.r)) + ' m');
  await p.evaluate(() => T.step(3));
  R.ok('standing still counts as standing', await p.evaluate(() => !p1.moving));
  await p.evaluate(() => T.put(p1, 0, 0, 6.5, 0));
  await p.keyboard.down('Space');
  await p.evaluate(() => T.step(1));
  await p.keyboard.up('Space');
  const j = await p.evaluate(() => {
    let top = 0,
      n = 0;
    while (!p1.onGround && n < 200) {
      T.step(1);
      top = Math.max(top, p1.pos.y);
      n++;
    }
    return { top, n, y: p1.pos.y };
  });
  R.ok('Space jumps about one metre and lands', j.top > 0.9 && j.top < 1.15 && j.y === 0 && j.n < 60, r2(j.top) + ' m, ' + r2(j.n / 60) + ' s');
  g = await go(['ShiftLeft', 'KeyW'], 24);
  R.ok('Shift dashes: about 4.4 m in 0.4 s, for one puff', near(g.f, 4.36, 0.3) && near(g.q.p[0].boost, 0.75, 0.01), g.f + ' m, tank ' + r2(g.q.p[0].boost));
  const calm = await p.evaluate(() => {
    const run = turn => {
      T.put(p1, 0, 0, 6.5, 0);
      p1.boost = 1;
      p1.dashRest = 0;
      tryDash(p1);
      let was = 0, top = 0, jerk = 0;
      for (let i = 0; i < 24; i++) {
        const x = p1.pos.x, z = p1.pos.z;
        p1.yaw += turn / 24;
        T.step(1);
        const v = Math.hypot(p1.pos.x - x, p1.pos.z - z) * 60;
        top = Math.max(top, v);
        if (i) jerk = Math.max(jerk, Math.abs(v - was));
        was = v;
      }
      return { top, jerk, x: p1.pos.x, far: 6.5 - p1.pos.z };
    };
    return { straight: run(0), left: run(Math.PI / 2) };
  });
  R.ok('a dash swells and fades: 14 m/s at most, no jump in speed', calm.straight.top < 14.5 && calm.straight.jerk < 1.5, calm.straight);
  R.ok('a dash turns with the view', Math.abs(calm.straight.x) < 0.01 && calm.left.x < -2, calm.left);
  const spent = await p.evaluate(() => {
    T.put(p1, 0, 0, 6.5, 0);
    p1.boost = 0;
    tryDash(p1);
    const dashed = p1.dashTimer > 0;
    T.step(60 * 12);
    return { dashed, tank: p1.boost };
  });
  R.ok('an empty tank does not dash, and only the first puff comes back by itself', !spent.dashed && near(spent.tank, 0.25, 0.001), spent);
  // ---- looking ----
  const lock = await p.evaluate(() => !!document.pointerLockElement);
  await p.mouse.move(400, 300);
  await p.evaluate(() => T.put(p1, 0, 0, 6.5, 0, 0));
  let a = await S();
  await p.mouse.move(460, 270, { steps: 3 });
  s = await S();
  R.ok(
    'the mouse turns the view right and up',
    near(s.p[0].yaw - a.p[0].yaw, -60 * 0.0023, 0.01) && near(s.p[0].pitch - a.p[0].pitch, 30 * 0.0023, 0.01),
    `yaw ${r2(s.p[0].yaw - a.p[0].yaw)} pitch ${r2(s.p[0].pitch - a.p[0].pitch)}${lock ? ', pointer locked' : ', fallback'}`,
  );
  // ---- dive ----
  await p.evaluate(() => {
    T.put(p1, 0, 0, 7.5, 0, -0.6);
  });
  await p.keyboard.press('ShiftLeft');
  s = await S();
  R.ok('looking down + Shift dives', s.p[0].dive > 0, r2(s.p[0].dive));
  await hold(p, ['KeyS'], 34);
  s = await S();
  R.ok('the dive carries about 3 m forward, without steering', near(7.5 - s.p[0].z, 3.2, 0.35), r2(7.5 - s.p[0].z) + ' m');
  R.ok('then a moment to get up', s.p[0].up > 0);
  await p.evaluate(() => T.step(40));
  await hold(p, ['KeyW'], 10);
  const z1 = (await S()).p[0].z;
  R.ok('and walking works again', s.p[0].z - z1 > 0.5, r2(s.p[0].z - z1));
  R.ok('a dive costs one puff', near(s.p[0].boost, 0.75, 0.01), r2(s.p[0].boost));
  // ---- hitting ----
  const hit = async (frames, d = 1.6) => {
    await p.evaluate(d => {
      T.pin();
      T.put(p1, 0, 0, 6.5, 0, 0.15);
      const a = T.ahead(p1, d);
      T.ball(...a);
      T.frame();
    }, d);
    const h0 = (await S()).hits;
    await p.mouse.down();
    if (frames)
      await p.evaluate(n => {
        for (let i = 0; i < n; i++) {
          const a = balloon.position.clone();
          T.step(1);
          balloon.position.copy(a);
          balloonVel.set(0, 0, 0);
        }
      }, frames);
    const c = (await S()).p[0];
    const w = await p.evaluate(() => parseFloat(chargeFill1.style.width));
    await p.mouse.up();
    const q = await S();
    return { dh: q.hits - h0, v: Math.hypot(q.b.vx, q.b.vy, q.b.vz), q, charge: c.charge, charging: c.charging, w };
  };
  await p.evaluate(() => {
    fpHits = 0;
  });
  g = await hit(0);
  R.ok('a tap hits the balloon', g.dh === 1 && g.v > 2, r2(g.v) + ' m/s');
  const tap = g.v;
  R.ok('the balloon leaves forward and up', g.q.b.vz < 0 && g.q.b.vy > 0);
  R.ok('the HUD counts the slap', (await p.textContent('#hits')) === '1');
  R.ok('a short cooldown follows', g.q.p[0].slap > 0.3, r2(g.q.p[0].slap));
  g = await hit(45);
  R.ok(
    'holding charges, the bar fills',
    g.charging && near(g.charge, 45 / 66, 0.05) && near(g.w, g.charge * 100, 3),
    r2(g.charge) + ', bar ' + r2(g.w) + '%',
  );
  R.ok('a charged hit is stronger', g.dh === 1 && g.v > tap * 1.6, `${r2(tap)} -> ${r2(g.v)} m/s`);
  g = await hit(80);
  R.ok('the charge stops at full', g.charge === 1);
  g = await hit(10, 4);
  R.ok('out of reach is a miss', g.dh === 0 && g.v < 0.01);
  await p.evaluate(() => {
    T.pin();
    T.put(p1, 0, 0, 6.5, 0, 0);
    T.ball(0, 1.6, 8.0);
  });
  await click(p);
  R.ok('a balloon behind the back is a miss', (await S()).b.vz === 0);
  await p.evaluate(() => {
    T.pin();
    T.put(p1, 0, 0, 6.5, 0, 0);
    T.ball(0, 0.7, 5.4);
    T.aim(p1);
  });
  await click(p);
  s = await S();
  R.ok('a low balloon is scooped up', s.b.vy > 2.5, r2(s.b.vy) + ' m/s up');
  R.ok('and SAVE! shows', /SAVE/.test(await p.textContent('#saveMsg')));
  R.ok('style points are counted', await p.evaluate(() => stats.score > 0), await p.evaluate(() => stats.score));
  // ---- pause ----
  await p.evaluate(() => {
    T.free();
    T.put(p1, 0, 0, 6.5);
    T.ball(0, 6, 0);
  });
  await pause(p);
  R.ok('pause opens the menu and hides the HUD', await p.evaluate(() => T.shown('pauseMenu') && !T.shown('hudFree')));
  a = await S();
  await hold(p, ['KeyW'], 30);
  s = await S();
  R.ok('nothing moves while paused', a.b.y === s.b.y && a.p[0].z === s.p[0].z);
  await p.click('#resumeBtn');
  await waitPlaying(p);
  await p.evaluate(() => T.step(30));
  s = await S();
  R.ok(
    'resume continues the same run',
    s.b.y < a.b.y && (await p.evaluate(() => T.shown('hudFree') && !T.shown('pauseMenu'))),
    r2(a.b.y) + ' -> ' + r2(s.b.y),
  );
  // ---- the end of a run ----
  await p.evaluate(() => {
    fpAirTime = 12.34;
    T.put(p1, 8, 0, 6);
    T.ball(0, 1.2, 6, 0, -1, 0);
    T.step(90);
  });
  s = await S();
  R.ok(
    'the floor ends the run',
    s.state === 'ended' && (await p.evaluate(() => T.shown('endMenu'))),
    await p.evaluate(() => document.getElementById('endText').innerText.split('\n')[1]),
  );
  await p
    .waitForFunction(() => /#\d+ on|top 10|leaderboard/.test((document.getElementById('rankNote') || {}).textContent || ''), null, { timeout: 5000 })
    .catch(() => {});
  R.ok('the run reaches the leaderboard', /#1 on Living Room/.test(await p.textContent('#rankNote')), await p.textContent('#rankNote'));
  await p.click('#endRematchBtn');
  await waitPlaying(p);
  s = await S();
  R.ok('REMATCH starts from zero', s.hits === 0 && s.air < 0.5 && s.b.y > 4);
  await pause(p);
  await p.click('#pauseMainBtn');
  R.ok('MAIN MENU leaves the match', await p.evaluate(() => state === 'menu' && T.shown('mainMenu') && !T.shown('hudFree')));
  await playLocal(p, { map: 'gym' });
  s = await S();
  R.ok('a second match on another map works', s.state === 'playing' && s.map === 'gym');
  // ---- a browser that refuses to capture the mouse ----
  const f = await openPage(env, { lock: false });
  await f.click('.modeCard[data-place="local"]');
  await f.click('.mapBtn[data-map="living"]');
  await f.click('#playBtn');
  await f.waitForFunction(() => state === 'playing', null, { timeout: 15000 });
  R.ok('without mouse capture the game still starts and says so', await f.evaluate(() => fallbackMode && T.shown('clickToPlay')));
  await f.mouse.move(300, 300);
  await f.mouse.down();
  await f.mouse.up();
  await f.evaluate(() => T.freeze());
  a = await f.evaluate(() => T.snap());
  await f.mouse.move(340, 300);
  s = await f.evaluate(() => T.snap());
  R.ok('and the mouse still turns the view', near(s.p[0].yaw - a.p[0].yaw, -40 * 0.0023, 0.01), r2(s.p[0].yaw - a.p[0].yaw));
  await f.keyboard.press('Escape');
  R.ok('and Esc pauses', await f.evaluate(() => state === 'paused'));
  p.errs.push(...f.errs);
  R.ok('no page or console errors', !p.errs.length, p.errs.slice(0, 3));
  R.ok('nothing is fetched from other sites', !p.outside.length, p.outside.slice(0, 3));
}
