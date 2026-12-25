/* Is there a browser the tests can start? */
try {
  const { chromium } = await import('./lib.mjs');
  const b = await chromium.launch();
  console.log('Chromium ' + b.version());
  await b.close();
} catch (e) {
  console.log('no browser yet: ' + String(e.message).split('\n')[0]);
  process.exit(1);
}
