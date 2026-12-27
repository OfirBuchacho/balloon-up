import { openPage, playLocal, online, startOnline, served, closePage, near, r2, sleep } from '../lib.mjs';
/* Air: items to collect, and what the air is spent on. On one computer, then online between two. */
export default async function (env, R) {
  const p = await openPage(env);
  await playLocal(p, { mode: '1v1', map: 'living' });
  await p.evaluate(() => {
    T.freeze();
    AIR.on = true;
    T.pin(0, 7, 0);
    T.step(30);
  });
  const V = (f, a) => p.evaluate(f, a);

  // ---- the items ----
  R.ok('they are there from the serve, three more than players', (await V(() => AIR.list.length)) === 5, await V(() => AIR.list.length));
  R.ok('everybody starts with two puffs', await V(() => [p1, p2].every(pl => AIR.puffs(pl) === 2)));
  const one = await V(() => {
    const m = AIR.list.find(q => q.kind === 'snack');
    T.put(p1, m.x, m.base, m.z);
    p1.boost = 0.25;
    const was = AIR.list.length;
    T.step(1);
    const now = AIR.list.length;
    T.step(60 * 2);
    return { was, now, tank: p1.boost, later: AIR.list.length };
  });
  R.ok('running into a snack takes it and gives a puff', one.now === one.was - 1 && near(one.tank, 0.5, 0.001), one);
  R.ok('and soon there is a new one somewhere else', one.later === one.was, one.later);
  /* On every map: each can be reached, and none hangs inside furniture */
  const maps = await V(() => {
    const out = {};
    for (const key of Object.keys(MAPS)) {
      buildMap(key);
      for (const extra of [false, true]) {
        extrasEnabled = extra;
        let bad = 0, gold = 0, n = 0, least = 9;
        for (let r = 0; r < 12; r++) {
          AIR.reset();
          T.pin(0, 7, 0);
          resetPositions();
          T.step(12);
          least = Math.min(least, AIR.list.length);
          for (const m of AIR.list) {
            n++;
            if (m.kind === 'gold') gold++;
            const stuck = obstacles.some(b => !(b.extra && !extrasEnabled) && m.x > b.min.x - 0.3 && m.x < b.max.x + 0.3 && m.z > b.min.z - 0.3 && m.z < b.max.z + 0.3 && m.y > b.min.y - 0.3 && m.y < b.max.y + 0.3);
            const high = m.y - m.base;
            if (stuck || m.base > 1.5 || high > 1.9 + 2 + 0.6 || Math.abs(m.x) > ROOM.w / 2 - 1 || Math.abs(m.z) > ROOM.d / 2 - 1) bad++;
          }
        }
        if (bad || least < 5) out[key + extra] = { bad, least };
        out.n = (out.n || 0) + n;
        out.gold = (out.gold || 0) + gold;
      }
    }
    buildMap('living');
    extrasEnabled = false;
    startNewMatch();
    return out;
  });
  R.ok('on every map they hang free and within reach', Object.keys(maps).length === 2 && maps.gold > 5, maps);

  // ---- what it's spent on ----
  const jump = await V(() => {
    AIR.on = false;
    AIR.reset();
    const run = second => {
      T.put(p1, 0, 0, 7, 0);
      hop(p1);
      let top = 0;
      for (let i = 0; i < 90; i++) {
        if (i === 22 && second) hop(p1);
        if (i === 30 && second) hop(p1);
        T.step(1);
        top = Math.max(top, p1.pos.y);
      }
      return { top, tank: p1.boost };
    };
    return [run(false), run(true)];
  });
  R.ok('a second jump in the air: twice as high, one puff, and no third', near(jump[0].top, 1, 0.1) && jump[0].tank === 1 && jump[1].top > 2 && jump[1].tank === 0.75, jump);
  const hit = await V(() => {
    const go = (frames, tank) => {
      resetPositions();
      T.fresh();
      T.put(p1, 0, 0, 8, 0, 0.1);
      p1.boost = tank;
      const a = T.ahead(p1, 1.6);
      startCharge(p1);
      T.pin(...a);
      T.step(frames);
      T.free();
      T.ball(...a);
      setCamera(camera1, p1);
      camera1.updateMatrixWorld();
      const ready = isSuper(p1);
      releaseSlap(p1, camera1);
      return { ready, v: balloonVel.length(), tank: p1.boost };
    };
    return [go(70, 1), go(110, 1), go(110, 0.25)];
  });
  R.ok('holding on after a full charge makes a super slap for two puffs', !hit[0].ready && hit[1].ready && hit[1].v > hit[0].v * 1.35 && hit[1].tank === 0.5, hit.map(h => r2(h.v)));
  R.ok('without the air it stays an ordinary full slap', !hit[2].ready && near(hit[2].v, hit[0].v, 1.5) && hit[2].tank === 0.25);
  const gifts = await V(() => {
    const take = kind => {                                 // the next one that appears is of this kind
      AIR.reset();
      AIR.on = true;
      T.put(p1, 0, 0, 7, 0);
      for (let i = 0; i < 400 && !AIR.list.some(m => m.kind === kind); i++) { AIR.reset(); T.pin(0, 7, 0); T.step(7); }
      const m = AIR.list.find(q => q.kind === kind);
      AIR.on = false;
      T.put(p1, m.x, m.base, m.z);
      p1.boost = 0;
      T.step(1);
      return { ...p1.gift };
    };
    const out = { jump: take('jump') };
    T.put(p1, 0, 0, 7, 0);
    p1.boost = 0;
    hop(p1);
    T.step(10);
    hop(p1);
    out.rose = p1.vy > 5 && p1.gift.jump === 2;
    out.dash = take('dash');
    p1.boost = 0;
    tryDash(p1);
    out.dashed = p1.dashTimer > 0 && p1.gift.dash === 2;
    out.slap = take('slap');
    resetPositions();
    T.fresh();
    T.put(p1, 0, 0, 8, 0, 0.1);
    p1.boost = 0;
    const a = T.ahead(p1, 1.6);
    startCharge(p1);
    T.free();
    T.ball(...a);
    setCamera(camera1, p1);
    camera1.updateMatrixWorld();
    releaseSlap(p1, camera1);
    out.v = balloonVel.length();
    out.left = p1.gift.slap;
    return out;
  });
  R.ok('the winged shoe gives three second jumps for nothing', gifts.jump.jump === 3 && gifts.rose, gifts.jump);
  R.ok('the flash gives three dashes for nothing', gifts.dash.dash === 3 && gifts.dashed, gifts.dash);
  R.ok('the red hand makes the next hit a super slap at once, a single time', gifts.slap.slap === 1 && gifts.v > hit[0].v * 1.35 && gifts.left === 0, r2(gifts.v));
  const save = await V(() => {
    resetPositions();
    T.fresh();
    T.free();
    T.put(p1, 0, 0, 8, 0, -0.6);
    p1.boost = 0.25;
    const a = T.ahead(p1, 1.7);
    startCharge(p1);
    T.ball(...a);
    setCamera(camera1, p1);
    camera1.updateMatrixWorld();
    releaseSlap(p1, camera1);
    return { y: a[1], tank: p1.boost };
  });
  R.ok('a save gives a puff', save.tank === 0.5, save);
  R.ok('no page or console errors', !p.errs.length, p.errs.slice(0, 3));
  await closePage(p);

  // ---- online ----
  const h = await openPage(env, { w: 640, h: 400 }), g = await openPage(env, { w: 640, h: 400 });
  await online([h, g], { map: 'living' });
  await startOnline([h, g]);
  await served([h, g]);
  await h.evaluate(() => { AIR.on = true; });
  await sleep(700);
  const list = q => q.evaluate(() => AIR.list.map(m => m.id + ':' + m.kind + m.x.toFixed(2) + ',' + m.y.toFixed(2) + ',' + m.z.toFixed(2)).sort().join(' '));
  const same = async () => {
    for (let i = 0; i < 20; i++) {
      const [a, b] = await Promise.all([list(h), list(g)]);
      if (a && a === b) return a;
      await sleep(100);
    }
    return '';
  };
  const first = await same();
  R.ok('online both see the same items', first.split(' ').length === 5, first);
  for (const [who, q, other] of [['the guest', g, h], ['the host', h, g]]) {
    const id = await q.evaluate(() => {
      const m = AIR.list.find(o => o.kind === 'snack'), me = myPlayer();
      me.pos.set(m.x, m.base, m.z);
      me.boost = 0.25;
      return m.id;
    });
    await sleep(300);
    const tank = await q.evaluate(() => myPlayer().boost), left = await other.evaluate(id => AIR.list.some(m => m.id === id), id);
    R.ok(`${who} takes one: the air is there, and it is gone for the other`, near(tank, 0.5, 0.01) && !left && !(await list(q)).split(' ').some(s => s.startsWith(id + ':')), tank);
  }
  R.ok('and they still see the same ones', !!(await same()));
  const seen = await (async () => {
    await g.evaluate(() => {
      window.__supers = 0;
      const was = Sound.superSlap;
      Sound.superSlap = () => { __supers++; was(); };
    });
    await h.evaluate(() => {
      const me = myPlayer();
      T.put(me, 0, 0, 7.5, 0, 0.1);
      T.ball(...T.ahead(me, 1.6));
      setCamera(myCamera(), me);
      myCamera().updateMatrixWorld();
      startCharge(me);
      me.charge = 1;
      me.over = 1;
      releaseSlap(me, myCamera());
    });
    await sleep(400);
    return g.evaluate(() => ({ supers: __supers, last: lastToucher }));
  })();
  R.ok('a super slap is seen and heard on the other computer', seen.supers === 1 && seen.last === 1, seen);
  R.ok('no page or console errors', !h.errs.length && !g.errs.length, [h.errs[0], g.errs[0]]);
}
