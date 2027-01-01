/* Balloon Up! — Game server
 * Rooms with 4-letter invite codes. The players' computers talk to each other directly when they can;
 * this server introduces them, and carries their messages when a direct line doesn't work.
 * Run: node server.js  →  http://localhost:3000
 */
"use strict";

const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" },
  pingInterval: 20000,     // ask for a heartbeat every 20s
  pingTimeout: 60000       // and wait a full minute before giving up
});

app.use(express.static("public"));

const PORT = process.env.PORT || 3000;

/* ---------------- Rooms ----------------
   rooms[code] = {
     code, settings,
     host: 1,                       the number of whoever runs the match
     playing: false, match: 3,      is a match going on, and how many there have been
     colors: { 1: ..., 2: ... }                          a team has one colour, for everybody in it
     players: { 1: { id, name, look, team, away }, 2: ... }     by number, 1 to 4
   }
   Anybody up to four may be in a room. Who is in it, and in which team, decides what is played: 1 vs 1, 2 vs 1 or 2 vs 2. */
const rooms = {};
const MAX_PLAYERS = 4, MAX_TEAM = 2;
const COMES_BACK = 15000;               // ms: a dropped connection keeps its place this long
const QUICK = new Set(["st", "bl", "bd", "tp", "tq"]);      // sent many times a second (see public/js/net.js)
const VERSION = 5;                      // the page and the server have to speak the same language

/* ---------------- Free Play leaderboard ----------------
   Scores are grouped by map and balloon weight, because 90 seconds in the Gym
   with a heavy balloon is a very different feat from the Living Room on light.
   Kept in memory and mirrored to a small JSON file so a restart doesn't wipe it. */
const fs = require("fs");
const path = require("path");
const SCORES_FILE = process.env.SCORES_FILE || path.join(__dirname, "scores.json");
const MAX_PER_BOARD = 20;
let boards = {};                       // "map|weight" -> [{ name, time, slaps, at }]

function loadScores() {
  try {
    if (fs.existsSync(SCORES_FILE)) {
      boards = JSON.parse(fs.readFileSync(SCORES_FILE, "utf8")) || {};
      const total = Object.values(boards).reduce((n, b) => n + b.length, 0);
      console.log("leaderboard loaded:", total, "scores");
    }
  } catch (e) {
    console.log("could not read scores.json, starting fresh:", e.message);
    boards = {};
  }
}

let saveTimer = null;
function saveScores() {
  clearTimeout(saveTimer);            // batch rapid submissions into one write
  saveTimer = setTimeout(() => {
    try { fs.writeFileSync(SCORES_FILE, JSON.stringify(boards)); }
    catch (e) { console.log("could not save scores:", e.message); }
  }, 1500);
}

function boardKey(map, weight) {
  const m = ["living", "gym", "office", "kitchen", "kids", "bedroom"].includes(map) ? map : "living";
  const wgt = ["easy", "normal", "hard"].includes(weight) ? weight : "normal";
  return m + "|" + wgt;
}

loadScores();

function makeCode() {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // no I/O to avoid confusion
  let code;
  do {
    code = Array.from({ length: 4 }, () =>
      letters[Math.floor(Math.random() * letters.length)]
    ).join("");
  } while (rooms[code]);
  return code;
}

