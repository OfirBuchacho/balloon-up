import { openPage, online, startOnline, served, inRoom, waitPlaying, closePage, near, r2, sleep } from '../lib.mjs';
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
    G = () => g.evaluate(() => T.snap()),
    status = p => p.textContent('#hostStatus'),
    pill = p => p.evaluate(() => document.querySelector('.turnPill').textContent),
    say = p => p.evaluate(() => document.getElementById('roundMsg').innerText.replace(/\n+/g, ' / '));
  // ---- the room ----
  await g.click('.modeCard[data-place="online"]');
  await g.click('#guestCard');
  R.ok('a nickname is required', /nickname/i.test(await g.textContent('#connStatus')));
  await g.click('#menuBackBtn');
  await online([h], { map: 'living' });
  R.ok('START MATCH is there from the first moment', await h.evaluate(() => T.shown('startMatchBtn')));
  R.ok('and the room says what is missing', /friend/i.test(await status(h)), await status(h));
  await h.click('#startMatchBtn');
  await sleep(200);
  R.ok('alone it does not start', (await H()).state === 'menu' && /friend/i.test(await status(h)), await status(h));
  const code = await h.textContent('#roomCode');
  await g.click('.modeCard[data-place="online"]');
  await g.fill('#nameInput', 'Noam');
  await g.click('#guestCard');
  await g.fill('#codeInput', 'QQQQ');
  await g.click('#confirmJoinBtn');
  R.ok('a wrong code gets an answer', await until(g, () => /no room/i.test(joinError.textContent)), await g.textContent('#joinError'));
  await g.fill('#codeInput', code.toLowerCase());
  await g.press('#codeInput', 'Enter');
  await inRoom(g);
  const both = p => until(p, () => /Dana/.test(lobbyRoom.innerText) && /Noam/.test(lobbyRoom.innerText) && /1 vs 1/.test(lobbyRoom.innerText));
  R.ok('both see the same room: Dana against Noam', (await both(h)) && (await both(g)));
  R.ok(
    'the host may start, the guest waits for her',
    (await until(h, () => /Ready/.test(hostStatus.textContent))) &&
      /Dana/.test(await status(g)) &&
      !(await g.evaluate(() => T.shown('startMatchBtn'))),
    await status(g),
  );
  await g.click('#roomColors .swatch:nth-child(6)');
  R.ok('a colour is picked in the room, and everybody sees it', await until(h, () => room.players.find(p => p.num === 2).color === 4));
  await g.click('#roomColors .swatch:nth-child(2)');
  await sleep(200);
  R.ok('nobody gets the colour of the other side', await g.evaluate(() => room.players.find(p => p.num === 2).color === 4));
  await h.click('#setupBtn');
  await h.click('.timeBtn[data-time="300"]');
  await h.click('#playBtn');
  R.ok(
    'the host can change the match from the room',
    (await until(g, () => /5 min/.test(document.getElementById('setupText').textContent))) && (await h.evaluate(() => T.shown('lobbyRoom'))),
    await g.textContent('#setupText'),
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
      b.myNum === 2 &&
      a.matchMode === '1v1' &&
      near(a.time, 300, 3),
    `${a.matchMode}, ${r2(a.time)} s`,
  );
  R.ok(
    'names on the scoreboard, and which side is mine',
    /Dana/.test(await h.textContent('#name1')) &&
      /Noam/.test(await h.textContent('#name2')) &&
      /Dana/.test(await g.textContent('#name1')) &&
      (await h.evaluate(() => name1.className.includes('me'))) &&
      (await g.evaluate(() => name2.className.includes('me'))),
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
  R.ok('a new serve belongs to nobody yet', /anyone/.test(await pill(h)) && /anyone/.test(await pill(g)), await pill(h));
  // ---- moving: each sees the other ----
  const PIN = () => T.pin(0, 7, 0);
  await h.evaluate(PIN);
  await h.evaluate(() => T.put(p1, 5, 0, 5, 0));
  await g.evaluate(() => T.put(p2, -4, 0, 6, 0));
  R.ok(
    'each sees where the other stands',
    (await until(h, () => Math.hypot(p2.pos.x + 4, p2.pos.z - 6) < 0.05)) && (await until(g, () => Math.hypot(p1.pos.x - 5, p1.pos.z - 5) < 0.05)),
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
    a.p[0].z < 4 && near(a.p[0].z, b.p[0].z, 0.05) && near(a.p[0].x, b.p[0].x, 0.05),
    `host ${r2(a.p[0].z)}, seen ${r2(b.p[0].z)}`,
  );
  R.ok(
    'the guest walks and the host sees it',
    b.p[1].z < 5 && near(a.p[1].z, b.p[1].z, 0.05) && near(a.p[1].x, b.p[1].x, 0.05),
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
      const q = lastToucher,
        t = teamTouches;
      T.ball(...T.ahead(p1, 1.5));
      lastToucher = q;
      teamTouches = t;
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
  R.ok(
    "both read that it's the guest's turn",
    /NOAM'S TURN/.test(await pill(h)) && /YOUR TURN/.test(await pill(g)),
    `${await pill(h)} | ${await pill(g)}`,
  );
  await sleep(300);
  await h.evaluate(() => {
    balloonDrag = 0.42;
    balloonVel.set(-3, 2, -1);
  });
  await g.evaluate(() => {
    balloonDrag = 0.42;
  });
  await sleep(500);
  const pos = await Promise.all([H(), G()]);
  const gap = Math.hypot(pos[0].b.x - pos[1].b.x, pos[0].b.y - pos[1].b.y, pos[0].b.z - pos[1].b.z);
  R.ok('both see the balloon in the same place while it flies', gap < 0.25, r2(gap) + ' m apart');
  await h.evaluate(() => {
    balloonDrag = 9;
    balloonVel.set(0, 0, 0);
    p1.slapTimer = 0;
  });
  await hitHost();
  a = await H();
  R.ok(
    'the host may not hit twice in a row, and nobody gets a point for it',
    a.last === 1 && a.s.join() === '0,0' && /NOT TWICE/.test(await pill(h)),
    await pill(h),
  );
  await sleep(300);
  await hitGuest();
  R.ok('the guest hits and the referee agrees', await until(h, () => lastToucher === 2), `last touch ${(await H()).last}`);
  R.ok(
    'and the balloon moves for both',
    await h.evaluate(() => balloon.position.distanceTo(new THREE.Vector3(-4, 1.6, 4.5)) > 0.1 || balloonVel.length() > 0.3),
  );
  R.ok('his hit is confirmed, not only believed', await until(g, () => !claim && !trust && lastToucher === 2));
  await sleep(500);
  await hitGuest();
  await sleep(300);
  R.ok(
    'the guest may not hit twice in a row either',
    (await H()).last === 2 && (await H()).s.join() === '0,0' && /NOT TWICE/.test(await pill(g)),
    await pill(g),
  );
  await sleep(300);
  await hitHost();
  R.ok("then it is the host's turn again", (await H()).last === 1);
  // ---- points ----
  const fall = (last, s) =>
    h.evaluate(
      ([last, s]) => {
        T.put(p1, 9, 0, -3);
        roundPause = 0;
        T.free();
        if (s) setScore(...s);
        T.ball(0, 0.9, 6, 0, -1, 0);
        lastToucher = last;
        teamTouches = 1;
        lastSlapAt = -99;
      },
      [last, s],
    );
  await g.evaluate(() => {
    T.free();
    T.put(p2, -9, 0, -3);
  });
  await fall(1);
  R.ok("it lands on the guest's turn: a point for the host", await until(h, () => score1 === 1 && score2 === 0));
  R.ok('the guest gets the same score', await until(g, () => score1 === 1 && score2 === 0 && document.getElementById('score1').textContent === '1'));
  R.ok(
    'each reads it from his own side',
    /YOUR POINT.*Noam's turn/.test(await say(h)) && /POINT FOR DANA.*your turn/.test(await say(g)),
    `${await say(h)} | ${await say(g)}`,
  );
  R.ok(
    'a new serve follows for both',
    (await until(h, () => round === 2 && roundPause <= 0 && balloon.position.y > 3, null, 6000)) &&
      (await until(g, () => round === 2 && roundPause <= 0 && balloon.position.y > 3, null, 6000)),
  );
  await sleep(300);
  a = await H();
  b = await G();
  R.ok('the clocks agree', near(a.time, b.time, 0.15), `${r2(a.time)} / ${r2(b.time)}`);
  R.ok(
    'both stand equally far from the balloon and look at it',
    near(a.p[0].x, -b.p[1].x, 0.05) && near(a.p[0].z, b.p[1].z, 0.05) && near(a.p[0].yaw, Math.atan2(a.p[0].x, a.p[0].z - 0.5), 0.02),
    `${r2(a.p[0].x)},${r2(a.p[0].z)} / ${r2(b.p[1].x)},${r2(b.p[1].z)}`,
  );
  await fall(2);
  R.ok(
    "it lands on the host's turn: a point for the guest",
    (await until(h, () => score2 === 1)) && (await until(g, () => score2 === 1)) && /YOUR POINT.*Dana's turn/.test(await say(g)),
    await say(g),
  );
  await until(h, () => round === 3 && roundPause <= 0, null, 6000);
  await until(g, () => round === 3 && roundPause <= 0, null, 6000);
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
  await fall(1, [4, 1]);
  R.ok(
    'the last point is shown on both screens first',
    (await until(g, () => score1 === 5)) && (await g.evaluate(() => state)) === 'playing' && /POINT FOR DANA/.test(await say(g)),
    await say(g),
  );
  R.ok('then the match ends for both', (await until(h, () => state === 'ended')) && (await until(g, () => state === 'ended')));
  R.ok(
    'both read the same result, each from his side',
    /Dana wins/.test(await h.textContent('#endText')) &&
      /5 : 1/.test(await g.textContent('#endText')) &&
      /YOU WIN/.test(await h.textContent('#endTitle')) &&
      /YOU LOST/.test(await g.textContent('#endTitle')),
    (await g.innerText('#endMenu')).split('\n').slice(0, 3).join(' '),
  );
  R.ok(
    'the guest waits for the host',
    (await until(g, () => /Dana/.test(rematchNote.textContent))) && !(await g.evaluate(() => T.shown('endRematchBtn'))),
    await g.textContent('#rematchNote'),
  );
  await h.click('#endRematchBtn');
  await served([h, g]);
  a = await H();
  b = await G();
  R.ok('rematch: both play again from 0 : 0', a.s.join() === '0,0' && b.s.join() === '0,0' && a.map === b.map, a.map);
  await h.evaluate(PIN);
  await h.evaluate(() => T.put(p1, 5, 0, 5, 0));
  R.ok('and still see each other', await until(g, () => Math.hypot(p1.pos.x - 5, p1.pos.z - 5) < 0.2));
  // ---- back to the room, the other way round ----
  await fall(2, [0, 4]);
  await until(h, () => state === 'ended', null, 6000);
  await until(g, () => state === 'ended', null, 6000);
  await h.click('#endRoomBtn');
  await g.click('#endRoomBtn');
  R.ok('after a match both can go back to the room', (await both(h)) && (await until(h, () => /Ready/.test(hostStatus.textContent))));
  await g.click('#side1 .sideBtn');
  R.ok('two in one team: START says why it waits', await until(h, () => /each team/i.test(hostStatus.textContent)), await status(h));
  await h.click('#startMatchBtn');
  await sleep(250);
  R.ok('and does not start', (await H()).state === 'menu');
  await h.click('#side2 .sideBtn');
  await until(h, () => /Ready/.test(hostStatus.textContent));
  await startOnline([h, g]);
  R.ok('the sides have changed', /Noam/.test(await h.textContent('#name1')) && /Dana/.test(await h.textContent('#name2')));
  await h.evaluate(PIN);
  await fall(1);
  R.ok(
    'and the point still goes to whoever hit it',
    (await until(g, () => score2 === 1 && score1 === 0)) && /YOUR POINT/.test(await say(h)),
    await say(h),
  );
  // ---- somebody leaves ----
  await g.evaluate(() => document.exitPointerLock());
  await until(g, () => state === 'paused');
  await g.click('#pauseMainBtn');
  R.ok(
    'leaving tells the other player at once',
    await until(h, () => state === 'ended' && /Noam left/.test(document.getElementById('endText').textContent), null, 2000),
    (await h.innerText('#endText')).split('\n')[0],
  );
  R.ok('and brings me to the first menu', await g.evaluate(() => T.shown('homeStep')));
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
  R.ok('the old room does not reach into a local game', !b.online && Math.abs(b.b.vx) < 0.5, `speed ${r2(b.b.vx)}`);
  await closePage(g);
  // ---- the same room, another friend, by the link ----
  await h.click('#endRoomBtn');
  R.ok(
    'the room is still there, and waits for a friend',
    await until(h, () => T.shown('lobbyRoom') && /friend/i.test(hostStatus.textContent)),
    await status(h),
  );
  const f = await openPage(env, { w: 640, h: 400, query: '?room=' + code });
  R.ok(
    'a link with the code opens the online page',
    await f.evaluate(() => T.shown('nameInput') && /invited/i.test(guestCard.innerText)),
    await f.innerText('#guestCard'),
  );
  await f.fill('#nameInput', 'Gil');
  await f.waitForFunction(() => socket && socket.connected);
  await f.click('#guestCard');
  await inRoom(f);
  R.ok('a nickname and one click, and he is in', await until(h, () => /Gil/.test(lobbyRoom.innerText) && /Ready/.test(hostStatus.textContent)));
  await startOnline([h, f]);
  R.ok('and they play', (await f.evaluate(() => T.snap())).state === 'playing');
  await closePage(f);
  R.ok(
    'closing the window is a goodbye too',
    await until(h, () => state === 'ended' && /Gil left/.test(document.getElementById('endText').textContent), null, 3000),
    (await h.innerText('#endText')).split('\n')[0],
  );
  R.ok('no page or console errors', !h.errs.length && !g.errs.length && !f.errs.length, [...h.errs, ...g.errs, ...f.errs].slice(0, 3));
}
