import { openPage, playLocal, hold, near, r2 } from '../lib.mjs';
/* Two against two on one computer: four pictures, four sets of keys, and controllers */
export default async function (env, R) {
  const p = await openPage(env, {
      init: () => {
        window.PADS = [];
        navigator.getGamepads = () => window.PADS;
      },
    }),
    S = () => p.evaluate(() => T.snap()),
    pills = () => p.evaluate(() => [...document.querySelectorAll('.turnPill')].map(e => (e.classList.contains('hidden') ? '' : e.textContent)));
  await p.click('.modeCard[data-place="local"]');
  const chosen = () => p.evaluate(() => [...document.querySelectorAll('.modeCard.selected')].map(c => c.dataset.mode + ' ' + mode).join());
  R.ok('LOCAL starts with free play chosen', (await chosen()) === 'free free', await chosen());
  await p.click('.modeCard[data-mode="2v2"]');
  R.ok('one card is chosen at a time', (await chosen()) === '2v2 2v2', await chosen());
  await playLocal(p, { mode: '2v2', map: 'living', time: 300 });
  await p.evaluate(() => T.freeze());
  let s = await S();
  R.ok('partners wear the same colour', await p.evaluate(() => wears[0] === wears[2] && wears[1] === wears[3] && wears[0] !== wears[1]));
  R.ok('2 vs 2 starts on one computer', s.state === 'playing' && s.mode === '2v2' && (await p.evaluate(() => !online && isTeamMode() && matchMode === '2v2')));
  R.ok(
    'everybody has his own picture, name, crosshair, charge bar and air',
    await p.evaluate(() => [1, 2, 3, 4].every(n => ['frame', 'label', 'ch', 'chargeWrap', 'dash'].every(id => T.shown(id + n)))),
  );
  R.ok(
    'and his own keys to read',
    await p.evaluate(() => [...document.querySelectorAll('.keyCard')].every(e => !e.classList.contains('hidden') && /Slap/.test(e.textContent))),
  );
  R.ok('the scoreboard shows the sides', /Player 1 & Player 3/.test(await p.textContent('#name1')) && /Player 2 & Player 4/.test(await p.textContent('#name2')));
  R.ok(
    'sides stand opposite each other, partners apart',
    s.p[0].x > 3 && s.p[2].x > 3 && s.p[1].x < -3 && s.p[3].x < -3 && Math.hypot(s.p[0].x - s.p[2].x, s.p[0].z - s.p[2].z) > 2,
  );
  const drawn = await p.evaluate(() => {
    T.step(1);
    T.log = [];
    T.frame();
    const main = T.log.filter(l => l.main);
    T.log = null;
    T.loud();
    T.frame();
    const looks = [T.look(0, 0, 0.5, 0.5), T.look(0.5, 0, 0.5, 0.5), T.look(0, 0.5, 0.5, 0.5), T.look(0.5, 0.5, 0.5, 0.5)];
    T.quiet();
    return { n: main.length, all: main.every(l => l.bodies.filter(Boolean).length + l.ghosts.filter(Boolean).length === 4), sd: looks.map(l => l.sd) };
  });
  R.ok('four pictures, with all four players', drawn.n === 4 && drawn.all && drawn.sd.every(v => v > 6), drawn);

  // ---- keys ----
  const spread = () =>
    p.evaluate(() => {
      resetPositions();
      T.pin(0, 7, 0);
      players.forEach(pl => { pl.boost = 1; });
    });
  const walk = async keys => {
    await spread();
    const a = await S();
    await hold(p, keys, 15);
    const b = await S();
    return [0, 1, 2, 3].map(i => Math.hypot(a.p[i].x - b.p[i].x, a.p[i].z - b.p[i].z));
  };
  const four = ['KeyW', 'ArrowUp', 'KeyI', 'Numpad8'];
  for (let i = 0; i < 4; i++) {
    const d = await walk([four[i]]);
    R.ok(`${four[i]} moves player ${i + 1} and nobody else`, d.every((v, k) => (k === i ? v > 0.8 : v < 0.01)), d.map(r2));
  }
  const all = await walk(four);
  R.ok('all four walk at once', all.every(v => v > 0.8), all.map(r2));
  const fast = await walk([...four, 'ShiftLeft', 'ControlRight', 'KeyY', 'NumpadAdd']);
  R.ok('all four dash at once', fast.every((v, i) => v > all[i] * 1.3), fast.map(r2));
  for (const [i, k] of [[0, 'Space'], [1, 'Enter'], [2, 'KeyH'], [3, 'NumpadEnter']]) {
    await spread();
    await p.keyboard.down(k);
    await p.evaluate(() => T.step(8));
    await p.keyboard.up(k);
    const h = (await S()).p.map(q => q.y > 0.4);
    R.ok(`${k} is the jump of player ${i + 1}`, h.every((v, n) => v === (n === i)), h);
    await p.evaluate(() => T.step(70));
  }
  await p.evaluate(() => [1, 2, 3, 4].forEach(n => HUD.moved(players[n - 1], 2)));
  R.ok('the keys go away when he knows them', await p.evaluate(() => [...document.querySelectorAll('.keyCard')].every(e => e.classList.contains('hidden'))));

  // ---- the rules of a team, as online ----
  const slap = async (n, key) => {
    await p.evaluate(n => {
      const keep = [lastToucher, teamTouches];
      T.pin(0, 1.9, 0);
      [lastToucher, teamTouches] = keep;
      players.forEach((pl, i) => { if (i !== n - 1) T.put(pl, 9, 0, i * 2 - 3); pl.slapTimer = 0; });
      T.put(players[n - 1], 0, 0, 1.6);
      T.step(1);
    }, n);
    await p.keyboard.down(key);
    await p.evaluate(() => T.step(6));
    await p.keyboard.up(key);
    return p.evaluate(() => [lastToucher, teamTouches]);
  };
  await p.evaluate(() => { score1 = score2 = 0; T.fresh(); });
  let t = await slap(3, 'KeyG');
  R.ok('player 3 hits with G', t.join() === '3,1', t);
  R.ok('his side may pass once more, the others must save it', /YOUR TEAM/.test((await pills())[1]) && /YOUR TEAM/.test((await pills())[3]) && /THEIR TURN/.test((await pills())[0]), await pills());
  t = await slap(3, 'KeyG');
  R.ok('he may not hit twice in a row', t.join() === '3,1', t);
  t = await slap(4, 'Numpad0');
  R.ok('player 4 hits with 0 on the number pad', t.join() === '4,1', t);
  t = await slap(2, 'ShiftRight');
  R.ok('his partner, player 2, may hit it after him', t.join() === '2,2', t);
  t = await slap(4, 'Numpad0');
  t = await slap(2, 'ShiftRight');
  R.ok('but three hits together are the most', t.join() === '4,3', t);
  const point = await p.evaluate(() => {
    roundPause = 0;
    T.free();
    T.ball(0, 0.9, 5, 0, -2, 0);
    lastToucher = 4;
    lastSlapAt = NET.now() / 1000 - 9;
    T.step(16);
    return [score1, score2, document.getElementById('roundMsg').innerText.replace(/\n+/g, ' / ')];
  });
  R.ok('it lands: a point for the side that hit it', point[0] === 0 && point[1] === 1 && /PLAYER 2 & PLAYER 4/.test(point[2]), point);
  await p.evaluate(() => T.step(130));
  s = await S();
  R.ok('a new serve, everybody back in his place', s.pause <= 0 && s.p[2].x > 3 && s.p[3].x < -3 && near(s.p[2].x, -s.p[3].x, 0.05));

  // ---- controllers ----
  const pad = o => p.evaluate(list => {
    window.PADS = list.map(o => o && { connected: true, axes: o.axes || [0, 0], buttons: [...Array(16)].map((_, i) => ({ pressed: (o.on || []).includes(i), value: 0 })) });
  }, o);
  await spread();
  let a = await S();
  await pad([{ axes: [0, -1] }]);
  await p.evaluate(() => T.step(15));
  let b = await S();
  let d = [0, 1, 2, 3].map(i => Math.hypot(a.p[i].x - b.p[i].x, a.p[i].z - b.p[i].z));
  R.ok('the first controller moves player 4', d[3] > 0.8 && d[2] < 0.01 && d[1] < 0.01, d.map(r2));
  await pad([{ axes: [0.1, 0.1] }, { axes: [1, 0], on: [0] }]);
  a = await S();
  await p.evaluate(() => T.step(8));
  b = await S();
  R.ok('the second is for player 3, and a stick at rest does nothing', b.p[2].y > 0.4 && Math.hypot(a.p[2].x - b.p[2].x, a.p[2].z - b.p[2].z) > 0.3 && near(a.p[3].x, b.p[3].x, 0.01), r2(b.p[2].y));
  await p.evaluate(() => {
    T.pin(0, 1.9, 0);
    players.forEach((pl, i) => T.put(pl, 9, 0, i * 2 - 3));
    T.put(players[3], 0, 0, 1.6);
  });
  await pad([{ on: [2] }]);
  await p.evaluate(() => T.step(10));
  const charge = (await S()).p[3].charge;
  await pad([{}]);
  await p.evaluate(() => T.step(1));
  R.ok('X charges and hits when it is let go', charge > 0.1 && (await S()).last === 4, r2(charge));
  await pad([{ on: [2] }]);
  await p.evaluate(() => { players[3].slapTimer = 0; T.step(2); });
  await pad([]);
  await p.evaluate(() => T.step(2));
  R.ok('a controller that is unplugged leaves nothing pressed', await p.evaluate(() => !players[3].charging && !players[3].pad));

  // ---- to the end, and back to the other games ----
  await p.evaluate(() => { score1 = 4; score2 = 2; T.free(); T.ball(0, 0.9, 5, 0, -2, 0); roundPause = 0; lastToucher = 1; lastSlapAt = NET.now() / 1000 - 9; T.step(160); });
  R.ok('five points win the match for the side', (await S()).state === 'ended' && /Player 1 & Player 3 win!/.test(await p.textContent('#endText')), await p.textContent('#endText'));
  await p.click('#endMainBtn');
  await p.evaluate(() => T.thaw());
  await playLocal(p, { mode: '1v1', map: 'living' });
  await p.evaluate(() => { T.freeze(); T.step(2); });
  R.ok(
    'a game of two afterwards has two again',
    await p.evaluate(() => activePlayers().length === 2 && !isTeamMode() && !T.shown('label3') && !T.shown('divider2') && T.shown('ch2') &&
      [...document.querySelectorAll('.nameTag')].filter(e => !e.classList.contains('hidden')).length <= 1),
  );
  R.ok('no page or console errors', !p.errs.length, p.errs.slice(0, 3));
}
