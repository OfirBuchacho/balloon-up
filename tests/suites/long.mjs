import { openPage, playLocal, r2 } from '../lib.mjs';
export default async function (env, R) {
  const p = await openPage(env);
  await playLocal(p);
  await p.evaluate(() => {
    T.freeze();
    submitRun = () => {};
    fallbackMode = true;
  });
  const o = await p.evaluate(async () => {
    const o = { bad: [], rounds: 0, hits: 0, best: 0, freed: 0, lost: 0, maps: {} },
      fin = (...v) => v.every(Number.isFinite);
    let left = 0,
      t = 0,
      hold = 0;
    for (const map of MAP_KEYS) {
      buildMap(map);
      extrasEnabled = true;
      startNewMatch();
      beginPlaying();
      T.free();
      const h0 = o.hits;
      let still = 0,
        last = balloon.position.clone();
      for (let i = 0; i < 6000 && o.bad.length < 4; i++) {
        t++;
        if (state === 'ended') {
          o.rounds++;
          o.best = Math.max(o.best, fpAirTime);
          startNewMatch();
          endMenu.classList.add('hidden');
          beginPlaying();
        }
        /* a simple player: run under the balloon, look at it, charge a little, hit when it is near */
        const b = balloon.position,
          d = b.clone().sub(T.eye(p1)),
          flat = Math.hypot(d.x, d.z);
        p1.yaw = Math.atan2(-d.x, -d.z);
        p1.pitch = Math.max(-1.3, Math.min(1.3, Math.atan2(d.y, flat)));
        keys[binds.forward] = flat > 0.7;
        keys[binds.jump] = i % 97 === 0 || (d.y > 2.2 && flat < 1.5 && p1.onGround);
        if (flat > 5 && AIR.has(p1, 2)) tryDash(p1);
        if (!p1.onGround && i % 97 === 20) jumpAgain(p1);
        if (!p1.charging && p1.slapTimer <= 0 && d.length() < 4.5) {
          startCharge(p1);
          hold = 0;
        }
        if (p1.charging) {
          hold++;
          if (d.length() < 2.4 && hold > 4) {
            const n = fpHits;
            T.frame();
            releaseSlap(p1, camera1);
            if (fpHits > n) o.hits++;
          }
        }
        stepGame(1 / 60);
        if (i % 5 === 0) T.frame();
        const q = p1.pos,
          v = balloonVel;
        if (!fin(q.x, q.y, q.z, b.x, b.y, b.z, v.x, v.y, v.z, camera1.position.x, camera1.position.y, camera1.position.z))
          o.bad.push('NaN on ' + map + ' at ' + i);
        if (Math.abs(q.x) > ROOM.w / 2 - 0.3 || Math.abs(q.z) > ROOM.d / 2 - 0.3 || q.y < -0.001 || q.y > ROOM.h)
          o.bad.push(`player outside ${map}: ${q.toArray().map(x => x.toFixed(2))}`);
        if (Math.abs(b.x) > ROOM.w / 2 || Math.abs(b.z) > ROOM.d / 2 || b.y < 0.3 || b.y > ROOM.h) o.lost++;
        if (i % 60 === 0) {
          still = b.distanceTo(last) < 0.15 && b.y > 1 ? still + 1 : 0;
          last = b.clone();
          if (still > 14) {
            o.bad.push('balloon stuck for 15 s on ' + map + ' at ' + b.toArray().map(x => x.toFixed(1)));
            still = 0;
          }
        }
        if (t % 2000 === 0) await new Promise(r => setTimeout(r));
      }
      o.maps[map] = o.hits - h0;
      for (const k in keys) keys[k] = false;
    }
    o.minutes = t / 3600;
    return o;
  });
  R.ok('ten simulated minutes: every number stays finite, nobody leaves the room, the balloon never gets stuck', !o.bad.length, o.bad.slice(0, 3));
  R.ok('the balloon never leaves the room', o.lost === 0, o.lost + ' frames');
  R.ok(
    'a simple bot can keep it up on every map',
    Object.values(o.maps).every(n => n > 3),
    o.maps,
  );
  R.note(`${r2(o.minutes)} minutes, ${o.hits} hits, ${o.rounds} runs, best ${r2(o.best)} s`);
  const m = await p.evaluate(async () => {
    const I = renderer.info,
      M = () => ({
        geo: I.memory.geometries,
        tex: I.memory.textures,
        prog: I.programs.length,
        scene: scene.children.length,
        nodes: (() => {
          let n = 0;
          scene.traverse(() => n++);
          return n;
        })(),
      }),
      round = async () => {
        for (const k of MAP_KEYS) {
          buildMap(k);
          setCamera(camera1, p1);
          T.loud();
          renderer.render(scene, camera1);
          T.quiet();
          await new Promise(r => setTimeout(r));
        }
        buildMap('living');
        T.loud();
        renderer.render(scene, camera1);
        T.quiet();
      };
    renderer.setPixelRatio(1);
    renderer.setSize(160, 100);
    const out = [];
    for (let i = 0; i < 4; i++) {
      await round();
      out.push(M());
    }
    return out;
  });
  const a = m[0],
    z = m[m.length - 1],
    keep = k => z[k] <= a[k];
  R.ok('20+ map changes leave nothing behind: scene objects', keep('nodes') && keep('scene'), `${a.nodes} -> ${z.nodes}`);
  R.ok(
    '20+ map changes leave nothing behind: textures and shaders',
    z.tex <= a.tex + 1 && z.prog <= a.prog + 1,
    `textures ${a.tex} -> ${z.tex}, shaders ${a.prog} -> ${z.prog}`,
  );
  R.ok('20+ map changes leave nothing behind: geometry', keep('geo'), `${a.geo} -> ${z.geo}`);
  R.ok('no page or console errors', !p.errs.length, p.errs.slice(0, 3));
}
