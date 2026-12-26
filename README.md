# Balloon Up! 🎈

A 3D browser game: you're tiny, the living room is giant, and the balloon must never touch the floor.

How it got here, step by step: [HISTORY.md](HISTORY.md) (Hebrew).

## Game modes

- **Free Play** — solo practice. Keep the balloon up as long as you can.
- **Local 1v1** — split-screen duel on one keyboard.
- **Online** — up to four friends in a room: 1 vs 1, 2 vs 1 or 2 vs 2. Join with a 4-letter code or a link.

## Rules

- Slap the balloon to keep it airborne. Hold the button to charge a stronger hit.
- **Alternating hits:** after you touch the balloon, the other side has to save it. Partners in a team of two may pass it to each other, up to three hits together.
- Balloon lands and the other side failed to save it → you score.
- Hitting it out of turn does nothing, and costs nothing.
- Nobody touches a serve → 10 seconds come off the match clock.
- First to 5 points, or whoever leads when time runs out. A tie goes to overtime.

## Controls

| Action | Player 1 | Player 2 (local 1v1) |
|---|---|---|
| Move | W A S D | Arrow keys |
| Jump | Space | Enter |
| Dash | Left Shift | Right Ctrl |
| Look | Mouse | auto-aims at balloon |
| Slap | Hold Left Click, release | Hold Right Shift, release |
| Pause | Esc | Esc |
| Switch view (first / third person) | V | V (both halves) |

## Running locally

```bash
npm install
node server.js
```

Then open http://localhost:3000

## Tech

Three.js (r128) for 3D, Node.js + Express + Socket.io for the online rooms.

The players' computers talk to each other directly (WebRTC) and fall back to the server where a network doesn't
allow that (`public/js/net.js`). The host's computer is the referee. Everybody flies the balloon by the same physics
on the same clock, a player's own hit counts the way he saw it, and what was hit in time is a save even if the news
arrives after the balloon has landed.

## Art

The models are made with Blender and exported as `.glb`:

- `public/models` — what the game loads: player, first-person hands, balloon, the toys, and for every finished map its room and its baked light
- `public/js/art.js` — loads the models and dresses the game with them. If a model is missing, the game falls back to its original look
- `public/js/toys.js` — things in the room that wake up when the balloon comes close, such as the cuckoo clock
- `art` — the sources: `.blend` files to open in Blender 5.3 or newer, and the Python code that builds the models
- `art/MAPS.md` — how to build the next map, step by step (Hebrew)

`<map>.glb` and `<map>_light.jpg` belong together: always replace both.

## Tests

They play the real game in a browser without a window. Linux only; running the game itself needs none of this.

```bash
bash art/tools/setup.sh
node tests/run.mjs
```