/* Never trust a name from the wire: strip markup characters and cap the length */
function cleanName(raw) {
  return String(raw || "").replace(/[<>&"'`]/g, "").trim().slice(0, 14);
}

/* What a player wears, as a word for each part: { hair: "curls", top: "tank", ... }. Which words exist is up to the page
   (PlayerAnim.LOOKS); the server only passes them on. null: he hasn't chosen anything yet. */
function cleanLook(raw) {
  if (!raw || typeof raw !== "object") return null;
  const look = {};
  for (const part of ["hair", "top", "legs", "feet"]) if (/^[a-z]{1,12}$/.test(raw[part])) look[part] = raw[part];
  return look;
}

const COLORS = 8;
const isColor = c => Number.isInteger(c) && c >= 0 && c < COLORS;
const numbers = room => Object.keys(room.players).map(Number);
const inTeam = (room, team) => numbers(room).filter(n => room.players[n].team === team).length;
const smallerTeam = room => (inTeam(room, 2) < inTeam(room, 1) ? 2 : 1);

function describe(room) {
  return {
    code: room.code, host: room.host, playing: room.playing, match: room.match, settings: room.settings, colors: room.colors, why: notReady(room),
    players: numbers(room).map(num => {
      const p = room.players[num];
      return { num, name: p.name, color: room.colors[p.team], look: p.look, team: p.team, away: !!p.away };
    })
  };
}
/* The two teams never have the same colour. One that nobody is in yet makes way for the other. */
function wear(room, team, color) {
  const other = 3 - team;
  if (room.colors[other] === color) {
    if (inTeam(room, other)) return false;
    room.colors[other] = room.colors[team] === color ? (color + 1) % COLORS : room.colors[team];
  }
  room.colors[team] = color;
  return true;
}
const tellRoom = room => io.to(room.code).emit("room", describe(room));

/* Why the match can't start yet; empty when it can */
function notReady(room) {
  if (numbers(room).length < 2) return "Waiting for a friend to join.";
  const away = numbers(room).map(n => room.players[n]).find(p => p.away);
  if (away) return away.name + " is reconnecting…";
  if (!inTeam(room, 1) || !inTeam(room, 2)) return "Each team needs at least one player.";
  return "";
}

function removePlayer(room, num) {
  const p = room.players[num];
  if (!p) return;
  clearTimeout(p.timer);
  delete room.players[num];
  const left = numbers(room);
  if (!left.length) {
    delete rooms[room.code];
    console.log("room closed:", room.code);
    return;
  }
  const wasHost = room.host === num;
  if (wasHost) {                        // somebody has to run the next match
    room.host = left.find(n => !room.players[n].away) || left[0];
    room.playing = false;
  }
  io.to(room.code).emit("peerLeft", { num, name: p.name, wasHost, host: room.host });
  tellRoom(room);
  console.log("player left:", room.code, "number", num);
}

io.on("connection", (socket) => {
  socket.emit("hello", { version: VERSION });

  /* Where this connection sits. Looked up by its id, so a connection that was replaced by a newer one has no say any more. */
  const mine = () => {
    const room = rooms[socket.data.code];
    if (!room) return {};
    const num = numbers(room).find(n => room.players[n].id === socket.id);
    return num ? { room, num, me: room.players[num] } : {};
  };
  const answer = cb => res => { if (typeof cb === "function") cb(res); };
  const sit = (room, num) => { socket.data.code = room.code; socket.join(room.code); return num; };

  socket.on("createRoom", ({ name, color, look, settings } = {}, cb) => {
    leave();
    const code = makeCode();
    const room = rooms[code] = {
      code, host: 1, playing: false, match: 0, settings: settings || {},
      colors: { 1: 0, 2: 3 },              // blue and red, until somebody picks another
      players: { 1: { id: socket.id, name: cleanName(name) || "Player 1", look: cleanLook(look), team: 1 } }
    };
    if (isColor(color)) wear(room, 1, color);
    sit(room, 1);
    answer(cb)({ ok: true, you: 1, room: describe(room) });
    console.log("room created:", code);
  });

  socket.on("joinRoom", ({ code, name, color, look } = {}, cb) => {
    const reply = answer(cb), room = rooms[String(code || "").toUpperCase().trim()];
    if (!room) return reply({ ok: false, error: "There is no room with this code. Check it with your friend." });
    const now = mine();
    if (now.room === room) return reply({ ok: true, you: now.num, room: describe(room) });      // pressed twice
    leave();
    const taken = numbers(room);
    if (taken.length >= MAX_PLAYERS) return reply({ ok: false, error: "This room is full (4 players)." });
    let num = 1;
    while (taken.includes(num)) num++;
    const team = smallerTeam(room);
    if (isColor(color) && !inTeam(room, team)) wear(room, team, color);      // the first of a team brings his colour
    room.players[num] = { id: socket.id, name: cleanName(name) || "Player " + num, look: cleanLook(look), team };
    sit(room, num);
    reply({ ok: true, you: num, room: describe(room) });
    tellRoom(room);
    console.log("player joined:", room.code, "as", num);
  });

  /* The connection dropped and came back with a new id: take the old place again */
  socket.on("rejoinRoom", ({ code, num, oldId } = {}, cb) => {
    const reply = answer(cb), room = rooms[String(code || "").toUpperCase().trim()], p = room && room.players[num];
    if (!room || !p || p.id !== oldId) return reply({ ok: false, error: "The room is closed." });
    clearTimeout(p.timer);
    p.id = socket.id;
    p.away = false;
    sit(room, num);
    reply({ ok: true, you: num, room: describe(room) });
    tellRoom(room);
    console.log("player is back:", room.code, "number", num);
  });

  /* Changing sides. When the other side is full, you change places with whoever came last. */
  socket.on("setTeam", ({ team } = {}) => {
    const { room, me } = mine();
    if (!room || room.playing || (team !== 1 && team !== 2) || me.team === team) return;
    if (inTeam(room, team) >= MAX_TEAM) {
      const last = numbers(room).filter(n => room.players[n].team === team).pop();
      room.players[last].team = me.team;
    }
    me.team = team;
    tellRoom(room);
  });

  /* Anybody in a team can change its colour. The colour of the other team is taken. */
  socket.on("setColor", ({ color } = {}) => {
    const { room, me } = mine();
    if (!room || room.playing || !isColor(color) || !wear(room, me.team, color)) return;
    tellRoom(room);
  });

  /* New hair or clothes. In the middle of a match the others see it from the next one on. */
  socket.on("setLook", ({ look } = {}) => {
    const { room, me } = mine();
    if (!room) return;
    me.look = cleanLook(look);
    tellRoom(room);
  });

  socket.on("updateSettings", (settings) => {
    const { room, num } = mine();
    if (!room || room.host !== num) return;
    room.settings = settings || {};
    tellRoom(room);
  });

  /* The host starts a match, the first one or another one with the same people */
  socket.on("startMatch", (settings, cb) => {
    const reply = answer(cb), { room, num } = mine();
    if (!room) return reply({ ok: false, error: "You are not in a room any more. Go back and create a new one." });
    if (room.host !== num) return reply({ ok: false, error: "Only the host can start the match." });
    const why = notReady(room);
    if (why) return reply({ ok: false, error: why });
    if (settings) room.settings = settings;
    room.playing = true;
    room.match++;
    io.to(room.code).emit("matchStarted", describe(room));
    reply({ ok: true });
    console.log("match started:", room.code, inTeam(room, 1), "vs", inTeam(room, 2));
  });
  socket.on("matchOver", () => {
    const { room, num } = mine();
    if (!room || room.host !== num || !room.playing) return;
    room.playing = false;
    tellRoom(room);
  });

  /* From one player to others, when they have no direct line between them */
  socket.on("relay", (kind, to, data) => {
    const { room, num } = mine();
    if (!room || !Array.isArray(to)) return;
    for (const n of to.slice(0, MAX_PLAYERS)) {
      const p = room.players[n], out = p && n !== num && io.sockets.sockets.get(p.id);
      if (!out) continue;
      const ws = QUICK.has(kind) && out.conn.transport.socket;
      if (ws && ws.bufferedAmount > 30000) continue;      // his line is full: old positions would only come later still
      out.emit("relay", num, kind, data);
    }
  });
  /* Setting up a direct line between two players */
  socket.on("rtc", (to, data) => {
    const { room, num } = mine();
    const p = room && room.players[to];
    if (p) io.to(p.id).emit("rtc", num, data);
  });

  /* Latency probe */
  socket.on("ping2", (_d, cb) => { if (typeof cb === "function") cb(); });

  /* Client heartbeat driven from a Web Worker, which browsers don't throttle */
  socket.on("keepalive", () => { /* arriving at all is the point */ });

  function leave() {
    const { room, num } = mine();
    if (!room) return;
    socket.leave(room.code);
    socket.data.code = null;
    removePlayer(room, num);
  }
  socket.on("leaveRoom", leave);

  /* A lost connection isn't a goodbye: it usually comes back within seconds */
  socket.on("disconnect", () => {
    const { room, num, me } = mine();
    if (!room) return;                    // left already, or came back on another connection
    me.away = true;
    clearTimeout(me.timer);
    me.timer = setTimeout(() => { if (room.players[num] === me && me.away) removePlayer(room, num); }, COMES_BACK);
    tellRoom(room);
  });

  /* Submit a Free Play run */
  socket.on("submitScore", ({ name, map, weight, time, slaps }, cb) => {
    const ack = (res) => { if (typeof cb === "function") cb(res); };

    const t = Number(time);
    if (!isFinite(t) || t <= 0 || t > 60 * 60) return ack({ ok: false, error: "Bad time" });

    const key = boardKey(map, weight);
    const entry = {
      name: cleanName(name) || "Anonymous",
      time: Math.round(t * 10) / 10,
      slaps: Math.max(0, Math.min(9999, parseInt(slaps, 10) || 0)),
      at: Date.now()
    };

    const board = boards[key] || (boards[key] = []);
    board.push(entry);
    board.sort((a, b) => b.time - a.time);
    if (board.length > MAX_PER_BOARD) board.length = MAX_PER_BOARD;
    saveScores();

    const rank = board.indexOf(entry) + 1;
    ack({ ok: true, rank: rank || null, board: board.slice(0, 10) });
    console.log("score:", entry.name, entry.time + "s", key, "rank", rank);
  });

  /* Fetch a board */
  socket.on("getScores", ({ map, weight }, cb) => {
    if (typeof cb !== "function") return;
    const key = boardKey(map, weight);
    cb({ ok: true, board: (boards[key] || []).slice(0, 10) });
  });
});

server.listen(PORT, () => console.log("Balloon Up! server on port " + PORT));
