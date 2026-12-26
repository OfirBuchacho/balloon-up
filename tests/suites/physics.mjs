import { openPage, HERE, r2 } from '../lib.mjs';
import fs from 'fs';
const FILE = HERE + '/baseline/physics.json';
export default async function (env, R) {
  const p = await openPage(env);
  const out = await p.evaluate(() => {
    T.freeze();
    const maps = MAP_KEYS.slice(),
      N = v => Math.round(v * 1e5) / 1e5,
      res = { walk: {}, fly: {} };
    const realNow = performance.now.bind(performance),
      realRnd = Math.random;
    let clock = 50000;
    performance.now = () => clock;
    Math.random = () => 0.5;
    if (typeof applyMagnus === 'function') window.__magnus = applyMagnus;
    applyMagnus = () => {};
    endGame = () => {};
    submitRun = () => {};
    showSaveMsg = () => {};
    const rng = s => () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
      },
      D = 1 / 60,
      tickOne = () => {
        clock += D * 1000;
        stepGame(D);
      };
    if (typeof TOYS !== 'undefined') TOYS.on = false; // the toys have a suite of their own
    const reset = (map, extra) => {
      buildMap(map);
      extrasEnabled = extra;
      extraMeshes.forEach(m => {
        m.visible = extra;
      });
      if (typeof pads !== 'undefined') pads.length = portals.length = lasers.length = 0;
      state = 'playing';
      online = false;
      mode = 'free';
      roundPause = 0;
      restTimer = strandedFor = floorStuck = 0;
      strandedAnchor = null;
      for (const k in keys) keys[k] = false;
      const spot = [0, 5];
      players.forEach(q => T.put(q, spot[0], 0, spot[1]));
      p1.vy = 0;
      lastToucher = 0;
    };
    for (const map of maps)
      for (const extra of [true, false]) {
        const id = map + (extra ? '+' : '-'),
          r = rng(77 + map.length * 13 + (extra ? 1 : 0)),
          tr = [];
        for (let k = 0; k < 3; k++) {
          reset(map, extra);
          T.pin();
          T.put(p1, (r() - 0.5) * 18, 3.5, (r() - 0.5) * 12, r() * 6.28, 0);
          p1.onGround = false;
          p1.vy = 0;
          const K = [binds.forward, binds.back, binds.left, binds.right, binds.jump, binds.dash],
            pr = [0.75, 0.12, 0.25, 0.25, 0.35, 0.25];
          for (let i = 0; i < 480; i++) {
            if (i % 12 === 0) {
              K.forEach((c, j) => {
                keys[c] = r() < pr[j];
              });
              p1.yaw += (r() - 0.5) * 1.4;
            }
            tickOne();
            if (i % 20 === 19) tr.push(N(p1.pos.x), N(p1.pos.y), N(p1.pos.z));
          }
          for (const c of K) keys[c] = false;
        }
        res.walk[id] = tr;
        const fl = [];
        for (let k = 0; k < 6; k++) {
          reset(map, extra);
          T.free(['normal', 'easy', 'hard'][k % 3]);
          T.ball((r() - 0.5) * 22, 2 + r() * 7, (r() - 0.5) * 16, (r() - 0.5) * 16, (r() - 0.3) * 9, (r() - 0.5) * 16);
          for (let i = 0; i < 480; i++) {
            tickOne();
            if (i % 16 === 15) fl.push(N(balloon.position.x), N(balloon.position.y), N(balloon.position.z));
            if (balloon.position.y <= BALLOON_R * 1.12 + 1e-6) {
              fl.push('floor', i);
              break;
            }
          }
        }
        res.fly[id] = fl;
      }
    performance.now = realNow;
    Math.random = realRnd;
    return res;
  });
  if (env.save) {
    fs.writeFileSync(FILE, JSON.stringify(out));
    R.note('baseline saved');
  }
  const base = JSON.parse(fs.readFileSync(FILE));
  for (const kind of ['walk', 'fly']) {
    let worst = 0,
      where = '',
      bad = [];
    for (const id in base[kind]) {
      const a = base[kind][id],
        b = out[kind][id] || [];
      let w = a.length === b.length ? 0 : 99;
      a.forEach((v, i) => {
        const d = typeof v === 'number' && typeof b[i] === 'number' ? Math.abs(v - b[i]) : v === b[i] ? 0 : 99;
        w = Math.max(w, d);
      });
      if (w > 1e-3) bad.push(id);
      if (w >= worst) {
        worst = w;
        where = id;
      }
    }
    R.ok(
      kind === 'walk'
        ? 'players walk, jump, climb and bounce exactly as before (6 maps, 36 walks)'
        : 'the balloon flies and bounces exactly as before without hits (6 maps, 72 flights)',
      !bad.length,
      bad.length ? 'differs in ' + bad.join(' ') + ', up to ' + r2(worst) + ' m' : 'largest difference ' + worst.toExponential(1) + ' m',
    );
  }
  if (!env.timing) {
    R.skip('perfect / good / weak hits, spin and combo (this version has no timing update)');
    return;
  }
  // ---- the restored timing update ----
  const t = await p.evaluate(() => {
    const o = {},
      H = PLAYER.height;
    T.freeze();
    applyMagnus = window.__magnus;
    buildMap('living');
    state = 'playing';
    mode = 'free';
    online = false;
    roundPause = 0;
    T.free();
    const set = (vx, vy, vz) => {
      T.put(p1, 0, 0, 5, 0, 0);
      T.ball(0, H, 3.4, vx, vy, vz);
      T.frame();
    };
    set(0, 0, 6);
    o.at = judgeTiming(p1);
    set(3.4, 0, 5);
    o.drift = judgeTiming(p1);
    set(0, 0, -6);
    o.away = judgeTiming(p1);
    set(7, 0, 0);
    o.cross = judgeTiming(p1);
    set(0, -0.2, 0);
    o.still = judgeTiming(p1);
    T.put(p1, 0, 0, 5, 0, 1.0);
    {
      const a = T.ahead(p1, 1.6);
      T.ball(...a, 0, -5 * Math.sin(1.0), 5 * Math.cos(1.0));
    }
    o.drop = judgeTiming(p1);
    const swing = (vz, off = 0) => {
      set(0, 0, vz);
      balloon.position.x = off;
      lastToucher = 0;
      const v0 = balloonVel.clone();
      startCharge(p1);
      p1.charge = 1;
      releaseSlap(p1, camera1);
      return { gain: balloonVel.clone().sub(v0).length(), v: balloonVel.toArray(), spin: balloonAngVel.toArray() };
    };
    const avg = (n, f) => {
      let s = 0;
      for (let i = 0; i < n; i++) s += f();
      return s / n;
    };
    o.perfect = avg(20, () => swing(6).gain);
    o.weak = avg(20, () => swing(-6).gain);
    const side = f => {
      const xs = [];
      for (let i = 0; i < 40; i++) {
        const q = swing(f);
        xs.push(q.v[0]);
      }
      const m = xs.reduce((a, b) => a + b) / 40;
      return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / 40);
    };
    o.spreadPerfect = side(6);
    o.spreadWeak = side(-6);
    const dir = new THREE.Vector3(0, 0, -1),
      spin = (x, pw = 1) => {
        set(0, 0, 4);
        balloon.position.x = x;
        balloonAngVel.set(0, 0, 0);
        const r = applySpin(p1, dir, pw);
        return { y: balloonAngVel.y, off: r.offRight };
      };
    o.right = spin(0.42);
    o.left = spin(-0.42);
    o.mid = spin(0);
    o.soft = Math.abs(spin(0.42, 0.5).y);
    o.hard = Math.abs(spin(0.42, 2).y);
    const drift = (sx, sy) => {
      balloon.position.set(0, 5, 0);
      balloonVel.set(0, 0, -9);
      balloonAngVel.set(sx, sy, 0);
      let d = 0;
      for (let i = 0; i < 60; i++) {
        applyMagnus(1 / 60);
        d += balloonVel.x / 60;
      }
      return d;
    };
    o.curveL = drift(0, 6);
    o.curveR = drift(0, -6);
    o.straight = drift(0, 0);
    resetStats();
    comboCount = 0;
    showTimingFeedback('perfect', null);
    o.banner = document.getElementById('timingMsg').textContent;
    showTimingFeedback('perfect', null);
    showTimingFeedback('perfect', null);
    o.combo = comboCount;
    o.counts = { ...stats.counts };
    showTimingFeedback('weak', null);
    o.after = comboCount;
    o.banner2 = document.getElementById('timingMsg').textContent;
    showTimingFeedback('perfect', { offRight: 0.8 });
    o.curveAward = !!stats.counts.curve;
    comboCount = 2;
    mode = '1v1';
    pointScored(1);
    o.comboAfterPoint = comboCount;
    mode = 'free';
    roundPause = 0;
    o.guide = document.getElementById('howToPlay').textContent;
    return o;
  });
  R.ok('a balloon coming straight at you: perfect', t.at.grade === 'perfect', t.at.grade);
  R.ok('a balloon dropping on you while you look up: perfect', t.drop.grade === 'perfect', t.drop.grade);
  R.ok('mostly towards you: good', t.drift.grade === 'good', t.drift.grade);
  R.ok('flying away: weak', t.away.grade === 'weak');
  R.ok('crossing sideways: weak', t.cross.grade === 'weak');
  R.ok('hanging still is never mistimed', t.still.grade !== 'weak');
  R.ok('a perfect hit really is stronger', t.perfect > t.weak * 1.8, `${r2(t.perfect)} against ${r2(t.weak)} m/s`);
  R.ok('and far more accurate', t.spreadPerfect < t.spreadWeak / 4, `${r2(t.spreadPerfect)} against ${r2(t.spreadWeak)} m/s sideways`);
  R.ok('hitting the two sides spins it opposite ways', t.right.y * t.left.y < 0 && Math.abs(t.right.y) > 0.3, `${r2(t.right.y)} / ${r2(t.left.y)}`);
  R.ok('the centre barely spins it', Math.abs(t.mid.y) < 0.05);
  R.ok('harder hits spin it more', t.hard > t.soft * 2, `${r2(t.soft)} -> ${r2(t.hard)}`);
  R.ok('spin bends the flight, both ways', t.curveL * t.curveR < 0 && Math.abs(t.curveL) > 0.3, `${r2(t.curveL)} / ${r2(t.curveR)} m in a second`);
  R.ok('no spin flies straight', Math.abs(t.straight) < 0.01);
  R.ok('PERFECT! and MISTIMED banners', /PERFECT/.test(t.banner) && /MISTIMED/.test(t.banner2));
  R.ok('three perfect hits make a combo', t.combo === 3 && t.counts.perfectCombo === 1 && t.counts.perfect === 2, t.counts);
  R.ok('a weak hit breaks it', t.after === 0);
  R.ok('a point resets it', t.comboAfterPoint === 0);
  R.ok('curve shots are awarded', t.curveAward);
  R.ok('the guide explains timing and spin', /PERFECT/.test(t.guide) && /curving/.test(t.guide));
  R.ok('no page or console errors', !p.errs.length, p.errs.slice(0, 3));
}
