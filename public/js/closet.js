/* Balloon Up! - how a player looks: hair, clothes, shoes and colour.
   The player himself stands in the living room and puts on what you pick, so you see him exactly as in a match.
   Every choice is a small photo of the model, so a new part in player.glb only needs a line here and one in PlayerAnim.LOOKS. */
const CLOSET = (() => {
  const closet = {};
  /* The names on the screen. The camera for the photos: how high it looks, how many metres fit in, and how far he is turned */
  const SHELVES = [
    { group: 'hair', title: 'HAIR', shot: [1.34, .92, .5], names: { curls: 'Curls', quiff: 'Fringe', buzz: 'Short', bald: 'Bald' } },
    { group: 'top', title: 'TOP', shot: [.80, .82, .35], names: { shirt: 'T-shirt', tank: 'Tank top' } },
    { group: 'legs', title: 'TROUSERS', shot: [.30, .95, .45], names: { long: 'Long', short: 'Short' } },
    { group: 'feet', title: 'SHOES', shot: [.03, .58, .75], names: { shoes: 'Shoes', sandals: 'Sandals' } }
  ];
  /* Friends who haven't picked anything yet don't all look the same: this is what player 1, 2, 3 and 4 start in */
  const FIRST = [{}, { hair: 'quiff', legs: 'short' }, { hair: 'buzz', top: 'tank' }, { hair: 'bald', legs: 'short', feet: 'sandals' }];
  closet.first = num => (typeof PlayerAnim === 'undefined' ? {} : PlayerAnim.fit(FIRST[num - 1]));

  const $ = id => document.getElementById(id);
  const make = (tag, cls, into) => { const e = document.createElement(tag); e.className = cls; into.appendChild(e); return e; };

  /* ---------- photos ----------
     A little studio of its own. The picture is taken on the game's canvas and copied from there right away,
     before anything of it can be seen: the next frame is drawn over it. */
  let studio = null;
  function enterStudio() {
    if (studio) return studio;
    const model = ART.newPlayer();
    if (!model) return null;
    studio = { scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(20, 1, .1, 20), model, hemi: new THREE.HemisphereLight(), sun: new THREE.DirectionalLight() };
    studio.scene.background = new THREE.Color(0x8fb9cc);
    studio.sun.position.set(-1.6, 2.6, 3);
    studio.scene.add(model.root, studio.hemi, studio.sun);
    for (let i = 0; i < 20; i++) model.update(1 / 60, standing);
    return studio;
  }
  const standing = { speed: 0, side: 0, pitch: 0, boosting: false, onGround: true, vy: 0, charging: false, charge: 0, diveT: -1, upT: -1 };
  function photo(canvas, look, hex, [y, size, turn]) {
    const s = enterStudio();
    if (!s) return false;
    const c = renderer.domElement, px = renderer.getPixelRatio(), w = Math.min(canvas.width, c.width), h = Math.min(canvas.height, c.height);
    s.model.wear(look);
    s.model.shirtHex = hex;
    s.model.setLook(ART.srgb);
    s.hemi.color.set(0xfff3e2); s.hemi.groundColor.set(0xc98850); s.hemi.intensity = ART.srgb ? .74 : .95;
    s.sun.color.set(0xffe9c8); s.sun.intensity = ART.srgb ? .62 : .45;
    s.model.root.rotation.y = turn;
    s.cam.aspect = w / h;
    s.cam.position.set(0, y + .12, size / 2 / Math.tan(Math.PI / 18));
    s.cam.lookAt(0, y, 0);
    s.cam.updateProjectionMatrix();
    renderer.setViewport(0, 0, w / px, h / px);
    renderer.setScissor(0, 0, w / px, h / px);
    renderer.render(s.scene, s.cam);
    canvas.getContext('2d').drawImage(c, 0, c.height - h, w, h, 0, 0, canvas.width, canvas.height);
    return true;
  }
  /* A portrait for the room and the menu, as the address of a picture. Empty while the model is still on its way. */
  const faces = new Map(), plate = document.createElement('canvas');
  closet.face = (look, hex) => {
    const key = [look.hair, look.top, hex, ART.srgb].join(' ');
    if (!faces.has(key)) {
      plate.width = plate.height = 96;
      if (!photo(plate, look, hex, [1.36, .92, .4])) return '';
      if (faces.size > 60) faces.clear();
      faces.set(key, plate.toDataURL('image/jpeg', .9));
    }
    return faces.get(key);
  };

  /* ---------- the shelves ---------- */
  const card = $('closetCard'), hint = $('closetTurn'), tiles = [], dots = [];
  SHELVES.forEach(s => {
    const shelf = make('div', 'shelf ' + s.group, $('closetShelves'));
    make('div', 'setTitle', shelf).textContent = s.title;
    const row = make('div', 'shelfRow', shelf);
    for (const name in s.names) {
      const b = make('button', 'tile', row);
      const tile = { group: s.group, name, shot: s.shot, el: b, photo: make('canvas', '', b) };
      make('span', '', b).textContent = s.names[name];
      b.dataset.part = name;
      b.addEventListener('click', () => pick({ [s.group]: name }));
      tiles.push(tile);
    }
  });
  const paint = make('div', 'shelf colour', $('closetShelves'));
  make('div', 'setTitle', paint).textContent = 'COLOUR';
  const pots = make('div', 'pots', paint);

  /* ---------- the stage ----------
     o: { title, look, colour, taken(idx), onLook(look), onColour(idx), onClose(look) } */
  let o = null, person = null, look = null, colour = 0, stale = false, last = 0;
  let turn = 0, y = 0, vy = 0, still = 0, moves = 0, was = null;
  const SPOT = [-2, 0, 4.6], EYE = [-1.2, 1.2, 8];               // where he stands (the cat sleeps behind him), and from where we look
  const cam = new THREE.PerspectiveCamera(30, 1, .05, 90), stand = new THREE.Group();

  closet.open = options => {
    o = options;
    look = PlayerAnim.fit(o.look);
    colour = o.colour;
    if (!dots.length) PALETTE.forEach((c, i) => {
      const d = make('div', 'swatch', pots);
      d.style.background = c.css;
      d.title = c.name;
      d.addEventListener('click', () => { if (!o.taken(i) && i !== colour) { o.onColour(i); closet.wearColour(i); hop(); } });
      dots.push(d);
    });
    $('closetTitle').textContent = o.title;
    $('closet').classList.remove('hidden');
    if (currentMapKey !== 'living') buildMap('living');
    extraMeshes.forEach(m => { m.visible = false; });
    was = balloon.visible;
    balloon.visible = false;
    ART.showBalloonParts(false);
    turn = .35; y = vy = still = 0;
    last = performance.now();
    stale = true;
    mark();
  };
  closet.close = () => {
    if (!o) return;
    const done = o.onClose;
    o = null;
    $('closet').classList.add('hidden');
    scene.remove(stand);
    balloon.visible = was;
    ART.showBalloonParts(was);
    done(look);
  };
  /* The colour can also change from outside: in a room the server has the last word */
  closet.wearColour = i => { if (o) { if (i !== colour) stale = true; colour = i; mark(); } };

  function mark() {
    tiles.forEach(t => t.el.classList.toggle('selected', look[t.group] === t.name));
    dots.forEach((d, i) => { d.classList.toggle('selected', i === colour); d.classList.toggle('taken', i !== colour && o.taken(i)); });
    if (person) { person.wear(look); person.shirtHex = PALETTE[colour].hex; person.setLook(ART.srgb); }
  }
  function pick(change) {
    look = PlayerAnim.fit(Object.assign({}, look, change));
    stale = true;
    mark();
    hop();
    o.onLook(look);
  }
  function hop() { if (y <= 0) vy = 2; still = 0; Sound.jump(); }
  $('closetDice').addEventListener('click', () => {
    const other = {};
    for (const g in PlayerAnim.LOOKS) other[g] = PlayerAnim.LOOKS[g][Math.floor(Math.random() * PlayerAnim.LOOKS[g].length)];
    if (Object.keys(other).every(g => other[g] === look[g])) other.hair = PlayerAnim.LOOKS.hair.find(h => h !== look.hair);
    pick(other);
  });
  $('closetDone').addEventListener('click', closet.close);
  addEventListener('keydown', e => { if (o && e.code === 'Escape') { e.preventDefault(); closet.close(); } });

  /* Dragging anywhere beside the card turns him around */
  let grip = null;
  $('closet').addEventListener('pointerdown', e => { if (!card.contains(e.target)) grip = { id: e.pointerId, x: e.clientX }; });
  addEventListener('pointermove', e => {
    if (!grip || e.pointerId !== grip.id) return;
    turn += (e.clientX - grip.x) * .011;
    grip.x = e.clientX;
    still = 0;
  });
  ['pointerup', 'pointercancel'].forEach(ev => addEventListener(ev, e => { if (grip && e.pointerId === grip.id) grip = null; }));
  addEventListener('resize', () => { stale = true; });

  /* Every frame while the closet is open. True means the picture is done. */
  closet.draw = () => {
    if (!o) return false;
    const now = performance.now(), dt = Math.min(.05, (now - last) / 1000), W = innerWidth, H = innerHeight;
    last = now;
    if (!person) {                                               // the first time, or the model only arrived now
      person = ART.newPlayer();
      if (person) { stand.add(person.root); mark(); stale = true; }
    }
    if (stale && person) {
      const px = Math.min(2, devicePixelRatio || 1);
      tiles.forEach(t => {
        const w = Math.round(t.photo.clientWidth * px), h = Math.round(t.photo.clientHeight * px);
        if (!w || !h) return;
        if (t.photo.width !== w || t.photo.height !== h) { t.photo.width = w; t.photo.height = h; }
        photo(t.photo, Object.assign({}, look, { [t.group]: t.name }), PALETTE[colour].hex, t.shot);
      });
      stale = false;
    }
    if (person) {
      if (y > 0 || vy > 0) { y += vy * dt; vy -= 12 * dt; if (y <= 0) { y = vy = 0; Sound.land(); } }
      still += dt;
      if (still > 6) { still = 0; person.hit(moves++ % 2 ? 'scoop' : 'slap'); }      // a hit now and then, to see the clothes move
      person.update(dt, Object.assign({}, standing, { onGround: y <= 0, vy }));
      stand.position.set(SPOT[0], y, SPOT[2]);
      stand.rotation.y = Math.atan2(EYE[0] - SPOT[0], EYE[2] - SPOT[2]) + turn;
      if (!stand.parent) scene.add(stand);
    }
    /* He stands in the middle of whatever the card leaves free, beside it or above it */
    const r = card.getBoundingClientRect(), beside = r.left > W * .2;
    if (hint.offsetWidth !== Math.round(r.left)) hint.style.width = r.left + 'px';
    const free = beside ? { x: r.left / 2, y: H / 2, w: r.left, h: H } : { x: W / 2, y: r.top / 2, w: W, h: r.top };
    const tall = Math.max(Math.tan(Math.PI / 180 * 16.5) / free.h, .235 / free.w);  // enough for the whole player and his elbows
    cam.fov = 2 * Math.atan(tall * H) * 180 / Math.PI;
    cam.aspect = W / H;
    cam.position.set(...EYE);
    cam.lookAt(SPOT[0], .84, SPOT[2]);
    cam.setViewOffset(W, H, W / 2 - free.x, H / 2 - free.y, W, H);
    players.forEach(pl => { pl.body.visible = false; });
    renderer.setViewport(0, 0, W, H);
    renderer.setScissor(0, 0, W, H);
    renderer.render(scene, cam);
    return true;
  };
  return closet;
})();
