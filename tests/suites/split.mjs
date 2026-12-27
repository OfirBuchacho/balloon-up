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
  (await import('fs')).writeFileSync(new URL(`../shots/${env.old ? 'old' : 'new'}-split.jpg`, import.meta.url), Buffer.from(v.url.split(',')[1], 'base64'));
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
  const again = n =>
    p.evaluate(n => {
      T.pin(0, 1.9, 2.4);
      lastToucher = n;
      T.put(p1, 0, 0, 4, 0, 0.1);
      T.put(p2, 0, 0, 0.8, Math.PI, 0);
      T.aim(p1);
    }, n);
  const pills = () => p.evaluate(() => [...document.querySelectorAll('.turnPill')].map(e => (e.classList.contains('hidden') ? '' : e.textContent)));
  await again(1);
  await click(p);
  s = await S();
  R.ok(
    'hitting twice in a row does nothing: no hit, no point',
    s.last === 1 && s.s.join() === '0,0' && s.pause <= 0 && Math.hypot(s.b.vx, s.b.vy, s.b.vz) < 0.2,
    `score ${s.s.join(' : ')}, speed ${r2(Math.hypot(s.b.vx, s.b.vy, s.b.vz))}`,
  );
  R.ok('and his half says why', /NOT TWICE.*Player 2/.test((await pills())[0]), (await pills())[0]);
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
  await again(2);
  await p.keyboard.down('ShiftRight');
  await p.keyboard.up('ShiftRight');
  s = await S();
  R.ok('player 2 may not hit twice either', s.last === 2 && s.s.join() === '0,0', s.s.join(' : '));
  await p.waitForTimeout(1200);
  await p.evaluate(() => HUD.turn());
  R.ok(
    'each half says whose turn it is',
    /YOUR TURN/.test((await pills())[0]) && /PLAYER 1'S TURN/.test((await pills())[1]),
    (await pills()).join(' | '),
  );
  // ---- the floor ----
  const fall = (last, since = 9, more = {}) =>
    p.evaluate(
      ([last, since, more]) => {
        roundPause = 0;
        T.put(p1, 9, 0, 3);
        T.put(p2, -9, 0, 3);
        T.free();
        T.ball(0, 0.9, 5, 0, -2, 0);
        lastToucher = last;
        lastSlapAt = NET.now() / 1000 - since;
        if (more.s) [score1, score2] = more.s;
        T.step(16);
        return document.getElementById('roundMsg').innerText;
      },
      [last, since, more],
    );
  let msg = await fall(1);
  s = await S();
  R.ok('it lands on the turn of player 2: a point for player 1', s.s.join() === '1,0' && s.pause > 1, s.s.join(' : '));
  R.ok('and the message says who and why', /POINT FOR PLAYER 1/.test(msg) && /Player 2's turn/.test(msg), msg.replace(/\n+/g, ' / '));
  a = await S();
  await hold(p, ['KeyW'], 30);
  s = await S();
  R.ok('nobody moves between rounds', a.p[0].z === s.p[0].z && a.p[1].x === s.p[1].x);
  await p.evaluate(() => T.step(110));
  s = await S();
  R.ok(
    'then a new serve: the balloon in the middle, both equally far from it',
    s.pause <= 0 && s.b.y > 4.5 && s.last === 0 && s.p[0].x > 5 && near(s.p[0].x, -s.p[1].x, 0.05) && near(s.p[0].z, s.p[1].z, 0.05),
    `${r2(s.p[0].x)},${r2(s.p[0].z)} and ${r2(s.p[1].x)},${r2(s.p[1].z)}`,
  );
  R.ok(
    'and player 1 looks at the balloon',
    await p.evaluate(() => {
      const d = new THREE.Vector3();
      T.frame();
      camera1.getWorldDirection(d);
      return settings.view === 'third' || d.angleTo(balloon.position.clone().sub(camera1.position)) < 0.45;
    }),
  );
  msg = await fall(1, 0.2);
  s = await S();
  R.ok(
    "a hit that doesn't keep it up is no save: the point goes to the other side",
    s.s.join() === '1,1' && /didn't keep it up/.test(msg),
    msg.replace(/\n+/g, ' / '),
  );
  a = await S();
  msg = await fall(0);
  s = await S();
  R.ok('floor with no touch: 10 seconds off, no point', s.s.join() === '1,1' && near(a.time - s.time, 10.3, 0.4), r2(a.time - s.time) + ' s');
  // ---- the clock, overtime, the end ----
  await p.evaluate(() => {
    roundPause = 0;
    T.pin();
    score1 = score2 = 2;
    timeLeft = 0.3;
    suddenDeath = false;
    T.step(30);
  });
  R.ok(
    'time up on a tie goes to overtime',
    await p.evaluate(() => suddenDeath && state === 'playing' && /OVERTIME/.test(document.getElementById('roundMsg').textContent)),
  );
  await fall(2);
  s = await S();
  R.ok('the next point wins, and everybody can read it first', s.s[1] === 3 && s.state === 'playing' && s.pause > 1, s.s.join(' : '));
  await p.evaluate(() => T.step(130));
  s = await S();
  R.ok('then the match is over', s.state === 'ended' && /wins/.test(await p.textContent('#endText')), s.s.join(' : '));
  await p.click('#endRematchBtn');
  await waitPlaying(p);
  s = await S();
  R.ok('REMATCH: 0 : 0 and full time', s.state === 'playing' && s.s.join() === '0,0' && s.time > 298, r2(s.time));
  await fall(1, 9, { s: [4, 0] });
  await p.evaluate(() => T.step(130));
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
