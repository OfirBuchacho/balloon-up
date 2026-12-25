import { openPage, playLocal, near, r2 } from '../lib.mjs';
export default async function (env, R) {
  for (const [name, w, h] of [
    ['portrait', 390, 780],
    ['landscape', 844, 390],
  ]) {
    const p = await openPage(env, { w, h, touch: true, dpr: 1 }),
      S = () => p.evaluate(() => T.snap()),
      V = f => p.evaluate(f),
      cdp = await p.context().newCDPSession(p),
      t = (n, d) => R.ok.call(R, name + ': ' + n, ...d);
    const pts = new Map(),
      send = type => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...pts.values()] }),
      down = (id, x, y) => {
        pts.set(id, { id, x, y });
        return send('touchStart');
      },
      move = (id, x, y) => {
        pts.set(id, { id, x, y });
        return send('touchMove');
      },
      up = async id => {
        pts.delete(id);
        await send('touchEnd');
      };
    const mid = id =>
      p.evaluate(id => {
        const r = document.getElementById(id).getBoundingClientRect();
        return [r.x + r.width / 2, r.y + r.height / 2];
      }, id);
    t('recognised as a touch device', [await V(() => IS_TOUCH)]);
    t('split screen is not offered', [
      await V(() => {
        document.querySelector('[data-place="local"]').click();
        return !document.querySelector('[data-mode="1v1"]').offsetParent;
      }),
    ]);
    t('the menu does not scroll sideways', [
      await V(() => document.getElementById('mainMenu').scrollWidth <= innerWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1),
    ]);
    await playLocal(p, { touch: true });
    await V(() => T.freeze());
    t('a match starts by tapping', [(await S()).state === 'playing' && (await V(() => T.shown('touchUI')))]);
    // ---- layout ----
    const lay = await V(() => {
      const out = [],
        ids = ['btnJump', 'btnDash', 'btnSlap', 'btnPause', 'btnView'].filter(T.shown),
        box = i => {
          const r = document.getElementById(i).getBoundingClientRect();
          return { i, x: r.x, y: r.y, w: r.width, h: r.height, round: true };
        },
        A = ids.map(box);
      for (const b of A) {
        if (b.x < 0 || b.y < 0 || b.x + b.w > innerWidth || b.y + b.h > innerHeight) out.push(b.i + ' leaves the screen');
        if (Math.min(b.w, b.h) < 40) out.push(b.i + ' is only ' + Math.round(Math.min(b.w, b.h)) + ' px');
      }
      for (let i = 0; i < A.length; i++)
        for (let j = i + 1; j < A.length; j++) {
          const a = A[i],
            b = A[j],
            d = Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2);
          if (d < (Math.min(a.w, a.h) + Math.min(b.w, b.h)) / 2) out.push(a.i + ' overlaps ' + b.i);
        }
      for (const o of ['hudFree', 'scoreboard', 'chargeWrap1', 'ch1', 'awardFeed', 'timingMsg'])
        if (T.shown(o)) {
          const r = document.getElementById(o).getBoundingClientRect();
          for (const a of A) {
            const cx = a.x + a.w / 2,
              cy = a.y + a.h / 2,
              qx = Math.max(r.x, Math.min(cx, r.right)),
              qy = Math.max(r.y, Math.min(cy, r.bottom));
            if (Math.hypot(cx - qx, cy - qy) < Math.min(a.w, a.h) / 2 - 1) out.push(a.i + ' covers ' + o);
          }
          if (r.x < -1 || r.right > innerWidth + 1) out.push(o + ' leaves the screen');
        }
      const z = document.getElementById('stickZone').getBoundingClientRect();
      for (const a of A) {
        const cx = a.x + a.w / 2,
          cy = a.y + a.h / 2;
        if (cx > z.x && cx < z.right && cy > z.y && cy < z.bottom) out.push(a.i + ' sits inside the stick area');
      }
      return { out, ids };
    });
    const OLD = ['btnPause covers hudFree', 'btnJump covers chargeWrap1'],
      fresh = lay.out.filter(o => !OLD.includes(o)),
      was = lay.out.filter(o => OLD.includes(o));
    t('controls do not overlap or leave the screen', [!fresh.length, fresh.length ? fresh : lay.ids.join(' ')]);
    t('the HUD is not covered', [!was.length, was]);
    // ---- stick ----
    const sx = Math.round(w * 0.2),
      sy = h - 110;
    await V(() => {
      extrasEnabled = false;
      T.pin();
      T.put(p1, 0, 0, 4, 0);
    });
    await down(1, sx, sy);
    await move(1, sx, sy - 80);
    await V(() => T.step(20));
    let s = await S();
    t('stick: a full push runs forward', [near(4 - s.p[0].z, 1.8, 0.08), r2(4 - s.p[0].z) + ' m']);
    await V(() => T.put(p1, 0, 0, 4, 0));
    await move(1, sx + 29, sy);
    await V(() => T.step(20));
    s = await S();
    t('stick: a half push walks sideways', [near(s.p[0].x, 0.9, 0.12), r2(s.p[0].x) + ' m']);
    // ---- look while the stick is held ----
    await V(() => T.put(p1, 0, 0, 4, 0));
    const lx = Math.round(w * 0.7),
      ly = Math.round(h * 0.35);
    await down(2, lx, ly);
    await move(2, lx + 50, ly - 20);
    await V(() => T.step(1));
    s = await S();
    t('dragging the right side looks around while running', [
      near(s.p[0].yaw, -0.2, 0.02) && near(s.p[0].pitch, 0.08, 0.02) && s.p[0].x > 0.01,
      `yaw ${r2(s.p[0].yaw)} pitch ${r2(s.p[0].pitch)}`,
    ]);
    await up(2);
    await up(1);
    const x0 = (await S()).p[0].x;
    await V(() => T.step(10));
    t('letting go stops', [Math.abs((await S()).p[0].x - x0) < 1e-6]);
    // ---- buttons ----
    await V(() => T.put(p1, 0, 0, 4, 0));
    await down(3, ...(await mid('btnJump')));
    await up(3);
    await V(() => T.step(6));
    t('JUMP', [(await S()).p[0].y > 0.3]);
    await p.waitForTimeout(130);
    await V(() => T.step(60));
    await V(() => {
      T.put(p1, 0, 0, 4, 0, 0.1);
      T.ball(...T.ahead(p1, 1.5));
      fpHits = 0;
    });
    await down(4, ...(await mid('btnSlap')));
    await V(() => {
      for (let i = 0; i < 20; i++) {
        T.step(1);
        T.ball(...T.ahead(p1, 1.5));
      }
    });
    const ch = (await S()).p[0].charge;
    await up(4);
    s = await S();
    t('SLAP charges while held and hits on release', [ch > 0.25 && s.hits === 1, 'charge ' + r2(ch)]);
    await V(() => {
      T.pin();
      T.put(p1, 0, 0, 4, 0, 0);
    });
    await down(1, sx, sy);
    await move(1, sx, sy - 80);
    await down(5, ...(await mid('btnDash')));
    await V(() => T.step(20));
    s = await S();
    await up(5);
    await up(1);
    t('BOOST runs faster while the button is held', [
      4 - s.p[0].z > 2.6,
      r2(4 - s.p[0].z) + ' m in 20 frames (1.8 without boost), tank ' + r2(s.p[0].boost),
    ]);
    await V(() => T.put(p1, 0, 0, 5, 0, -0.6));
    await down(5, ...(await mid('btnDash')));
    await up(5);
    t('looking down, the same button dives', [(await S()).p[0].dive > 0]);
    await V(() => T.step(80));
    await down(6, ...(await mid('btnPause')));
    await up(6);
    t('pause button', [(await S()).state === 'paused' && (await V(() => T.shown('pauseMenu') && !T.shown('touchUI')))]);
    await p.tap('#resumeBtn');
    t('resume', [(await S()).state === 'playing' && (await V(() => T.shown('touchUI')))]);
    t('no page or console errors', [!p.errs.length, p.errs.slice(0, 3)]);
  }
}
