import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { spawn, execSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import net from 'net';
export const HERE = path.dirname(fileURLToPath(import.meta.url));
/* playwright and three come from tests/node_modules (see art/tools/setup.sh); an installed copy elsewhere is fine too */
function need(name) {
  let roots = [HERE + '/', '/opt/npm-tools/node_modules/'];
  try {
    roots.push(execSync('npm root -g', { encoding: 'utf8' }).trim() + '/');
  } catch (e) {}
  for (const r of roots) {
    try {
      return createRequire(r + 'x.js').resolve(name);
    } catch (e) {}
  }
  throw Error(`${name} is missing, run: bash art/tools/setup.sh`);
}
export const { chromium } = createRequire(import.meta.url)(need('playwright'));
const THREE_FILE = [HERE + '/node_modules/three/build/three.min.js', '/home/claude/vendor/three.min.js'].find(f => fs.existsSync(f));
if (!THREE_FILE) throw Error('three is missing, run: bash art/tools/setup.sh');
const kitSrc = fs.readFileSync(HERE + '/kit.js', 'utf8');
export const sleep = ms => new Promise(r => setTimeout(r, ms));
const freePort = () =>
  new Promise(res => {
    const s = net.createServer();
    s.listen(0, () => {
      const p = s.address().port;
      s.close(() => res(p));
    });
  });

/* ---------- the game's own server, on a free port, with a throw-away score file ---------- */
export async function startServer(dir) {
  const port = await freePort(),
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'balloon-'));
  const p = spawn('node', ['server.js'], {
    cwd: dir,
    env: { ...process.env, PORT: port, SCORES_FILE: path.join(tmp, 'scores.json'), NODE_PATH: path.join(HERE, '../node_modules') },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  p.stdout.on('data', d => (out += d));
  p.stderr.on('data', d => (out += d));
  for (let i = 0; i < 100 && !/on port/.test(out); i++) {
    if (p.exitCode !== null) throw Error('server stopped: ' + out);
    await sleep(50);
  }
  if (!/on port/.test(out)) throw Error('server did not start: ' + out);
  return {
    url: `http://localhost:${port}/`,
    port,
    log: () => out,
    stop() {
      p.kill();
      fs.rmSync(tmp, { recursive: true, force: true });
    },
  };
}

/* ---------- results ---------- */
export class Results {
  constructor() {
    this.pass = 0;
    this.fails = [];
    this.skips = [];
    this.suite = '';
  }
  ok(name, cond, detail = '') {
    const d = detail === '' ? '' : '   [' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) + ']';
    if (cond) {
      this.pass++;
      console.log('ok    ' + name + d);
    } else {
      this.fails.push(this.suite + ': ' + name + d);
      console.log('FAIL  ' + name + d);
    }
    return !!cond;
  }
  skip(name) {
    this.skips.push(this.suite + ': ' + name);
    console.log('skip  ' + name);
  }
  note(t) {
    console.log('      ' + t);
  }
}

