/* The solid boxes of every map, exactly as the running game places them -> art/maps/<key>.json
   Run it again only if a builder in public/index.html changed.
   toy: this one belongs to a thing that wakes up, which draws itself, so the map's model leaves it out. */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium, startServer, openPage } from '../../tests/lib.mjs';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'),
  out = path.join(ROOT, 'art/maps');
const server = await startServer(ROOT),
  browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await openPage({ server, browser }, { w: 320, h: 200 });
  const maps = await page.evaluate(() => {
    T.freeze();
    const n = v => Math.round(v * 1e4) / 1e4;
    return Object.fromEntries(
      MAP_KEYS.map(k => {
        buildMap(k);
        return [
          k,
          obstacles
            .filter(b => !b.toy)
            .map(b => ({ min: b.min.toArray().map(n), max: b.max.toArray().map(n), extra: !!b.extra, ...(b.drawnBy ? { toy: b.drawnBy } : {}) })),
        ];
      }),
    );
  });
  for (const [k, list] of Object.entries(maps)) {
    fs.writeFileSync(path.join(out, k + '.json'), '[\n' + list.map(b => '  ' + JSON.stringify(b)).join(',\n') + '\n]\n');
    console.log(`${k}: ${list.length} colliders, ${list.filter(b => b.extra).length} of them only in Free Play and 2 vs 2`);
  }
} finally {
  await browser.close();
  server.stop();
}
