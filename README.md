# Dustline Grand Prix

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/feriyansyahlubis/racing-game-20261202/rank.svg)](https://make.fun)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/feriyansyahlubis/racing-game-20261202/reward.svg)](https://make.fun)

A top-down arcade racer built for the [make.fun](https://make.fun) **best racing game** bounty.
Six cars, three laps, one dusty circuit — brake early, drift the hairpin, own the racing line.

## Play

Open `game/index.html` in a desktop browser (or serve `game/` with any static server),
then press **Enter** or click to race.

| Key | Action |
| --- | --- |
| ↑ / W | Accelerate |
| ↓ / S | Brake / reverse |
| ← → / A D | Steer |
| P / Esc | Pause |
| R | Restart race |
| M | Mute |

## The race

- **Dustline Circuit** — a hand-shaped closed loop with a long main straight, a hairpin,
  an S-bend and a sweeping carousel. The minimap reads as this track and no other.
- **Six cars** — you plus five rivals (VEX, JUNO, MIRA, ORIN, KETT), each with its own
  colour, silhouette, top speed and cornering nerve, so the field plays differently
  car to car. A smooth rubber band — faster when behind, slower when ahead, no stepped
  jumps, and it lifts the top-speed cap so the boost is real on the straights — keeps
  the field close for the whole race.
- **Real racing rules** — 3 laps, lap counter, live position (1st–6th), race clock, best
  lap, and a chequered start/finish line that actually banks laps. Cut the line the
  wrong way and it does not count.
- **Feel** — a countdown light start, drift with tyre smoke and skid marks when you turn
  hard at speed, dust when you run off onto the dirt, sparks when you scrape the wall,
  speed streaks when flat out, and a camera that leans into your velocity.
- **Sound** — a fully synthesised WebAudio soundtrack: engine hum that follows your
  speed, tyre noise while drifting, countdown beeps, lap chimes and a bass-and-hat
  music loop. No audio files.

## Screenshots

Deterministic scenes, rendered headless from the game's own code (`?shot=race|start|drift|finish&seed=7`):

1. `1-race.jpg` — mid-race on lap 3, full HUD
2. `2-title.jpg` — title screen over the starting grid, under the countdown lights
3. `3-drift.jpg` — a corner taken sideways, smoke and skid marks
4. `4-finish.jpg` — the race-over standings board

## Structure

Pure 2D canvas, no libraries, no network requests, no build step. Each source file has
one clear job:

| File | Job |
| --- | --- |
| `game/index.html` | Page and canvas |
| `game/src/main.js` | Boot and the one game loop |
| `game/src/config.js` | Tuning, palette, drivers, the circuit's control points |
| `game/src/track.js` | The circuit spline, racing line, curvature |
| `game/src/car.js` | Car physics: grip, drift, off-track, walls |
| `game/src/ai.js` | Rival drivers and the shot-mode autopilots |
| `game/src/race.js` | Grid, countdown, laps, positions, timing |
| `game/src/render.js` | The baked world, cars, particles, HUD, minimap, screens |
| `game/src/audio.js` | Synthesised WebAudio SFX and music |
| `game/src/input.js` | Keyboard and pointer input |
| `game/src/shots.js` | Deterministic screenshot scenes |
| `game/src/random.js` | Seeded RNG |

`main.ts` hands the entry in: it copies `game/` and `screenshots/` to the output
directory and writes `dossier.json` with the vendored make.fun library.

## License

MIT — see [LICENSE](LICENSE).