/* ---------- a player's page ---------- */
const BENIGN = /GPU stall|GL Driver Message|AudioContext was not allowed|WebGL: CONTEXT_LOST|Automatic fallback to software WebGL/;
export async function openPage(env, opt = {}) {
  const { browser, server } = env,
    W = opt.w || 960,
    H = opt.h || 600;
  const ctx =
    opt.ctx ||
    (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: opt.dpr || 1, hasTouch: !!opt.touch, isMobile: !!opt.touch }));
  const page = await ctx.newPage();
  page.errs = [];
  page.outside = [];
  page.setDefaultTimeout(opt.timeout || 20000);
  page.on('pageerror', e => page.errs.push('page error: ' + e.message + ' ' + (e.stack || '').split('\n')[1]));
  page.on('console', m => {
    if (m.type() === 'error' && !BENIGN.test(m.text()) && !(opt.lenient && /Failed to load resource|GLB|model|glTF/i.test(m.text())))
      page.errs.push('console: ' + m.text() + ' ' + (m.location()?.url || ''));
  });
  await page.route(
    u => u.hostname !== 'localhost' && /^https?:/.test(u.protocol),
    r => {
      if (/three(\.min)?\.js$/.test(new URL(r.request().url()).pathname)) return r.fulfill({ path: THREE_FILE, contentType: 'text/javascript' });
      page.outside.push(r.request().url());
      return r.abort();
    },
  );
  /* Headless Chromium recentres the mouse under a real pointer lock and invents huge movements, so the lock is played by this stand-in (lock: false = the browser refuses it). */
  await page.addInitScript(give => {
    let el = null;
    const tell = () => setTimeout(() => document.dispatchEvent(new Event('pointerlockchange')), 0);
    Object.defineProperty(document, 'pointerLockElement', { get: () => el, configurable: true });
    Element.prototype.requestPointerLock = function () {
      if (!give) return Promise.reject(new DOMException('refused', 'NotAllowedError'));
      el = this;
      tell();
      return Promise.resolve();
    };
    Document.prototype.exitPointerLock = function () {
      if (el) {
        el = null;
        tell();
      }
    };
  }, opt.lock !== false);
  if (opt.route) await opt.route(page);
  if (opt.init) await page.addInitScript(opt.init);
  await page.goto(server.url + (opt.query || ''), { waitUntil: 'load', timeout: 60000 });
  await ready(page, opt);
  page.game = true;
  return page;
}
export async function ready(page, opt = {}) {
  await page.waitForFunction(
    () => {
      try {
        return typeof stepGame === 'function' && !!renderer && players.length === 4;
      } catch (e) {
        return false;
      }
    },
    null,
    { timeout: 60000 },
  );
  await page.addScriptTag({ content: kitSrc });
  await page.evaluate(q => {
    if (q) T.quiet();
  }, !opt.loud);
  page.hasNew = await page.evaluate(() => {
    try {
      return typeof ART !== 'undefined' && 'view' in settings;
    } catch (e) {
      return false;
    }
  });
  if (page.hasNew)
    await page.evaluate(async () => {
      const all = typeof TOYS === 'undefined' ? ART.ready : Promise.all([ART.ready, TOYS.ready]).then(() => new Promise(r => setTimeout(r, 0)));
      await Promise.race([all, new Promise(r => setTimeout(r, 30000))]);
    });
}
export async function closePage(page) {
  const c = page.context();
  await page.close().catch(() => {});
  if (!c.pages().length) await c.close().catch(() => {});
}

/* ---------- steps every suite needs, through the real buttons ---------- */
export async function waitPlaying(page, ms = 15000) {
  await page.waitForFunction(() => state === 'playing', null, { timeout: ms });
  if (await page.evaluate(() => T.shown('clickToPlay'))) {
    await page.mouse.click(200, 300);
    await page.waitForTimeout(60);
    await page.evaluate(() => {
      hideClickToPlay();
      const m = myPlayer();
      m.charging = false;
      m.charge = 0;
    });
  }
}
export async function playLocal(page, { mode = 'free', map = 'living', diff, time, touch } = {}) {
  const press = s => (touch ? page.tap(s) : page.click(s));
  if ((await page.evaluate(() => T.shown('localStep'))) === false) await press('.modeCard[data-place="local"]');
  await press(`.modeCard[data-mode="${mode}"]`);
  if (map) await press(`.mapBtn[data-map="${map}"]`);
  if (diff) await press(`.diffBtn[data-diff="${diff}"]`);
  if (time) await press(`.timeBtn[data-time="${time}"]`);
  await press('#playBtn');
  if (touch && (await page.evaluate(() => innerHeight > innerWidth))) {
    await page.waitForFunction(() => T.shown('turnPhone'));
    await page.tap('#uprightBtn');          // these tests hold the phone upright
  }
  await waitPlaying(page);
}
export async function pause(page) {
  if (await page.evaluate(() => !!document.pointerLockElement)) await page.evaluate(() => document.exitPointerLock());
  else await page.keyboard.press('Escape');
  await page.waitForFunction(() => state === 'paused', null, { timeout: 4000 });
}
export const near = (a, b, e) => Math.abs(a - b) <= e;
export const r2 = v => Math.round(v * 100) / 100;
export async function hold(page, codes, frames, dt = 1 / 60) {
  for (const c of codes) await page.keyboard.down(c);
  await page.evaluate(([n, dt]) => T.step(n, dt), [frames, dt]);
  for (const c of codes) await page.keyboard.up(c);
}
export async function click(page, frames = 0) {
  await page.mouse.down();
  if (frames) await page.evaluate(n => T.step(n), frames);
  else await page.evaluate(() => T.frame());
  await page.mouse.up();
}

