import { openPage, playLocal, click, closePage } from '../lib.mjs';
export default async function (env, R) {
  for (const [how, act] of [
    ['blocked', r => r.abort()],
    ['missing (404)', r => r.fulfill({ status: 404, body: 'no' })],
    ['damaged', r => r.fulfill({ status: 200, body: 'not a model' })],
  ]) {
    const p = await openPage(env, {
      lenient: true,
      route: page => page.route(u => /\/(models|art)\/|\.(glb|gltf|ktx2|basis)$/i.test(u.pathname), act),
    });
    if (p.hasNew) R.ok(`model files ${how}: the game knows it`, await p.evaluate(() => ART.ok === false));
    else R.note(`model files ${how}: this version has none, checking the game itself`);
    await playLocal(p);
    await p.evaluate(() => {
      T.freeze();
      T.pin();
      T.put(p1, 0, 0, 5, 0, 0.1);
      T.ball(...T.ahead(p1, 1.5));
    });
    await click(p);
    const s = await p.evaluate(() => T.snap()),
      d = await p.evaluate(() => T.draw());
    R.ok(`model files ${how}: it starts, draws and hits`, s.state === 'playing' && s.hits === 1 && d.sd > 6, `contrast ${d.sd.toFixed(0)}`);
    R.ok(
      `model files ${how}: players still have a body`,
      await p.evaluate(() =>
        players.every(q => {
          let n = 0;
          q.body.traverse(o => {
            if (o.isMesh && o.visible) n++;
          });
          return n > 0;
        }),
      ),
    );
    R.ok(
      `model files ${how}: every map still builds`,
      await p.evaluate(() =>
        MAP_KEYS.every(k => {
          buildMap(k);
          T.step(2);
          return obstacles.length > 5;
        }),
      ),
    );
    R.ok(
      `model files ${how}: nothing stops the game`,
      !p.errs.length && (await p.evaluate(() => getComputedStyle(document.getElementById('errBanner')).display === 'none')),
      p.errs.slice(0, 2),
    );
    await closePage(p);
  }
}
