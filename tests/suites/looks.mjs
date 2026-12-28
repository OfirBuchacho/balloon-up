/* Hair, clothes, shoes and colour: choosing them, wearing them, and seeing them on the others */
import { openPage, playLocal, online, startOnline, closePage, r2 } from '../lib.mjs';
const until = async (page, f, arg, ms = 4000) => {
  try {
    await page.waitForFunction(f, arg, { timeout: ms, polling: 30 });
    return true;
  } catch (e) {
    return false;
  }
};
const tile = (p, group, part) => p.click(`.shelf.${group} .tile[data-part="${part}"]`);
/* what a player really shows, read from the meshes and not from the bookkeeping */
const worn = (p, i) =>
  p.evaluate(i => {
    const on = new Set();
    players[i].rig.model.traverse(o => {
      if (o.isMesh && o.visible) o.geometry.userData.parts.forEach(part => on.add(part.split('_')[1]));
    });
    return [...on].sort().join(' ');
  }, i);
export default async function (env, R) {
  const p = await openPage(env, { w: 1280, h: 720, loud: true });
  // ---- the parts themselves ----
  const parts = await p.evaluate(() => {
    const a = ART.newPlayer(),
      bad = [],
      L = PlayerAnim.LOOKS;
    for (const g in L) for (const n of L[g]) if (!a.pieces.some(p => p.part === PlayerAnim.PART[g] + '_' + n)) bad.push(g + '_' + n);
    let count = 0;
    for (const hair of L.hair)
      for (const top of L.top)
        for (const legs of L.legs)
          for (const feet of L.feet) {
            const look = { hair, top, legs, feet };
            a.wear(look);
            const on = new Set(a.worn.filter(m => m.visible).flatMap(m => m.geometry.userData.parts)),
              want = Object.keys(L).map(g => PlayerAnim.PART[g] + '_' + look[g]);
            if (on.size !== 4 || want.some(part => !on.has(part))) bad.push(JSON.stringify(look));
            count++;
          }
    a.wear({ hair: 'wig', top: 7 });
    return { bad, count, unknown: JSON.stringify(a.look), tiles: document.querySelectorAll('.tile').length, names: Object.values(L).flat().length };
  });
  R.ok('every choice is a part of the model, and one of each is worn', !parts.bad.length, parts.bad.length ? parts.bad : parts.count + ' looks');
  R.ok('a part nobody knows becomes the usual one', parts.unknown === '{"hair":"curls","top":"shirt","legs":"long","feet":"shoes"}', parts.unknown);
  R.ok('every part has its button', parts.tiles === parts.names, parts.tiles);

  // ---- choosing ----
  R.ok('the menu shows my face', await until(p, () => /^data:image/.test(document.querySelector('#openClosetBtn .face').src)));
  await p.click('#openClosetBtn');
  R.ok('MY PLAYER opens', await p.evaluate(() => T.shown('closet') && !T.shown('mainMenu')));
  await p.waitForTimeout(500);
  const pics = await p.evaluate(() =>
    [...document.querySelectorAll('.tile canvas')].map(c => {
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let n = 0,
        sum = 0,
        sq = 0;
      for (let i = 0; i < d.length; i += 16) {
        n++;
        sum += d[i];
        sq += d[i] * d[i];
      }
      return Math.sqrt(sq / n - (sum / n) ** 2);
    }),
  );
  R.ok('every button has a picture', pics.length === 10 && pics.every(s => s > 12), pics.map(Math.round));
  await tile(p, 'hair', 'quiff');
  await tile(p, 'top', 'tank');
  await tile(p, 'legs', 'short');
  await tile(p, 'feet', 'sandals');
  await p.click('.pots .swatch:nth-child(4)');
  R.ok(
    'the choice is marked',
    (await p.evaluate(() =>
      [...document.querySelectorAll('.tile.selected')]
        .map(t => t.dataset.part)
        .sort()
        .join(' '),
    )) === 'quiff sandals short tank',
  );
  const before = await p.evaluate(() => ({ balloon: balloon.visible, kids: scene.children.length }));
  await p.keyboard.press('Escape');
  const after = await p.evaluate(() => ({ menu: T.shown('mainMenu') && T.shown('homeStep') && !T.shown('closet'), balloon: balloon.visible, kids: scene.children.length }));
  R.ok('Escape goes back to the menu, and he leaves the room', after.menu && after.balloon && !before.balloon && after.kids === before.kids - 1, { before, after });
  R.ok('my player in the game wears it', (await worn(p, 0)) === 'quiff sandals short tank', await worn(p, 0));
  await p.reload();
  await p.waitForFunction(() => typeof ART !== 'undefined' && ART.hasPlayer && ART.hasPlayer());
  R.ok(
    'the computer remembers it',
    await until(p, () => mine[0].color === 3 && JSON.stringify(players[0].rig.look) === '{"hair":"quiff","top":"tank","legs":"short","feet":"sandals"}'),
    await p.evaluate(() => JSON.stringify(mine)),
  );
  await closePage(p);

  // ---- a card that fits every screen ----
  for (const [w, h, touch] of [
    [1920, 1080],
    [1366, 768],
    [1024, 768],
    [960, 540],
    [844, 390, true],
    [667, 375, true],
    [390, 844, true],
    [360, 640, true],
    [768, 1024, true],
  ]) {
    const q = await openPage(env, { w, h, touch });
    if (touch) await q.tap('#openClosetBtn');
    else await q.click('#openClosetBtn');
    await q.waitForTimeout(80);
    const fit = await q.evaluate(() => {
      const all = [...document.querySelectorAll('.tile, .pots .swatch, #closetDone, #closetDice, #closetTitle')].map(e => e.getBoundingClientRect()),
        card = document.getElementById('closetCard'),
        c = card.getBoundingClientRect();
      const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
      return {
        out: all.filter(r => r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight).length,
        overlap: all.some((a, i) => all.some((b, k) => k > i && hit(a, b))),
        scroll: card.scrollHeight - card.clientHeight,
        free: Math.max((c.left * innerHeight) / innerWidth / innerHeight, c.top / innerHeight),
        small: Math.min(...[...document.querySelectorAll('.tile')].map(t => Math.min(t.offsetWidth, t.offsetHeight))),
      };
    });
    R.ok(
      `${w}x${h}: everything is on the screen, and there is room for the player`,
      !fit.out && !fit.overlap && fit.scroll <= 1 && fit.free > 0.4 && fit.small >= 40,
      { ...fit, free: r2(fit.free) },
    );
    if (touch) {
      await q.tap('.shelf.hair .tile[data-part="bald"]');
      R.ok(`${w}x${h}: a finger picks`, await q.evaluate(() => mine[0].look && mine[0].look.hair === 'bald'));
      await q.tap('#closetDone');
      R.ok(`${w}x${h}: DONE closes it`, await q.evaluate(() => !T.shown('closet') && T.shown('mainMenu')));
    }
    await closePage(q);
  }

  // ---- two on one computer ----
  const s = await openPage(env, { w: 1280, h: 720 });
  await s.click('.modeCard[data-place="local"]');
  await s.click('.modeCard[data-mode="1v1"]');
  await s.click('#colorRow2 .closetBtn');
  R.ok('player 2 has a closet of his own', /PLAYER 2/.test(await s.textContent('#closetTitle')));
  R.ok('and starts in other hair than player 1', await s.evaluate(() => document.querySelector('.shelf.hair .selected').dataset.part !== 'curls'));
  R.ok('the colour of player 1 is taken', await s.evaluate(() => document.querySelectorAll('.pots .swatch')[mine[0].color].classList.contains('taken')));
  await s.click('.pots .swatch:nth-child(1)');
  R.ok('so he does not get it', await s.evaluate(() => mine[1].color === 1));
  await tile(s, 'hair', 'bald');
  await s.click('.pots .swatch:nth-child(6)');
  await s.click('#closetDone');
  R.ok('DONE goes back to the match setup', await s.evaluate(() => T.shown('localStep') && T.shown('settingsStep')));
  R.ok('his colour is marked there too', await s.evaluate(() => document.querySelectorAll('#colorRow2 .swatch')[5].classList.contains('selected')));
  await playLocal(s, { mode: '1v1', map: 'gym' });
  R.ok('both wear their own in the match', /^curls/.test(await worn(s, 0)) && /^bald/.test(await worn(s, 1)), [await worn(s, 0), await worn(s, 1)]);
  await closePage(s);

  // ---- four on one computer: each his own clothes, partners in one colour ----
  const t = await openPage(env, { w: 1280, h: 720 });
  await t.click('.modeCard[data-place="local"]');
  await t.click('.modeCard[data-mode="2v2"]');
  R.ok('every one of the four has his button', await t.evaluate(() => [...document.querySelectorAll('.closetBtn')].every(b => T.shown(b.id = 'closetOf' + b.dataset.who))));
  await t.click('#closetOf2');
  await tile(t, 'hair', 'bald');
  await t.click('.pots .swatch:nth-child(5)');
  await t.click('#closetDone');
  R.ok('the colour player 3 picks is his partner\'s too', await t.evaluate(() => wears[0] === 4 && wears[2] === 4 && wears[1] === wears[3] && wears[1] !== 4));
  R.ok('but not his hair', /^bald/.test(await worn(t, 2)) && /^curls/.test(await worn(t, 0)), [await worn(t, 0), await worn(t, 2)]);
  await closePage(t);

  // ---- in first person ----
  const f = await openPage(env, { w: 960, h: 540 });
  const sleeve = () =>
    f.evaluate(() => {
      T.freeze();
      setView('first');
      T.frame();
      return ART.hand(p1).parts.find(m => m.material.name === 'Shirt').visible;
    });
  await playLocal(f);
  R.ok('a T-shirt has sleeves in first person', (await sleeve()) === true);
  await f.evaluate(() => {
    mine[0].look = { top: 'tank' };
    applyMine();
  });
  R.ok('a tank top has none', (await sleeve()) === false);
  await closePage(f);

  // ---- online ----
  const a = await openPage(env, { w: 960, h: 540 }),
    b = await openPage(env, { w: 960, h: 540 });
  await a.click('#openClosetBtn');
  await tile(a, 'top', 'tank');
  await a.click('#closetDone');
  await online([a, b], { map: 'living' });
  const looks = q => q.evaluate(() => room.players.map(x => (x.look ? x.look.hair + ' ' + x.look.top : '-')).join(' | '));
  R.ok('what I chose comes with me into the room', await until(b, () => room.players[0].look && room.players[0].look.top === 'tank'), await looks(b));
  R.ok('the button in the room shows my face', await b.evaluate(() => /^data:/.test(document.querySelector('#roomClosetBtn .face').src)));
  R.ok('a friend who chose nothing is told apart', await b.evaluate(() => room.players[1].look === null && CLOSET.first(2).hair === 'quiff'));
  await b.click('#roomClosetBtn');
  R.ok('the closet opens from the room', await b.evaluate(() => T.shown('closet') && !T.shown('lobbyMenu') && document.querySelector('.shelf.hair .selected').dataset.part === 'quiff'));
  await tile(b, 'hair', 'buzz');
  R.ok('everybody sees the new hair at once', await until(a, () => room.players[1].look && room.players[1].look.hair === 'buzz'), await looks(a));
  await b.click('.pots .swatch:nth-child(1)');
  await b.waitForTimeout(200);
  R.ok("nobody takes the other team's colour here either", await b.evaluate(() => room.players[1].color !== 0));
  await b.click('.pots .swatch:nth-child(5)');
  R.ok(
    'a free colour comes back from the server',
    await until(b, () => room.players[1].color === 4 && document.querySelectorAll('.pots .swatch')[4].classList.contains('selected')),
  );
  await b.evaluate(() => socket.emit('setLook', { look: { hair: '<img src=x>', top: 'tank', legs: 7, wings: 'yes' } }));
  R.ok('the server only passes on plain words', await until(a, () => JSON.stringify(room.players[1].look) === '{"top":"tank"}'), await looks(a));
  await tile(b, 'hair', 'bald');
  // the match starts while the friend is still at his clothes
  await until(a, () => room.players[1].look.hair === 'bald');
  await startOnline([a, b]);
  R.ok('a match that starts closes the closet', await b.evaluate(() => !T.shown('closet') && !T.shown('lobbyMenu') && state === 'playing'));
  for (const [q, who] of [
    [a, 'the host'],
    [b, 'the friend'],
  ])
    R.ok(`${who} sees both as they chose`, /curls.*tank/.test(await worn(q, 0)) && /bald/.test(await worn(q, 1)), [await worn(q, 0), await worn(q, 1)]);
  R.ok('no page errors', !a.errs.length && !b.errs.length, a.errs.concat(b.errs).slice(0, 3));
  await closePage(a);
  await closePage(b);

  // ---- without the model there is nothing to dress ----
  const m = await openPage(env, { lenient: true, route: q => q.route(/models\/player\.glb/, r => r.fulfill({ status: 404, body: 'no' })) });
  R.ok('no model: no closet, and the game goes on', await m.evaluate(() => !T.shown('openClosetBtn') && T.shown('homeStep')));
  R.ok('no model: no errors', !m.errs.length, m.errs.slice(0, 2));
  await closePage(m);
}
