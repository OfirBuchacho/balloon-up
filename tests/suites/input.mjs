import { openPage, playLocal, closePage, online, startOnline } from '../lib.mjs';
/* Keys that are let go without the browser telling us, and where a match starts looking */
export default async function (env, R) {
  const walk = (p, ms) =>
    p.evaluate(async ms => {
      const a = p1.pos.clone();
      await new Promise(r => setTimeout(r, ms));
      return +p1.pos.distanceTo(a).toFixed(2);
    }, ms);
  const quiet = p =>
    p.evaluate(() => {
      endGame = () => resetBalloon();
      submitRun = () => {};
      window.home = () => {
        letGo();
        p1.pos.set(0, 0, 4.5);
        p1.yaw = 0;
      };
      window.key = (type, code, o = {}) => dispatchEvent(new KeyboardEvent(type, { code, bubbles: true, ...o }));
    });
  for (const [system, platform] of [
    ['Windows', 'Win32'],
    ['another system', 'Linux x86_64'],
  ]) {
    const p = await openPage(env, { w: 480, h: 300, init: `Object.defineProperty(navigator, 'platform', { get: () => '${platform}' })` });
    await playLocal(p);
    await quiet(p);
    R.ok(`${system}: he stands still when nothing is pressed`, (await walk(p, 600)) === 0);

    await p.keyboard.down('KeyW');
    const w = await walk(p, 500);
    await p.keyboard.up('KeyW');
    await p.waitForTimeout(60);
    R.ok(`${system}: he walks while a key is down and stops when it's up`, w > 2 && (await walk(p, 300)) === 0, `${w} m`);

    // the key went up, but nobody told us
    await p.evaluate(() => home());
    for (let i = 0; i < 9; i++) {
      await p.keyboard.down('KeyD');
      await p.waitForTimeout(90);
    }
    const running = await p.evaluate(() => !!keys.KeyD);
    await p.waitForTimeout(1300);
    R.ok(`${system}: a key that went silent is let go, he doesn't walk on by himself`, running && (await walk(p, 300)) === 0);
    await p.keyboard.up('KeyD');
    await p.evaluate(() => home());
    await p.keyboard.down('KeyD');
    const again = await walk(p, 300);
    await p.keyboard.up('KeyD');
    R.ok(`${system}: and it works again right away`, again > 1, `${again} m`);

    // held for a long time without a single repeat: normal as soon as another key was touched
    await p.evaluate(() => home());
    await p.keyboard.down('KeyW');
    await p.keyboard.down('KeyA');
    await p.keyboard.up('KeyA');
    await p.waitForTimeout(3200);
    R.ok(`${system}: a key held together with others is never let go by mistake`, await p.evaluate(() => keys.KeyW === true));
    await p.keyboard.up('KeyW');

    // a tap whose end got lost
    await p.evaluate(() => home());
    await p.keyboard.down('KeyD');
    await p.waitForTimeout(3000);
    const tap = await p.evaluate(() => !!keys.KeyD);
    R.ok(`${system}: a single tap that never ended is let go after a moment`, !tap);
    await p.keyboard.up('KeyD');
    if (platform !== 'Win32') {
      const q = await p.evaluate(async () => {
        home();
        held.repeats = {}; // a keyboard that never repeats
        key('keydown', 'KeyW', { keyCode: 87 });
        await new Promise(r => setTimeout(r, 3200));
        const on = keys.KeyW;
        key('keyup', 'KeyW', { keyCode: 87 });
        return [on, keys.KeyW];
      });
      R.ok(`${system}: a keyboard that never repeats can hold a key as long as it likes`, q[0] === true && q[1] === false);
    }

    const r = await p.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms)),
        out = {};
      home();
      key('keydown', 'KeyD', { repeat: true, keyCode: 68 });
      out.before = !keys.KeyD;
      key('keydown', 'KeyD', { keyCode: 68 });
      key('keyup', 'Unidentified', { keyCode: 68 });
      out.renamed = !keys.KeyD;
      key('keydown', 'KeyD', { keyCode: 68 });
      dispatchEvent(new Event('blur'));
      key('keydown', 'KeyD', { repeat: true, keyCode: 68 });
      out.blur = !keys.KeyD;
      key('keyup', 'KeyD', { keyCode: 68 });
      // a new match: what was down long before doesn't count, what was pressed just now does
      key('keydown', 'KeyD', { keyCode: 68 });
      held.since.KeyD.at -= 6000;
      key('keydown', 'KeyW', { keyCode: 87 });
      beginPlaying();
      out.start = !keys.KeyD && keys.KeyW;
      key('keydown', 'KeyD', { repeat: true, keyCode: 68 });
      out.stuck = !keys.KeyD;
      key('keyup', 'KeyW', { keyCode: 87 });
      key('keyup', 'KeyD', { keyCode: 68 });
      key('keydown', 'KeyD', { keyCode: 68 });
      out.fresh = keys.KeyD;
      key('keyup', 'KeyD', { keyCode: 68 });
      await wait(50);
      return out;
    });
    R.ok(`${system}: a key that was already down before the game listened doesn't move him`, r.before && r.stuck);
    R.ok(`${system}: a key that comes up under another name is let go`, r.renamed);
    R.ok(`${system}: leaving the window lets go of everything until it's pressed again`, r.blur);
    R.ok(`${system}: a match starts without old keys, but with the one just pressed`, r.start && r.fresh);
    R.ok(`${system}: no page or console errors`, !p.errs.length, p.errs.slice(0, 3));
    await closePage(p);
  }

  // ---- a mouse that moves by itself ----
  const m = await openPage(env, { w: 480, h: 300 });
  await playLocal(m);
  await quiet(m);
  const drift = await m.evaluate(() => {
    let seed = 5;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    /* events: [time, hand, by itself]; gives back what came through, in counts */
    const run = events => {
      const d = newDrift();
      return events.map(([t, hand, own]) => [t, hand, byHand(d, hand + own, t)]);
    };
    const sum = (list, k, from = 0, to = 1e9) => list.filter(e => e[0] >= from && e[0] < to).reduce((a, e) => a + e[k], 0);
    const out = {};
    // nobody touches it: 1 count every so often, as evenly or unevenly as real ones are
    for (const every of [19, 8, 60, 120]) {
      const e = [];
      for (let t = 1000; t < 21000; t += every * (0.7 + 0.6 * rnd())) e.push([t, 0, 1]);
      const r = run(e);
      out['every ' + every + ' ms'] = [Math.round(sum(r, 2, 0, 3200)), +sum(r, 2, 3200).toFixed(1)];
    }
    // a hand that looks around while the mouse drifts
    const hand = t => {
      const s = (t / 1000) % 4;
      return s < 0.25 ? 9 : s < 1.1 ? 0 : s < 1.5 ? -7 : s < 2.6 ? Math.round(3 * Math.sin(s * 9)) : 0;
    };
    let e = [];
    for (let t = 1000; t < 4000; t += 19) e.push([t, 0, 1]);
    for (let t = 4000, own = 0; t < 40000; t += 4) {
      own += 4 / 19;
      const o = Math.floor(own);
      own -= o;
      if (hand(t) || o) e.push([t, hand(t), o]);
    }
    let r = run(e);
    out.both = [sum(r, 1, 4000), Math.round(sum(r, 2, 4000))];
    // hands only: nothing may be changed, not even slow and careful aiming
    const same = list => run(list).every(x => x[1] === x[2]);
    const make = f => {
      const l = [];
      let carry = 0;
      for (let t = 1000; t < 31000; t += 4) {
        carry += f(t / 1000) * 0.004; // counts a second
        const c = Math.trunc(carry);
        carry -= c;
        if (c) l.push([t, c, 0]);
      }
      return l;
    };
    out.flicks = same(make(s => (s % 1.7 < 0.2 ? 2500 : s % 1.7 < 0.5 ? -900 : 0)));
    out.tracking = same(make(s => 420 * Math.sin(s * 3)));
    out.careful = same(make(s => 70 * Math.sin(s * 2.2)));
    out.turning = same(make(() => 300));
    // it stops: from then on nothing is taken off
    e = [];
    for (let t = 1000; t < 6000; t += 19) e.push([t, 0, 1]);
    for (let t = 6500; t < 7500; t += 8) e.push([t, 4, 0]);
    r = run(e);
    out.after = sum(r, 1, 6400) === sum(r, 2, 6400);
    return out;
  });
  for (const k of ['every 19 ms', 'every 8 ms', 'every 60 ms', 'every 120 ms'])
    R.ok(
      `a mouse that creeps by itself, one count ${k}: the view stops turning`,
      Math.abs(drift[k][1]) < 12,
      `${drift[k][0]} counts until it's found, then ${drift[k][1]} in 18 s`,
    );
  R.ok('what the hand does on top of that goes through', Math.abs(drift.both[0] - drift.both[1]) < Math.abs(drift.both[0]) * 0.03 + 25, drift.both);
  R.ok(
    'without drift nothing is changed: flicks, tracking, careful aiming, turning',
    drift.flicks && drift.tracking && drift.careful && drift.turning,
    drift,
  );
  R.ok('when it stops, nothing is taken off any more', drift.after);
  const real = await m.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms)),
      go = async (n, ms, dx) => {
        for (let i = 0; i < n; i++) {
          dispatchEvent(new MouseEvent('mousemove', { movementX: dx, movementY: 0 }));
          await wait(ms);
        }
      };
    p1.yaw = 0;
    await go(150, 16, 1);
    const a = p1.yaw;
    await go(100, 16, 1);
    const b = p1.yaw;
    await go(20, 8, -20);
    return [a, b - a, p1.yaw - b];
  });
  R.ok(
    'in the game: the view stands still again, and turns with the hand',
    real[0] < -0.1 && Math.abs(real[1]) < 0.06 && real[2] > 0.85,
    real.map(x => +x.toFixed(3)),
  );
  R.ok('no page or console errors with the mouse', !m.errs.length, m.errs.slice(0, 3));
  await closePage(m);

  // ---- a match starts looking at the balloon ----
  const seen = pg =>
    pg.evaluate(() => {
      const me = myPlayer(),
        cam = myCamera(),
        at = new THREE.Vector3(0, 5.5, 0.5),
        out = {};
      for (const v of ['first', 'third']) {
        setView(v);
        me.camBack = undefined;
        faceServe(me);
        setCamera(cam, me);
        cam.updateMatrixWorld(true);
        const s = at.clone().project(cam);
        out[v] = [+s.x.toFixed(2), +s.y.toFixed(2), s.z < 1];
      }
      setView('first');
      return out;
    });
  const inView = s => Object.values(s).every(([x, y, front]) => front && Math.abs(x) < 0.6 && Math.abs(y) < 0.95);
  const f = await openPage(env, { w: 960, h: 540 });
  await playLocal(f);
  const start = await f.evaluate(() => [p1.yaw, p1.pitch]);
  const free = await seen(f);
  R.ok('free play starts looking at the balloon', inView(free) && Math.abs(start[0]) < 0.01, free);
  await closePage(f);
  const h = await openPage(env, { w: 640, h: 360 }),
    g = await openPage(env, { w: 640, h: 360 });
  await online([h, g], { map: 'office' });
  await startOnline([h, g]);
  const yaws = await Promise.all([h, g].map(q => q.evaluate(() => myPlayer().yaw)));
  const both = [await seen(h), await seen(g)];
  R.ok('online both start looking at the balloon', both.every(inView) && yaws[0] > 0.5 && yaws[1] < -0.5, both);
  await closePage(h);
  await closePage(g);
}
