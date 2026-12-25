import { openPage, online, startOnline, near, r2, sleep } from '../lib.mjs';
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
  for (let i = 0; i < 4; i++) P.push(await openPage(env, { w: 480, h: 320 }));
  await online(P, { map: 'living', format: '2v2' });
  R.ok(
    'the host sees 4 of 4',
    await until(P[0], () => /4\/4/.test(document.getElementById('roster').textContent)),
    await P[0].textContent('#roster'),
  );
  await startOnline(P);
  const S = () => Promise.all(P.map(p => p.evaluate(() => T.snap())));
  let s = await S();
  R.ok(
    'all four are playing 2 vs 2',
    s.every(x => x.state === 'playing' && x.matchMode === '2v2'),
  );
  R.ok('each screen controls its own player', new Set(s.map(x => x.myNum)).size === 4, s.map(x => x.myNum).join(' '));
  R.ok('teams are 1+3 against 2+4', await P[1].evaluate(() => players.map(p => p.team).join() === '1,2,1,2'));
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
    seen.every((b, i) => b.length === 4 && b.every((v, j) => v === (j !== i))),
    seen.map(b => b.map(v => (v ? 1 : 0)).join('')),
  );
  await P[0].evaluate(() => {
    T.pin(0, 7, 0);
  });
  const spots = [
    [6, 6],
    [-6, 6],
    [3, 7],
    [-3, 7],
  ];
  for (let i = 0; i < 4; i++)
    await P[i].evaluate(([x, z]) => {
      T.put(myPlayer(), x, 0, z, 0);
    }, spots[i]);
  await sleep(900);
  s = await S();
  let bad = [];
  for (let v = 0; v < 4; v++)
    for (let q = 0; q < 4; q++)
      if (!near(s[v].p[q].x, spots[q][0], 0.3) || !near(s[v].p[q].z, spots[q][1], 0.3))
        bad.push(`screen ${v + 1} sees player ${q + 1} at ${r2(s[v].p[q].x)},${r2(s[v].p[q].z)}`);
  R.ok('everyone sees the other three in the right place', !bad.length, bad.slice(0, 2).join('; '));
  // ---- three touches per team, then a foul ----
  await P[0].evaluate(() => {
    roundPause = 0;
    lastToucher = 0;
    teamTouches = 0;
    lastTeam = 0;
    score1 = score2 = 0;
    T.pin(0, 7, 0);
  });
  const touch = n =>
    P[0].evaluate(n => {
      applyRemoteSlap({ by: n, power: 1, dx: 0, dy: 0, dz: -1 });
      balloonVel.set(0, 0, 0);
      return { t: teamTouches, team: lastTeam, s: [score1, score2], last: lastToucher };
    }, n);
  await touch(2);
  await touch(4);
  let t = await touch(2);
  R.ok('a team may pass three times', t.t === 3 && t.s.join() === '0,0', t);
  t = await touch(4);
  R.ok('a fourth touch is a point to the others', t.s[0] === 1, t.s.join(' : '));
  R.ok('and everyone sees it', await until(P[3], () => score1 === 1));
  await P[0].evaluate(() => {
    roundPause = 0;
    T.pin(0, 7, 0);
    lastToucher = 0;
    teamTouches = 0;
    lastTeam = 0;
    T.put(p1, 5, 0, 5, 0, 0);
    T.ball(...T.ahead(p1, 1.5));
  });
  await P[0].mouse.down();
  await sleep(80);
  await P[0].evaluate(() => T.ball(...T.ahead(p1, 1.5)));
  await P[0].mouse.up();
  t = await P[0].evaluate(() => ({ t: teamTouches, team: lastTeam, last: lastToucher }));
  R.ok("the host's own touches count for his team", t.last === 1 && t.t === 1 && t.team === 1, t);
  R.ok(
    'no page or console errors',
    P.every(p => !p.errs.length),
    P.flatMap(p => p.errs).slice(0, 3),
  );
}
