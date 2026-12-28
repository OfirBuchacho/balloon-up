/* Balloon Up! - the narrator: short lines at the good moments. He speaks in the same way in every mode.
   The recordings are in public/voice, and lines.json there says which belong to which moment. They are made by
   art/tools/voice.py. If they are missing the game is simply played without him.

   VOICE.say('save')     something happened; whether he says anything about it is decided by LINES
   VOICE.load()          from the first click on, because a browser makes no sound before it */
const VOICE = (() => {
  /* He keeps quiet most of the time, so that it means something when he speaks. The big moments are his, an ordinary
     hit or save only gets a word now and then.
     rank    a line cuts off one of a lower rank, or of its own from rank 2 on
     chance  how often he takes the opportunity, 1 is always
     rest    seconds that he must have been silent before it
     again   seconds before he says something about the same kind of moment once more
     after   seconds, to let the sound effect go first */
  const LINES = {
    save:     { rank: 1, chance: 0.35, rest: 10, again: 25, after: 0.1 },         // What a savaa! / Nice save, buddy!
    close:    { rank: 1, chance: 0.75, rest: 5, again: 14, after: 0.1 },          // Epiku saybu! / Whoa, that was close!
    dive:     { rank: 1, chance: 0.75, rest: 5, again: 14, after: 0.1 },          // What a dive!
    perfect:  { rank: 1, chance: 0.25, rest: 12, again: 30, after: 0.15 },        // Paafekto!
    slap:     { rank: 1, chance: 0.35, rest: 12, again: 30, after: 0.15 },        // What a slap!
    super:    { rank: 2, chance: 1, rest: 0, again: 12, after: 0.15 },            // Supaa slap!
    point:    { rank: 3, chance: 0.5, rest: 0, again: 15, after: 0.3 },           // Point!
    drop:     { rank: 3, chance: 0.5, rest: 0, again: 15, after: 0.3 },           // Oh no, it dropped!
    ready:    { rank: 4, chance: 1, rest: 0, again: 0, after: 0.1 },              // Ready? Go!
    overtime: { rank: 4, chance: 1, rest: 0, again: 0, after: 0.2 },              // Overtime!
    winner:   { rank: 4, chance: 1, rest: 0, again: 0, after: 0.5 }               // We hab a winnaa!
  };
  const voice = { LINES, said: null, clock: () => performance.now() / 1000, dice: Math.random };      // the tests bring their own clock and dice
  const takes = {}, last = {}, spoke = {};                // the recordings, which one was last, and when he last spoke of it
  let loading = null, now = null, until = -99;            // what is being said, and until when (seconds)

  voice.load = () => loading || (loading = fetch('voice/lines.json').then(r => (r.ok ? r.json() : {})).then(list =>
    Promise.all(Object.keys(LINES).flatMap(kind => (list[kind] || []).map(file =>
      fetch('voice/' + file).then(r => (r.ok ? r.arrayBuffer() : Promise.reject())).then(Sound.decode)
        .then(buf => { if (buf) (takes[kind] = takes[kind] || []).push(buf); }).catch(() => {}))))).catch(() => {}));

  /* sure: he says it if he can speak at all, for the volume in the settings */
  voice.say = (kind, sure) => {
    const line = LINES[kind], all = takes[kind], t = voice.clock(), busy = t < until;
    if (!all) return false;
    if (busy ? line.rank < 2 || line.rank < now.rank : !sure && t < until + line.rest) return false;
    if (!sure && (t < spoke[kind] + line.again || voice.dice() >= line.chance)) return false;
    let i = Math.floor(Math.random() * all.length);
    if (all.length > 1 && i === last[kind]) i = (i + 1) % all.length;       // never the same recording twice in a row
    if (busy) now.stop();
    const stop = Sound.speak(all[i], line.after);
    if (!stop) return false;
    last[kind] = i;
    spoke[kind] = t;
    now = { rank: line.rank, stop };
    until = t + line.after + all[i].duration;
    voice.said = kind;
    return true;
  };
  return voice;
})();
