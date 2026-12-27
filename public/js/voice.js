/* Balloon Up! - the narrator: short lines at the good moments. He speaks in the same way in every mode.
   The recordings are in public/voice, and lines.json there says which belong to which moment. They are made by
   art/tools/voice.py. If they are missing the game is simply played without him.

   VOICE.say('save')     what he may say, and how much it matters, is in LINES
   VOICE.load()          from the first click on, because a browser makes no sound before it */
const VOICE = (() => {
  /* rank: a line cuts off one of a lower rank, or of its own from rank 2 on. rest: seconds of silence that a line of
     praise needs before it, so that he doesn't talk through a whole rally. after: seconds, to let the sound effect go first. */
  const LINES = {
    save:     { rank: 1, rest: 2.5, after: 0.1 },         // Saybu! / Naisu saybu, baddii!
    close:    { rank: 1, rest: 2.5, after: 0.1 },         // Epiku saybu! / Whoaa, that was closu!
    dive:     { rank: 1, rest: 2.5, after: 0.1 },         // Whatta daibu!
    perfect:  { rank: 1, rest: 7, after: 0.15 },          // Paafekto!
    slap:     { rank: 1, rest: 7, after: 0.15 },          // Whatta slapu!
    super:    { rank: 2, after: 0.15 },                   // Supaa slap!
    point:    { rank: 3, after: 0.3 },                    // Pointo!
    drop:     { rank: 3, after: 0.3 },                    // Oh nooo, it droppu!
    ready:    { rank: 4, after: 0.1 },                    // Readyyy? Gooo!
    overtime: { rank: 4, after: 0.2 },                    // Ohvaa taimu!
    winner:   { rank: 4, after: 0.5 }                     // We hab a winnaa!
  };
  const voice = { LINES, said: null };
  const takes = {}, last = {};
  let loading = null, now = null, until = -99;            // what is being said, and until when (seconds)

  const clock = () => performance.now() / 1000;
  voice.load = () => loading || (loading = fetch('voice/lines.json').then(r => (r.ok ? r.json() : {})).then(list =>
    Promise.all(Object.keys(LINES).flatMap(kind => (list[kind] || []).map(file =>
      fetch('voice/' + file).then(r => (r.ok ? r.arrayBuffer() : Promise.reject())).then(Sound.decode)
        .then(buf => { if (buf) (takes[kind] = takes[kind] || []).push(buf); }).catch(() => {}))))).catch(() => {}));

  voice.say = kind => {
    const line = LINES[kind], all = takes[kind], t = clock(), busy = t < until;
    if (!all) return false;
    if (busy ? line.rank < 2 || line.rank < now.rank : t < until + (line.rest || 0)) return false;
    let i = Math.floor(Math.random() * all.length);
    if (all.length > 1 && i === last[kind]) i = (i + 1) % all.length;       // never the same recording twice in a row
    if (busy) now.stop();
    const stop = Sound.speak(all[i], line.after);
    if (!stop) return false;
    last[kind] = i;
    now = { rank: line.rank, stop };
    until = t + line.after + all[i].duration;
    voice.said = kind;
    return true;
  };
  return voice;
})();
