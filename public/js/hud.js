/* Balloon Up! - what the screen tells a player: whose turn it is, what just happened, and where the balloon is.
   The rules themselves are in index.html (THE RALLY); this file only shows them. */
const HUD = (() => {
  const hud = {};
  const el = (cls, html) => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html || ''; document.body.appendChild(e); return e; };

  /* ---------- whose turn it is ----------
     One line for each picture: a single one online, one for everybody on a split screen. */
  const pills = [0, 1, 2, 3].map(() => el('turnPill hidden'));
  let on = false;
  const views = () => (mode === 'free' ? [] : online ? [myPlayer()] : activeLocalPlayers());
  hud.show = visible => { on = visible; shelves.forEach((s, i) => s.shelf.classList.toggle('hidden', !on || i >= (online ? 1 : localCount()))); if (!on) { pills.forEach(p => p.classList.add('hidden')); marks.forEach(hide); } hud.keys(); hud.turn(); };
  hud.turn = () => {
    const mine = on ? views() : [];
    pills.forEach((pill, i) => {
      const pl = mine[i], now = pl && begun() && roundPause <= 0 && !balloonDown ? turnOf(pl.num) : '';
      pill.classList.toggle('hidden', !now);
      if (!now || pill.until > performance.now()) return;
      write(pill, now, line(pl, now));
      pill.classList.toggle('left', mine.length > 1 && i % 2 === 0);
      pill.classList.toggle('right', mine.length > 1 && i % 2 === 1);
      pill.classList.toggle('low', i > 1);
    });
  };
  /* Four on one computer: everybody reads his own keys in his own picture, until he has moved for a while */
  const cards = [0, 1, 2, 3].map(i => el('keyCard hidden' + (i % 2 ? ' right' : ' left') + (i > 1 ? ' low' : '')));
  let learned = [0, 0, 0, 0];
  hud.newMatch = () => { learned = [0, 0, 0, 0]; };
  hud.keys = () => {
    const four = on && mode === '2v2' && !online;
    cards.forEach((card, i) => {
      const show = four && learned[i] < 1.2;
      if (show && card.classList.contains('hidden')) card.innerHTML = keyHelp(i + 1).map(([a, v]) => '<span>' + a + '</span><b>' + v + '</b>').join('');
      card.classList.toggle('hidden', !show);
    });
  };
  hud.moved = (pl, dt) => { const i = pl.num - 1; if (learned[i] < 1.2 && (learned[i] += dt) >= 1.2) hud.keys(); };
  /* What he has from the items, and for how long: badges at the bottom right of his picture */
  const LIST = ['gold', 'jump', 'dash', 'slap'], NAMES = { gold: 'FULL ENERGY', jump: 'FREE JUMPS', dash: 'FREE DASHES', slap: 'SUPER SLAP' };
  const shelves = [0, 1, 2, 3].map(i => {
    const shelf = el('gifts at' + (i + 1));
    LIST.forEach(k => {
      const b = document.createElement('div');
      b.className = 'gift hidden';
      [['--g', AIR.GLOW], ['--i', AIR.INK]].forEach(([name, of]) => b.style.setProperty(name, '#' + of[k].toString(16).padStart(6, '0')));
      b.innerHTML = '<span class="token">' + AIR.sign(k) + '</span><span class="say">' + NAMES[k] + '<i><u></u></i></span><b></b>';
      shelf.appendChild(b);
    });
    return { shelf, all: [...shelf.children].map(b => ({ b, left: b.querySelector('u'), secs: b.lastChild, was: 0 })) };
  });
  hud.gifts = (i, pl) => shelves[i].all.forEach((g, n) => {
    const kind = LIST[n], t = pl.gift[kind], secs = Math.ceil(t);
    if (!t && !g.was) return;
    if (!t !== !g.was) g.b.classList.toggle('hidden', !t);
    if (t > g.was) { g.b.classList.remove('new'); void g.b.offsetWidth; g.b.classList.add('new'); }       // just taken
    if (secs !== g.secs.n) { g.secs.n = secs; g.secs.textContent = secs; g.b.classList.toggle('soon', secs < 3); }
    g.left.style.transform = 'scaleX(' + (t / AIR.LASTS[kind]).toFixed(3) + ')';
    g.was = t;
  });
  function write(pill, now, text) {
    if (pill.now !== now) { pill.classList.remove('you', 'may', 'them', 'any', 'no'); pill.classList.add(now); pill.now = now; }
    if (pill.textContent !== text) pill.textContent = text;
  }
  function line(pl, now) {
    const them = sideOf(otherTeam(pl.team));
    if (now === 'any') return 'NEW SERVE · anyone can hit it';
    if (now === 'you') return sideOf(pl.team).length > 1 ? "YOUR TEAM'S TURN · keep it up!" : 'YOUR TURN · keep it up!';
    return (them.length > 1 ? 'THEIR TURN' : displayName(them.length ? them[0].num : 0) + "'S TURN").toUpperCase() + (now === 'may' ? ' · you may hit it too' : '');
  }
  /* He tried to hit it and may not. Nothing happens to the balloon, so say why. */
  hud.no = (pl, text, ms = 1100) => {
    const pill = pills[Math.max(0, views().indexOf(pl))];
    pill.until = performance.now() + ms;
    pill.now = null;
    pill.classList.remove('no'); void pill.offsetWidth;
    write(pill, 'no', text);
    clearTimeout(pill.back);
    pill.back = setTimeout(() => { pill.until = 0; hud.turn(); }, ms);
  };

  /* ---------- what just happened ---------- */
  const say = document.getElementById('roundMsg');
  let quiet = 0;
  hud.say = (big, why, tone, ms) => {
    say.innerHTML = '<div class="big"></div><div class="why"></div>';
    say.firstChild.textContent = big;
    say.lastChild.textContent = why || '';
    say.className = tone || '';
    say.style.display = 'block';
    void say.offsetWidth; say.classList.add('show');
    clearTimeout(quiet);
    if (ms) quiet = setTimeout(hud.quiet, ms);
  };
  hud.quiet = () => { clearTimeout(quiet); say.style.display = 'none'; };

  /* ---------- where the balloon is ----------
     In the picture: a small arrow right above it, also when it is behind something. Out of the picture: an arrow
     around the middle of the screen that points the way to turn. Gold means that it's yours to hit. */
  const TIP = '<svg viewBox="0 0 34 24" width="46" height="32"><path d="M4 4 H30 L17 21 Z"/></svg>';
  const WAY = '<svg viewBox="-60 -60 120 120" width="132" height="132"><g class="aim"><path d="M0 -58 L21 -33 Q0 -43 -21 -33 Z"/></g><circle r="29"/>' +
    '<g class="ball"><path class="cord" d="M0 15 q4 4 0 9"/><path class="red" d="M0 14 C-9 9 -13 2 -13 -5 A13 13.5 0 0 1 13 -5 C13 2 9 9 0 14 Z"/><path class="red" d="M-3 17 L3 17 L0 13 Z"/><ellipse class="shine" cx="-5" cy="-9" rx="3" ry="4.4" transform="rotate(24 -5 -9)"/></g></svg>';
  const marks = [0, 1, 2, 3].map(() => {
    const tip = el('ballTip', TIP), way = el('ballWay', WAY);
    return { tip, way, aim: way.querySelector('.aim'), side: 1, shown: null, tone: null };
  });
  const hide = m => { if (m.shown) { m.tip.style.display = m.way.style.display = 'none'; m.shown = null; } };
  const v = new THREE.Vector3();
  const wrap = a => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;

  /* For the picture that was just taken by this camera: x, y (from the top), w and h say where on the screen it is */
  hud.point = (i, cam, pl, x, w, h, y = 0) => {
    const m = marks[i];
    if (!on || !balloon.visible) { hide(m); return; }
    const p = balloon.position, half = Math.tan(cam.fov * Math.PI / 360);
    cam.updateMatrixWorld();
    const seen = dy => {                                         // where a point above or below the balloon is in the picture
      v.set(p.x, p.y + dy, p.z).applyMatrix4(cam.matrixWorldInverse);
      return v.z > -0.2 ? null : [v.x / (-v.z * half * cam.aspect), v.y / (-v.z * half), -v.z];
    };
    const mid = seen(0), now = mode === 'free' ? 'you' : turnOf(pl.num), tone = now === 'them' || now === 'may' ? 'pale' : 'gold';
    if (m.tone !== tone) { m.tone = tone; [m.tip, m.way].forEach(e => { e.classList.toggle('gold', tone === 'gold'); }); }
    if (mid && Math.abs(mid[0]) < 0.97 && Math.abs(mid[1]) < 0.95) {
      let spot = seen(0.28 + BALLOON_R), up = false;
      if (!spot || spot[1] > 0.86) { spot = seen(-0.45 - BALLOON_R) || mid; up = true; }     // no room above it: put it underneath
      swap(m, m.tip);
      const fade = Math.max(0, Math.min(1, (mid[2] - 2.4) / 1.4));               // close by you don't need it
      m.tip.style.opacity = fade;
      place(m.tip, x + (spot[0] * 0.5 + 0.5) * w, y + (0.5 - spot[1] * 0.5) * h + (up ? 8 : -8), up ? 180 : 0);
      return;
    }
    // How far to turn, to the right and up
    const dx = p.x - cam.position.x, dz = p.z - cam.position.z;
    let right = wrap(cam.rotation.y - Math.atan2(-dx, -dz));
    const rise = Math.atan2(p.y - cam.position.y, Math.hypot(dx, dz)) - cam.rotation.x;
    if (Math.abs(right) > 2.7) right = Math.abs(right) * m.side;                 // right behind you: don't jump from side to side
    else m.side = right < 0 ? -1 : 1;
    const len = Math.hypot(right, rise) || 1, ax = right / len, ay = rise / len;
    const rx = Math.min(w / 2 - 64, h * 0.6), ry = Math.max(70, h / 2 - (mode === '2v2' && !online ? 96 : 128));
    swap(m, m.way);
    place(m.way, x + w / 2 + ax * rx, y + h / 2 - ay * ry, 0);
    m.aim.setAttribute('transform', 'rotate(' + (Math.atan2(ax * rx, ay * ry) * 180 / Math.PI).toFixed(1) + ')');
  };
  function swap(m, e) {
    if (m.shown === e) return;
    if (m.shown) m.shown.style.display = 'none';
    e.style.display = 'block';
    m.shown = e;
  }
  const place = (e, x, y, turn) => { e.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) translate(-50%,-50%)' + (turn ? ' rotate(' + turn + 'deg)' : ''); };
  return hud;
})();
