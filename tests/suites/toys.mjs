import { openPage, playLocal, online, startOnline, closePage, sleep } from '../lib.mjs';
/* The things that wake up when the balloon comes close: public/js/toys.js */
export default async function (env, R) {
  const p = await openPage(env);
  if (await p.evaluate(() => typeof TOYS === 'undefined')) return R.skip('this version has no toys');
  await playLocal(p);
  await p.evaluate(() => {
    T.freeze();
    window.realEnd = endGame;
    window.down = 0;
    endGame = () => {
      window.down++;
    };
    window.toy = kind => TOYS.list.find(t => t.def === TOYS.kind(kind));
    /* the balloon at a place in the toy's own space, at rest unless told otherwise */
    window.near = (kind, at, v = [0, 0, 0]) => {
      const t = toy(kind),
        w = new THREE.Vector3(...at).applyMatrix4(t.root.matrixWorld),
        s = new THREE.Vector3(...v).applyQuaternion(t.root.quaternion);
      T.ball(w.x, w.y, w.z, s.x, s.y, s.z);
      return w;
    };
    window.calm = () => {
      TOYS.list.forEach(t => {
        t.t = -1;
        t.rest = 0;
      });
      roundPause = 0;
      state = 'playing';
      T.pin(-9, 7, 6);
      T.put(p1, -11, 0, 9);
    };
  });
  const LIVING = ['cuckoo', 'jack', 'cat', 'fish'];
  // ---- in place ----
  const s = await p.evaluate(names => ({ all: names.map(n => !!toy(n)), solid: obstacles.filter(b => b.toy).map(b => [b.min, b.max]) }), LIVING);
  R.ok('all four are in the living room', s.all.every(Boolean));
  R.ok('what they stand on is solid', s.solid.length === 5);
  R.ok(
    'their solids are inside the room and not inside the furniture',
    await p.evaluate(() =>
      obstacles
        .filter(b => b.toy)
        .every(
          b =>
            b.min.x > -13.1 &&
            b.max.x < 13.1 &&
            b.min.z > -10.1 &&
            b.max.z < 10.1 &&
            b.min.y > -0.01 &&
            !obstacles.some(
              o => !o.toy && o.max.y > 0.05 && ['x', 'y', 'z'].every(k => Math.min(o.max[k], b.max[k]) - Math.max(o.min[k], b.min[k]) > 0.02),
            ),
        ),
    ),
  );
  R.ok(
    'nobody starts inside one',
    await p.evaluate(() =>
      SPAWNS.every(q => !obstacles.some(b => b.toy && q.x > b.min.x - 0.6 && q.x < b.max.x + 0.6 && q.z > b.min.z - 0.6 && q.z < b.max.z + 0.6)),
    ),
  );
  // ---- asleep ----
  R.ok(
    'a balloon far away wakes nobody',
    await p.evaluate(() => {
      calm();
      for (let i = 0; i < 1200; i++) {
        T.pin(-9, 2, 6); // low: a balloon parked high up is put back in play by the game itself
        stepGame(1 / 60);
        if (TOYS.list.some(t => t.t >= 0)) return false;
      }
      return true;
    }),
  );
  // ---- awake ----
  const AT = { cuckoo: [0.2, 1.1, 3.2], jack: [0.3, 3.2, 0.2], cat: [0.2, 2.2, 2.2], fish: [0.4, 0.3, 2.4] };
  for (const kind of LIVING) {
    const r = await p.evaluate(
      ([kind, at]) => {
        calm();
        T.free();
        lastToucher = 1;
        const before = [fpHits, score1, score2, stats.score],
          t = toy(kind),
          w = near(kind, at),
          out = { woke: -1, hit: -1, fast: 0, sank: false };
        for (let i = 0; i < 60 * 14; i++) {
          stepGame(1 / 60);
          if (t.t >= 0 && out.woke < 0) out.woke = i / 60;
          if (t.t >= 0 && t.told && out.hit < 0) {
            out.hit = i / 60;
            out.speed = balloonVel.length();
            out.up = balloonVel.y;
            out.away = balloonVel.clone().dot(new THREE.Vector3(0, 0, 1).applyQuaternion(t.root.quaternion));
          }
          if (out.hit >= 0 && out.far === undefined && i / 60 > out.hit + 0.7) out.far = balloon.position.distanceTo(w);
          if (t.told && t.t < 0 && out.slept === undefined) {
            out.slept = i / 60;
            T.pin(-9, 7, 6);
          }
          out.fast = Math.max(out.fast, balloonVel.length());
          if (out.slept !== undefined && i / 60 < out.slept + 1) T.pin(-9, 7, 6);
        }
        out.same = lastToucher === 1 || out.slept !== undefined;
        out.score = [fpHits, score1, score2, stats.score].join() === before.join();
        return out;
      },
      [kind, AT[kind]],
    );
    R.ok(`${kind}: wakes up when the balloon is close`, r.woke >= 0 && r.woke < 0.2, `after ${r.woke.toFixed(2)} s`);
    R.ok(
      `${kind}: hits a balloon that is in its way`,
      r.hit > 0 && r.hit < 1.2 && r.far > 1,
      `${r.hit.toFixed(2)} s, ${(r.speed || 0).toFixed(1)} m/s, ${(r.far || 0).toFixed(1)} m away`,
    );
    R.ok(`${kind}: the balloon goes up, not too fast`, r.up > 1 && r.fast <= 7.6, `up ${(r.up || 0).toFixed(1)}, fastest ${r.fast.toFixed(1)}`);
    R.ok(`${kind}: goes back to sleep`, r.slept > r.hit && r.slept < 6, `${(r.slept || 0).toFixed(1)} s`);
    R.ok(`${kind}: it is nobody's touch and gives no points`, r.same && r.score);
  }
  R.ok(
    'the cuckoo also comes out when the balloon is beside its way, and leaves it alone',
    await p.evaluate(() => {
      calm();
      const t = toy('cuckoo');
      let out = 0;
      for (let i = 0; i < 150; i++) {
        T.pin();
        near('cuckoo', [1.9, 1.2, 2.6]);
        stepGame(1 / 60);
        out = Math.max(out, t.part.Bird.visible ? t.part.Bird.position.z : 0);
        if (t.told) return false;
      }
      return out > 2.8;
    }),
  );
  R.ok(
    'after it slept it needs a rest first',
    await p.evaluate(() => {
      calm();
      const t = toy('cat');
      let wakes = 0,
        was = false;
      for (let i = 0; i < 60 * 12; i++) {
        T.pin();
        near('cat', [2.9, 2.4, 1.4]);
        stepGame(1 / 60);
        if (t.t >= 0 && !was) wakes++;
        was = t.t >= 0;
      }
      return wakes >= 2 && wakes <= 3;
    }),
  );
  R.ok(
    'nobody wakes up while a point is being celebrated',
    await p.evaluate(() => {
      calm();
      near('cat', [0.2, 2.2, 2.2]);
      for (let i = 0; i < 30; i++) {
        roundPause = 1;
        T.pin();
        near('cat', [0.2, 2.2, 2.2]);
        stepGame(1 / 60);
        if (TOYS.list.some(t => t.t >= 0)) return false;
      }
      return true;
    }),
  );
  R.ok(
    'the cat follows the balloon with its eyes open, and closes them when it leaves',
    await p.evaluate(() => {
      calm();
      const t = toy('cat'),
        see = at => {
          T.pin();
          let open = 0;
          for (let i = 0; i < 240; i++) {
            T.pin();
            near('cat', at);
            t.rest = 9;
            stepGame(1 / 60);
            if (i > 60 && t.part.EyesOpen.visible) open++;
          }
          return { open, yaw: t.part.Head.rotation.y };
        };
      const l = see([-2.8, 2, 3.4]),
        r = see([2.8, 2, 3.4]);
      for (let i = 0; i < 300; i++) {
        T.pin(9, 7, 6);
        stepGame(1 / 60);
      }
      return l.open > 120 && l.yaw < -0.3 && r.yaw > 0.3 && t.part.EyesShut.visible && !t.part.EyesOpen.visible;
    }),
  );
  // ---- the box and the players ----
  const jump = await p.evaluate(() => {
    const go = (dx, dz, y) => {
      calm();
      const o = toy('jack').root.position;
      T.put(p1, o.x + dx, y, o.z + dz);
      let top = 0;
      for (let i = 0; i < 180; i++) {
        T.pin();
        near('jack', [1.9, 3.4, 0]);
        stepGame(1 / 60);
        top = Math.max(top, p1.pos.y);
      }
      return top;
    };
    return { on: go(0, 0, 1.16), beside: go(-1.6, 0, 0) };
  });
  R.ok(
    'whoever stands on the box flies up with the doll',
    jump.on > 3.2 && jump.on < 5.5 && jump.beside < 0.1,
    `${jump.on.toFixed(1)} m, beside it ${jump.beside.toFixed(1)} m`,
  );
  R.ok(
    'a player can climb on the box and on the basket',
    await p.evaluate(() => {
      const low = [toy('jack'), toy('cat')].map(t => {
        const o = t.root.position;
        return Math.min(...obstacles.filter(b => b.toy && o.x > b.min.x && o.x < b.max.x && o.z > b.min.z && o.z < b.max.z).map(b => b.max.y));
      });
      const jump = (PLAYER.jump * PLAYER.jump) / (2 * -GRAVITY_PLAYER) + 0.35; // the step a landing player still gets up
      return low.every(y => y < jump);
    }),
  );
  // ---- nobody plays: the balloon still comes down ----
  const life = await p.evaluate(() => {
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
      all = [];
    let out = 0;
    for (let k = 0; k < 60; k++) {
      calm();
      T.free();
      const a = rnd() * 6.28,
        sp = 2 + rnd() * 7;
      T.ball((rnd() - 0.5) * 22, 2 + rnd() * 6, (rnd() - 0.5) * 16, Math.cos(a) * sp, rnd() * 3, Math.sin(a) * sp);
      window.down = 0;
      let t = 0;
      while (!window.down && t < 90) {
        state = 'playing';
        stepGame(1 / 60);
        t += 1 / 60;
        const b = balloon.position;
        if (!(Math.abs(b.x) <= 12.51 && Math.abs(b.z) <= 9.51 && b.y < 9.46 && b.y > 0.5)) out++;
      }
      all.push(t);
    }
    all.sort((a, b) => a - b);
    return { longest: all[all.length - 1], middle: all[30], out };
  });
  R.ok(
    'without players the balloon still comes down',
    life.longest < 45,
    `usually ${life.middle.toFixed(1)} s, at most ${life.longest.toFixed(1)} s`,
  );
  R.ok('it never leaves the room', life.out === 0);
  // ---- changing maps ----
  const swap = await p.evaluate(() => {
    const n = () => renderer.info.memory.geometries;
    T.loud();
    buildMap('living');
    T.frame();
    buildMap('gym');
    T.frame();
    const none = TOYS.list.length === 0 && !obstacles.some(b => b.toy);
    buildMap('living');
    T.frame();
    const a = n();
    for (let i = 0; i < 4; i++) {
      buildMap('gym');
      T.frame();
      buildMap('living');
      T.frame();
    }
    T.quiet();
    return { none, back: TOYS.list.length, grew: n() - a };
  });
  R.ok('a map without toys has none, and they come back with theirs', swap.none && swap.back === 4);
  R.ok('changing maps leaves nothing behind', swap.grew <= 0, `${swap.grew} geometries`);
  R.ok('no page or console errors', !p.errs.length, p.errs.slice(0, 3));
  await closePage(p);

  // ---- a toy that doesn't load ----
  for (const [what, match] of [
    ['its model', /toys\/cat\.glb$/],
    ['its script', /toys\/cat\.js$/],
  ]) {
    const q = await openPage(env, {
      lenient: true,
      route: page =>
        page.route(
          u => match.test(u.pathname),
          r => r.fulfill({ status: 404, body: 'no' }),
        ),
    });
    const l = await q.evaluate(() => ({ n: TOYS.list.length, solid: obstacles.filter(b => b.toy).length, ids: TOYS.list.map(t => t.id).join() }));
    R.ok(`${what} is missing: the room does without that toy only`, l.n === 3 && l.solid === 3 && l.ids === '0,1,3', l);
    await closePage(q);
  }

  // ---- online ----
  const h = await openPage(env, { w: 640, h: 400 }),
    g = await openPage(env, { w: 640, h: 400 });
  await online([h, g], { map: 'living' });
  await startOnline([h, g]);
  await g.evaluate(() => {
    window.seen = [];
    const news = TOYS.news;
    TOYS.news = d => {
      window.seen.push(d);
      news(d);
    };
  });
  await h.evaluate(() => {
    T.put(p1, -11, 0, 9);
    TOYS.list.forEach(t => (t.rest = 0));
    T.free();
    const t = TOYS.list.find(q => q.def === TOYS.kind('cat')),
      w = new THREE.Vector3(0.2, 2.2, 2.2).applyMatrix4(t.root.matrixWorld);
    T.ball(w.x, w.y, w.z);
    lastToucher = 2;
  });
  await sleep(700);
  const [a, b] = await Promise.all(
    [h, g].map(q =>
      q.evaluate(() => {
        const t = TOYS.list.find(x => x.def === TOYS.kind('cat'));
        return { t: t.t, aim: t.aim, b: balloon.position.toArray(), last: lastToucher };
      }),
    ),
  );
  const seen = await g.evaluate(() => window.seen.map(d => (d.hit ? 'hit' : 'wake')));
  R.ok('online the guest sees the cat wake up and hit, once each', seen.join() === 'wake,hit', seen);
  R.ok(
    'both see it at the same moment, aiming at the same spot',
    a.aim.join() === b.aim.join() && Math.abs(a.t - b.t) < 0.25,
    `${a.t.toFixed(2)} s and ${b.t.toFixed(2)} s`,
  );
  R.ok('both see the balloon fly the same way', Math.hypot(...a.b.map((v, i) => v - b.b[i])) < 0.6 && a.last === b.last);
  R.ok(
    'a guest never wakes a toy by himself',
    await g.evaluate(async () => {
      const t = TOYS.list.find(q => q.def === TOYS.kind('fish'));
      const w = new THREE.Vector3(0.4, 0.3, 2.4).applyMatrix4(t.root.matrixWorld);
      t.rest = 0;
      for (let i = 0; i < 12; i++) {
        balloon.position.copy(w);
        TOYS.step(1 / 60);
        await new Promise(r => setTimeout(r, 5));
      }
      return t.t < 0;
    }),
  );
  R.ok('no page or console errors online', !h.errs.length && !g.errs.length, [...h.errs, ...g.errs].slice(0, 3));
  await closePage(h);
  await closePage(g);
}
