/* Balloon Up! - what the screen tells a player: where the balloon is. */
const HUD = (() => {
  const hud = {};
  const el = (cls, html) => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html || ''; document.body.appendChild(e); return e; };
  let on = false;
  hud.show = visible => { on = visible; if (!on) marks.forEach(hide); };

  /* ---------- where the balloon is ----------
     In the picture: a small arrow right above it, also when it is behind something. Out of the picture: an arrow
     around the middle of the screen that points the way to turn. Gold means that it's yours to hit. */
  const TIP = '<svg viewBox="0 0 34 24" width="46" height="32"><path d="M4 4 H30 L17 21 Z"/></svg>';
  const WAY = '<svg viewBox="-60 -60 120 120" width="132" height="132"><g class="aim"><path d="M0 -58 L21 -33 Q0 -43 -21 -33 Z"/></g><circle r="29"/>' +
    '<g class="ball"><path class="cord" d="M0 15 q4 4 0 9"/><path class="red" d="M0 14 C-9 9 -13 2 -13 -5 A13 13.5 0 0 1 13 -5 C13 2 9 9 0 14 Z"/><path class="red" d="M-3 17 L3 17 L0 13 Z"/><ellipse class="shine" cx="-5" cy="-9" rx="3" ry="4.4" transform="rotate(24 -5 -9)"/></g></svg>';
  const marks = [0, 1].map(() => {
    const tip = el('ballTip', TIP), way = el('ballWay', WAY);
    return { tip, way, aim: way.querySelector('.aim'), side: 1, shown: null, tone: null };
  });
  const hide = m => { if (m.shown) { m.tip.style.display = m.way.style.display = 'none'; m.shown = null; } };
  const v = new THREE.Vector3();
  const wrap = a => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;

  /* For the picture that was just taken by this camera: x, w and h say where on the screen it is */
  hud.point = (i, cam, pl, x, w, h) => {
    const m = marks[i];
    if (!on || !balloon.visible) { hide(m); return; }
    const p = balloon.position, half = Math.tan(cam.fov * Math.PI / 360);
    cam.updateMatrixWorld();
    const seen = dy => {                                         // where a point above or below the balloon is in the picture
      v.set(p.x, p.y + dy, p.z).applyMatrix4(cam.matrixWorldInverse);
      return v.z > -0.2 ? null : [v.x / (-v.z * half * cam.aspect), v.y / (-v.z * half), -v.z];
    };
    const mid = seen(0), tone = mode !== 'free' && lastToucher === pl.num ? 'pale' : 'gold';
    if (m.tone !== tone) { m.tone = tone; [m.tip, m.way].forEach(e => { e.classList.toggle('gold', tone === 'gold'); }); }
    if (mid && Math.abs(mid[0]) < 0.97 && Math.abs(mid[1]) < 0.95) {
      let spot = seen(0.78), up = false;
      if (!spot || spot[1] > 0.86) { spot = seen(-0.95) || mid; up = true; }     // no room above it: put it underneath
      swap(m, m.tip);
      const fade = Math.max(0, Math.min(1, (mid[2] - 2.4) / 1.4));               // close by you don't need it
      m.tip.style.opacity = fade;
      place(m.tip, x + (spot[0] * 0.5 + 0.5) * w, (0.5 - spot[1] * 0.5) * h + (up ? 8 : -8), up ? 180 : 0);
      return;
    }
    // How far to turn, to the right and up
    const dx = p.x - cam.position.x, dz = p.z - cam.position.z;
    let right = wrap(cam.rotation.y - Math.atan2(-dx, -dz));
    const rise = Math.atan2(p.y - cam.position.y, Math.hypot(dx, dz)) - cam.rotation.x;
    if (Math.abs(right) > 2.7) right = Math.abs(right) * m.side;                 // right behind you: don't jump from side to side
    else m.side = right < 0 ? -1 : 1;
    const len = Math.hypot(right, rise) || 1, ax = right / len, ay = rise / len;
    const rx = Math.min(w / 2 - 64, h * 0.6), ry = Math.max(70, h / 2 - 128);
    swap(m, m.way);
    place(m.way, x + w / 2 + ax * rx, h / 2 - ay * ry, 0);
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
