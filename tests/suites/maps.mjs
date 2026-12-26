import { openPage, HERE } from '../lib.mjs';
import fs from 'fs';
const FILE = HERE + '/baseline/maps.json',
  KEYS = ['living', 'gym', 'office', 'kitchen', 'kids', 'bedroom'];
export default async function (env, R) {
  const p = await openPage(env);
  await p.evaluate(() => T.freeze());
  const out = {};
  R.ok('all six maps are listed', await p.evaluate(k => JSON.stringify(MAP_KEYS) === JSON.stringify(k), KEYS));
  for (const key of KEYS) {
    if (!env.old) {
      const art = await p.evaluate(async key => [!!MAPS[key].art, await ART.prepare(key)], key);
      R.ok(`${key}: ${art[0] ? 'its Blender model loads' : 'not rebuilt yet, shows the original look'}`, art[0] === art[1]);
    }
    out[key] = await p.evaluate(key => {
      buildMap(key);
      const N = v => Math.round(v * 1e4) / 1e4,
        box = b => [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].map(N).concat(b.extra ? 1 : 0);
      return { solid: obstacles.filter(b => !b.toy).map(box), extras: extraMeshes.length > 0 };
    }, key);
    for (const extra of [true, false]) {
      const v = await p.evaluate(
        ([key, extra]) => {
          extrasEnabled = extra;
          extraMeshes.forEach(m => {
            m.visible = extra;
          });
          T.loud();
          players.forEach(q => {
            q.body.visible = false;
          });
          balloon.visible = false;
          const q = (typeof ART !== 'undefined' && ART.preview(key)) || MAPS[key].preview,
            cam = new THREE.PerspectiveCamera(q.fov || 52, innerWidth / innerHeight, 0.1, 120);
          cam.position.set(...q.pos);
          cam.lookAt(new THREE.Vector3(...q.look));
          renderer.setScissorTest(false);
          renderer.setViewport(0, 0, innerWidth, innerHeight);
          renderer.render(scene, cam);
          const a = T.look(),
            url = extra ? renderer.domElement.toDataURL('image/jpeg', 0.85) : '';
          let b = null,
            url2 = '';
          if (extra) {
            const eye = new THREE.PerspectiveCamera(74, innerWidth / innerHeight, 0.05, 90);
            eye.position.set(9, 1.6, 7);
            eye.lookAt(-3, 2, -3);
            renderer.render(scene, eye);
            b = T.look();
            url2 = renderer.domElement.toDataURL('image/jpeg', 0.85);
          }
          renderer.setScissorTest(true);
          balloon.visible = true;
          T.quiet();
          return { a, b, url, url2 };
        },
        [key, extra],
      );
      R.ok(
        `${key}${extra ? '' : ' without the extras'}: draws a real picture`,
        v.a.sd > 8 && v.a.colours > 14 && (!v.b || (v.b.sd > 8 && v.b.colours > 14)),
        `contrast ${v.a.sd.toFixed(0)}${v.b ? '/' + v.b.sd.toFixed(0) : ''}, ${v.a.colours}${v.b ? '/' + v.b.colours : ''} colours`,
      );
      if (extra) {
        fs.writeFileSync(`${HERE}/shots/${key}.jpg`, Buffer.from(v.url.split(',')[1], 'base64'));
        fs.writeFileSync(`${HERE}/shots/${key}-eye.jpg`, Buffer.from(v.url2.split(',')[1], 'base64'));
      }
    }
  }
  if (env.save) {
    fs.writeFileSync(FILE, JSON.stringify(out));
    R.note('baseline saved');
  }
  const base = JSON.parse(fs.readFileSync(FILE)),
    J = JSON.stringify;
  for (const key of KEYS) {
    const a = base[key],
      b = out[key],
      sa = a.solid.map(J),
      sb = b.solid.map(J),
      miss = sa.filter(x => !sb.includes(x)),
      more = sb.filter(x => !sa.includes(x));
    R.ok(
      `${key}: the same ${a.solid.length} solid boxes (${a.solid.filter(x => x[6]).length} only in free play)`,
      !miss.length && !more.length && sa.length === sb.length,
      miss.length || more.length ? `missing ${miss.slice(0, 3)} new ${more.slice(0, 3)}` : J(sa) === J(sb) ? 'same order' : 'different order',
    );
  }
  R.ok('no page or console errors', !p.errs.length, p.errs.slice(0, 3));
}
