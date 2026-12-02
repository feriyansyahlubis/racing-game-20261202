// The screenshot scenes behind ?shot=race|start|drift|finish. Each one plays the real rules
// forward from a fresh race for a fixed number of steps, steered by the same AI driver the
// rivals use, so the frame is what a real race looks like and the same seed always gives the
// same frame. No scene is posed by hand.

import { STEP } from './config.js';
import { drivePlayerAutopilot, drivePlayerHot } from './ai.js';
import { PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACING, createRace, startCountdown, stepRace } from './race.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, updateEffects } from './render.js';

const RACE_SECONDS = 42;
const DRIFT_LIMIT_SECONDS = 90;
const FINISH_LIMIT_SECONDS = 600;

/** Run the race forward `seconds` of racing, player driven by the autopilot. */
function playForward(race, seconds, cameraZoom) {
  race.cameraZoom = cameraZoom;
  startCountdown(race);
  const steps = Math.ceil(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (race.phase === PHASE_COUNTDOWN) {
      // Countdown steps are wall-clocked by the race itself.
      stepRace(race, STEP, { throttle: 0, steer: 0 });
      continue;
    }
    drivePlayerAutopilot(race.player, STEP, race.random);
    stepRace(race, STEP, { throttle: race.player.throttle, steer: race.player.steer });
    updateEffects(race, STEP);
    if (race.phase !== PHASE_RACING) break;
  }
  return race;
}

/**
 * Set `race` to the named scene and return the screen to draw over it and the best time to
 * show. Scenes: race (mid-race, lap 2, field close), start (the grid under the lights),
 * drift (a corner taken sideways, smoke and skid marks), finish (the standings board).
 */
export function stageShot(name, race) {
  if (name === 'start') {
    race.cameraZoom = 0.5;
    startCountdown(race);
    race.countdown = 0.75 * 2 + 0.1;
    race.lights = 3;
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'drift') {
    // A hot lap, stopped at the player's most sideways moment: pass 1 finds the step
    // with the biggest on-track slide, pass 2 replays deterministically to that step, so
    // the frame shows the car at its most sideways, smoke and fresh skid marks behind it.
    const findBestStep = () => {
      const r = createRace(race.seed);
      startCountdown(r);
      let bestStep = -1;
      let bestSlip = 0;
      let step = 0;
      const limit = Math.ceil(DRIFT_LIMIT_SECONDS / STEP);
      for (let i = 0; i < limit; i += 1) {
        if (r.phase === PHASE_COUNTDOWN) {
          stepRace(r, STEP, { throttle: 0, steer: 0 });
          continue;
        }
        drivePlayerHot(r.player, STEP, r.random);
        stepRace(r, STEP, { throttle: r.player.throttle, steer: r.player.steer });
        updateEffects(r, STEP);
        step += 1;
        if (r.phase !== PHASE_RACING) break;
        if (!r.player.offTrack && Math.abs(r.player.speed) > 350 && Math.abs(r.player.slip) > bestSlip) {
          bestSlip = Math.abs(r.player.slip);
          bestStep = step;
        }
      }
      return bestStep;
    };
    const bestStep = findBestStep();
    const staged = createRace(race.seed);
    staged.cameraZoom = 0.62;
    startCountdown(staged);
    const target = bestStep > 0 ? bestStep : Math.ceil(26 / STEP);
    let step = 0;
    while (step < target && staged.phase !== PHASE_FINISHED) {
      if (staged.phase === PHASE_COUNTDOWN) {
        stepRace(staged, STEP, { throttle: 0, steer: 0 });
        continue;
      }
      drivePlayerHot(staged.player, STEP, staged.random);
      stepRace(staged, STEP, { throttle: staged.player.throttle, steer: staged.player.steer });
      updateEffects(staged, STEP);
      step += 1;
    }
    Object.assign(race, staged);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'finish') {
    const staged = createRace(race.seed);
    playForward(staged, FINISH_LIMIT_SECONDS, 0.62);
    Object.assign(race, staged);
    return { screen: SCREEN_OVER, best: race.player.bestLapMs };
  }
  // Default: race.
  const staged = playForward(createRace(race.seed), RACE_SECONDS, 0.55);
  Object.assign(race, staged);
  return { screen: SCREEN_PLAY, best: 0 };
}
