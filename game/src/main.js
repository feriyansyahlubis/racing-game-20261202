// Boot and the one loop: input is read every frame, the race advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The
// game moves between four screens: title, countdown, play, paused and race over.
//
// ?seed=N fixes the race. ?shot=race|start|drift|finish (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createRace, PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACING, resetRace, startCountdown, stepRace } from './race.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, updateEffects } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
let race = createRace(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, race);
  if (scene.screen !== SCREEN_TITLE) renderer.snapCamera(race);
  let painted = 0;
  function paint() {
    renderer.updateEffects(race, STEP);
    renderer.draw(race, scene.screen, scene.best, STEP);
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else {
      window.__shotReady = true;
      status.textContent = JSON.stringify({
        shot: name,
        phase: race.phase,
        playerLap: race.player.lap,
        playerS: Math.round(race.player.s),
        playerSpeed: Math.round(race.player.speed),
        playerOffTrack: race.player.offTrack,
        playerBestLapMs: race.player.bestLapMs,
        cars: race.cars.map((c) => ({ name: c.driver.name, lap: c.lap, s: Math.round(c.s), speed: Math.round(c.speed), finished: c.finished })),
      });
    }
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(text) {
    status.textContent = text;
  }

  function frame(now) {
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off' : 'Sound on');
    }
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_CONFIRM) {
        audio.unlock();
        audio.startMusic();
        race = resetRace(race);
        startCountdown(race);
        screen = SCREEN_PLAY;
        announce('Race starting. Three laps, six cars.');
      }
    } else if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused');
      } else if (actions & ACTION_RESTART) {
        race = resetRace(race);
        startCountdown(race);
        announce('Race restarted');
      }
    } else if (screen === SCREEN_PAUSED) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PLAY;
        announce('Resumed');
      } else if (actions & ACTION_RESTART) {
        race = resetRace(race);
        startCountdown(race);
        screen = SCREEN_PLAY;
        announce('Race restarted');
      }
    } else if (screen === SCREEN_OVER) {
      if (actions & ACTION_RESTART || actions & ACTION_CONFIRM) {
        race = resetRace(race);
        startCountdown(race);
        screen = SCREEN_PLAY;
        announce('Race starting. Three laps, six cars.');
      }
    }

    if (screen === SCREEN_PLAY) {
      accumulator += elapsed;
      while (accumulator >= STEP) {
        const drive = input.drive();
        const prevLap = race.player.lap;
        const prevLights = race.lights;
        const prevPhase = race.phase;
        stepRace(race, STEP, drive);
        renderer.updateEffects(race, STEP);
        if (race.phase === PHASE_COUNTDOWN && race.lights !== prevLights) {
          // One beep per light; the high GO beep belongs to the green light alone.
          audio.countdownBeep(false);
        }
        if (prevPhase === PHASE_COUNTDOWN && race.phase === PHASE_RACING) {
          audio.countdownBeep(true);
          announce('Go!');
        }
        if (race.player.lap !== prevLap) {
          audio.lapChime();
          announce(race.player.lap > 3 ? 'Finished!' : `Lap ${race.player.lap} of 3`);
        }
        if (race.phase === PHASE_FINISHED && prevPhase !== PHASE_FINISHED) {
          audio.finishFanfare();
          const place = race.standings.indexOf(race.player) + 1;
          announce(`Race over. You finished ${place} of 6.`);
          const total = race.player.finishMs;
          if (total > 0 && (best === 0 || total < best)) {
            best = total;
            saveBest(best);
          }
        }
        accumulator -= STEP;
      }
      audio.update(race.player.speed, 640, race.player.drifting, race.player.offTrack);
    }
    renderer.draw(race, screen, best, elapsed);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
