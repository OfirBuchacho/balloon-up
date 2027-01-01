/* Plays the real game in a headless browser, through its own server.
   node tests/run.mjs [suite...]
   suites: free input split four air party physics maps toys settings touch online team lines voice looks views offline long load     default: all (about 8 minutes)
           lines plays with long and broken connections, and whole matches of 2, 3 and 4 players
   --dir <folder>   test another copy of the game
   --save   write the results as the new baseline: only after a change to the rules or the colliders that was asked for
   --head   print page errors as they come */
import { chromium, startServer, Results, HERE, closePage } from './lib.mjs';
import fs from 'fs';
import path from 'path';
const argv = process.argv.slice(2),
  at = argv.indexOf('--dir'),
  dir = path.resolve(at < 0 ? path.join(HERE, '..') : argv.splice(at, 2)[1]),
  flags = argv.filter(a => a.startsWith('--')),
  args = argv.filter(a => !a.startsWith('--'));
const ALL = ['free', 'input', 'split', 'four', 'air', 'party', 'physics', 'maps', 'toys', 'settings', 'touch', 'online', 'team', 'lines', 'voice', 'looks', 'views', 'offline', 'long', 'load'],
  want = args.length ? args : ALL;
const bad = want.filter(s => !ALL.includes(s));
if (bad.length) {
  console.log('unknown suite: ' + bad.join(', ') + '\nknown: ' + ALL.join(' '));
  process.exit(2);
}
const html = fs.readFileSync(dir + '/public/index.html', 'utf8'),
  old = !/\bART\b/.test(html);
fs.mkdirSync(HERE + '/shots', { recursive: true });
const R = new Results(),
  t0 = Date.now();
console.log('game: ' + dir + (old ? '  (a version without the art layer)' : ''));
const server = await startServer(dir);
let browser;
const launch = () =>
  chromium.launch({
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--autoplay-policy=no-user-gesture-required',
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
    ],
  });
try {
  for (const s of want) {
    R.suite = s;
    console.log('\n=== ' + s);
    const t = Date.now();
    browser = await launch();
    const env = { browser, server, dir, old, save: flags.includes('--save'), timing: /function judgeTiming\b/.test(html) };
    try {
      await (await import('./suites/' + s + '.mjs')).default(env, R);
    } catch (e) {
      R.ok(
        s + ' ran to the end',
        false,
        String(e.message || e)
          .split('\n')
          .slice(0, 3)
          .join(' | ') +
          ' @ ' +
          ((e.stack || '').split('\n').find(l => /suites\//.test(l)) || '').trim(),
      );
    }
    for (const c of browser.contexts()) for (const p of c.pages()) await closePage(p);
    await browser.close().catch(() => {});
    R.note(((Date.now() - t) / 1000).toFixed(0) + ' s');
  }
} finally {
  await browser?.close().catch(() => {});
  server.stop();
}
console.log(
  `\n${R.fails.length ? 'PROBLEMS' : 'ALL GOOD'}: ${R.pass} ok, ${R.fails.length} failed, ${R.skips.length} skipped, ${((Date.now() - t0) / 1000).toFixed(0)} s`,
);
R.fails.forEach(f => console.log('  FAIL ' + f));
R.skips.forEach(f => console.log('  skip ' + f));
process.exit(R.fails.length ? 1 : 0);