/* The host creates a room and the others come in; returns its code */
export async function online(pages, { map = 'living', names = ['Dana', 'Noam', 'Gil', 'Tal'] } = {}) {
  const [host, ...guests] = pages;
  for (let i = 0; i < pages.length; i++) {
    await pages[i].click('.modeCard[data-place="online"]');
    await pages[i].fill('#nameInput', names[i]);
    await pages[i].waitForFunction(() => socket && socket.connected);
  }
  await host.click('#hostCard');
  await host.click(`.mapBtn[data-map="${map}"]`);
  await host.click('#playBtn');
  await inRoom(host);
  const code = await host.textContent('#roomCode');
  for (const g of guests) {
    await g.click('#guestCard');
    await g.fill('#codeInput', code);
    await g.click('#confirmJoinBtn');
    await inRoom(g);
  }
  return code;
}
export const inRoom = page => page.waitForFunction(() => T.shown('lobbyRoom') && /^[A-Z]{4}$/.test(document.getElementById('roomCode').textContent));
/* START MATCH, until the first serve is in the air on every screen */
export async function startOnline(pages) {
  await pages[0].waitForFunction(() => room && !room.why);
  await pages[0].click('#startMatchBtn');
  await served(pages);
}
export async function served(pages) {
  await Promise.all(pages.map(p => waitPlaying(p, 25000)));
  await Promise.all(pages.map(p => p.waitForFunction(() => round > 0 && roundPause <= 0, null, { timeout: 20000 })));
}

/* A long line between one player and the server: everything needs ms to get through, and up to jitter more.
   Use its result in place of the server for that player's page. */
export async function longLine(server, ms, jitter = 0) {
  const socks = new Set(),
    line = { ms, jitter, cut: false };
  const pipe = (from, to) => {
    const queue = []; // in order, like a real connection: something late holds up everything behind it
    const next = () => {
      const wait = queue[0].at - performance.now();
      if (wait > 0.5) return setTimeout(next, wait);
      const { d } = queue.shift();
      if (!to.destroyed && !line.cut) to.write(d);
      if (queue.length) next();
    };
    from.on('data', d => {
      if (line.cut) return;
      queue.push({ d, at: performance.now() + line.ms + Math.random() * line.jitter });
      if (queue.length === 1) next();
    });
  };
  const proxy = net.createServer(a => {
    if (line.cut) return a.destroy();
    const b = net.connect(server.port, '127.0.0.1');
    for (const s of [a, b]) {
      s.setNoDelay(true);
      socks.add(s);
      s.on('error', () => {});
      s.on('close', () => {
        socks.delete(s);
        a.destroy();
        b.destroy();
      });
    }
    pipe(a, b);
    pipe(b, a);
  });
  await new Promise(r => proxy.listen(0, r));
  const port = proxy.address().port;
  return Object.assign(line, {
    url: `http://localhost:${port}/`,
    port,
    /* the connection is gone, and stays away until it's mended */
    break() {
      line.cut = true;
      socks.forEach(s => s.destroy());
    },
    mend() {
      line.cut = false;
    },
    stop() {
      socks.forEach(s => s.destroy());
      proxy.close();
    },
  });
}
