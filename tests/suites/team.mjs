import { openPage, online, startOnline, inRoom, closePage, near, r2, sleep } from '../lib.mjs';
const until = async (page, f, arg, ms = 4000) => {
  try {
    await page.waitForFunction(f, arg, { timeout: ms, polling: 40 });
    return true;
  } catch (e) {
    return false;
  }
};
export default async function (env, R) {
  const P = [];
  for (let i = 0; i < 3; i++) P.push(await openPage(env, { w: 480, h: 320 }));
  const all = async f => (await Promise.all(P.map(f))).every(Boolean),
    S = () => Promise.all(P.map(p => p.evaluate(() => T.snap()))),
    pill = p => p.evaluate(() => document.querySelector('.turnPill').textContent),
    say = p => p.evaluate(() => document.getElementById('roundMsg').innerText.replace(/\n+/g, ' / ')),
    status = p => p.textContent('#hostStatus');
  // ---- three friends: two against one ----
  const code = await online(P, { map: 'living' });
  R.ok(
    'three in a room: 2 vs 1, ready to start',
    await until(P[0], () => /2 vs 1/.test(lobbyRoom.innerText) && /Ready/.test(hostStatus.textContent)),
    await status(P[0]),
  );
  const colours = () => P[1].evaluate(() => [1, 2, 3].map(n => room.players.find(p => p.num === n).color));
  let c = await colours();
  R.ok('partners have the same colour, the other side another', c[0] === c[2] && c[1] !== c[0], c);
  await P[2].click('#roomColors .swatch:nth-child(7)');
  R.ok('one of them picks another colour, for both', await until(P[1], () => [1, 3].every(n => room.players.find(p => p.num === n).color === 5)), await colours());
  await P[2].click('#side2 .sideBtn');
  R.ok('the third one can change sides: 1 vs 2', await until(P[0], () => /1 vs 2/.test(lobbyRoom.innerText) && /Ready/.test(hostStatus.textContent)));
  c = await colours();
  R.ok('and he gets the colour of his new side', c[2] === c[1] && c[0] === 5, c);
  await P[2].click('#side1 .sideBtn');
  await until(P[0], () => /2 vs 1/.test(lobbyRoom.innerText));
  await startOnline(P);
  R.ok('the shirts in the match are the colours of the sides', await all(p => p.evaluate(() => wears[0] === 5 && wears[2] === 5 && wears[1] === 3)));
  let s = await S();
  R.ok(
    'all three are playing 2 vs 1',
    s.every(x => x.state === 'playing' && x.matchMode === '2v1'),
    s.map(x => x.matchMode).join(' '),
  );
  R.ok('the scoreboard shows the sides', /Dana & Gil/.test(await P[1].textContent('#name1')) && /Noam/.test(await P[1].textContent('#name2')));
  R.ok(
    'everybody stands on his own side, in a place of his own',
    s[0].p[0].x > 3 && s[2].p[2].x > 3 && s[1].p[1].x < -3 && Math.hypot(s[0].p[0].x - s[2].p[2].x, s[0].p[0].z - s[2].p[2].z) > 2,
    [s[0].p[0], s[1].p[1], s[2].p[2]].map(q => `${r2(q.x)},${r2(q.z)}`).join(' | '),
  );
  await P[0].evaluate(() => T.pin(0, 7, 0));
  /* n hits the balloon, on his own computer. The balloon hangs still, so only the bookkeeping changes. */
  const hit = async n => {
    const p = P[n - 1];
    await p.evaluate(n => {
      const me = players[n - 1];
      T.put(me, [0, 4, -4, 2, -2][n], 0, 7, 0, 0);
      me.slapTimer = 0;
    }, n);
    const at = await p.evaluate(() => T.ahead(myPlayer(), 1.5));
    await P[0].evaluate(at => {
      const keep = [lastToucher, teamTouches];
      balloonDrag = 9;
      T.ball(...at);
      [lastToucher, teamTouches] = keep;
    }, at);
    await until(p, at => balloon.position.distanceTo(new THREE.Vector3(...at)) < 0.1 && drift.length() < 0.03, at);
    await p.evaluate(() => {
      const me = myPlayer();
      T.aim(me);
      startCharge(me);
      releaseSlap(me, myCamera());
    });
    await sleep(250);
    return P[0].evaluate(() => ({ last: lastToucher, n: teamTouches, s: [score1, score2].join(':') }));
  };
  const turns = async () => (await Promise.all(P.map(p => p.evaluate(() => turnOf(myNum))))).join(' ');
  let t = await hit(1);
  R.ok('Dana hits: Noam must save it, Gil may help', t.last === 1 && t.n === 1 && (await turns()) === 'them you may', await turns());
  R.ok(
    'and everybody reads it',
    /NOAM'S TURN/.test(await pill(P[0])) && /YOUR TURN/.test(await pill(P[1])) && /you may hit it too/i.test(await pill(P[2])),
    (await Promise.all(P.map(pill))).join(' | '),
  );
  t = await hit(3);
  const n3 = await hit(1);
  R.ok(
    'partners may pass it, up to three hits',
    t.last === 3 && t.n === 2 && n3.last === 1 && n3.n === 3 && (await turns()) === 'them you them',
    await turns(),
  );
  t = await hit(3);
  R.ok(
    'a fourth hit does nothing, and costs nothing',
    t.last === 1 && t.n === 3 && t.s === '0:0' && /THREE HITS/.test(await pill(P[2])),
    await pill(P[2]),
  );
  t = await hit(2);
  R.ok('Noam hits it back: now both others must save it', t.last === 2 && t.n === 1 && (await turns()) === 'you them you', await turns());
  const fall = (last, n = 1) =>
    P[0].evaluate(
      ([last, n]) => {
        roundPause = 0;
        T.free();
        T.ball(0, 0.9, 6, 0, -1, 0);
        lastToucher = last;
        teamTouches = n;
        lastSlapAt = -99;
      },
      [last, n],
    );
  for (const p of P)
    await p.evaluate(() => {
      T.free();
      T.put(myPlayer(), 9, 0, -3);
    });
  await fall(2);
  R.ok('it lands: a point for Noam, on all three screens', await all(p => until(p, () => score1 === 0 && score2 === 1)));
  R.ok("and Gil reads that it was his team's turn", /POINT FOR NOAM.*your team's turn/.test(await say(P[2])), await say(P[2]));
  await until(P[0], () => round === 2 && roundPause <= 0, null, 6000);
  await sleep(200);
  await fall(3, 2);
  R.ok(
    'a point for the pair',
    (await all(p => until(p, () => score1 === 1 && score2 === 1))) &&
      /POINT FOR YOUR TEAM/.test(await say(P[0])) &&
      /POINT FOR DANA & GIL.*your turn/.test(await say(P[1])),
    await say(P[1]),
  );
  // ---- one of the pair leaves, the match goes on ----
  await P[2].evaluate(() => {
    document.exitPointerLock();
  });
  await until(P[2], () => state === 'paused');
  await P[2].click('#pauseMainBtn');
  R.ok(
    'one of the pair leaves: the others play on, 1 against 1',
    (await until(P[0], () => !players[2].active && /Gil left/.test(netMsg.textContent))) &&
      (await P[1].evaluate(() => state === 'playing' && !players[2].active && name1.textContent === 'Dana')),
    await P[0].textContent('#netMsg'),
  );
  await sleep(300);
  s = await S();
  R.ok('with the same score', s[0].state === 'playing' && s[0].s.join() === '1,1' && s[1].s.join() === '1,1');
  await P[1].evaluate(() => {
    document.exitPointerLock();
  });
  await until(P[1], () => state === 'paused');
  await P[1].click('#pauseMainBtn');
  R.ok('nobody left on the other side: the match is over', await until(P[0], () => state === 'ended' && /Noam left/.test(endText.textContent)));
  // ---- four friends ----
  await P[0].click('#endRoomBtn');
  P.push(await openPage(env, { w: 480, h: 320 }));
  for (const [i, name] of [
    [1, 'Noam'],
    [2, 'Gil'],
    [3, 'Tal'],
  ]) {
    await P[i].click('.modeCard[data-place="online"]');
    await P[i].fill('#nameInput', name);
    await P[i].waitForFunction(() => socket && socket.connected);
    await P[i].click('#guestCard');
    await P[i].fill('#codeInput', code);
    await P[i].click('#confirmJoinBtn');
    await inRoom(P[i]);
  }
  R.ok('four in the same room: 2 vs 2', await all(p => until(p, () => /2 vs 2/.test(lobbyRoom.innerText))));
  const extra = await openPage(env, { w: 320, h: 240, query: '?room=' + code });
  await extra.fill('#nameInput', 'Fifth');
  await extra.waitForFunction(() => socket && socket.connected);
  await extra.click('#guestCard');
  R.ok('a fifth one hears that it is full', await until(extra, () => /full/i.test(joinError.textContent)), await extra.textContent('#joinError'));
  await closePage(extra);
  const team = n => P[0].evaluate(n => room.players.find(p => p.num === n).team, n);
  const before = [await team(1), await team(2), await team(3), await team(4)].join('');
  await P[1].click('.side:not(.mine) .sideBtn');
  await sleep(300);
  const after = [await team(1), await team(2), await team(3), await team(4)].join('');
  R.ok('with both sides full, two players swap', after !== before && after.replace(/1/g, '').length === 2, `${before} -> ${after}`);
  await startOnline(P);
  s = await S();
  R.ok(
    'all four are playing 2 vs 2',
    s.every(x => x.state === 'playing' && x.matchMode === '2v2'),
  );
  R.ok('each screen controls its own player', new Set(s.map(x => x.myNum)).size === 4, s.map(x => x.myNum).join(' '));
  const who = async q =>
    q.evaluate(async () => {
      T.log = [];
      await new Promise(r => setTimeout(r, 200));
      const l = T.log.filter(x => x.main).pop();
      T.log = null;
      return l ? l.bodies : [];
    });
  const seen = [];
  for (const q of P) seen.push(await who(q));
  R.ok(
    'every screen draws the three others and not itself',
    seen.every((b, i) => b.length === 4 && b.every((v, j) => v === (j !== s[i].myNum - 1))),
    seen.map(b => b.map(v => (v ? 1 : 0)).join('')),
  );
  await P[0].evaluate(() => T.pin(0, 7, 0));
  const spots = { 1: [6, 6], 2: [-6, 6], 3: [3, 7], 4: [-3, 7] };
  for (let i = 0; i < 4; i++) await P[i].evaluate(([x, z]) => T.put(myPlayer(), x, 0, z, 0), spots[s[i].myNum]);
  await sleep(900);
  s = await S();
  const bad = [];
  for (let v = 0; v < 4; v++)
    for (let q = 0; q < 4; q++) {
      const at = s[v].p[q],
        own = s.find(x => x.myNum === q + 1).p[q]; // where he is on his own computer
      if (!near(at.x, own.x, 0.05) || !near(at.z, own.z, 0.05) || Math.abs(own.x) < 2)
        bad.push(`screen ${v + 1} sees player ${q + 1} at ${r2(at.x)},${r2(at.z)}`);
    }
  R.ok('everyone sees the other three in the right place', !bad.length, bad.slice(0, 2).join('; '));
  // ---- the host leaves: somebody else takes over the room ----
  await P[0].evaluate(() => {
    document.exitPointerLock();
  });
  await until(P[0], () => state === 'paused');
  await P[0].click('#pauseMainBtn');
  const rest = P.slice(1);
  R.ok(
    'the host leaves: everybody hears it',
    (await Promise.all(rest.map(p => until(p, () => state === 'ended' && /Dana left/.test(endText.textContent))))).every(Boolean),
  );
  for (const p of rest) await p.click('#endRoomBtn');
  const boss = [];
  for (const p of rest) boss.push(await p.evaluate(() => isHost && T.shown('startMatchBtn')));
  R.ok('and one of them can start the next match', boss.filter(Boolean).length === 1, boss.join(' '));
  const first = rest[boss.indexOf(true)];
  if (await until(first, () => /Ready/.test(hostStatus.textContent))) {
    await startOnline([first, ...rest.filter(p => p !== first)]);
    R.ok(
      'they play without the old host',
      (await Promise.all(rest.map(p => p.evaluate(() => state)))).every(x => x === 'playing'),
    );
  } else R.ok('they play without the old host', false, await status(first));
  R.ok(
    'no page or console errors',
    P.every(p => !p.errs.length),
    P.flatMap(p => p.errs).slice(0, 3),
  );
}
