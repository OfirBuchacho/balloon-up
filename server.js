/* Balloon Up! — Game server (stage 4a)
 * Rooms with 4-letter invite codes, host-authoritative balloon physics relay.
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

/* rooms[code] = {
     code, hostId, settings,
     players: { socketId: { name, color, num } },
     started: false
   } */
const rooms = {};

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

/* The client has sent this under a few names over time — accept them all so a
   mismatched field never silently caps a 2v2 room at two players. */
function isTeamSettings(settings) {
  if (!settings) return false;
  return settings.teamMode === true ||
         settings.mode === "2v2" ||
         settings.format === "2v2";
}
function capacityFor(settings) { return isTeamSettings(settings) ? 4 : 2; }

/* Never trust a name from the wire: strip markup characters and cap the length */
function cleanName(raw) {
  return String(raw || "").replace(/[<>&"'`]/g, "").trim().slice(0, 14);
}

function roomOf(socket) {
  for (const code of socket.rooms) {
    if (rooms[code]) return rooms[code];
  }
  // Fallback: the socket may have reconnected and dropped out of the socket.io
  // room while still being a registered player. Re-join it so relays keep working.
  for (const code in rooms) {
    if (rooms[code].players[socket.id]) {
      socket.join(code);
      return rooms[code];
    }
  }
  return null;
}

function playerList(room) {
  return Object.entries(room.players).map(([id, p]) => ({
    id, name: p.name, color: p.color, num: p.num, team: p.team
  }));
}

io.on("connection", (socket) => {
  console.log("connected:", socket.id);

  /* Host creates a room with chosen settings */
  socket.on("createRoom", ({ name, color, settings }, cb) => {
    const code = makeCode();
    rooms[code] = {
      code,
      hostId: socket.id,
      settings: settings || {},
      maxPlayers: capacityFor(settings),
      players: { [socket.id]: { name: cleanName(name) || "Player 1", color: color || 0, num: 1, team: 1 } },
      started: false
    };
    socket.join(code);
    cb({ ok: true, code, you: 1 });
    console.log("room created:", code);
  });

  /* Guest joins with a code */
  socket.on("joinRoom", ({ code, name, color, team }, cb) => {
    code = (code || "").toUpperCase().trim();
    const room = rooms[code];
    if (!room) return cb({ ok: false, error: "Room not found" });
    const taken = Object.values(room.players).map(p => p.num);
    if (taken.length >= room.maxPlayers) return cb({ ok: false, error: "Room is full" });
    if (room.started) return cb({ ok: false, error: "Match already started" });

    // Lowest free slot number
    let num = 2;
    while (taken.includes(num)) num++;

    room.players[socket.id] = {
      name: cleanName(name) || ("Player " + num),
      color: color ?? (num - 1),
      num,
      team: team || (num % 2 === 1 ? 1 : 2)
    };
    socket.join(code);
    cb({ ok: true, code, you: num, settings: room.settings, players: playerList(room) });
    io.to(code).emit("roomUpdate", { players: playerList(room), settings: room.settings });
    console.log("player joined:", code, "as", num);
  });

  /* A player picks their team in the lobby */
  socket.on("setTeam", ({ team }) => {
    const room = roomOf(socket);
    if (!room || room.started) return;
    const me = room.players[socket.id];
    if (!me || (team !== 1 && team !== 2)) return;
    me.team = team;
    io.to(room.code).emit("roomUpdate", { players: playerList(room), settings: room.settings });
  });

  /* A player picks their colour in the lobby */
  socket.on("setColor", ({ color }) => {
    const room = roomOf(socket);
    if (!room) return;
    const me = room.players[socket.id];
    if (!me) return;
    me.color = color;
    io.to(room.code).emit("roomUpdate", { players: playerList(room), settings: room.settings });
  });

  /* A player picks their team in the lobby */
  socket.on("setTeam", ({ team }) => {
    const room = roomOf(socket);
    if (!room || !room.players[socket.id]) return;
    room.players[socket.id].team = (team === 2) ? 2 : 1;
    io.to(room.code).emit("roomUpdate", { players: playerList(room), settings: room.settings });
  });

  /* Host can change settings in the lobby */
  /* Host can re-roll the map for the next round */
  socket.on("rerollMap", ({ map }) => {
    const room = roomOf(socket);
    if (!room || room.hostId !== socket.id) return;
    if (room.settings) room.settings.mapPicked = map;
  });

  socket.on("updateSettings", (settings) => {
    const room = roomOf(socket);
    if (!room || room.hostId !== socket.id) return;
    room.settings = settings;
    room.maxPlayers = capacityFor(settings);
    io.to(room.code).emit("roomUpdate", { players: playerList(room), settings });
  });

  /* Host starts the match */
  socket.on("startMatch", (_payload, cb) => {
    const ack = (res) => { if (typeof cb === "function") cb(res); };
    const room = roomOf(socket);
    if (!room) return ack({ ok: false, error: "You are no longer in a room — go back and create a new one." });
    if (room.hostId !== socket.id) return ack({ ok: false, error: "Only the host can start the match." });
    const list = playerList(room);
    const need = room.maxPlayers;
    if (list.length < need) {
      return ack({ ok: false, error: `Waiting for players (${list.length}/${need}).` });
    }
    if (need === 4) {
      const t1 = list.filter(p => p.team === 1).length;
      const t2 = list.filter(p => p.team === 2).length;
      if (t1 !== 2 || t2 !== 2) {
        return ack({ ok: false, error: `Teams must be 2 v 2 (currently ${t1} v ${t2}).` });
      }
    }
    room.started = true;
    io.to(room.code).emit("matchStarted", {
      settings: room.settings, players: list,
      map: room.settings && room.settings.mapPicked
    });
    console.log("match started:", room.code);
    ack({ ok: true });
  });

  /* Lets a client that reconnected re-enter its room and reclaim its slot */
  socket.on("rejoinRoom", ({ code, num, oldId }, cb) => {
    const ack = (res) => { if (typeof cb === "function") cb(res); };
    code = (code || "").toUpperCase().trim();
    const room = rooms[code];
    if (!room) return ack({ ok: false, error: "Room no longer exists" });

    const prev = room.players[oldId];
    if (oldId && prev) delete room.players[oldId];
    room.players[socket.id] = prev || { name: "Player " + num, color: 0, num: num || 2 };
    if (room.hostId === oldId || num === 1) room.hostId = socket.id;
    socket.join(code);
    ack({ ok: true, code, you: room.players[socket.id].num, settings: room.settings, started: room.started });
    io.to(code).emit("roomUpdate", { players: playerList(room), settings: room.settings });
    console.log("player rejoined:", code);
  });

  /* Fast-path relays: sender -> other player in the room */
  socket.on("state", (data) => {          // player position/anim, ~20Hz
    const room = roomOf(socket);
    if (room) socket.to(room.code).emit("state", data);
  });
  socket.on("balloon", (data) => {        // balloon physics from host, ~20Hz
    const room = roomOf(socket);
    if (room) socket.to(room.code).emit("balloon", data);
  });
  socket.on("event", (data) => {          // slaps, points, timer, match end
    const room = roomOf(socket);
    if (room) socket.to(room.code).emit("event", data);
  });

  /* Latency probe for the in-game diagnostics panel */
  socket.on("ping2", (_d, cb) => { if (typeof cb === "function") cb(); });

  /* Client heartbeat driven from a Web Worker, which browsers don't throttle */
  socket.on("keepalive", () => { /* arriving at all is the point */ });

  /* Play again with the same people in the same room */
  socket.on("rematch", (_p, cb) => {
    const ack = (res) => { if (typeof cb === "function") cb(res); };
    const room = roomOf(socket);
    if (!room) return ack({ ok: false, error: "You are no longer in a room." });
    if (room.hostId !== socket.id) return ack({ ok: false, error: "Only the host can start a rematch." });

    const list = Object.values(room.players);
    const need = room.maxPlayers;
    if (list.length < need) return ack({ ok: false, error: `Waiting for players (${list.length}/${need}).` });

    room.started = true;
    io.to(room.code).emit("matchStarted", {
      settings: room.settings, players: playerList(room),
      map: room.settings && room.settings.mapPicked, rematch: true
    });
    console.log("rematch:", room.code);
    ack({ ok: true });
  });

  /* Submit a Free Play run */
  /* Play again with the same people — no new code, no re-joining */
  socket.on("rematch", (_d, cb) => {
    const ack = (res) => { if (typeof cb === "function") cb(res); };
    const room = roomOf(socket);
    if (!room) return ack({ ok: false, error: "You are no longer in a room." });
    if (room.hostId !== socket.id) return ack({ ok: false, error: "Only the host can restart." });

    const list = Object.values(room.players);
    const need = room.maxPlayers;
    if (list.length < need) return ack({ ok: false, error: `Waiting for players (${list.length}/${need}).` });
    if (need === 4) {
      const t1 = list.filter(p => (p.team || 1) === 1).length;
      if (t1 !== 2) return ack({ ok: false, error: `Teams must be 2 v 2 (currently ${t1} v ${list.length - t1}).` });
    }

    room.started = true;
    io.to(room.code).emit("matchStarted", {
      settings: room.settings, players: playerList(room),
      map: room.settings && room.settings.mapPicked, rematch: true
    });
    console.log("rematch:", room.code);
    ack({ ok: true });
  });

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

  socket.on("disconnecting", () => {
    for (const code of socket.rooms) {
      const room = rooms[code];
      if (!room) continue;
      delete room.players[socket.id];
      socket.to(code).emit("peerLeft");
      // Keep the room alive briefly so a dropped player can reconnect mid-match
      if (Object.keys(room.players).length === 0) {
        setTimeout(() => {
          if (rooms[code] && Object.keys(rooms[code].players).length === 0) {
            delete rooms[code];
            console.log("room closed:", code);
          }
        }, 90000);
      }
    }
  });
});

server.listen(PORT, () => console.log("Balloon Up! server on port " + PORT));
