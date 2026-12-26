import { openPage, playLocal, online, startOnline, closePage, sleep } from '../lib.mjs';
/* The things that wake up when the balloon comes close: public/js/toys.js
   For every kind: a place for the balloon in the toy's own space, how it moves there, and what should happen to it.
   hit = it is struck, push = it is carried away without a blow */
const ROOMS = {
  living: { cuckoo: ['hit', [0.2, 1.1, 3.2]], jack: ['hit', [0.3, 3.2, 0.2]], cat: ['hit', [0.2, 2.2, 2.2]], fish: ['hit', [0.4, 0.3, 2.4]] },
  gym: { bag: ['hit', [1.4, -6, 1.2]], treadmill: ['push', [0, 2.2, -1]] },
  office: { printer: ['push', [0.2, 2.6, 2.6]], chair: ['hit', [0.4, 2.8, 1.2]] },
  kitchen: { toaster: ['hit', [0.2, 3.4, 0.3]], fridge: ['push', [0.2, 4.4, 2.6]] },
  kids: { teddy: ['hit', [0.2, 2.8, 2.2]], train: ['push', [-2, 3.8, 2.6], [0, 2.4, 0]], jack: ['hit', [0.3, 3.2, 0.2]] },
  bedroom: { alarm: ['hit', [0.4, 3.2, 1.4]], cat: ['hit', [0.2, 2.2, 2.2]] },
};
const COUNT = { living: 4, gym: 2, office: 3, kitchen: 2, kids: 3, bedroom: 2 };

