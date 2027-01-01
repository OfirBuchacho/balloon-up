import fs from 'fs';
import { openPage, playLocal, online, startOnline, closePage } from '../lib.mjs';
/* The narrator: which line belongs to which moment, on one computer and online, and when he holds his tongue */
const watch = p =>
  p.evaluate(async () => {
    await VOICE.load();
    window.__said = [];
    window.__ahead = 0;                                  // seconds that his clock is ahead, so that nobody has to wait
    VOICE.clock = () => performance.now() / 1000 + __ahead;
    VOICE.dice = () => 0;                                // he takes every opportunity
    const say = VOICE.say;
    VOICE.say = kind => {
      const ok = say(kind);
      __said.push(kind + (ok ? '' : '?'));               // ? he wanted to, but it wasn't the moment
      return ok;
    };
  });
const said = p => p.evaluate(() => __said.splice(0).join(' '));

export default async function (env, R) {
  const list = JSON.parse(fs.readFileSync(env.dir + '/public/voice/lines.json', 'utf8'));
  const p = await openPage(env),
    V = (f, a) => p.evaluate(f, a);
  await p.mouse.click(5, 5);
  await watch(p);
  const kinds = await V(() => Object.keys(VOICE.LINES));
  R.ok('every moment has a recording', kinds.every(k => list[k] && list[k].length), kinds.filter(k => !list[k]));
  R.ok('and every recording is short', await V(async files => {
    for (const f of files) {
      const b = await Sound.decode(await (await fetch('voice/' + f)).arrayBuffer());
      if (!b || b.duration < 0.3 || b.duration > 2.5) return false;
    }
    return true;
  }, Object.values(list).flat()));

  await playLocal(p, { mode: '1v1', map: 'living' });
  R.ok('a match starts with: ready, go', (await said(p)) === 'ready');
  await V(() => T.freeze());
  /* p1 hits it for real, with the balloon this high above the floor */
  const hit = (y, how = {}) =>
    V(([y, how]) => {
      roundPause = 0;
      T.put(p1, 0, 0, 4, 0);
      T.fresh();
      T.ball(0, y, 2.9);
      T.aim(p1);
      p1.boost = 1;
      p1.diveTimer = how.dive ? 0.4 : 0;
      p1.charging = true;
      p1.charge = how.charge ?? 0.5;
      p1.over = how.over || 0;
      releaseSlap(p1, camera1);
    }, [y, how]);
  const rest = s => V(s => { __ahead += s; }, s);
  await rest(30);
  await hit(0.9);
  R.ok('a save', (await said(p)) === 'save');
  await hit(0.9);
  R.ok('a second one right after it: he lets it pass', (await said(p)) === 'save?');
  await rest(30);
  await V(() => { VOICE.dice = () => 0.9; });
  await hit(0.9);
  R.ok('an ordinary save often gets no word at all', (await said(p)) === 'save?');
  await V(() => { VOICE.dice = () => 0; });
  await hit(1.7, { charge: 1, over: 9 });
  R.ok('a super slap comes before praise', (await said(p)) === 'super');
  await V(() => pointFor(1, 'missed', 1));
  R.ok('and the point before that', (await said(p)) === 'point');
  await rest(30);
  await hit(0.25);
  R.ok('a very low one was close', (await said(p)) === 'close');
  await rest(30);
  await hit(0.5, { dive: true });
  R.ok('a dive', (await said(p)) === 'dive');
  await V(() => pointFor(2, 'dropped', 1));
  R.ok('his own hit let it drop', (await said(p)) === 'drop');
  await V(() => overtime());
  R.ok('overtime', (await said(p)) === 'overtime');
  await rest(30);
  await V(() => pointFor(1, 'missed', 1));
  R.ok('the last point is left to the winner', (await said(p)) === '');
  await V(() => finishMatch());
  R.ok('the winner', (await said(p)) === 'winner');
  /* Twenty minutes of a lively match: a hit every two seconds, nearly half of them saves, a point every 14 seconds */
  const talk = await V(() => {
    let t = 1e4, n = 0, last = '', twice = 0;
    const speak = Sound.speak;
    Sound.speak = () => () => {};
    VOICE.clock = () => t;
    VOICE.dice = Math.random;
    const what = k => {
      if (!VOICE.say(k)) return;
      n++;
      if (k === last && VOICE.LINES[k].rank === 1) twice++;
      last = k;
    };
    for (let i = 1; i <= 600; i++, t += 2) {
      const r = Math.random();
      if (i % 7 === 0) what(r < 0.7 ? 'point' : 'drop');
      else if (r < 0.32) what('save');
      else if (r < 0.42) what('close');
      else if (r < 0.45) what('dive');
      else if (r < 0.57) what('perfect');
      else if (r < 0.62) what('super');
    }
    Sound.speak = speak;
    return { perMinute: n / 20, twice };
  });
  R.ok('he speaks now and then, not all the time', talk.perMinute > 2 && talk.perMinute < 7, talk);
  R.ok('no page or console errors', !p.errs.length, p.errs.slice(0, 3));
  await closePage(p);

  // ---- settings, and a game without the recordings ----
  const q = await openPage(env, { lenient: true, route: pg => pg.route('**/voice/*.mp3', r => r.abort()) });
  await q.click('#openSettingsBtn');
  await q.locator('#voiceSlider').fill('0');
  R.ok('his own volume in the settings', await q.evaluate(() => settings.voice === 0 && document.getElementById('voiceVal').textContent === '0'));
  await q.click('#setResetBtn');
  R.ok('and back to default', await q.evaluate(() => settings.voice === 85 && document.getElementById('voiceSlider').value === '85'));
  await q.click('#setBackBtn');
  await playLocal(q, { mode: '1v1', map: 'living' });
  R.ok('without recordings the game plays in silence', await q.evaluate(async () => { await VOICE.load(); return VOICE.say('save') === false && state === 'playing'; }));
  R.ok('no errors then either', !q.errs.length, q.errs.slice(0, 3));
  await closePage(q);

  // ---- online: both hear it ----
  const pages = [await openPage(env), await openPage(env)];
  for (const g of pages) { await g.mouse.click(5, 5); await watch(g); }
  await online(pages);
  await startOnline(pages);
  const start = await Promise.all(pages.map(said));
  R.ok('online both hear: ready, go', start.every(s => /^ready/.test(s)), start);
  await pages[0].evaluate(() => T.pin(0, 5, 0.5));         // the serve doesn't land meanwhile
  for (const g of pages) await g.evaluate(() => { __ahead += 30; });
  await pages[0].evaluate(() => {
    const me = myPlayer(), pos = me.pos;
    T.put(me, pos.x, 0, pos.z, 0);
    T.free();
    T.fresh();
    T.ball(pos.x, 0.9, pos.z - 1.1);
    T.aim(me);
    me.charging = true;
    me.charge = 0.5;
    releaseSlap(me, camera1);
  });
  await pages[1].waitForFunction(() => __said.length, null, { timeout: 5000 }).catch(() => {});
  const both = await Promise.all(pages.map(said));
  R.ok('a save is heard on both computers', both.every(s => /^save( |$)/.test(s)), both);
  for (const g of pages) R.ok('no page or console errors', !g.errs.length, g.errs.slice(0, 3));
}
