/* Balloon Up! - the party: every round draws another mode, and a big sign shows which one came up.
   First to ROUND_POINTS points takes the round and gets a star, first to STARS stars wins. There is no clock.
   The referee draws the mode and decides when the balloon bursts; the others hear about it with the serve, the point
   and every report about the balloon (PARTY.tell / PARTY.hear in index.html). Rules, turns and points are the same as always.

   A new mode: a line in MODES, and what it does where PARTY.is('key') is asked. */
const PARTY = (() => {
  const ROUND_POINTS = 2, STARS = 3, SIGN = 3.4, ROLL = 1.1;             // the last two in seconds: the sign, and how long it spins
  const MODES = [
    { key: 'normal', name: 'NORMAL BALLOON', rule: "Keep it up. Don't let it land on your turn.",
      icon: '<path d="M50 88 C20 72 12 50 14 36 A36 36 0 0 1 86 36 C88 50 80 72 50 88 Z" fill="#f2476a"/><path d="M42 97 L58 97 L50 86 Z" fill="#b52742"/><ellipse cx="36" cy="28" rx="8" ry="11" transform="rotate(24 36 28)" fill="#ffc3cf"/>' },
    { key: 'burst', name: 'BURSTING BALLOON', rule: 'Every slap blows it up. Whoever pops it loses the point!',
      icon: '<path d="M50 2 L60 24 L80 9 L78 33 L99 36 L81 51 L97 70 L73 69 L72 93 L53 77 L37 97 L32 73 L7 80 L19 58 L1 44 L23 36 L17 12 L40 24 Z" fill="#ffb52e"/><path d="M50 22 L57 37 L70 30 L68 45 L80 50 L67 57 L70 71 L55 65 L46 78 L41 63 L26 66 L33 53 L22 43 L37 40 L35 26 L46 35 Z" fill="#e8402a"/>' }
  ];
  /* The balloon: a slap is one puff, a super slap two. It bursts somewhere between these, nobody knows where */
  const FEWEST = 3, MOST = 7, GROWS = 0.11;
  const party = { MODES, ROUND_POINTS, STARS, SIGN, on: false, dice: Math.random, set: 0, mode: 0, stars: [0, 0], puffs: 0, drawn: false };
  let limit = 99, size = 1, clock = 0, paint = null, rolled = -1, shown = 0;                 // shown: the last round that had its sign

  party.is = key => party.on && party.set > 0 && MODES[party.mode].key === key;

  /* ---------- the course of the match ---------- */
  party.start = () => {
    party.set = party.mode = 0;
    party.stars = [0, 0];
    party.drawn = party.over = false;
    shown = 0;
    sign.classList.add('hidden');
    calm();
    cool();
    document.body.classList.toggle('party', party.on);
    showStars();
  };
  /* The referee, before a serve: is it time for another round? */
  party.draw = () => {
    if (!party.on || (party.set && !party.over)) return;
    const from = MODES.map((m, i) => i).filter(i => !party.set || i !== party.mode);      // never the same one twice in a row
    party.mode = from[Math.floor(party.dice() * from.length)];
    party.set++;
    party.over = false;
  };
  /* On every screen: the serve that opens a round waits until the sign has been read */
  party.open = () => {
    if (!party.on || party.set === shown) return;
    shown = party.set;
    party.drawn = true;
    rolled = -1;
    setScore(0, 0);
    roundPause = SIGN;
    timerEl.textContent = 'ROUND ' + party.set;
  };
  party.go = () => {                                      // the pause is over. true: it was the sign, so now they play
    if (!party.drawn) return false;
    party.drawn = false;
    sign.classList.add('hidden');
    Sound.tone({ freq: 660, to: 990, dur: 0.22, type: 'triangle', gain: 0.16 });
    HUD.turn();
    return true;
  };
  /* What a point means: does it end the round, or everything? */
  party.count = (s, side) => {
    party.over = !!side && s[side - 1] >= ROUND_POINTS;
    const stars = party.stars.slice();
    if (party.over) stars[side - 1]++;
    return { stars, over: party.over, last: stars[0] >= STARS || stars[1] >= STARS };
  };
  party.setStars = stars => {
    if (stars[0] === party.stars[0] && stars[1] === party.stars[1]) return;
    const was = party.stars;
    party.stars = stars.slice();
    showStars(was);
  };
  party.tell = () => (party.on ? [party.set, party.mode, party.stars[0], party.stars[1], party.puffs] : 0);
  party.hear = a => {
    if (!party.on || !a) return;
    party.set = a[0]; party.mode = a[1];
    party.setStars([a[2], a[3]]);
  };

  /* ---------- the balloon that bursts ---------- */
  party.slapped = mighty => { if (party.is('burst')) { party.puffs += mighty ? 2 : 1; squeak(); } };
  party.due = () => party.is('burst') && party.puffs >= limit && !balloonDown && roundPause <= 0;
  function squeak() {
    const k = Math.min(1, party.puffs / MOST);
    Sound.tone({ freq: 300 + 420 * k, to: 480 + 760 * k, dur: 0.2, type: 'sawtooth', gain: 0.045, delay: 0.05 });
    Sound.noise({ dur: 0.22, gain: 0.05, freq: 1400, sweepTo: 3200 });
  }
  /* A new serve: a new balloon */
  function calm() {
    party.puffs = 0;
    limit = FEWEST + Math.floor(party.dice() * (MOST - FEWEST + 1));
    size = 1;
    resize(1);
    balloon.visible = true;
  }
  party.calm = calm;
  party.limit = n => { limit = n; };                      // for the tests
  const red = new THREE.MeshBasicMaterial({ color: 0xff3b1f }), gold = new THREE.MeshBasicMaterial({ color: 0xffc02e });
  party.pop = () => {
    const p = balloon.position;
    AIR.burst(p.x, p.y, p.z, red, 18, 9);
    AIR.burst(p.x, p.y, p.z, gold, 10, 6);
    spawnImpact(p, 2);
    addShake(0.4);
    balloon.visible = false;
    Sound.noise({ dur: 0.3, gain: 0.7, freq: 2600, sweepTo: 240, lowpass: true });
    Sound.tone({ freq: 190, to: 42, dur: 0.28, type: 'triangle', gain: 0.5 });
  };
  function resize(k, x = 1, y = 1) {
    BALLOON_R = 0.5 * k;
    balloon.scale.set(k * x, k * y * (knot.visible ? 1.12 : 1), k * x);
  }
  /* Yellow when it is small, redder with every slap, and it trembles more and more */
  const WARM = [0xffc62e, 0xff8a1f, 0xe8201c].map(c => new THREE.Color(c)), mix = new THREE.Color();
  function heat(k) {
    const m = balloon.material;
    if (!paint || paint.m !== m) paint = { m, color: m.color.clone(), glow: m.emissive.clone() };
    mix.copy(WARM[k < 0.5 ? 0 : 1]).lerp(WARM[k < 0.5 ? 1 : 2], k < 0.5 ? k * 2 : k * 2 - 1);
    ART.color(m.color, mix.getHex());
    m.emissive.setRGB(1, 0.1, 0.02).multiplyScalar(k < 0.35 ? 0 : (k - 0.35) * (0.45 + 0.35 * Math.sin(clock * (8 + 16 * k))));
  }
  function cool() {
    if (paint) { paint.m.color.copy(paint.color); paint.m.emissive.copy(paint.glow); paint = null; }
  }
  party.leave = () => { calm(); cool(); party.drawn = false; sign.classList.add('hidden'); document.body.classList.remove('party'); };

  /* ---------- what it looks like ---------- */
  const star = '<svg viewBox="0 0 24 24"><path d="M12 1.500 L15.300 8.300 L22.800 9.300 L17.300 14.500 L18.700 22 L12 18.300 L5.300 22 L6.700 14.500 L1.200 9.300 L8.700 8.300 Z"/></svg>';
  const rows = [1, 2].map(t => {
    const row = document.createElement('span');
    row.className = 'stars';
    row.innerHTML = star.repeat(STARS);
    document.getElementById('plate' + t).appendChild(row);
    return row;
  });
  function showStars(was) {
    rows.forEach((row, t) => [...row.children].forEach((s, i) => {
      s.classList.toggle('won', i < party.stars[t]);
      s.classList.toggle('new', !!was && i < party.stars[t] && i >= was[t]);
    }));
  }
  const sign = document.createElement('div');
  sign.id = 'modeSign';
  sign.className = 'hidden';
  sign.innerHTML = '<div class="nr"></div><div class="card"><svg viewBox="0 0 100 100"></svg><div class="name"></div></div><div class="rule"></div>';
  document.body.appendChild(sign);
  const [nr, card, rule] = sign.children, name = card.lastChild;
  function paintSign() {
    const t = SIGN - roundPause, rolling = t < ROLL,
      at = rolling ? Math.floor(t * 9) : 999, m = MODES[rolling ? at % MODES.length : party.mode];
    sign.classList.remove('hidden');
    if (at === rolled) return;
    rolled = at;
    nr.textContent = 'ROUND ' + party.set;
    card.firstChild.innerHTML = m.icon;
    name.textContent = m.name;
    rule.textContent = rolling ? '' : m.rule;
    sign.classList.toggle('rolling', rolling);
    sign.dataset.mode = m.key;
    if (rolling) Sound.tone({ freq: 520 + at % 2 * 120, dur: 0.05, type: 'square', gain: 0.05 });
    else [523, 659, 784].forEach((f, i) => Sound.tone({ freq: f, dur: 0.22, type: 'triangle', gain: 0.18, delay: i * 0.08 }));
  }

  party.step = dt => {
    if (!party.on) return;
    clock += dt;
    if (party.drawn) { if (roundPause > 0) paintSign(); else party.go(); }
    if (!party.is('burst')) { cool(); if (size !== 1) resize(size = 1); return; }
    size += (1 + GROWS * Math.min(party.puffs, MOST) - size) * (1 - Math.exp(-dt * 14));
    const k = Math.min(1, party.puffs / (MOST - 1)), shake = k < 0.3 || roundPause > 0 ? 0 : (k - 0.2) * 0.07;
    resize(size, 1 + Math.sin(clock * 47) * shake, 1 + Math.sin(clock * 61 + 1) * shake);
    heat(k);
  };
  return party;
})();
