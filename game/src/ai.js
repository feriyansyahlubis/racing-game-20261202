// The AI driver: steers toward a lookahead point on the racing line and picks a target speed
// from the curvature ahead, so each rival brakes early for tight corners and carries speed
// through sweepers — and each driver does it a little differently. A gentle rubber band keeps
// the field close for a whole race instead of spreading out.

import { CAR } from './config.js';
import { curvatureAhead, racingPoint, TRACK_LENGTH } from './track.js';

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Fill `car.throttle` and `car.steer` for one AI car. `playerProgress` is the player's total
 * race progress, for the rubber band; `random` is the seeded jitter source. */
export function driveAI(car, dt, playerProgress, random) {
  const driver = car.driver;
  const speed = Math.abs(car.speed);
  const lookahead = 90 + speed * 0.42;
  const target = racingPoint(car.s, lookahead, driver.corner);
  const wantAngle = Math.atan2(target.y - car.y, target.x - car.x);
  const diff = angleDiff(wantAngle, car.angle);
  car.steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Target speed from the bend ahead: tight corners want an early lift, sweepers do not.
  // Curvature here is the sine of the turn over ~100 px of track: ~0.6 on a hairpin,
  // ~0.12 on a gentle sweeper, ~0 on a straight.
  const curve = Math.abs(curvatureAhead(car.s, 140 + speed * 0.5));
  const cornerSpeed = CAR.maxSpeed * driver.topSpeed * (curve > 0.4 ? 0.45 : curve > 0.2 ? 0.62 : curve > 0.08 ? 0.82 : 1);
  // Rubber band, smooth in the gap to the player instead of stepped: a rival far behind
  // finds real extra pace, one far ahead eases off, so the field stays close for a whole
  // race instead of spreading out — and because the factor is continuous, the pace never
  // jumps as a car crosses a threshold. It also lifts the car's own top-speed cap (see
  // stepCar): without that, the boost could never be reached on a straight, where the
  // car already sits at its cap, and the band would only ever bite in the corners.
  // A dead zone around the player matters as much as the slope: a rival a car length
  // ahead must NOT be slowed, or it becomes a rolling roadblock the player keeps
  // bumping into, and a rival a car length behind must NOT be boosted into its bumper
  // — the concertina that costs both cars time. Only a genuinely dropped or escaped
  // car gets its pace touched.
  const gap = playerProgress - car.totalProgress;
  const beyond = Math.abs(gap) <= 400 ? 0 : gap - Math.sign(gap) * 400;
  const band = Math.max(0.9, Math.min(1.16, 1 + beyond / 9000));
  car.rubberBand = band;
  let targetSpeed = Math.min(CAR.maxSpeed * driver.topSpeed, cornerSpeed) * band;
  // Each driver has a nerve: the timid lift a touch earlier, the bold hold on longer.
  targetSpeed *= 0.97 + driver.nerve * 0.05;

  if (car.speed < targetSpeed) car.throttle = 1;
  else if (car.speed > targetSpeed + 40) car.throttle = -0.9;
  else car.throttle = 0.15;
  // Unstick: nearly stopped and facing away from the line means reversed out of it.
  if (speed < 40 && Math.abs(diff) > 1.9) {
    car.throttle = -1;
    car.steer = -Math.sign(diff);
  }
  // A small wobble so rivals do not drive on rails.
  car.steer += (random() - 0.5) * 0.06;
  car.steer = Math.max(-1, Math.min(1, car.steer));
}

/** The shot-mode autopilot: the same driver, but at the wheel of the player's car. */
export function drivePlayerAutopilot(car, dt, random) {
  driveAI(car, dt, car.totalProgress, random);
}

/** A hot lap for the drift shot: later turn-in, harder steering, later braking, so the car
 * steps its tail out on the corners instead of cruising through them. */
export function drivePlayerHot(car, dt, random) {
  const driver = car.driver;
  const speed = Math.abs(car.speed);
  const lookahead = 70 + speed * 0.3;
  const target = racingPoint(car.s, lookahead, driver.corner);
  const wantAngle = Math.atan2(target.y - car.y, target.x - car.x);
  const diff = angleDiff(wantAngle, car.angle);
  car.steer = Math.max(-1, Math.min(1, diff * 4.0));
  const curve = Math.abs(curvatureAhead(car.s, 120 + speed * 0.4));
  const cornerSpeed = CAR.maxSpeed * driver.topSpeed * (curve > 0.4 ? 0.52 : curve > 0.2 ? 0.72 : curve > 0.08 ? 0.9 : 1.1);
  const targetSpeed = Math.min(CAR.maxSpeed * driver.topSpeed * 1.05, cornerSpeed);
  if (car.speed < targetSpeed) car.throttle = 1;
  else if (car.speed > targetSpeed + 30) car.throttle = -0.9;
  else car.throttle = 0.2;
  if (speed < 40 && Math.abs(diff) > 1.9) {
    car.throttle = -1;
    car.steer = -Math.sign(diff);
  }
}