export default async function (env, R) {
  const p = await openPage(env);
  if (await p.evaluate(() => typeof TOYS === 'undefined')) return R.skip('this version has no toys');
  await playLocal(p);
  await p.evaluate(() => {
    T.freeze();
    window.down = 0;
    endGame = () => {
      window.down++;
    };
    submitRun = () => {}; // hundreds of runs, none of them for the leaderboard
    window.toy = (kind, n = 0) => TOYS.list.filter(t => t.def === TOYS.kind(kind))[n];
    window.place = (t, at) => new THREE.Vector3(...at).applyMatrix4(t.root.matrixWorld);
    /* the balloon at a place in the toy's own space, at rest unless told otherwise */
    window.near = (kind, at, v = [0, 0, 0]) => {
      const t = toy(kind),
        w = place(t, at),
        s = new THREE.Vector3(...v).applyQuaternion(t.root.quaternion);
      T.ball(w.x, w.y, w.z, s.x, s.y, s.z);
      return w;
    };
    window.away = () => {
      const b = toys => toys.list.map(t => t.root.position),
        far = [
          [-11, 9],
          [11.5, 9],
          [-11.5, -9],
          [11.5, -9],
          [0, 9],
        ].sort(
          (u, v) =>
            Math.min(...b(TOYS).map(o => Math.hypot(o.x - v[0], o.z - v[1]))) - Math.min(...b(TOYS).map(o => Math.hypot(o.x - u[0], o.z - u[1]))),
        )[0];
      return far;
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
    /* a toy awake without a balloon near it */
    window.wake = (t, aim = []) => {
      TOYS.list.forEach(q => {
        q.t = -1;
        q.rest = 99;
      });
      t.t = 0.0001;
      t.aim = aim;
      t.told = false;
    };
    window.boxOf = b => [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].map(x => +x.toFixed(4)).join();
  });

  for (const [map, kinds] of Object.entries(ROOMS)) {
    await p.evaluate(map => {
      extrasEnabled = true;
      buildMap(map);
    }, map);
    // ---- in place ----
    const s = await p.evaluate(names => ({ all: names.every(n => !!toy(n)), n: TOYS.list.length }), Object.keys(kinds));
    R.ok(`${map}: everything is there`, s.all && s.n === COUNT[map], `${s.n}: ${Object.keys(kinds).join(', ')}`);
    R.ok(
      `${map}: their solids are inside the room and not inside the furniture`,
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
                o =>
                  o !== b &&
                  o.max.y > 0.05 &&
                  ['x', 'y', 'z'].every(k => Math.min(o.max[k], b.max[k]) - Math.max(o.min[k], b.min[k]) > (o.toy ? 0.35 : 0.02)),
              ),
          ),
      ),
    );
    R.ok(
      `${map}: nobody starts inside one`,
      await p.evaluate(() =>
        SPAWNS.every(
          q =>
            !obstacles.some(b => b.toy && b.min.y < 1.6 && q.x > b.min.x - 0.6 && q.x < b.max.x + 0.6 && q.z > b.min.z - 0.6 && q.z < b.max.z + 0.6),
        ),
      ),
    );
    R.ok(
      `${map}: they take the place of the old furniture, and its colliders stay`,
      await p.evaluate(map => {
        const kinds = new Set(TOYS.list.map(t => t.spec.kind));
        let hidden = true;
        mapMeshes.forEach(m => m.traverse(o => o.userData.toy && (hidden = hidden && o.visible === !kinds.has(o.userData.toy))));
        return hidden;
      }, map),
    );
    // ---- asleep ----
    R.ok(
      `${map}: a balloon far away wakes nobody`,
      await p.evaluate(() => {
        calm();
        const [x, z] = away();
        for (let i = 0; i < 900; i++) {
          T.pin(x, 1.9, z); // low: a balloon parked high up is put back in play by the game itself
          stepGame(1 / 60);
          if (TOYS.list.some(t => t.t >= 0)) return false;
        }
        return true;
      }),
    );
    R.ok(
      `${map}: a serve doesn't wake anything before it can be played`,
      await p.evaluate(() => {
        for (let k = 0; k < 25; k++) {
          calm();
          T.free();
          resetBalloon();
          for (let i = 0; i < 70; i++) {
            stepGame(1 / 60);
            if (TOYS.list.some(t => t.t >= 0)) return false;
          }
        }
        return true;
      }),
    );
    // ---- awake ----
    for (const [kind, [way, at, speed]] of Object.entries(kinds)) {
      const r = await p.evaluate(
        ([kind, at, speed]) => {
          calm();
          T.free();
          const [ax, az] = away();
          T.put(p1, ax, 0, az);
          lastToucher = 1;
          const before = [fpHits, score1, score2, stats.score].join(),
            solid = obstacles.filter(b => b.toy).map(boxOf),
            t = toy(kind),
            w = near(kind, at, speed),
            out = { woke: -1, hit: -1, fast: 0, far: 0, same: true, rise: 0 };
          let low = w.y;
          for (let i = 0; i < 60 * 16; i++) {
            stepGame(1 / 60);
            if (t.t >= 0 && out.woke < 0) out.woke = i / 60;
            if (out.woke >= 0 && t.t < 0 && out.slept === undefined) {
              out.slept = i / 60;
              break;
            }
            if (window.down) T.pin(ax, 2, az);
            else {
              if (t.told && out.hit < 0) {
                out.hit = i / 60;
                out.up = balloonVel.y;
              }
              out.far = Math.max(out.far, Math.hypot(balloon.position.x - w.x, balloon.position.z - w.z));
              low = Math.min(low, balloon.position.y);
              out.rise = Math.max(out.rise, balloon.position.y - low);
              out.fast = Math.max(out.fast, balloonVel.length());
              out.same = out.same && lastToucher === 1;
            }
          }
          window.down = 0;
          // sleeping again: everything is back where it was
          for (let i = 0; i < 60; i++) {
            T.pin(ax, 2, az);
            TOYS.list.forEach(q => {
              q.t = -1; // the balloon may have woken another one on its way
              q.rest = 9;
            });
            stepGame(1 / 60);
          }
          out.back = JSON.stringify(solid) === JSON.stringify(obstacles.filter(b => b.toy).map(boxOf));
          out.score = [fpHits, score1, score2, stats.score].join() === before;
          return out;
        },
        [kind, at, speed || [0, 0, 0]],
      );
      R.ok(`${map}, ${kind}: wakes up when the balloon is close`, r.woke >= 0 && r.woke < 0.2, `after ${r.woke.toFixed(2)} s`);
      if (way === 'hit') {
        R.ok(
          `${map}, ${kind}: hits a balloon that is in its way`,
          r.hit > 0 && r.hit < 1.3 && r.far + r.rise > 1.5,
          `${r.hit.toFixed(2)} s, ${r.far.toFixed(1)} m far, ${r.rise.toFixed(1)} m up`,
        );
        R.ok(
          `${map}, ${kind}: the balloon goes up, not too fast`,
          r.up > 1 && r.fast <= 7.7,
          `up ${(r.up || 0).toFixed(1)}, fastest ${r.fast.toFixed(1)}`,
        );
      } else
        R.ok(
          `${map}, ${kind}: carries the balloon away, not too fast`,
          r.far + r.rise > 2 && r.fast <= 7.7,
          `${r.far.toFixed(1)} m far, ${r.rise.toFixed(1)} m up, fastest ${r.fast.toFixed(1)}`,
        );
      R.ok(`${map}, ${kind}: goes back to sleep, just as it was`, r.slept > r.woke + 1 && r.slept < 8 && r.back, `${(r.slept || 0).toFixed(1)} s`);
      R.ok(`${map}, ${kind}: it is nobody's touch and gives no points`, r.same && r.score);
    }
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
      window.down = 0;
      all.sort((a, b) => a - b);
      return { longest: all[all.length - 1], middle: all[30], out };
    });
    R.ok(
      `${map}: without players the balloon still comes down, inside the room`,
      life.longest < 45 && life.out === 0,
      `usually ${life.middle.toFixed(1)} s, at most ${life.longest.toFixed(1)} s`,
    );
  }

  // ---- the rules they all share, tried in the living room ----
  await p.evaluate(() => buildMap('living'));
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

  // ---- the toys and the players ----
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
  await p.evaluate(() => {
    /* a player somewhere near a toy that is awake: where he goes, and whether he ever ends up inside something */
    window.walk = (t, aim, at, secs, down = [], yaw = 0) => {
      T.pin(-9, 8.5, 9);
      T.put(p1, ...at, yaw);
      for (const k in keys) keys[k] = false;
      down.forEach(k => (keys[binds[k]] = true));
      wake(t, aim);
      const way = [];
      let inside = 0;
      for (let i = 0; i < secs * 60; i++) {
        T.pin(-9, 8.5, 9);
        stepGame(1 / 60);
        const q = p1.pos;
        way.push([q.x, q.y, q.z]);
        if (
          obstacles.some(
            b =>
              q.x > b.min.x + 0.02 &&
              q.x < b.max.x - 0.02 &&
              q.z > b.min.z + 0.02 &&
              q.z < b.max.z - 0.02 &&
              q.y < b.max.y - 0.06 &&
              q.y + PLAYER.height > b.min.y + 0.02,
          )
        )
          inside++;
      }
      for (const k in keys) keys[k] = false;
      return { way, inside };
    };
  });
  const tread = await p.evaluate(() => {
    buildMap('gym');
    const t = toy('treadmill'),
      a = walk(t, [], [11, 0.67, -0.4], 3),
      b = walk(t, [], [11, 0.67, -0.4], 3, ['forward'], Math.PI),
      end = q => q.way[q.way.length - 1];
    return { a: end(a), b: end(b), inside: a.inside + b.inside };
  });
  R.ok('the treadmill carries a player off at its back', tread.a[2] < -2.4 && tread.a[1] === 0, `z ${tread.a[2].toFixed(1)}`);
  R.ok('who runs against it stays on', tread.b[2] > 0 && tread.b[1] > 0.5 && !tread.inside);
  const spin = await p.evaluate(() => {
    buildMap('office');
    const t = toy('chair'),
      r = walk(t, [1], [-2.7, 1.7, -0.7], 3);
    return { ...r, places: new Set(r.way.map(w => `${w[0] > -3}${w[2] > -1}`)).size, off: r.way.some(w => Math.hypot(w[0] + 3, w[2] + 1) > 1.4) };
  });
  R.ok('whoever stands on the office chair goes round with it', spin.places === 4 && !spin.off && !spin.inside, `${spin.places} sides`);
  const ride = await p.evaluate(() => {
    buildMap('kids');
    const t = toy('train'),
      top = t.boxes.map(b => [(b.min.x + b.max.x) / 2, b.max.y, (b.min.z + b.max.z) / 2]),
      o = t.root.position,
      far = r => Math.max(...r.way.map(w => Math.hypot(w[0] - r.way[0][0], w[2] - r.way[0][2]))),
      end = r => {
        const a = r.way[0],
          b = r.way[r.way.length - 1];
        return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      };
    const on = top.map(q => walk(t, [], q, 7.5)).map(r => [far(r), end(r), Math.min(...r.way.map(w => w[1])), r.inside]);
    const under = [
      [o.x - 2, 0, o.z + 1.6],
      [o.x + 2, 0, o.z],
      [o.x, 0, o.z],
      [12.55, 0, o.z],
      [o.x, 0, o.z + 2.9],
      [o.x, 0, o.z - 2.9],
    ]
      .map(q => walk(t, [], q, 7.5))
      .map(r => [r.inside, Math.max(...r.way.map(w => Math.abs(w[0]))), Math.max(...r.way.map(w => w[1]))]);
    return { on, under };
  });
  R.ok(
    'a player can ride on each part of the train, all the way round',
    ride.on.every(([far, end, low, inside]) => far > 4 && end < 0.05 && low > 0.8 && !inside),
    ride.on.map(r => r[0].toFixed(1) + ' m').join(', '),
  );
  R.ok(
    'the train pushes who stands in its way aside, and nobody gets stuck',
    ride.under.every(([inside, x, y]) => !inside && x <= 12.61 && y < 0.1),
    ride.under.map(u => u[0]),
  );
  // ---- the way they look, asleep and awake ----
  const look = await p.evaluate(() => {
    const out = {},
      ball = new THREE.Vector3(0, 99, 99),
      at = (t, s, aim) => {
        t.aim = aim || [];
        t.def.pose(t, s, ball, 1 / 60);
        return t.part;
      },
      shown = list => list.filter(m => m.visible).length;
    buildMap('gym');
    let t = toy('bag');
    out.bag = [at(t, -1).Asleep.visible, at(t, 0.5, [1, 0]).Awake.visible && !t.part.Asleep.visible];
    t = toy('treadmill');
    out.treadmill = [at(t, -1).Off.visible && !t.part.On.visible, at(t, 2).On.visible && !t.part.Off.visible];
    buildMap('office');
    t = toy('printer');
    at(t, -1);
    const none = shown(t.pages);
    at(t, 1.5, [0, 2.4, 3]);
    out.printer = [none === 0, shown(t.pages) >= 5];
    buildMap('kitchen');
    t = toy('toaster');
    at(t, -1);
    const y = t.part.ToastA.position.y;
    at(t, 1, [0, 3.4, 0]);
    out.toaster = [y < 1.1, t.part.ToastA.position.y > 3];
    t = toy('fridge');
    at(t, -1);
    const shut = t.part.Door.rotation.y;
    at(t, 1.2, [0, 4.4, 3]);
    out.fridge = [Math.abs(shut) < 0.01 && !at(t, -1).Penguin.visible, at(t, 1.2, [0, 4.4, 3]).Penguin.visible && t.part.Door.rotation.y < -1.5];
    buildMap('kids');
    t = toy('teddy');
    out.teddy = [at(t, -1).Smile.visible, at(t, 0.4, [2.6, 1.6]).Laugh.visible && t.part.Clap.visible];
    buildMap('bedroom');
    t = toy('alarm');
    at(t, -1);
    const m = new Date().getMinutes(),
      hand = ((-t.part.HandM.rotation.z / (2 * Math.PI)) * 60) % 60;
    out.alarm = [
      t.part.Asleep.visible && Math.min(Math.abs(hand - m), 60 - Math.abs(hand - m)) < 1.6,
      at(t, 1.1, [0, 3, 1]).Awake.visible && t.part.Clock.position.y > 0.8,
    ];
    t = toy('cat');
    out['cat on the bed'] = [!t.part.Basket.visible, t.root.position.y + 0.4 === 2.4];
    return out;
  });
  for (const [kind, [asleep, awake]] of Object.entries(look)) R.ok(`${kind}: looks right`, asleep && awake, [asleep, awake]);

  // ---- changing maps ----
  const swap = await p.evaluate(() => {
    const n = () => renderer.info.memory.geometries;
    T.loud();
    const round = () =>
      MAP_KEYS.map(k => {
        buildMap(k);
        T.frame();
        return TOYS.list.length;
      });
    round();
    round();
    const a = n(),
      counts = round();
    round();
    TOYS.on = false;
    buildMap('kitchen');
    let old = true;
    mapMeshes.forEach(m => m.traverse(o => o.userData.toy && (old = old && o.visible)));
    const none = TOYS.list.length === 0 && !obstacles.some(b => b.toy) && old;
    TOYS.on = true;
    round();
    T.quiet();
    return { counts, none, grew: n() - a };
  });
  R.ok('each map has its own', swap.counts.join() === Object.values(COUNT).join(), swap.counts);
  R.ok('without them the old furniture is back', swap.none);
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
    const l = await q.evaluate(() => {
      buildMap('living');
      return { n: TOYS.list.length, solid: obstacles.filter(b => b.toy).length, ids: TOYS.list.map(t => t.id).join() };
    });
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

  // ---- online, on the train ----
  const c = await openPage(env, { w: 640, h: 400 }),
    d = await openPage(env, { w: 640, h: 400 });
  await online([c, d], { map: 'kids' });
  await startOnline([c, d]);
  await d.evaluate(() => {
    const t = TOYS.list.find(q => q.def === TOYS.kind('train')),
      m = t.boxes[1];
    T.put(myPlayer(), (m.min.x + m.max.x) / 2, m.max.y, (m.min.z + m.max.z) / 2);
    window.from = myPlayer().pos.toArray();
  });
  await c.evaluate(() => {
    T.put(p1, -11, 0, 9);
    TOYS.list.forEach(t => (t.rest = 0));
    T.free('easy');
    const t = TOYS.list.find(q => q.def === TOYS.kind('train')),
      o = t.root.position;
    T.ball(o.x - 3, 4.4, o.z);
  });
  await sleep(3400);
  const [e, f] = await Promise.all(
    [c, d].map(q =>
      q.evaluate(() => {
        const t = TOYS.list.find(x => x.def === TOYS.kind('train')),
          b = t.boxes[1].o,
          him = players[1];
        return { t: t.t, wagon: [(b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2], him: him.pos.toArray(), from: window.from };
      }),
    ),
  );
  R.ok(
    'online the train runs for both, at the same place',
    e.t > 1 && f.t > 1 && Math.hypot(e.wagon[0] - f.wagon[0], e.wagon[1] - f.wagon[1]) < 0.8,
    `${e.t.toFixed(2)} s and ${f.t.toFixed(2)} s`,
  );
  R.ok(
    'the guest rides on the wagon, and the host sees him there',
    f.him[1] > 0.8 &&
      Math.hypot(f.him[0] - f.wagon[0], f.him[2] - f.wagon[1]) < 0.3 &&
      Math.hypot(f.him[0] - f.from[0], f.him[2] - f.from[2]) > 2 &&
      Math.hypot(e.him[0] - e.wagon[0], e.him[2] - e.wagon[1]) < 1.2,
    { wagon: f.wagon.map(x => +x.toFixed(1)), guest: f.him.map(x => +x.toFixed(1)), seen: e.him.map(x => +x.toFixed(1)) },
  );
  R.ok('no page or console errors on the train', !c.errs.length && !d.errs.length, [...c.errs, ...d.errs].slice(0, 3));
  await closePage(c);
  await closePage(d);
}
