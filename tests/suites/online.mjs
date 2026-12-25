import { openPage, online, startOnline, waitPlaying, closePage, near, r2, sleep } from '../lib.mjs';
const until = async (page, f, arg, ms = 4000) => {
  try {
    await page.waitForFunction(f, arg, { timeout: ms, polling: 30 });
    return true;
  } catch (e) {
    return false;
  }
};
export default async function (env, R) {
  const h = await openPage(env, { w: 640, h: 400 }),
    g = await openPage(env, { w: 640, h: 400 }),
    H = () => h.evaluate(() => T.snap()),
    G = () => g.evaluate(() => T.snap());
  // ---- lobby ----
  await g.click('.modeCard[data-place="online"]');
  await g.click('#guestCard');
  R.ok('a nickname is required', /nickname/i.test(await g.textContent('#connStatus')));
  await g.click('#menuBackBtn');
  const code = await online([h, g], { map: 'living' });
  R.ok('the room has a 4-letter code', /^[A-Z0-9]{4}$/.test(code), code);
  R.ok(
    'both names show in the lobby',
    await until(h, () => /Dana/.test(document.getElementById('roster').textContent) && /Noam/.test(document.getElementById('roster').textContent)),
  );
  await startOnline([h, g]);
  let a = await H(),
    b = await G();
  R.ok(
    'both are playing the same map',
    a.state === 'playing' &&
      b.state === 'playing' &&
      a.map === 'living' &&
      b.map === 'living' &&
      a.isHost &&
      !b.isHost &&
      a.myNum === 1 &&
      b.myNum === 2,
  );
  R.ok(
    'names on the scoreboard',
    /Dana/.test(await h.textContent('#name1')) && /Noam/.test(await h.textContent('#name2')) && /Dana/.test(await g.textContent('#name1')),
  );
  const who = async q =>
    q.evaluate(async () => {
      T.log = [];
      await new Promise(r => setTimeout(r, 200));
      const l = T.log.filter(x => x.main).pop();
      T.log = null;
      return l ? l.bodies : [];
    });
  const wh = await who(h),
    wg = await who(g);
  R.ok('each screen draws only the rival', wh.join() === 'false,true,false,false' && wg.join() === 'true,false,false,false', { host: wh, guest: wg });
  // ---- moving: each sees the other ----
  const PIN = () => {
    T.pin(0, 7, 0);
    lastToucher = 0;
  };
  await h.evaluate(PIN);
  await h.evaluate(() => T.put(p1, 5, 0, 5, 0));
  await g.evaluate(() => T.put(p2, -4, 0, 6, 0));
  await sleep(250);
  R.ok(
    'each sees where the other stands',
    (await until(h, () => Math.hypot(p2.pos.x + 4, p2.pos.z - 6) < 0.15)) && (await until(g, () => Math.hypot(p1.pos.x - 5, p1.pos.z - 5) < 0.15)),
  );
  await h.keyboard.down('KeyW');
  await g.keyboard.down('KeyW');
  await sleep(350);
  await h.keyboard.up('KeyW');
  await g.keyboard.up('KeyW');
  await sleep(350);
  a = await H();
  b = await G();
  R.ok(
    'the host walks and the guest sees it',
    a.p[0].z < 4 && near(a.p[0].z, b.p[0].z, 0.15) && near(a.p[0].x, b.p[0].x, 0.15),
    `host ${r2(a.p[0].z)}, seen ${r2(b.p[0].z)}`,
  );
  R.ok(
    'the guest walks and the host sees it',
    b.p[1].z < 5 && near(a.p[1].z, b.p[1].z, 0.15) && near(a.p[1].x, b.p[1].x, 0.15),
    `guest ${r2(b.p[1].z)}, seen ${r2(a.p[1].z)}`,
  );
  await g.evaluate(() => {
    p2.yaw = 1.2;
  });
  R.ok('the host sees the guest turn', await until(h, () => Math.abs(p2.yaw - 1.2) < 0.05));
  await h.keyboard.press('Space', { delay: 120 });
  R.ok('the guest sees the host jump', await until(g, () => p1.pos.y > 0.4, null, 1500));
  await sleep(700);
  // ---- hitting ----
  const hitHost = async () => {
    await h.evaluate(() => {
      T.put(p1, 5, 0, 5, 0, 0);
      T.ball(...T.ahead(p1, 1.5));
    });
    await h.mouse.down();
    await sleep(120);
    await h.evaluate(() => T.ball(...T.ahead(p1, 1.5)));
    await h.mouse.up();
  };
  const hitGuest = async () => {
    await g.evaluate(() => T.put(p2, -4, 0, 6, 0, 0));
    await sleep(200);
    await h.evaluate(() => T.ball(-4, 1.6, 4.5));
    await until(g, () => balloon.position.distanceTo(new THREE.Vector3(-4, 1.6, 4.5)) < 0.12);
    await g.evaluate(() => {
      p2.slapTimer = 0;
      T.aim(p2);
    });
    await g.mouse.down();
    await sleep(120);
    await g.mouse.up();
  };
  await hitHost();
  a = await H();
  R.ok('the host hits', a.last === 1 && Math.hypot(a.b.vx, a.b.vz) > 0.3, `last touch ${a.last}`);
  R.ok('the guest knows who touched', await until(g, () => lastToucher === 1));
  await sleep(400);
  await h.evaluate(() => {
    balloonDrag = 0.42;
    balloonVel.set(-3, 2, -1);
  });
  await sleep(500);
  const pos = await Promise.all([H(), G()]);
  const gap = Math.hypot(pos[0].b.x - pos[1].b.x, pos[0].b.y - pos[1].b.y, pos[0].b.z - pos[1].b.z);
  R.ok('both see the balloon in the same place while it flies', gap < 0.5, r2(gap) + ' m apart');
  await h.evaluate(() => {
    balloonDrag = 9;
    balloonVel.set(0, 0, 0);
    p1.slapTimer = 0;
  });
  await hitHost();
  a = await H();
  R.ok(
    'the host may not hit twice in a row',
    a.last === 1 && a.s.join() === '0,0' && /rival/.test(await h.textContent('#netMsg')),
    await h.textContent('#netMsg'),
  );
  await sleep(300);
  await hitGuest();
  R.ok('the guest hits and the host applies it', await until(h, () => lastToucher === 2), `last touch ${(await H()).last}`);
  a = await H();
  R.ok(
    'and the balloon moves on the host',
    await h.evaluate(() => balloon.position.distanceTo(new THREE.Vector3(-4, 1.6, 4.5)) > 0.1 || balloonVel.length() > 0.3),
  );
  await sleep(500);
  await hitGuest();
  await sleep(300);
  R.ok(
    'the guest may not hit twice in a row',
    (await H()).last === 2 && (await H()).s.join() === '0,0' && /rival/.test(await g.textContent('#netMsg')),
    await g.textContent('#netMsg'),
  );
  await sleep(300);
  await hitHost();
  R.ok("then it is the host's turn again", (await H()).last === 1);
  // ---- points ----
  await h.evaluate(() => {
    T.put(p1, 5, 0, 5, 0);
    lastToucher = 1;
    lastSlapAt = -99;
    T.free();
    T.ball(0, 0.9, 6, 0, -1, 0);
  });
  R.ok('the floor gives the last toucher a point', await until(h, () => score1 === 1));
  R.ok('the guest gets the same score', await until(g, () => score1 === 1 && score2 === 0 && document.getElementById('score1').textContent === '1'));
  R.ok(
    'both see the message',
    /scores/.test(await h.textContent('#roundMsg')) && /scores/.test(await g.textContent('#roundMsg')),
    await g.textContent('#roundMsg'),
  );
  R.ok(
    'a new serve follows for both',
    (await until(h, () => roundPause <= 0 && balloon.position.y > 3, null, 6000)) &&
      (await until(g, () => roundPause <= 0 && balloon.position.y > 3, null, 6000)),
  );
  await sleep(300);
  a = await H();
  b = await G();
  R.ok('the clocks agree', near(a.time, b.time, 0.4), `${r2(a.time)} / ${r2(b.time)}`);
  // ---- a menu does not stop the match ----
  await g.evaluate(() => document.exitPointerLock());
  await until(g, () => state === 'paused');
  const t1 = (await H()).time;
  await h.evaluate(PIN);
  await sleep(500);
  R.ok('an open menu does not freeze an online match', (await H()).time < t1 - 0.3 && (await g.evaluate(() => T.shown('liveWarn'))));
  await g.click('#resumeBtn');
  await waitPlaying(g);
  // ---- the end and a rematch ----
  await h.evaluate(() => {
    score1 = 4;
    lastToucher = 1;
    lastSlapAt = -99;
    T.free();
    T.ball(0, 0.9, 6, 0, -1, 0);
  });
  R.ok('the match ends for both', (await until(h, () => state === 'ended')) && (await until(g, () => state === 'ended')));
  R.ok(
    'both read the same result',
    /Dana wins/.test(await h.textContent('#endText')) && /Dana wins/.test(await g.textContent('#endText')),
    (await g.innerText('#endText')).split('\n').slice(0, 2).join(' '),
  );
  await g.click('#endRematchBtn');
  R.ok('the guest waits for the host', /host/.test(await g.textContent('#rematchNote')));
  await h.click('#endRematchBtn');
  await Promise.all([waitPlaying(h, 20000), waitPlaying(g, 20000)]);
  a = await H();
  b = await G();
  R.ok('rematch: both play again from 0 : 0', a.s.join() === '0,0' && b.s.join() === '0,0' && a.map === b.map, a.map);
  await h.evaluate(PIN);
  await h.evaluate(() => T.put(p1, 5, 0, 5, 0));
  R.ok('and still see each other', await until(g, () => Math.hypot(p1.pos.x - 5, p1.pos.z - 5) < 0.2));
  // ---- somebody leaves ----
  await g.evaluate(() => document.exitPointerLock());
  await until(g, () => state === 'paused');
  await g.click('#pauseMainBtn');
  R.ok(
    'MAIN MENU tells the other player',
    await until(h, () => state === 'ended' && /left/.test(document.getElementById('endText').textContent), null, 3000),
  );
  await g.click('#menuBackBtn').catch(() => {});
  await g.evaluate(() => showMenuStep('home'));
  await g.click('.modeCard[data-place="local"]');
  await g.click('.mapBtn[data-map="living"]');
  await g.click('#playBtn');
  await waitPlaying(g);
  await h.evaluate(() => {
    balloonDrag = 0;
    balloonGravity = 0;
    T.ball(0, 6, 0, 5, 0, 0);
  });
  await g.evaluate(() => {
    T.pin(-6, 6, 0);
  });
  await sleep(300);
  b = await G();
  R.ok('after leaving online, the old room does not push the balloon in a local game', Math.abs(b.b.vx) < 0.5, `speed ${r2(b.b.vx)}`);
  await closePage(g);
  R.ok(
    'when a player leaves, the other is told',
    await until(h, () => state === 'ended' && /left/.test(document.getElementById('endText').textContent), null, 6000),
    (await h.innerText('#endText')).split('\n')[0],
  );
  R.ok('no page or console errors', !h.errs.length && !g.errs.length, [...h.errs, ...g.errs].slice(0, 3));
}
