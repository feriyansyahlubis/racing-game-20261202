// One racing car: position, heading and velocity in the world, plus the drift state the
// renderer reads (slip angle, off-track, scraping). The same step runs the player and the AI;
// only the inputs differ. Arcade physics on purpose: a car that brakes early for a corner,
// holds its line and feathers the throttle is faster than one that does not.

import { CAR, TRACK } from './config.js';
import { nearestSample, pointAt } from './track.js';

export function createCar(driver, x, y, angle, s) {
  return {
    driver,
    x,
    y,
    angle,
    vx: 0,
    vy: 0,
    speed: 0,
    s,
    sampleIndex: 0,
    offTrack: false,
    scraping: false,
    drifting: false,
    slip: 0,
    throttle: 0,
    steer: 0,
    rubberBand: 1,
    lap: 1,
    lapStart: 0,
    lastLapMs: 0,
    bestLapMs: 0,
    totalProgress: 0,
    finished: false,
    finishMs: 0,
    halfLapPassed: false,
  };
}

/** Advance one car one fixed step. throttle: -1..1 (negative brakes, then reverses);
 * steer: -1..1. `events` collects wall scrapes and dust for the race to turn into particles. */
export function stepCar(car, dt, events) {
  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);

  // Longitudinal: engine, brake, drag and the dirt's grip on speed.
  const forwardSpeed = car.vx * forwardX + car.vy * forwardY;
  if (car.throttle > 0) car.speed = forwardSpeed + CAR.accel * car.throttle * dt;
  else if (car.throttle < 0) {
    car.speed = forwardSpeed > 30 ? forwardSpeed + CAR.brake * car.throttle * dt : forwardSpeed + CAR.reverseAccel * car.throttle * dt;
  } else {
    car.speed = forwardSpeed - forwardSpeed * 0.35 * dt;
  }
  const maxFwd = CAR.maxSpeed * (car.driver.topSpeed || 1) * (car.rubberBand || 1);
  if (car.speed > maxFwd) car.speed = maxFwd;
  if (car.speed < -CAR.maxReverse) car.speed = -CAR.maxReverse;

  // Steering: sharper at low speed, and a hard steer at high speed breaks traction.
  const speedFactor = Math.min(1, Math.abs(car.speed) / 260);
  const wantDrift = Math.abs(car.steer) > 0.72 && Math.abs(car.speed) > 330;
  car.drifting = wantDrift;
  const turn = car.steer * CAR.steerRate * (0.35 + 0.65 * speedFactor) * (car.speed >= 0 ? 1 : -1);
  car.angle += turn * dt * (wantDrift ? 1.18 : 1);
  car.angle = Math.atan2(Math.sin(car.angle), Math.cos(car.angle));

  // Velocity: forward speed along the NEW heading, lateral speed bled off by grip — slowly
  // while drifting, so the tail steps out and the car slides visibly sideways. The lateral
  // speed is measured in the new frame: turning the heading without turning the velocity is
  // exactly what a slide is.
  const nForwardX = Math.cos(car.angle);
  const nForwardY = Math.sin(car.angle);
  const nRightX = -nForwardY;
  const nRightY = nForwardX;
  const lateralSpeed = car.vx * nRightX + car.vy * nRightY;
  const grip = wantDrift ? CAR.driftGrip : CAR.grip;
  const keptLateral = lateralSpeed * Math.exp(-grip * dt);
  car.vx = nForwardX * car.speed + nRightX * keptLateral;
  car.vy = nForwardY * car.speed + nRightY * keptLateral;
  car.slip = Math.atan2(keptLateral, Math.abs(car.speed) + 1);

  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Where the car is on the track: nearest centreline sample, and how far off it.
  const near = nearestSample(car.x, car.y, car.sampleIndex);
  car.sampleIndex = near.index;
  car.s = near.s;
  const centre = pointAt(near.s);
  const offX = car.x - centre.x;
  const offY = car.y - centre.y;
  const lateral = offX * centre.nx + offY * centre.ny;
  const along = offX * centre.tx + offY * centre.ty;
  const offLine = Math.abs(lateral) + Math.abs(along) * 0.15;
  car.offTrack = offLine > TRACK.halfWidth - 8;
  car.scraping = false;
  if (car.offTrack) {
    // Dirt scrubs speed and throws dust.
    car.vx *= 1 - CAR.offTrackDrag * dt;
    car.vy *= 1 - CAR.offTrackDrag * dt;
    car.speed *= 1 - CAR.offTrackDrag * dt;
    if (events && Math.abs(car.speed) > 120) events.push({ kind: 'dust', x: car.x, y: car.y, speed: Math.abs(car.speed) });
  }
  if (offLine > TRACK.halfWidth + 26) {
    // The wall: push back onto the asphalt, bleed speed, throw sparks.
    const push = offLine - (TRACK.halfWidth + 26);
    const sign = lateral >= 0 ? 1 : -1;
    car.x -= centre.nx * sign * push;
    car.y -= centre.ny * sign * push;
    car.vx *= CAR.wallBounce;
    car.vy *= CAR.wallBounce;
    car.speed *= CAR.wallBounce;
    car.scraping = true;
    if (events) events.push({ kind: 'spark', x: car.x, y: car.y });
  }
  return car;
}

/** Push two overlapping cars apart so the field cannot stack into one sprite. */
export function separateCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = 46;
  if (dist === 0 || dist >= min) return;
  const push = (min - dist) / 2;
  const nx = dx / dist;
  const ny = dy / dist;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const damp = 0.86;
  a.vx *= damp;
  a.vy *= damp;
  b.vx *= damp;
  b.vy *= damp;
}
