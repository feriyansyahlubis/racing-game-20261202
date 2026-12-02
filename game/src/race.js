// The race itself: the grid, the countdown lights, laps, positions and the clock. It owns the
// cars and advances them one fixed step at a time; the renderer only reads what it holds.
// A lap counts when a car crosses the start line having passed halfway round the circuit,
// so cutting the line the wrong way round can never bank a lap.

import { CAR, DRIVERS, RACE, TRACK } from './config.js';
import { createCar, separateCars, stepCar } from './car.js';
import { driveAI } from './ai.js';
import { createRandom } from './random.js';
import { pointAt, TRACK_LENGTH } from './track.js';

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACING = 'racing';
export const PHASE_FINISHED = 'finished';

function gridSlot(index) {
  // Two columns behind the line, 70 px apart, first slot on pole.
  const row = Math.floor(index / 2);
  const col = index % 2;
  const d = TRACK_LENGTH - 60 - row * 70;
  const p = pointAt(d);
  const side = col === 0 ? -TRACK.halfWidth * 0.45 : TRACK.halfWidth * 0.45;
  return {
    x: p.x + p.nx * side,
    y: p.y + p.ny * side,
    angle: Math.atan2(p.ty, p.tx),
    s: d,
  };
}

export function createRace(seed) {
  const random = createRandom(seed);
  const cars = DRIVERS.map((driver, index) => {
    const slot = gridSlot(index);
    return createCar(driver, slot.x, slot.y, slot.angle, slot.s);
  });
  return {
    seed,
    random,
    cars,
    player: cars[0],
    phase: PHASE_TITLE,
    countdown: 0,
    lights: 0,
    timeMs: 0,
    lapFlash: 0,
    lapFlashText: '',
    goFlash: 0,
    positionFlash: 0,
    events: [],
    particles: [],
    skids: [],
    standings: [],
    raceOverAt: 0,
    cameraZoom: 0.62,
  };
}

function resetRace(race) {
  const fresh = createRace(race.seed);
  fresh.phase = PHASE_COUNTDOWN;
  return fresh;
}

export function startCountdown(race) {
  race.phase = PHASE_COUNTDOWN;
  race.countdown = 0;
  race.lights = 0;
  race.timeMs = 0;
}

export function startRace(race) {
  race.phase = PHASE_RACING;
  race.timeMs = 0;
  race.goFlash = 1.4;
  for (const car of race.cars) {
    car.lapStart = 0;
    car.halfLapPassed = false;
  }
}

/** Total race progress of a car: laps completed plus distance along the current lap. */
function progressOf(car) {
  return (car.lap - 1) * TRACK_LENGTH + car.s;
}

function rankCars(race) {
  // A car that has finished keeps its finishing place: its progress along the lap
  // freezes at the line, so ranking finished cars by progress would drop the winner
  // to last while the rest of the field is still on its final lap.
  return [...race.cars].sort((a, b) => {
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.finished) return a.finishMs - b.finishMs;
    return progressOf(b) - progressOf(a);
  });
}

export function playerPosition(race) {
  return rankCars(race).indexOf(race.player) + 1;
}

function noteLap(race, car, nowMs) {
  car.lap += 1;
  car.lastLapMs = nowMs - car.lapStart;
  car.lapStart = nowMs;
  if (car.bestLapMs === 0 || car.lastLapMs < car.bestLapMs) car.bestLapMs = car.lastLapMs;
  car.halfLapPassed = false;
  if (car === race.player) {
    race.lapFlash = 2.2;
    race.lapFlashText = car.lap === RACE.laps ? 'FINAL LAP' : `LAP ${car.lap}`;
  }
}

function finishCar(race, car, nowMs) {
  car.finished = true;
  car.finishMs = nowMs;
  race.standings.push(car);
  if (race.standings.length === race.cars.length) {
    race.phase = PHASE_FINISHED;
    race.raceOverAt = nowMs;
  }
}

/** One fixed step of the race. `playerInput` is {throttle, steer} and is ignored before the
 * green light. Returns nothing; read the race to render it. */
export function stepRace(race, dt, playerInput) {
  if (race.phase === PHASE_COUNTDOWN) {
    race.countdown += dt;
    race.lights = Math.min(3, Math.floor(race.countdown / RACE.countdownStep) + 1);
    if (race.countdown >= RACE.countdownStep * 3 + 0.4) startRace(race);
    return;
  }
  if (race.phase !== PHASE_RACING) return;
  race.timeMs += dt * 1000;
  const nowMs = race.timeMs;
  const player = race.player;
  const playerProgress = progressOf(player);

  for (const car of race.cars) {
    if (car.finished) continue;
    if (car === player) {
      car.throttle = playerInput.throttle;
      car.steer = playerInput.steer;
    } else {
      driveAI(car, dt, playerProgress, race.random);
    }
    const before = car.s;
    const prevS = car.s;
    stepCar(car, dt, race.events);
    // Lap bookkeeping from the centreline distance, with wrap detection at the line.
    if (before > TRACK_LENGTH * 0.75 && car.s < TRACK_LENGTH * 0.25) {
      if (car.halfLapPassed) {
        if (car.lap >= RACE.laps) finishCar(race, car, nowMs);
        else noteLap(race, car, nowMs);
      }
    }
    // Halfway counts only when the car actually drives through it, never from spawning
    // just behind the line (where s already sits past halfway).
    if (prevS < TRACK_LENGTH * 0.5 && car.s > TRACK_LENGTH * 0.5) car.halfLapPassed = true;
    car.totalProgress = progressOf(car);
  }
  for (let i = 0; i < race.cars.length; i += 1) {
    for (let j = i + 1; j < race.cars.length; j += 1) {
      separateCars(race.cars[i], race.cars[j]);
    }
  }
  // A rival that fell a lap behind the leader is lapped, not lost: keep it racing.
  if (race.lapFlash > 0) race.lapFlash -= dt;
  if (race.goFlash > 0) race.goFlash -= dt;
  if (race.positionFlash > 0) race.positionFlash -= dt;
  const pos = playerPosition(race);
  if (race.lastPosition !== undefined && pos !== race.lastPosition) race.positionFlash = 1.2;
  race.lastPosition = pos;
}

export function raceStandings(race) {
  const done = [...race.standings];
  const racing = race.cars.filter((c) => !c.finished).sort((a, b) => progressOf(b) - progressOf(a));
  return [...done, ...racing];
}

export function formatTime(ms) {
  if (!ms || ms <= 0) return '--:--.---';
  const total = Math.floor(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  const millis = Math.floor(ms % 1000);
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

export { resetRace };
