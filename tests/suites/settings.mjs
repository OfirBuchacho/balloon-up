import { openPage, playLocal, waitPlaying, pause, hold, near, r2 } from '../lib.mjs';
export default async function (env, R) {
  const p = await openPage(env),
    V = f => p.evaluate(f);
  await p.evaluate(() => {
    window.__v = {};
    const a = Sound.setVolume,
      b = Sound.setMusicVolume;
    Sound.setVolume = v => {
      __v.sfx = v;
      a(v);
    };
    Sound.setMusicVolume = v => {
      __v.music = v;
      b(v);
    };
  });
  const range = async (id, v) => {
    await p.locator('#' + id).fill(String(v));
  };
  await p.click('#openSettingsBtn');
  R.ok('settings open from the menu', await V(() => T.shown('settingsMenu') && !T.shown('mainMenu')));
  await range('sensSlider', 200);
  R.ok('mouse sensitivity', await V(() => settings.sensitivity === 2 && document.getElementById('sensVal').textContent === '2.00'));
  await range('fovSlider', 95);
  R.ok('field of view', await V(() => settings.fov === 95 && camera1.fov === 95 && camera2.fov === 95));
  await range('masterSlider', 50);
  await range('sfxSlider', 40);
  await range('musicSlider', 30);
  R.ok('volumes reach the mixer', await V(() => Math.abs(__v.sfx - 0.2) < 0.001 && Math.abs(__v.music - 0.15) < 0.001), await V(() => __v));
  await p.click('#invertBtn');
  R.ok('invert look', await V(() => settings.invertY && document.getElementById('invertBtn').textContent === 'ON'));
  await p.click('#shadowBtn');
  R.ok('shadows off', await V(() => !settings.shadows && !renderer.shadowMap.enabled));
  await p.click('#shadowBtn');
  R.ok('shadows on again', await V(() => settings.shadows && renderer.shadowMap.enabled));
  await p.click('#statsBtn');
  await p.waitForTimeout(1200);
  R.ok(
    'FPS and network panel',
    await V(
      () => getComputedStyle(document.getElementById('netDebug')).display !== 'none' && /fps/.test(document.getElementById('netDebug').textContent),
    ),
  );
  await p.click('#statsBtn');
  R.ok('and it closes', await V(() => getComputedStyle(document.getElementById('netDebug')).display === 'none'));
  await p.click('.qBtn[data-q="low"]');
  R.ok('quality: low', await V(() => settings.quality === 'low' && renderer.getPixelRatio() === 1));
  await p.click('.qBtn[data-q="high"]');
  R.ok('quality: high', await V(() => renderer.getPixelRatio() === Math.min(devicePixelRatio, 2)));
  // ---- keys ----
  const bind = async (a, k) => {
    await p.click(`.bindKey[data-action="${a}"]`);
    await p.keyboard.press(k);
  };
  const acts = await V(() => [...document.querySelectorAll('.bindKey')].map(b => b.dataset.action));
  R.ok(
    'every action has a key row',
    acts.length >= 6 && ['forward', 'back', 'left', 'right', 'jump', 'dash'].every(a => acts.includes(a)),
    acts.join(' '),
  );
  await bind('jump', 'KeyJ');
  R.ok('rebinding a key', await V(() => binds.jump === 'KeyJ'));
  await bind('forward', 'KeyS');
  R.ok('taking a used key swaps the two', await V(() => binds.forward === 'KeyS' && binds.back === 'KeyW'), await p.textContent('#bindHint'));
  await p.click('.bindKey[data-action="left"]');
  await p.keyboard.press('Escape');
  R.ok('Esc cancels a rebind', await V(() => binds.left === 'KeyA' && !listeningFor));
  R.ok(
    'the guide shows the new keys',
    await V(() => {
      const t = document.getElementById('howToPlay').textContent;
      return /S/.test(t) && /J/.test(t);
    }),
  );
  await p.click('#setBackBtn');
  R.ok('BACK returns to the menu', await V(() => T.shown('mainMenu') && !T.shown('settingsMenu')));
  await playLocal(p);
  await V(() => {
    T.freeze();
    T.pin();
    T.put(p1, 0, 0, 4, 0);
  });
  await hold(p, ['KeyS'], 20);
  let s = await V(() => T.snap());
  R.ok('the new keys work in the game', near(4 - s.p[0].z, 1.8, 0.06), r2(4 - s.p[0].z) + ' m');
  await p.keyboard.press('Space');
  await V(() => T.step(6));
  const none = (await V(() => T.snap())).p[0].y;
  await p.keyboard.down('KeyJ');
  await V(() => T.step(6));
  await p.keyboard.up('KeyJ');
  s = await V(() => T.snap());
  R.ok('the old jump key is off, the new one jumps', none === 0 && s.p[0].y > 0.3, `${r2(none)} / ${r2(s.p[0].y)}`);
  await p.mouse.move(400, 300);
  await V(() => T.put(p1, 0, 0, 4, 0, 0));
  let a = await V(() => T.snap());
  await p.mouse.move(430, 270);
  s = await V(() => T.snap());
  R.ok(
    'sensitivity and invert apply to the mouse',
    near(s.p[0].yaw - a.p[0].yaw, -30 * 0.0023 * 2, 0.01) && near(s.p[0].pitch - a.p[0].pitch, -30 * 0.0023 * 2, 0.01),
    `${r2(s.p[0].yaw - a.p[0].yaw)} / ${r2(s.p[0].pitch - a.p[0].pitch)}`,
  );
  await pause(p);
  await p.click('#pauseSettingsBtn');
  R.ok('settings open from the pause menu', await V(() => T.shown('settingsMenu')));
  await p.click('#bindResetBtn');
  R.ok('Reset keys', await V(() => binds.forward === 'KeyW' && binds.back === 'KeyS' && binds.jump === 'Space'));
  await p.click('#setResetBtn');
  R.ok(
    'RESET TO DEFAULTS',
    await V(
      () =>
        settings.sensitivity === 1 &&
        settings.fov === 74 &&
        !settings.invertY &&
        settings.master === 80 &&
        settings.music === 45 &&
        settings.sfx === 70 &&
        camera1.fov === 74,
    ),
  );
  await p.click('#setBackBtn');
  R.ok('BACK returns to the pause menu', await V(() => T.shown('pauseMenu') && state === 'paused'));
  await p.click('#resumeBtn');
  await waitPlaying(p);
  await pause(p);
  await p.click('#pauseMainBtn');
  R.ok(
    'settings screen does not scroll sideways',
    await V(() => {
      openSettings('main');
      const e = document.getElementById('settingsMenu'),
        r = e.scrollWidth <= e.clientWidth + 1;
      closeSettings();
      return r;
    }),
  );
  // ---- leaderboard ----
  await p.click('#openBoardBtn');
  await p.waitForFunction(() => /No runs yet|slaps/.test(document.getElementById('boardList').textContent));
  R.ok('BEST RUNS opens', await V(() => T.shown('boardMenu')));
  await V(() => new Promise(r => boardConnect().emit('submitScore', { name: 'Dana', map: 'gym', weight: 'hard', time: 41.27, slaps: 9 }, r)));
  const mapBtns = await V(() => document.querySelectorAll('#boardMapWrap button').length);
  R.ok('one filter per map', mapBtns === 6, mapBtns);
  await p.click('#boardMapWrap button:nth-child(2)');
  await p.click('.bwBtn[data-w="hard"]');
  await p.waitForFunction(() => /Dana/.test(document.getElementById('boardList').textContent), null, { timeout: 5000 }).catch(() => {});
  R.ok(
    'the filters find the run',
    await V(() => /Dana/.test(document.getElementById('boardList').textContent) && /41\.3s/.test(document.getElementById('boardList').textContent)),
    (await p.textContent('#boardList')).trim().slice(0, 60),
  );
  await p.click('#boardBackBtn');
  R.ok('BACK closes it', await V(() => T.shown('mainMenu')));
  R.ok('no page or console errors', !p.errs.length, p.errs.slice(0, 3));
}
