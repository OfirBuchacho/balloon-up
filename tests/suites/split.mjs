import { openPage, playLocal, waitPlaying, hold, click, near, r2 } from '../lib.mjs';
export default async function (env, R) {
  const p = await openPage(env),
    S = () => p.evaluate(() => T.snap());
  await playLocal(p, { mode: '1v1', map: 'living', time: 300 });
  await p.evaluate(() => T.freeze());
  let s = await S(),
    a;
  R.ok('local duel starts with the chosen time', s.state === 'playing' && s.mode === '1v1' && near(s.time, 300, 1.5), r2(s.time));
  R.ok(
    'HUD: scoreboard, divider and two crosshairs',
    await p.evaluate(() => ['scoreboard', 'divider', 'ch1', 'ch2', 'label1', 'label2', 'chargeWrap2', 'dash2'].every(T.shown) && !T.shown('hudFree')),
  );
  R.ok('the two players start on opposite sides', s.p[0].x > 3 && s.p[1].x < -3);
  // ---- both halves draw, and each shows its own view ----
  const v = await p.evaluate(() => {
    T.loud();
    T.frame();
    const l = T.look(0, 0, 0.5, 1),
      r = T.look(0.5, 0, 0.5, 1);
    const url = renderer.domElement.toDataURL('image/jpeg', 0.8);
    T.quiet();
    return { l, r, d: l.grid.reduce((n, x, i) => n + Math.abs(x - r.grid[i]), 0) / 64, url };
  });
  R.ok(
    'left and right halves both draw something',
    v.l.sd > 6 && v.r.sd > 6 && v.l.colours > 10 && v.r.colours > 10,
    `sd ${r2(v.l.sd)} / ${r2(v.r.sd)}`,
  );
  R.ok('and they are different views', v.d > 4, 'difference ' + r2(v.d));
  (await import('fs')).writeFileSync(`/home/claude/test/shots/${env.old ? 'old' : 'new'}-split.jpg`, Buffer.from(v.url.split(',')[1], 'base64'));
  // ---- moving together ----
  await p.evaluate(() => {
    T.pin(0, 7, 8);
    T.put(p1, 4, 0, 3, 0);
    T.put(p2, -4, 0, 3, 0);
  });
  a = await S();
  await hold(p, ['KeyW', 'ArrowUp'], 20);
  s = await S();
  const m1 = Math.hypot(s.p[0].x - a.p[0].x, s.p[0].z - a.p[0].z),
    m2 = Math.hypot(s.p[1].x - a.p[1].x, s.p[1].z - a.p[1].z);
  R.ok('both move at once on one keyboard', near(m1, 1.8, 0.1) && near(m2, 1.8, 0.15), `${r2(m1)} / ${r2(m2)} m`);
  await p.keyboard.press('Enter');
  await p.evaluate(() => T.step(8));
  R.ok('player 2 jumps with Enter', (await S()).p[1].y > 0.4);
  await p.evaluate(() => T.step(70));
  const run2 = async k => {
    await p.evaluate(() => {
      T.pin(-3, 7, -9);
      T.put(p1, 3, 0, 6.3, 0);
      T.put(p2, -3, 0, 6.3, 0);
    });
    const u = await S();
    await hold(p, ['KeyW', 'ArrowUp', ...k], 20);
    const w = await S();
    return [0, 1].map(i => Math.hypot(w.p[i].x - u.p[i].x, w.p[i].z - u.p[i].z));
  };
  const bz = await run2(['ControlRight']),
    bs = await run2(['ShiftLeft']);
  R.ok(
    'player 2 boosts with Right Ctrl, player 1 with Left Shift, each alone',
    bz[1] > 2.8 && bz[0] < 2 && bs[0] > 2.8 && bs[1] < 2,
    `Right Ctrl ${bz.map(r2)} m, Left Shift ${bs.map(r2)} m`,
  );
  R.ok(
    'the crosshair and charge bar of player 2 are in the middle of his half',
    await p.evaluate(() =>
      ['ch2', 'chargeWrap2'].every(i => {
        const r = document.getElementById(i).getBoundingClientRect();
        return Math.abs(r.x + r.width / 2 - innerWidth * 0.75) < 4;
      }),
    ),
    await p.evaluate(() =>
      ['ch1', 'ch2', 'chargeWrap1', 'chargeWrap2'].map(i => {
        const r = document.getElementById(i).getBoundingClientRect();
        return i + ' ' + Math.round(((r.x + r.width / 2) / innerWidth) * 100) + '%';
      }),
    ),
  );
  R.ok(
    'player 2 always faces the balloon',
    await p.evaluate(() => {
      const d = new THREE.Vector3();
      T.step(1);
      camera2.getWorldDirection(d);
      return d.angleTo(balloon.position.clone().sub(camera2.position)) < 0.08 || settings.view === 'third';
    }),
  );
  // ---- hitting, fouls, points ----
  const serve = () =>
    p.evaluate(() => {
      roundPause = 0;
      T.pin(0, 1.9, 2.4);
      T.put(p1, 0, 0, 4, 0, 0.1);
      T.put(p2, 0, 0, 0.8, Math.PI, 0);
      T.frame();
    });
  await p.evaluate(() => {
    score1 = score2 = 0;
  });
  await serve();
  await p.evaluate(() => T.aim(p1));
  await click(p);
  s = await S();
  R.ok('player 1 hits with the mouse', s.last === 1 && s.b.vz < 0, 'last touch ' + s.last);
  await p.evaluate(() => {
    T.pin(0, 1.9, 2.4);
    lastToucher = 1;
    T.put(p1, 0, 0, 4, 0, 0.1);
    T.aim(p1);
  });
  await click(p);
  s = await S();
  R.ok('touching twice in a row gives the rival the point', s.s[1] === 1 && s.s[0] === 0 && s.pause > 1, s.s.join(' : '));
  R.ok('and the message says why', /Double touch/.test(await p.textContent('#roundMsg')), await p.textContent('#roundMsg'));
  a = await S();
  await hold(p, ['KeyW'], 30);
  s = await S();
  R.ok('nobody moves between rounds', a.p[0].z === s.p[0].z && a.p[1].x === s.p[1].x);
  await p.evaluate(() => T.step(90));
  s = await S();
  R.ok(
    'then a new serve: balloon and players go back',
    s.pause <= 0 && s.b.y > 4.5 && near(s.p[0].x, 6, 0.1) && near(s.p[1].x, -6, 0.3) && s.last === 0,
  );
  await serve();
  await p.keyboard.down('ShiftRight');
  await p.evaluate(() => {
    for (let i = 0; i < 20; i++) {
      T.step(1);
      T.ball(0, 1.9, 2.4);
    }
  });
  const ch = (await S()).p[1].charge;
  await p.keyboard.up('ShiftRight');
  s = await S();
  R.ok('player 2 charges and hits with Right Shift', s.last === 2 && ch > 0.2 && s.b.vz > 0, 'charge ' + r2(ch));
  await p.evaluate(() => {
    T.pin(0, 1.9, 2.4);
    lastToucher = 2;
    T.put(p2, 0, 0, 0.8, Math.PI, 0);
    T.frame();
  });
  await p.keyboard.down('ShiftRight');
  await p.keyboard.up('ShiftRight');
  s = await S();
  R.ok('the foul works for player 2 as well', s.s[0] === 1, s.s.join(' : '));
  await p.evaluate(() => {
    roundPause = 0;
    T.pin();
    T.put(p1, 9, 0, 3);
    T.put(p2, -9, 0, 3);
    T.free();
    T.ball(0, 0.9, 5, 0, -2, 0);
    lastToucher = 1;
    lastSlapAt = -99;
    T.step(40);
  });
  s = await S();
  R.ok('floor after player 1 touched: his point', s.s[0] === 2, s.s.join(' : ') + ' ' + (await p.textContent('#roundMsg')));
  await p.evaluate(() => {
    roundPause = 0;
    T.free();
    T.ball(0, 0.9, 5, 0, -2, 0);
    lastToucher = 0;
  });
  a = await S();
  await p.evaluate(() => T.step(40));
  s = await S();
  R.ok('floor with no touch: 10 seconds off, no point', s.s[0] === 2 && near(a.time - s.time, 10.5, 0.8), r2(a.time - s.time) + ' s');
  // ---- the clock, overtime, the end ----
  await p.evaluate(() => {
    roundPause = 0;
    T.pin();
    score1 = score2 = 2;
    timeLeft = 0.3;
    suddenDeath = false;
    T.step(30);
  });
  R.ok('time up on a tie goes to overtime', await p.evaluate(() => suddenDeath && state === 'playing'));
  await p.evaluate(() => {
    T.free();
    T.ball(0, 0.9, 5, 0, -2, 0);
    lastToucher = 2;
    lastSlapAt = -99;
    T.step(40);
  });
  s = await S();
  R.ok('and the next point wins', s.state === 'ended' && s.s[1] === 3 && /wins/.test(await p.textContent('#endText')), s.s.join(' : '));
  await p.click('#endRematchBtn');
  await waitPlaying(p);
  s = await S();
  R.ok('REMATCH: 0 : 0 and full time', s.state === 'playing' && s.s.join() === '0,0' && s.time > 298, r2(s.time));
  await p.evaluate(() => {
    score1 = 4;
    T.free();
    T.ball(0, 0.9, 5, 0, -2, 0);
    lastToucher = 1;
    lastSlapAt = -99;
    T.step(40);
  });
  s = await S();
  R.ok('five points win the match', s.state === 'ended' && s.s[0] === 5, s.s.join(' : '));
  await p.click('#endMainBtn');
  await p.click('.modeCard[data-mode="free"]');
  await p.click('#playBtn');
  await waitPlaying(p);
  R.ok(
    'free play after a duel shows one full view',
    await p.evaluate(() => {
      T.frame();
      return mode === 'free' && !T.shown('divider') && !T.shown('ch2') && Math.abs(camera1.aspect - innerWidth / innerHeight) < 0.01;
    }),
  );
  R.ok('no page or console errors', !p.errs.length, p.errs.slice(0, 3));
}
