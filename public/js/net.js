/* Balloon Up! - the lines between the players' computers.
   Every two players try to talk to each other directly (WebRTC). That is the shortest way there is, so playing with
   a friend feels almost like playing on one computer. Until it works, or where a network doesn't allow it, their
   messages go through the game's server. The rest of the game doesn't need to know which way a message went.

   NET.join(socket, room, me)      who is in the room now: opens lines to newcomers, closes those of people who left
   NET.send(kind, data, to)        to everybody, or to one player
   NET.on[kind] = (from, data)     what to do with a message
   NET.now()                       the host's clock (ms): the same moment on every computer
   NET.trip(num), NET.late(num)    how long a message needs to get there, usually and at worst (ms)
   NET.heard(num)                  ms since the last sign of life */
const NET = (() => {
  /* These are sent many times a second. When one gets lost, the next is already on its way. */
  const QUICK = { st: 1, bl: 1, bd: 1, tp: 1, tq: 1 };
  const HELP = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }, { urls: 'stun:stun.cloudflare.com:3478' }];
  const SILENT = 1300;                    // ms without a word: this way doesn't work at the moment
  const peers = {};                       // by player number
  const net = { on: {}, peers, me: 0, host: 0, socket: null, direct: !/[?&]relay=1/.test(location.search), count: { in: 0, out: 0 } };
  let shift = 0;                          // the host's clock minus mine

  /* ---------- who is here ---------- */
  net.join = (socket, room, me) => {
    const here = room.players.map(p => p.num).filter(n => n !== me);
    if (net.room !== room.code || net.me !== me) net.close();
    if (net.host !== room.host) { shift = 0; Object.values(peers).forEach(p => { p.synced = false; p.asks = 0; }); }
    net.socket = socket; net.room = room.code; net.me = me; net.host = room.host;
    Object.keys(peers).forEach(n => { if (!here.includes(+n)) drop(peers[n]); });
    here.forEach(n => {
      if (peers[n]) return;
      const p = peers[n] = { num: n, tries: 0, asks: 0, asked: 0, samples: [], seen: { d: 0, r: 0 }, trip: 0, worst: 0 };
      if (net.me < n) ring(p);            // the lower number calls, the other one answers
    });
  };
  net.close = () => {
    Object.values(peers).forEach(drop);
    net.socket = null; net.room = ''; net.me = net.host = 0; shift = 0;
  };
  function drop(p) { hangUp(p); delete peers[p.num]; }
  function hangUp(p) {
    clearTimeout(p.again);
    const pc = p.pc;
    p.pc = p.quick = p.sure = null; p.ice = [];
    if (pc) { pc.onicecandidate = pc.ondatachannel = pc.onconnectionstatechange = null; try { pc.close(); } catch (e) {} }
  }

  /* ---------- a direct line ---------- */
  const signal = (p, data) => { if (net.socket) net.socket.emit('rtc', p.num, data); };
  function line(p, call) {
    hangUp(p);
    const pc = p.pc = new RTCPeerConnection({ iceServers: HELP });
    p.call = call;
    pc.onicecandidate = e => { if (e.candidate) signal(p, { call, ice: e.candidate }); };
    pc.ondatachannel = e => channel(p, e.channel);
    pc.onconnectionstatechange = () => {
      if (pc !== p.pc || !/failed|closed/.test(pc.connectionState)) return;
      hangUp(p);
      if (net.me < p.num && p.tries < 6) p.again = setTimeout(() => ring(p), 1500 * p.tries);
    };
    return pc;
  }
  function channel(p, dc) {
    p[dc.label] = dc;
    dc.onmessage = e => { const [kind, data] = JSON.parse(e.data); net.take(p.num, kind, data, 'd'); };
    dc.onopen = () => { p.asks = 0; };    // measure this way at once
  }
  async function ring(p) {
    if (!net.direct || typeof RTCPeerConnection === 'undefined' || peers[p.num] !== p) return;
    p.tries++;
    try {
      const pc = line(p, p.tries);
      channel(p, pc.createDataChannel('quick', { ordered: false, maxRetransmits: 0 }));
      channel(p, pc.createDataChannel('sure'));
      await pc.setLocalDescription(await pc.createOffer());
      if (pc === p.pc) signal(p, { call: p.tries, offer: pc.localDescription });
    } catch (e) { hangUp(p); }            // then it stays with the server
  }
  net.signal = async (from, d) => {
    const p = peers[from];
    if (!p || !d || !net.direct || typeof RTCPeerConnection === 'undefined') return;
    try {
      if (d.offer) {
        const pc = line(p, d.call), early = p.early && p.early.call === d.call ? p.early.ice : [];
        await pc.setRemoteDescription(d.offer);
        await pc.setLocalDescription(await pc.createAnswer());
        if (pc !== p.pc) return;
        signal(p, { call: d.call, answer: pc.localDescription });
        for (const c of early.concat(p.ice)) await pc.addIceCandidate(c).catch(() => {});
        p.ice = null;
      } else if (d.answer && p.pc && d.call === p.call) {
        const pc = p.pc;
        await pc.setRemoteDescription(d.answer);
        for (const c of p.ice || []) await pc.addIceCandidate(c).catch(() => {});
        if (pc === p.pc) p.ice = null;
      } else if (d.ice) {
        if (p.pc && d.call === p.call) { if (p.ice) p.ice.push(d.ice); else await p.pc.addIceCandidate(d.ice).catch(() => {}); }
        else if (!p.pc || d.call > (p.call || 0)) {               // it overtook its own offer
          if (!p.early || p.early.call !== d.call) p.early = { call: d.call, ice: [] };
          p.early.ice.push(d.ice);
        }
      }
    } catch (e) { if (peers[from] === p) hangUp(p); }
  };

  /* ---------- sending ---------- */
  const open = dc => dc && dc.readyState === 'open';
  net.isDirect = n => { const p = peers[n]; return !!p && open(p.quick) && open(p.sure) && performance.now() - p.seen.d < SILENT; };
  net.reaches = n => net.isDirect(n) || !!(peers[n] && net.socket && net.socket.connected && performance.now() - peers[n].seen.r < SILENT * 3);
  net.send = (kind, data, to) => {
    const all = to ? [to] : Object.keys(peers), far = [];
    let text = null;
    net.count.out++;
    for (const n of all) {
      const p = peers[n];
      if (!p) continue;
      const dc = QUICK[kind] ? p.quick : p.sure;
      if (net.isDirect(n) && dc.bufferedAmount < 1e5) {
        try { dc.send(text = text || JSON.stringify([kind, data])); continue; } catch (e) { /* closing this very moment */ }
      }
      far.push(+n);
    }
    if (far.length) byServer(kind, far, data);
  };
  function byServer(kind, to, data) {
    const s = net.socket;
    if (!s || !s.connected) return;
    const ws = QUICK[kind] && s.io.engine && s.io.engine.transport.ws;
    if (ws && ws.bufferedAmount > 20000) return;                 // the line is full: old positions would only come later still
    s.emit('relay', kind, to, data);
  }

  /* ---------- receiving ---------- */
  net.take = (from, kind, data, way) => {
    const p = peers[from];
    if (!p) return;
    p.seen[way] = performance.now();
    net.count.in++;
    if (kind === 'tp') {                  // "what time is it at your place?"
      const back = { a: data.a, w: data.w, b: performance.now() };
      if (data.w === 'd' && open(p.quick)) { try { p.quick.send(JSON.stringify(['tq', back])); } catch (e) {} } else byServer('tq', [from], back);
    } else if (kind === 'tq') measured(p, data);
    else if (net.on[kind]) net.on[kind](from, data);
  };
  net.heard = n => { const p = peers[n]; return p ? performance.now() - Math.max(p.seen.d, p.seen.r) : Infinity; };

  /* ---------- time ----------
     The question that came back fastest tells best what the other clock says. */
  net.now = () => performance.now() + shift;
  net.trip = n => (peers[n] && peers[n].trip) || 60;
  net.late = n => (peers[n] && peers[n].worst) || 150;
  function measured(p, d) {
    const now = performance.now(), took = now - d.a;
    if (took > 2500) return;
    p.samples.push({ at: now, took, way: d.w, off: d.b - (d.a + took / 2) });
    p.samples = p.samples.filter(s => now - s.at < 15000).slice(-24);
    const way = net.isDirect(p.num) ? 'd' : 'r', mine = p.samples.filter(s => s.way === way);
    if (mine.length) {
      const sorted = mine.slice(-9).map(s => s.took / 2).sort((a, b) => a - b);
      p.trip = sorted[sorted.length >> 1];
      p.worst = Math.min(400, sorted[sorted.length - 1] * 1.2 + 15);
    }
    if (p.num !== net.host) return;
    const best = p.samples.reduce((a, b) => (b.took < a.took ? b : a));
    const off = best.off - shift;
    shift += !p.synced || Math.abs(off) > 60 ? off : off * 0.15;                // small differences creep in, nothing jumps
    p.synced = true;
  }
  net.synced = () => net.me === net.host || !!(peers[net.host] && peers[net.host].synced);

  /* Called all the time, also in a window nobody looks at: asks everyone for the time, on every way there is */
  net.beat = () => {
    const now = performance.now();
    for (const p of Object.values(peers)) {
      if (now - p.asked < (p.asks < 8 ? 110 : 500)) continue;
      p.asked = now; p.asks++;
      if (open(p.quick)) { try { p.quick.send(JSON.stringify(['tp', { a: now, w: 'd' }])); } catch (e) {} }
      byServer('tp', [p.num], { a: now, w: 'r' });
    }
  };
  return net;
})();
