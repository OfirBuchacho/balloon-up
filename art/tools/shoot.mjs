/* Pictures of a map from the running game, for looking at your own work and for showing Ofir.
   node art/tools/shoot.mjs gym                          the usual views, and all of them on one sheet
   node art/tools/shoot.mjs gym 5,2,3:9,1.5,-6 ...       more views: where the camera stands : what it looks at
   Files go to art/.cache/<key>/shots. */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium, startServer, openPage } from '../../tests/lib.mjs';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'),
  [key, ...more] = process.argv.slice(2);
const out = path.join(ROOT, 'art/.cache', key, 'shots');
fs.mkdirSync(out, { recursive: true });
const extra = more.map(v => v.split(':').map(p => p.split(',').map(Number)));
const server = await startServer(ROOT),
  browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await openPage({ server, browser }, { w: 1280, h: 720 });
  const shots = await page.evaluate(
    async ([key, extra]) => {
      T.freeze();
      await ART.prepare(key);
      mode = 'free';
      online = false;
      state = 'playing';
      buildMap(key);
      extrasEnabled = true;
      extraMeshes.forEach(m => {
        m.visible = true;
      });
      const W = innerWidth,
        H = innerHeight,
        res = {},
        picture = () => renderer.domElement.toDataURL('image/jpeg', 0.9);
      T.loud();
      const from = (pos, look, fov = 74) => {
        const c = new THREE.PerspectiveCamera(fov, W / H, 0.05, 90);
        c.position.set(...pos);
        c.lookAt(new THREE.Vector3(...look));
        renderer.setScissorTest(false);
        renderer.setViewport(0, 0, W, H);
        renderer.render(scene, c);
        renderer.setScissorTest(true);
        return picture();
      };
      const taken = (x, z, y = 1.6, r = 0.5) =>
        obstacles.some(b => x > b.min.x - r && x < b.max.x + r && z > b.min.z - r && z < b.max.z + r && y > b.min.y - r && y < b.max.y + r);
      const open = (x, z) => {
        const l = Math.hypot(x, z) || 1;
        return [1, 2, 3].every(m => !taken(x - (x / l) * m, z - (z / l) * m, 1.7, 0.1));
      }; // not staring at the back of something
      const near = (x, z) => {
        let best = [x, z],
          d = 1e9;
        for (let i = -12; i <= 12; i += 0.5)
          for (let k = -9; k <= 9; k += 0.5) {
            const e = Math.hypot(i - x, k - z);
            if (e < d && !taken(i, k) && open(i, k)) {
              d = e;
              best = [i, k];
            }
          }
        return best;
      };
      // what a player sees at the start, in both views
      const spot = near(0, 6);
      for (const v of ['first', 'third']) {
        setView(v);
        T.put(p1, spot[0], 0, spot[1], 0, 0.05);
        T.pin(0.6, 2.6, spot[1] - 2.6);
        for (let i = 0; i < 20; i++) stepGame(1 / 200);
        T.frame();
        res[v + ' person'] = picture();
      }
      T.pin(0, 3.2, 0);
      for (let i = 0; i < 40; i++) stepGame(1 / 60);
      T.frame();
      players.forEach(q => {
        q.body.visible = false;
      });
      const q = ART.preview(key) || MAPS[key].preview;
      res['loading screen'] = from(q.pos, q.look, q.fov || 52);
      for (const [n, x, z] of [
        ['back left', -8, -6],
        ['back right', 8, -6],
        ['front left', -8, 6],
        ['front right', 8, 6],
      ]) {
        const [a, b] = near(x, z);
        res['from ' + n] = from([a, 1.6, b], [-a * 0.7, 2.2, -b * 0.7]);
      }
      for (const [n, w] of [
        ['back wall', [0, 3.4, -10]],
        ['front wall', [0, 3.4, 10]],
        ['left wall', [-13, 3.4, 0]],
        ['right wall', [13, 3.4, 0]],
      ])
        res[n] = from([-w[0] * 0.55, 4.2, -w[2] * 0.6], w, 80);
      const plan = new THREE.OrthographicCamera((-10.6 * W) / H, (10.6 * W) / H, 10.6, -10.6, 0.1, 20);
      plan.position.set(0, 7.9, 0);
      plan.up.set(0, 0, -1);
      plan.lookAt(0, 0, 0);
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, W, H);
      renderer.render(scene, plan);
      renderer.setScissorTest(true);
      res['floor plan'] = picture();
      extra.forEach(([p, l], i) => {
        res['view ' + (i + 1)] = from(p, l);
      });
      const names = Object.keys(res),
        cols = 3,
        w = 640,
        h = 360,
        sheet = document.createElement('canvas');
      sheet.width = cols * w;
      sheet.height = Math.ceil(names.length / cols) * h;
      const g = sheet.getContext('2d');
      g.font = 'bold 18px sans-serif';
      for (const [i, n] of names.entries()) {
        const im = new Image();
        im.src = res[n];
        await im.decode();
        const x = (i % cols) * w,
          y = Math.floor(i / cols) * h;
        g.drawImage(im, x, y, w, h);
        g.fillStyle = 'rgba(0,0,0,.6)';
        g.fillRect(x, y + h - 28, g.measureText(n).width + 20, 28);
        g.fillStyle = '#fff';
        g.fillText(n, x + 10, y + h - 8);
      }
      res.sheet = sheet.toDataURL('image/jpeg', 0.88);
      return res;
    },
    [key, extra],
  );
  for (const [n, url] of Object.entries(shots))
    fs.writeFileSync(path.join(out, n.replace(/ /g, '-') + '.jpg'), Buffer.from(url.split(',')[1], 'base64'));
  console.log(`${Object.keys(shots).length} pictures in art/.cache/${key}/shots, all together in sheet.jpg`);
  if (page.errs.length) console.log('page errors:', page.errs);
} finally {
  await browser.close();
  server.stop();
}
