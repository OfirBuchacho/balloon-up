import { openPage, playLocal, online, served, closePage } from '../lib.mjs';
/* The party: a mode for every round, stars, and the balloon that bursts. On one computer and online, by the same rules */
export default async function (env, R) {
  const p = await openPage(env),
    V = (f, a) => p.evaluate(f, a),
    S = () => V(() => ({ set: PARTY.set, key: PARTY.MODES[PARTY.mode].key, stars: PARTY.stars.join(), s: [score1, score2].join(), pause: roundPause, drawn: PARTY.drawn, puffs: PARTY.puffs, r: BALLOON_R, seen: balloon.visible, state, round }));
  await p.click('.modeCard[data-place="local"]');
  R.ok('free play has no party', await V(() => !T.shown('partyRow') && !T.shown('timeRow')));
  await p.click('.modeCard[data-mode="1v1"]');
  R.ok('a classic match has a clock', await V(() => T.shown('partyRow') && T.shown('timeRow')));
  await p.click('.partyBtn[data-party="1"]');
  R.ok('a party has none', await V(() => T.shown('partyRow') && !T.shown('timeRow')));
  await V(() => { PARTY.dice = () => 0.99; });
  await playLocal(p, { mode: '1v1', map: 'living' });
  await V(() => { T.freeze(); T.step(1); });
  let s = await S();
  R.ok('it opens with the sign of a mode', s.set === 1 && s.key === 'burst' && s.drawn && s.pause > 2 && (await V(() => T.shown('modeSign'))), s);
  await V(() => T.step(150));
  R.ok('the sign says the mode and its rule', /BURSTING BALLOON.*pops it/.test(await V(() => document.getElementById('modeSign').textContent)));
  await V(() => { T.step(90); T.pin(0, 5, 0); });
  s = await S();
  R.ok('then they play, and it was one serve', !s.drawn && s.pause <= 0 && s.round === 1 && !(await V(() => T.shown('modeSign'))), s);

  // ---- the balloon ----
  const grow = await V(() => {
    PARTY.limit(8);
    const out = [BALLOON_R];
    [[1, false], [2, false], [1, true]].forEach(([n, su]) => { registerTouch(n, NET.now(), su); T.step(40); out.push(BALLOON_R); });
    return { out, puffs: PARTY.puffs, red: balloon.material.color.g < balloon.material.color.r * 0.5 };
  });
  R.ok('every slap blows it up, a super slap twice as much', grow.puffs === 4 && grow.out[3] - grow.out[2] > 1.8 * (grow.out[2] - grow.out[1]) && grow.out[2] - grow.out[1] > 0.03 && grow.red, grow);
  await V(() => { T.ball(0, BALLOON_R + 0.9, 3); T.free(); for (let i = 0; i < 400 && !balloonDown && roundPause <= 0; i++) T.step(1); });
  R.ok('a big one lands at its own size', await V(() => roundPause > 0 && balloon.position.y > 0.6), await S());
  await V(() => { roundPause = 0; newServe(); T.pin(0, 5, 0); setScore(0, 0); PARTY.limit(3); });
  s = await S();
  R.ok('a new serve brings a new balloon', s.puffs === 0 && s.r === 0.5 && s.seen, s);
  await V(() => { registerTouch(1); T.step(2); registerTouch(2); T.step(2); });
  R.ok('below its limit it holds', (await S()).pause <= 0);
  await V(() => { registerTouch(1); T.step(1); });
  s = await S();
  R.ok('whoever pops it loses the point', s.s === '0,1' && !s.seen && /burst the balloon/.test(await p.textContent('#roundMsg')), s);

  // ---- rounds and stars ----
  await V(() => { while (roundPause > 0) T.step(1); T.pin(0, 5, 0); });
  s = await S();
  R.ok('one point is not a round yet', s.set === 1 && s.s === '0,1' && s.seen && !s.drawn, s);
  await V(() => pointFor(2, 'missed', 1));
  s = await S();
  R.ok('two points are a star', s.stars === '0,1' && /WINS THE ROUND/.test(await p.textContent('#roundMsg')) && (await V(() => document.querySelectorAll('#plate2 .stars .won').length)) === 1, s);
  await V(() => { while (roundPause > 0 && !PARTY.drawn) T.step(1); });
  s = await S();
  R.ok('the next round has another mode and starts at 0', s.set === 2 && s.key === 'normal' && s.s === '0,0' && s.drawn && s.pause > 3, s);
  const plain = await V(() => { while (roundPause > 0) T.step(1); T.pin(0, 5, 0); for (let i = 0; i < 12; i++) registerTouch((i % 2) + 1, NET.now(), true); T.step(5); return [BALLOON_R, roundPause]; });
  R.ok('the normal balloon neither grows nor bursts', plain[0] === 0.5 && plain[1] <= 0, plain);
  R.ok('nobody hit it: another serve, without a clock', await V(() => { const t = timeLeft; pointFor(0, 'serve'); return timeLeft === t && PARTY.stars.join() === '0,1' && !PARTY.over; }));
  const end = await V(() => {
    const keys = [];
    for (let i = 0; i < 12 && state === 'playing'; i++) {
      while (roundPause > 0 && state === 'playing') T.step(1);
      if (state !== 'playing') break;
      T.pin(0, 5, 0);
      keys.push(PARTY.MODES[PARTY.mode].key);
      pointFor(1, 'missed', 2);
    }
    return { keys, state, text: document.getElementById('endText').textContent, r: BALLOON_R, party: document.body.classList.contains('party') };
  });
  R.ok('three stars win the party', end.state === 'ended' && end.keys.join() === 'normal,normal,burst,burst,normal,normal' && /3 : 1/.test(end.text), end);
  R.ok('and the balloon is itself again', end.r === 0.5 && !end.party);
  await p.click('#endRematchBtn');
  await p.waitForFunction(() => state === 'playing');
  await V(() => T.step(1));
  s = await S();
  R.ok('a rematch starts over', s.set === 1 && s.stars === '0,0' && s.drawn, s);
  R.ok('no page errors', !p.errs.length, p.errs.slice(0, 2));
  await closePage(p);

  // ---- online ----
  const P = [await openPage(env), await openPage(env)];
  for (const q of P) await q.evaluate(() => T.quiet());
  await P[0].evaluate(() => { PARTY.dice = () => 0.99; document.querySelector('.partyBtn[data-party="1"]').click(); });
  await online(P);
  R.ok('the room says that it is a party', /party/.test(await P[1].textContent('#setupText')), await P[1].textContent('#setupText'));
  await P[0].waitForFunction(() => room && !room.why);
  await P[0].click('#startMatchBtn');
  await P[1].waitForFunction(() => PARTY.drawn && T.shown('modeSign'), null, { timeout: 30000 });
  await served(P);
  const both = f => Promise.all(P.map(q => q.evaluate(f)));
  const agree = async f => { for (let i = 0; i < 40; i++) { const [a, b] = await both(f); if (a === b) return a; await new Promise(r => setTimeout(r, 50)); } return (await both(f)).join(' / '); };
  let a = await agree(() => [PARTY.set, PARTY.mode, PARTY.stars].join());
  R.ok('the same mode on both screens', a === '1,1,0,0', a);
  await P[0].evaluate(() => { PARTY.limit(3); T.pin(0, 5, 0); });
  // the guest stands under it and hits it himself, then the host, then the guest once more
  const slap = q => q.evaluate(() => {
    T.pin(0, 3, 0);
    const me = myPlayer();
    T.put(me, 0, 0, 1.5);
    T.aim(me);
    setCamera(myCamera(), me);
    myCamera().updateMatrixWorld();
    me.charging = true; me.charge = 0.2;
    releaseSlap(me, myCamera());
  });
  for (const [q, n] of [[P[0], 1], [P[1], 2], [P[0], 3]]) {
    for (const x of P) await x.evaluate(() => T.pin(0, 3, 0));
    await new Promise(r => setTimeout(r, 250));
    await slap(q);
    if (n < 3) { await new Promise(r => setTimeout(r, 200)); a = await agree(() => String(PARTY.puffs)); R.ok('hit ' + n + ' counts on both screens', a === String(n), a); }
  }
  await P[1].waitForFunction(() => score2 === 1 && !balloon.visible, null, { timeout: 4000 }).catch(() => {});
  a = await agree(() => [score1, score2, balloon.visible].join());
  R.ok('it bursts for both, and the hitter loses the point', a === '0,1,false', a);
  await P[0].waitForFunction(() => roundPause <= 0, null, { timeout: 6000 });
  await P[0].evaluate(() => pointFor(2, 'missed', 1));
  await P[1].waitForFunction(() => PARTY.set === 2 && PARTY.drawn, null, { timeout: 8000 }).catch(() => {});
  a = await agree(() => [PARTY.set, PARTY.mode, PARTY.stars, score1, score2].join());
  R.ok('the star and the next mode too', a === '2,0,0,1,0,0', a);
  await P[0].evaluate(() => { PARTY.stars = [0, 2]; roundPause = 0.05; });
  await P[0].waitForFunction(() => roundPause <= 0 && !PARTY.drawn);
  await P[0].evaluate(() => { setScore(0, 1); pointFor(2, 'missed', 1); });
  await P[1].waitForFunction(() => state === 'ended', null, { timeout: 8000 }).catch(() => {});
  const t = await Promise.all(P.map(q => q.textContent('#endMenu')));
  R.ok('the party ends the same for both', /YOU LOST.*0 : 3/.test(t[0].replace(/\s+/g, ' ')) && /YOU WIN.*0 : 3/.test(t[1].replace(/\s+/g, ' ')), t.map(x => x.slice(0, 120)));
  const errs = P.flatMap(q => q.errs);
  R.ok('no page errors', !errs.length, errs.slice(0, 2));
  for (const q of P) await closePage(q);
}
