/* Balloon Up! - a phone is played sideways: more of the room, and the thumbs don't cover the balloon.
   Where the browser allows it (Android) the screen turns by itself. Elsewhere (iPhone) a picture asks to turn the phone,
   with a way to play upright for whoever keeps the rotation locked. The menus work both ways. */
const TURN = (() => {
  const turn = {}, gate = document.getElementById('turnPhone'), flipBtn = document.getElementById('turnBtn');
  const canFlip = !!(document.documentElement.requestFullscreen && screen.orientation && screen.orientation.lock);
  let upright = false;                   // chose to play upright, until the page is loaded again
  let waiting = null;                    // a local game that starts once the phone is turned
  let locked = false, played = false;    // the screen was turned by us, and a game was played on it since

  const tall = () => innerHeight > innerWidth;
  const inGame = () => state === 'starting' || state === 'playing';
  turn.asking = () => !gate.classList.contains('hidden');

  /* Only from a tap: browsers don't allow it otherwise */
  async function flip() {
    if (!canFlip || upright || !tall()) return;
    const mine = !document.fullscreenElement;
    try {
      if (mine) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      await screen.orientation.lock('landscape');
      locked = true;
      played = false;
    } catch (e) {
      flipBtn.classList.add('hidden');              // it can't, so the button would do nothing
      if (mine && document.fullscreenElement) document.exitFullscreen().catch(() => {});
    }
  }

  /* A local game waits here for the phone to be turned. Online nobody can stop the others, so there it only covers the picture. */
  turn.hold = go => {
    turn.check();
    if (!turn.asking() || online) return false;
    waiting = go;
    return true;
  };

  turn.check = () => {
    if (!IS_TOUCH) return;
    const ask = !upright && tall() && inGame();
    if (ask && state === 'playing' && !online) { pauseGame(); return; }          // turned upright in the middle of a game
    gate.classList.toggle('hidden', !ask);
    if (!ask && waiting) {
      const go = waiting;
      waiting = null;
      if (state === 'starting') go();
    }
    if (!locked) return;
    if (inGame()) played = true;
    else if (state === 'menu' && played) {          // back in the menus the phone may stand up again
      locked = false;
      try { screen.orientation.unlock(); } catch (e) {}
    }
  };

  flipBtn.classList.toggle('hidden', !canFlip);
  flipBtn.addEventListener('click', flip);
  document.getElementById('uprightBtn').addEventListener('click', () => { upright = true; turn.check(); });
  addEventListener('resize', () => turn.check());
  document.addEventListener('click', e => {
    if (!IS_TOUCH || !e.target.closest) return;
    const b = e.target.closest('#playBtn, #startMatchBtn, #resumeBtn, #rematchBtn, #endRematchBtn');
    if (!b || (b.id === 'playBtn' && menuStep !== 'local') || (b.id === 'startMatchBtn' && b.classList.contains('off'))) return;
    flip();
  }, true);
  return turn;
})();
