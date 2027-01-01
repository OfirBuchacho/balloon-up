import { openPage, online, startOnline, longLine, closePage, startServer, HERE, r2, sleep } from '../lib.mjs';
import fs from 'fs';
/* Playing with friends over real distances: long lines, lines that break, and whole matches between players who move by
   themselves, compared screen against screen. */
const until = async (page, f, arg, ms = 5000) => {
  try {
    await page.waitForFunction(f, arg, { timeout: ms, polling: 15 });
    return true;
  } catch (e) {
    return false;
  }
};
const bot = fs.readFileSync(HERE + '/bot.js', 'utf8');
const clockOf = p => p.evaluate(() => performance.timeOrigin + performance.now() - NET.now());
export default async function (env, R) {
  const group = async (n, { ms = 75, jitter = 25, direct = false, party = false, map = 'living', server = env.server } = {}) => {
    const lines = [],
      pages = [];
    for (let i = 0; i < n; i++) {
      lines.push(await longLine(server, 0));
      pages.push(await openPage({ ...env, server: lines[i] }, { w: 320, h: 200, query: direct ? '' : '?relay=1' }));
      await pages[i].addScriptTag({ content: bot });
    }
    lines.forEach(l => Object.assign(l, { ms, jitter }));
    if (party) await pages[0].evaluate(() => document.querySelector('.partyBtn[data-party="1"]').click());
    await online(pages, { map });
    await sleep(1500);
    await startOnline(pages);
    return { pages, lines };
  };
  const end = async ({ pages, lines }) => {
    const errs = pages.flatMap(p => p.errs).filter(e => !/WebSocket|ERR_|Failed to load/.test(e));
    for (const p of pages) await closePage(p);
    lines.forEach(l => l.stop());
    return errs;
  };
  const say = p => p.evaluate(() => document.getElementById('roundMsg').innerText.replace(/\n+/g, ' / '));

  // ---- through the server, 75 to 100 ms to it and as much again to the friend ----
  let G = await group(2);
  let [h, g] = G.pages;
  const trip = await g.evaluate(() => NET.trip(1));
  R.ok(
    'the line is as long as it should be',
    trip > 140 && trip < 260 && !(await g.evaluate(() => NET.isDirect(1))),
    r2(trip) + ' ms one way, by the server',
  );
  const off = Math.abs((await clockOf(h)) - (await clockOf(g)));
  R.ok('both computers agree what time it is', off < 25, r2(off) + ' ms apart');
  // a guest's hit: at once on his own screen, and it stays the way he saw it
  const ready = async (y = 1.9) => {
    await h.evaluate(() => {
      T.put(p1, 9, 0, -3);
      balloonDrag = 9;
      balloonGravity = 0;
    });
    await g.evaluate(() => {
      T.put(p2, -4, 0, 7, 0, 0);
      balloonDrag = 9;
      balloonGravity = 0;
    });
    for (const p of [h, g]) await until(p, () => roundPause <= 0, null, 8000); // not in the break between two serves
    await g.evaluate(() => T.put(p2, -4, 0, 7, 0, 0));
    await h.evaluate(y => {
      T.ball(-4, y, 5.6);
      lastToucher = 1;
      teamTouches = 1;
      lastSlapAt = -99;
    }, y);
    await until(
      g,
      y => lastToucher === 1 && Math.hypot(balloon.position.x + 4, balloon.position.y - y, balloon.position.z - 5.6) < 0.1 && drift.length() < 0.02,
      y,
    );
    for (const p of [h, g]) await p.evaluate(() => T.free());
  };
  const swing = p =>
    p.evaluate(() => {
      const me = myPlayer();
      me.slapTimer = 0;
      T.aim(me);
      startCharge(me);
      me.charge = 0.6;
      releaseSlap(me, myCamera());
      return { last: lastToucher, v: balloonVel.length(), at: performance.timeOrigin + performance.now() };
    });
  await ready();
  let q = await swing(g);
  R.ok('the guest hits: it flies off on his screen at once', q.last === 2 && q.v > 3, r2(q.v) + ' m/s');
  let worst = 0;
  const seenAt = until(h, () => lastToucher === 2).then(ok => (ok ? h.evaluate(() => performance.timeOrigin + performance.now()) : 0));
  for (let i = 0; i < 25; i++) {
    worst = Math.max(worst, await g.evaluate(() => drift.length()));
    await sleep(30);
  }
  R.ok('the referee hears it one trip later', (await seenAt) - q.at < trip + 160, r2((await seenAt) - q.at) + ' ms');
  R.ok('and what the guest saw stands: it is not moved afterwards', worst < 0.35 && (await g.evaluate(() => !claim && !trust)), r2(worst) + ' m');
  const places = await Promise.all([h, g].map(p => p.evaluate(() => [NET.now(), ...balloon.position.toArray(), balloonVel.length()])));
  const apart = Math.hypot(places[0][1] - places[1][1], places[0][2] - places[1][2], places[0][3] - places[1][3]);
  R.ok(
    'the balloon is in the same place on both screens',
    apart < 0.25 + (places[0][4] * Math.abs(places[0][0] - places[1][0])) / 1000,
    r2(apart) + ' m',
  );
  // a save in the last moment: the balloon has already landed for the referee when he hears about it
  await ready(3.4);
  await h.evaluate(() => {
    window.landed = 0;
    const real = land;
    land = t => {
      window.landed++;
      real(t);
    };
  });
  await until(g, () => balloon.position.y < 0.85 && !balloonDown);
  q = await swing(g);
  await sleep(900);
  let s = await h.evaluate(() => ({
    landed: window.landed,
    last: lastToucher,
    s: [score1, score2].join(':'),
    y: balloon.position.y,
    down: !!balloonDown,
  }));
  R.ok(
    'a save in the last moment counts, though the referee already saw it land',
    q.last === 2 && s.last === 2 && s.s === '0:0' && !s.down,
    JSON.stringify(s),
  );
  // too late: no hit, and only one point
  await h.evaluate(() => {
    roundPause = 0;
    T.free();
    T.put(p1, 9, 0, -3);
    T.ball(-4, 3, 5.6);
    lastToucher = 1;
    teamTouches = 1;
    lastSlapAt = -99;
  });
  await g.evaluate(() => T.put(p2, -4, 0, 7, 0, 0));
  await until(g, () => lastToucher === 1 && !!balloonDown);
  q = await swing(g);
  R.ok('once it lies on the floor nobody can hit it', q.last === 1);
  R.ok(
    'one point, the same on both screens',
    (await until(h, () => score1 === 1)) &&
      (await until(g, () => score1 === 1 && score2 === 0)) &&
      /YOUR POINT/.test(await say(h)) &&
      /your turn/.test(await say(g)),
    await say(g),
  );
  await sleep(300);
  R.ok('and no second one', (await h.evaluate(() => [score1, score2].join())) === '1,0');
  // ---- the connection of the guest breaks for a few seconds ----
  await until(g, () => round === 2 && roundPause <= 0, null, 8000);
  const before = await h.evaluate(() => ({ t: timeLeft, s: [score1, score2].join() }));
  G.lines[1].break();
  R.ok(
    'a line breaks: the match waits, and says for whom',
    await until(h, () => roundPause > 0 && /Waiting for Noam/.test(netMsg.textContent)),
    await h.textContent('#netMsg'),
  );
  await sleep(4000);
  const held = await h.evaluate(() => ({ t: timeLeft, s: [score1, score2].join(), state }));
  R.ok(
    'nobody loses a point, and the clock stands still',
    held.s === before.s && held.state === 'playing' && before.t - held.t < 3.2,
    `${r2(before.t - held.t)} s in more than 5`,
  );
  G.lines[1].mend();
  R.ok(
    'he is back: a new serve, the same score',
    (await until(h, () => roundPause <= 0 && round > 2 && netMsg.style.display === 'none', null, 12000)) &&
      (await until(g, () => roundPause <= 0 && round > 2, null, 5000)) &&
      (await g.evaluate(() => [score1, score2].join())) === before.s,
  );
  await ready();
  await swing(g);
  R.ok('and he can play again', await until(h, () => lastToucher === 2));
  let errs = await end(G);
  R.ok('no page errors', !errs.length, errs.slice(0, 2));

  // ---- directly from one computer to the other ----
  const own = await startServer(env.dir);
  G = await group(2, { direct: true, server: own });
  [h, g] = G.pages;
  await until(g, () => NET.isDirect(1) && NET.trip(1) < 40);
  const d = await g.evaluate(() => ({ direct: NET.isDirect(1), trip: NET.trip(1) }));
  R.ok('friends are connected directly when the network allows it, past the slow server', d.direct && d.trip < 40, r2(d.trip) + ' ms');
  own.stop();
  await sleep(2500);
  await ready();
  await swing(g);
  R.ok('even without the server the match goes on', (await until(h, () => lastToucher === 2)) && (await h.evaluate(() => state)) === 'playing');
  errs = await end(G);
  R.ok('no page errors', !errs.length, errs.slice(0, 2));

  // ---- whole matches ----
  for (const [n, map, direct, party] of [
    [2, 'living', false],
    [3, 'office', false],
    [4, 'kids', true],
    [2, 'kids', false, true],
  ]) {
    if (process.env.SHORT) break;
    G = await group(n, { map, direct, party });
    const P = G.pages;
    for (let i = 0; i < n; i++) await P[i].evaluate(([seed, skill]) => BOT.play({ seed, skill }), [i * 5 + n, 0.55]);
    const t0 = Date.now();
    while (Date.now() - t0 < 38000 && (await P[0].evaluate(() => state)) !== 'ended') await sleep(400);
    await P[0].evaluate(() => {
      BOT.on = false;
    });
    await sleep(700);
    const D = [];
    for (const p of P)
      D.push(
        await p.evaluate(() => ({
          rows: BOT.rows,
          hits: BOT.hits,
          points: BOT.points,
          refused: BOT.refused,
          s: [score1, score2].join(' : '),
          teams: players.map(p => p.team),
        })),
      );
    const name = `${D[0].teams.slice(0, n).filter(t => t === 1).length} vs ${D[0].teams.slice(0, n).filter(t => t === 2).length}${direct ? ', direct' : ', by the server'}${party ? ', a party' : ''}`;
    const list = D.map(d => d.points.map(p => [p.r, p.side, p.why, p.s].join(' ')).join(' | '));
    R.ok(
      `${name}: every screen shows the same points`,
      D[0].points.length > 0 && list.every(l => l === list[0]) && D.every(d => d.s === D[0].s),
      `${D[0].points.length} points, ${D.map(d => d.s).join(' | ')}`,
    );
    /* A second referee: whoever hit it last in a round, by the players' own notebooks */
    const wrong = D[0].points.filter(p => {
      const hits = D.flatMap(d => d.hits.filter(x => x.r === p.r)).sort((a, b) => a.t - b.t),
        last = hits[hits.length - 1];
      return p.side !== (!last ? 0 : p.why === 'dropped' || p.why === 'burst' ? 3 - D[0].teams[last.by - 1] : D[0].teams[last.by - 1]);
    });
    const hits = D.reduce((a, d) => a + d.hits.length, 0),
      refused = D.reduce((a, d) => a + d.refused, 0);
    R.ok(
      `${name}: every point went to the right side`,
      !wrong.length,
      `${hits} hits, ${refused} came too late` + (wrong.length ? ' ' + JSON.stringify(wrong[0]) : ''),
    );
    const fixed = D.slice(1).flatMap(d => d.hits.map(x => x.off || 0));
    R.ok(
      `${name}: what a player hits stays hit`,
      refused <= Math.max(1, hits * 0.1) && fixed.filter(x => x > 0.6).length <= Math.max(1, fixed.length * 0.12),
      'corrected by ' + fixed.map(r2).join(' '),
    );
    /* The same moment on two screens */
    const gaps = [];
    for (const d of D.slice(1)) {
      let k = 0;
      const A = D[0].rows;
      for (const r of d.rows) {
        while (k < A.length - 2 && A[k + 1][0] <= r[0]) k++;
        const a = A[k],
          b = A[k + 1];
        if (!b || r[0] < a[0] || b[0] - a[0] > 200 || a[1] !== r[1] || b[1] !== r[1] || r[6] || a[6] || b[6]) continue;
        const u = (r[0] - a[0]) / (b[0] - a[0]);
        gaps.push(Math.hypot(...[2, 3, 4].map(c => a[c] + (b[c] - a[c]) * u - r[c])));
      }
    }
    gaps.sort((a, b) => a - b);
    const at = x => r2(gaps[Math.floor((gaps.length - 1) * x)]);
    R.ok(
      `${name}: the balloon is in the same place on every screen`,
      gaps.length > 300 && at(0.5) < 0.12 && at(0.85) < 0.6,
      `half of the time within ${at(0.5)} m, 85% within ${at(0.85)} m`,
    );
    errs = await end(G);
    R.ok('no page errors', !errs.length, errs.slice(0, 2));
  }
}
