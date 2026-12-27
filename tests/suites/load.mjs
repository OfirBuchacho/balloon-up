import { openPage } from '../lib.mjs';
/* How much the graphics card has to draw on every map. The numbers don't depend on this machine. */
export default async function (env, R) {
  const p = await openPage(env, { w: 1280, h: 720 });
  await p.evaluate(() => {
    T.freeze();
    state = 'playing';
    online = false;
    balloonGravity = 0;
    balloonDrag = 9;
  });
  const count = (k, m, v) =>
    p.evaluate(
      async ([k, m, v]) => {
        if (typeof ART !== 'undefined') await ART.prepare(k);
        if (typeof setView === 'function') setView(v);
        mode = m;
        buildMap(k);
        extrasEnabled = m !== '1v1';
        extraMeshes.forEach(x => {
          x.visible = extrasEnabled;
        });
        updateAspect();
        T.put(p1, 9, 0, 7, Math.atan2(9, 7), 0.05);
        T.put(p2, -8, 0, 5, -1, 0.05);
        T.ball(4, 3, 2);
        for (let i = 0; i < 20; i++) stepGame(1 / 60);
        T.loud();
        renderer.info.autoReset = false;
        T.frame();
        T.frame();
        renderer.info.reset();
        T.frame();
        const r = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, art: typeof ART !== 'undefined' && ART.has(k) };
        T.quiet();
        return r;
      },
      [k, m, v],
    );
  for (const k of await p.evaluate(() => MAP_KEYS))
    for (const [m, v, name] of [
      ['free', 'first', 'first person'],
      ['free', 'third', 'from behind'],
      ['1v1', 'first', 'split screen'],
      ['2v2', 'first', 'four pictures'],
    ]) {
      const r = await count(k, m, v),
        split = m === '1v1' ? 1.8 : m === '2v2' ? 3.4 : 1;
      if (r.art)
        R.ok(
          `${k}, ${name}: light to draw`,
          r.calls <= 60 * split && r.tris <= 110000 * split,
          `${r.calls} draw calls, ${r.tris} triangles, shadows included`,
        );
      else R.note(`${k}, ${name}: ${r.calls} draw calls, ${r.tris} triangles (original look)`);
    }
  R.ok('no page or console errors', !p.errs.length, p.errs.slice(0, 3));
}
