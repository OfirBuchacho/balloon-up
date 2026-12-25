import { openPage, playLocal, pause, click, online, startOnline, closePage, ready, r2, sleep, HERE } from '../lib.mjs';
import fs from 'fs';
const until = async (page, f, arg, ms = 4000) => {
  try {
    await page.waitForFunction(f, arg, { timeout: ms, polling: 20 });
    return true;
  } catch (e) {
    return false;
  }
};
export default async function (env, R) {
  const p = await openPage(env),
    V = (f, a) => p.evaluate(f, a);
  if (!p.hasNew) {
    R.skip('first / third person view, own hand, new characters (this version has none)');
    return;
  }
  R.ok('the Blender models loaded', await V(() => ART.ok === true));
  R.ok(
    'every player has the new character',
    await V(() => players.every(q => q.rig && q.rig.state)),
    await V(() => players.map(q => q.rig && q.rig.state)),
  );
  R.ok('the game opens in first person', await V(() => settings.view === 'first' && !thirdPerson()));
  await playLocal(p);
  await V(() => {
    T.freeze();
    T.pin();
    T.put(p1, 0, 0, 5, 0, 0);
  });
  /* one frame as the game draws it: how many scenes, whose body shows, where the camera stands */
  const shot = () =>
    V(() => {
      T.log = null;
      T.step(1);
      T.frame();
      T.log = [];
      T.frame();
      const l = T.log;
      T.log = null;
      const e = T.eye(p1),
        f = new THREE.Vector3();
      camera1.getWorldDirection(f);
      const d = camera1.position.clone().sub(e);
      return {
        main: l.filter(x => x.main).map(x => x.bodies),
        ghost: l.filter(x => x.main).map(x => x.ghosts[0]),
        hand: l.some(x => !x.main),
        dist: d.length(),
        behind: -d.dot(f),
        up: d.y,
      };
    });
  let s = await shot();
  R.ok('first person: the camera is in the eyes', s.dist < 0.15, r2(s.dist) + ' m');
  R.ok('first person: my own body is not drawn', s.main.length === 1 && s.main[0][0] === false);
  R.ok('first person: but it keeps its shadow', s.ghost[0] === true);
  R.ok('first person: my hand is drawn', s.hand);
  await p.keyboard.press(await V(() => binds.view));
  await V(() => T.step(40));
  s = await shot();
  R.ok('the view key switches to third person', await V(() => settings.view === 'third' && thirdPerson()));
  R.ok(
    'third person: the camera stands behind and above me',
    s.behind > 1.2 && s.dist < 6 && s.up > 0,
    `${r2(s.behind)} m behind, ${r2(s.up)} m above the eyes`,
  );
  R.ok('third person: my own body is visible', s.main[0][0] === true);
  R.ok('third person: no floating hand', !s.hand);
  await p.keyboard.press(await V(() => binds.view));
  await V(() => T.step(40));
  s = await shot();
  R.ok('the same key goes back', (await V(() => settings.view === 'first')) && s.dist < 0.15 && s.main[0][0] === false && s.hand);
  // ---- both views really draw ----
  for (const view of ['first', 'third']) {
    const d = await V(v => {
      setView(v);
      T.put(p1, 2, 0, 6, 0.3, 0.05);
      T.ball(...T.ahead(p1, 3));
      T.step(40);
      T.loud();
      T.frame();
      const r = T.look(),
        url = renderer.domElement.toDataURL('image/jpeg', 0.85);
      T.quiet();
      return { r, url };
    }, view);
    R.ok(`${view} person draws a real picture`, d.r.sd > 10 && d.r.colours > 20, `contrast ${d.r.sd.toFixed(0)}, ${d.r.colours} colours`);
    fs.writeFileSync(`${HERE}/shots/new-${view}.jpg`, Buffer.from(d.url.split(',')[1], 'base64'));
  }
  // ---- the camera in third person ----
  const w = await V(async () => {
    setView('third');
    let S = 99;
    const r = () => {
      S = (Math.imul(S, 1664525) + 1013904223) >>> 0;
      return S / 4294967296;
    };
    const o = { out: 0, inside: 0, n: 0, near: 0, badBody: 0, first: '', body: '', where: [] },
      K = [binds.forward, binds.back, binds.left, binds.right, binds.jump, binds.dash],
      pr = [0.7, 0.15, 0.3, 0.3, 0.3, 0.2],
      solid = q =>
        obstacles.some(
          b => (!b.extra || extrasEnabled) && q.x > b.min.x && q.x < b.max.x && q.y > b.min.y && q.y < b.max.y && q.z > b.min.z && q.z < b.max.z,
        );
    for (const map of MAP_KEYS)
      for (const extra of [true, false]) {
        buildMap(map);
        extrasEnabled = extra;
        extraMeshes.forEach(m => {
          m.visible = extra;
        });
        T.pin(0, 9, 0);
        T.put(p1, 0, 0, 5, 0, 0);
        T.step(60);
        let yv = 0,
          pv = 0;
        for (let i = 0; i < 1200; i++) {
          if (i % 14 === 0) {
            K.forEach((c, j) => {
              keys[c] = r() < pr[j];
            });
            yv = (r() - 0.5) * 0.16;
            pv = (r() - 0.5) * 0.08;
          }
          if (i % 300 === 299) {
            T.put(p1, (r() - 0.5) * 24, 3, (r() - 0.5) * 18, r() * 6.28, 0);
            p1.onGround = false;
          }
          p1.yaw += yv;
          p1.pitch = Math.max(-1.35, Math.min(1.35, p1.pitch + pv));
          T.log = [];
          T.step(1);
          const pic = T.log.find(x => x.main);
          const c = camera1.position;
          o.n++;
          const tag = `${map} camera ${c.toArray().map(x => x.toFixed(2))} me ${p1.pos.toArray().map(x => x.toFixed(2))}`;
          if (Math.abs(c.x) > ROOM.w / 2 || Math.abs(c.z) > ROOM.d / 2 || c.y > ROOM.h || c.y < 0) {
            o.out++;
            o.first ||= tag;
          }
          if (solid(c) && !solid(T.eye(p1))) {
            o.inside++;
            if (o.where.length < 5) o.where.push(tag + ` frame ${i}`);
          }
          if (p1.camInside) o.near++;
          if (pic.bodies[0] === !!p1.camInside) {
            o.badBody++;
            o.body ||= tag;
          }
        }
        T.log = null;
        await new Promise(q => setTimeout(q));
        for (const c of K) keys[c] = false;
      }
    buildMap('living');
    return o;
  });
  R.ok(
    'the camera never leaves the room or enters furniture (6 maps, random walks and looks)',
    !w.out && !w.inside,
    `${w.n} frames, outside ${w.out}, inside ${w.inside} ${w.first} ${w.where.join(' | ')}`,
  );
  R.ok(
    'my body hides only while the camera is pressed against it',
    !w.badBody && w.near < w.n * 0.35,
    `${Math.round((w.near / w.n) * 100)}% of the frames${w.body ? ', wrong at ' + w.body : ''}`,
  );
  // ---- hitting in third person with the crosshair on the balloon ----
  const spots = [
      ['in front', 0, 0, -1.6],
      ['high in front', 0, 1.0, -1.2],
      ['above the head', 0, 1.5, -0.15],
      ['above and behind', 0, 1.4, 0.5],
      ['to the right', 1.3, 0.2, -0.7],
      ['to the left', -1.3, 0.2, -0.7],
      ['low, a scoop', 0, -0.9, -1.2],
      ['near the floor', 0.3, -1.0, -1.0],
    ],
    miss = [];
  for (const [n, x, y, z] of spots) {
    const off = await V(
      ([x, y, z]) => {
        setView('third');
        T.put(p1, 0, 0, 3.6, 0, 0);
        T.settle = () => {
          T.step(1);
          T.pin(x, 1.6 + y, 3.6 + z);
          p1.pos.set(0, 0, 3.6);
        };
        T.settle();
        T.step(10);
        T.settle();
        const a = T.crosshair(p1, camera1);
        T.settle = null;
        p1.slapTimer = 0;
        return a;
      },
      [x, y, z],
    );
    const h = await V(() => fpHits);
    await click(p);
    if ((await V(() => fpHits)) !== h + 1) miss.push(`${n} (crosshair ${r2(off * 57)} degrees off)`);
  }
  R.ok('third person: crosshair on the balloon and within reach always hits (8 places, also above the head)', !miss.length, miss);
  await V(() => {
    T.put(p1, 0, 0, 3.6, 0, 0);
    T.settle = () => {
      T.step(1);
      T.pin(0, 1.6, -1);
      p1.pos.set(0, 0, 3.6);
    };
    T.settle();
    T.crosshair(p1, camera1);
    T.settle = null;
  });
  const h0 = await V(() => fpHits);
  await click(p);
  R.ok('third person: out of reach is still a miss', (await V(() => fpHits)) === h0);
  // ---- my own character in third person ----
  await V(() => {
    window.__base = () => {
      setView('third');
      T.pin();
      T.put(p1, 0, 0, 5, 0, 0);
      T.step(45);
    };
  });
  const seen = async (keysDown, n) => {
    await V(() => __base());
    for (const k of keysDown) await p.keyboard.down(k);
    const r = await V(n => {
      const s = new Set();
      for (let i = 0; i < n; i++) {
        T.step(1);
        s.add(p1.rig.state);
      }
      return [...s];
    }, n);
    for (const k of keysDown) await p.keyboard.up(k);
    return r;
  };
  for (const [n, k, len, want] of [
    ['running', ['KeyW'], 20, 'Run'],
    ['running sideways', ['KeyD'], 20, 'Run'],
    ['running back', ['KeyS'], 14, 'Run'],
    ['boosting', ['KeyW', 'ShiftLeft'], 20, 'Boost'],
    ['jumping', ['Space'], 12, 'Jump'],
    ['falling', ['Space'], 40, 'Fall'],
    ['standing', [], 40, 'Idle'],
  ]) {
    const r = await seen(k, len);
    R.ok(`my character is ${n}`, r.includes(want), r.join(' '));
  }
  await V(() => __base());
  await p.mouse.down();
  const c1 = await V(() => {
    T.step(20);
    return p1.rig.state;
  });
  await V(() => T.ball(...T.ahead(p1, 1.4)));
  await p.mouse.up();
  const c2 = await V(() => {
    T.step(3);
    return p1.rig.state;
  });
  R.ok('charging and slapping are animated', c1 === 'Charge' && c2 === 'Slap', c1 + ' -> ' + c2);
  await V(() => __base());
  const sw = await V(() => p1.swings);
  await p.mouse.down();
  await V(() => T.step(6));
  await p.mouse.up();
  R.ok(
    'a miss swings too',
    (await V(() => {
      T.step(3);
      return p1.rig.state;
    })) === 'Slap' && (await V(() => p1.swings)) === sw + 1,
  );
  await V(() => {
    __base();
    setView('first');
    T.put(p1, 0, 0, 5, 0, -0.5);
    T.pin(0, 0.5, 4);
    p1.slapTimer = 0;
    T.aim(p1);
  });
  await click(p);
  const sc = await V(() => {
    T.step(3);
    return p1.rig.state;
  });
  R.ok('a low save uses the scoop', sc === 'Scoop', sc);
  await V(() => {
    __base();
    T.put(p1, 0, 0, 7, 0, -0.7);
    T.step(2);
  });
  await p.keyboard.press('ShiftLeft');
  const dv = await V(() => {
    const s = new Set();
    for (let i = 0; i < 60; i++) {
      T.step(1);
      s.add(p1.rig.state);
    }
    return [...s];
  });
  R.ok('diving and getting up', dv.includes('Dive') && dv.includes('GetUp'), dv.join(' '));
  R.ok(
    'no old block body is left on screen',
    await V(() =>
      players.every(q => {
        let old = 0;
        q.body.traverse(o => {
          if (o.isMesh && !o.isSkinnedMesh && T.vis(o)) old++;
        });
        return old === 0;
      }),
    ),
  );
  const feet = await V(() => {
    __base();
    const v = new THREE.Vector3();
    let lo = 9;
    p1.body.updateMatrixWorld(true);
    p1.body.traverse(o => {
      if (o.isSkinnedMesh) {
        o.skeleton.update();
        const n = o.geometry.attributes.position.count;
        for (let i = 0; i < n; i += 2) {
          o.boneTransform(i, v);
          v.applyMatrix4(o.matrixWorld);
          lo = Math.min(lo, v.y);
        }
      }
    });
    return lo;
  });
  R.ok('the feet stand on the floor', Math.abs(feet) < 0.03, r2(feet * 100) + ' cm');
  // ---- colours and split screen ----
  await V(() => {
    fallbackMode = false;
  });
  await pause(p);
  await p.click('#pauseMainBtn');
  const col = await V(() => p1.rig.shirt.color.getHexString());
  await p.click('.modeCard[data-place="local"]').catch(() => {});
  await p.click('#colorRow1 .swatch:nth-child(5)');
  R.ok('the chosen colour reaches the shirt', (await V(() => p1.rig.shirt.color.getHexString())) !== col);
  await playLocal(p, { mode: '1v1' });
  const pass = v =>
    V(v => {
      T.freeze();
      setView(v);
      T.pin(0, 5, 0);
      T.put(p1, 4, 0, 5, 0);
      T.put(p2, -4, 0, 5, 0);
      T.step(40);
      T.log = [];
      T.frame();
      const l = T.log;
      T.log = null;
      return { main: l.filter(x => x.main).map(x => x.bodies.slice(0, 2)), hands: l.filter(x => !x.main).length };
    }, v);
  const sp = await pass('third'),
    sf = await pass('first');
  R.ok(
    'split screen in third person: each half shows its own player from behind',
    sp.main.length === 2 && sp.main.every(b => b[0] && b[1]) && sp.hands === 0,
    sp,
  );
  R.ok(
    'split screen in first person: each half hides its own body and shows the rival',
    sf.main.length === 2 && !sf.main[0][0] && sf.main[0][1] && sf.main[1][0] && !sf.main[1][1],
    sf.main,
  );
  R.ok('split screen in first person: a hand in each half', sf.hands === 2, sf.hands);
  const sv = await V(() => {
    T.loud();
    T.frame();
    const url = renderer.domElement.toDataURL('image/jpeg', 0.85);
    T.quiet();
    return url;
  });
  fs.writeFileSync(`${HERE}/shots/new-split-first.jpg`, Buffer.from(sv.split(',')[1], 'base64'));
  // ---- the choice is remembered, the key can be changed ----
  await V(() => setView('first'));
  await p.keyboard.press(await V(() => binds.view));
  await p.waitForTimeout(200);
  await p.reload();
  await ready(p);
  R.ok('the chosen view survives a reload', await V(() => settings.view === 'third'));
  await p.click('#openSettingsBtn');
  R.ok('the view key is listed in the settings', await V(() => !!document.querySelector('.bindKey[data-action="view"]')));
  await p.click('.bindKey[data-action="view"]');
  await p.keyboard.press('KeyB');
  await p.click('#setBackBtn');
  await playLocal(p);
  await p.keyboard.press('KeyB');
  R.ok('and a new key works', await V(() => binds.view === 'KeyB' && settings.view === 'first'));
  const errs = [...p.errs];
  await closePage(p);
  // ---- phone ----
  const m = await openPage(env, { w: 390, h: 780, touch: true });
  await playLocal(m, { touch: true });
  await m.evaluate(() => T.freeze());
  R.ok('phone: a view button on the screen', await m.evaluate(() => T.shown('btnView')));
  const v0 = await m.evaluate(() => settings.view);
  await m.tap('#btnView');
  const v1 = await m.evaluate(() => settings.view);
  await m.tap('#btnView');
  R.ok('phone: it switches the view and back', v1 !== v0 && (await m.evaluate(() => settings.view)) === v0, `${v0} -> ${v1}`);
  errs.push(...m.errs);
  await closePage(m);
  // ---- what the other player sees online ----
  const h = await openPage(env, { w: 480, h: 320 }),
    g = await openPage(env, { w: 480, h: 320 });
  await online([h, g], { map: 'living' });
  await startOnline([h, g]);
  for (const q of [h, g])
    await q.evaluate(() => {
      window.__seen = new Set();
      setInterval(
        () =>
          players.forEach(q => {
            if (q.rig && q.num !== myNum && q.active) __seen.add(q.rig.state);
          }),
        8,
      );
    });
  await h.evaluate(() => {
    T.pin(0, 7, 0);
  });
  for (const [who, me, other] of [
    ['the host', h, g],
    ['the guest', g, h],
  ]) {
    await me.evaluate(() => T.put(myPlayer(), myNum === 1 ? 5 : -4, 0, 6, 0, 0));
    await sleep(500);
    const act = async (name, want, f) => {
      await other.evaluate(() => __seen.clear());
      await f();
      await sleep(260);
      const r = await other.evaluate(() => [...__seen]);
      R.ok(
        `online: ${who} ${name} on the other screen`,
        want.some(x => r.includes(x)),
        r.join(' '),
      );
    };
    await act('runs', ['Run'], async () => {
      await me.keyboard.down('KeyW');
      await sleep(350);
      await me.keyboard.up('KeyW');
    });
    await act('boosts', ['Boost'], async () => {
      await me.keyboard.down('KeyA');
      await me.keyboard.down('ShiftLeft');
      await sleep(350);
      await me.keyboard.up('ShiftLeft');
      await me.keyboard.up('KeyA');
    });
    await act('jumps', ['Jump', 'Fall'], async () => {
      await me.keyboard.press('Space', { delay: 100 });
      await sleep(500);
    });
    await sleep(400);
    await act('charges', ['Charge'], async () => {
      await me.mouse.down();
      await sleep(350);
    });
    await act('swings', ['Slap'], async () => {
      await me.mouse.up();
      await sleep(120);
    });
    await me.evaluate(() => {
      const q = myPlayer();
      q.boost = 1;
      q.pitch = -0.7;
      q.diveCd = 0;
    });
    await sleep(120);
    await act('dives', ['Dive'], async () => {
      await me.keyboard.press('ShiftLeft', { delay: 60 });
      await sleep(600);
    });
    await me.evaluate(() => {
      myPlayer().pitch = 0;
    });
    await sleep(600);
  }
  errs.push(...h.errs, ...g.errs);
  R.ok('no page or console errors', !errs.length, errs.slice(0, 3));
}
