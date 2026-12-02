// The circuit: a closed Catmull-Rom spline sampled into a dense centreline, with helpers to
// find a car's place on it, its curvature ahead, and a racing line offset through corners.
// Everything the race and the AI need to know about "where on the track" lives here.

import { TRACK, TRACK_POINTS } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildCentreline() {
  const points = [];
  const n = TRACK_POINTS.length;
  for (let i = 0; i < n; i += 1) {
    const p0 = TRACK_POINTS[(i - 1 + n) % n];
    const p1 = TRACK_POINTS[i];
    const p2 = TRACK_POINTS[(i + 1) % n];
    const p3 = TRACK_POINTS[(i + 2) % n];
    const steps = 24;
    for (let s = 0; s < steps; s += 1) {
      points.push(catmullRom(p0, p1, p2, p3, s / steps));
    }
  }
  // Resample to even spacing so distance along the track is a plain index scale.
  const samples = [];
  let acc = 0;
  let prev = points[0];
  samples.push({ x: prev[0], y: prev[1], d: 0 });
  for (let i = 1; i <= points.length; i += 1) {
    const p = points[i % points.length];
    const dx = p[0] - prev[0];
    const dy = p[1] - prev[1];
    acc += Math.hypot(dx, dy);
    if (acc >= TRACK.sampleStep) {
      samples.push({ x: p[0], y: p[1], d: samples[samples.length - 1].d + acc });
      acc = 0;
    }
    prev = p;
  }
  const length = samples[samples.length - 1].d;
  // Tangent and curvature per sample, from neighbours.
  for (let i = 0; i < samples.length; i += 1) {
    const a = samples[(i - 1 + samples.length) % samples.length];
    const b = samples[(i + 1) % samples.length];
    const s = samples[i];
    const tx = b.x - a.x;
    const ty = b.y - a.y;
    const tl = Math.hypot(tx, ty) || 1;
    s.tx = tx / tl;
    s.ty = ty / tl;
    s.nx = -s.ty;
    s.ny = s.tx;
    const ahead = samples[(i + 6) % samples.length];
    const behind = samples[(i - 6 + samples.length) % samples.length];
    const ax = ahead.x - s.x;
    const ay = ahead.y - s.y;
    const bx = s.x - behind.x;
    const by = s.y - behind.y;
    const cross = (bx * ay - by * ax) / (Math.hypot(bx, by) * Math.hypot(ax, ay) || 1);
    s.curve = cross;
  }
  return { samples, length };
}

const centreline = buildCentreline();

export const TRACK_LENGTH = centreline.length;
export const SAMPLE_COUNT = centreline.samples.length;

/** Centreline sample nearest to (x, y), searching a window around a previous index so a car
 * moving forward never jumps to a far part of the loop. Returns {index, dist, s}. */
export function nearestSample(x, y, hintIndex) {
  const samples = centreline.samples;
  const window = 60;
  let best = hintIndex;
  let bestD = Infinity;
  for (let k = -window; k <= window; k += 1) {
    const i = (((hintIndex + k) % samples.length) + samples.length) % samples.length;
    const s = samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  // A car that went far off line (or just spawned) may sit outside the window: fall back to a
  // coarse full scan, but only when the window found nothing close.
  if (bestD > TRACK.halfWidth * TRACK.halfWidth * 9) {
    for (let i = 0; i < samples.length; i += 8) {
      const s = samples[i];
      const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    for (let k = -8; k <= 8; k += 1) {
      const i = (((best + k) % samples.length) + samples.length) % samples.length;
      const s = samples[i];
      const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
  }
  const s = samples[best];
  return { index: best, dist: Math.sqrt(bestD), s: s.d };
}

/** Point on the centreline at distance `d` along the track (wraps), with tangent and normal.
 * Samples are spaced by the resampler, not by TRACK.sampleStep, so this binary-searches the
 * samples by their recorded distance instead of dividing by the step. */
export function pointAt(d) {
  const samples = centreline.samples;
  const wrapped = ((d % centreline.length) + centreline.length) % centreline.length;
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (samples[mid].d <= wrapped) lo = mid;
    else hi = mid - 1;
  }
  const s = samples[lo];
  return { x: s.x, y: s.y, tx: s.tx, ty: s.ty, nx: s.nx, ny: s.ny, curve: s.curve, index: lo };
}

/** Signed curvature a little ahead of distance `d`: positive bends left, negative right. */
export function curvatureAhead(d, ahead) {
  const p = pointAt(d + ahead);
  return p.curve;
}

/** The racing line: centreline shifted toward the inside of the bend ahead, so cars that
 * follow it brake later and carry more speed through corners. */
export function racingPoint(d, ahead, skill) {
  const p = pointAt(d + ahead);
  const shift = -Math.sign(p.curve) * Math.min(26, Math.abs(p.curve) * 900) * skill;
  return { x: p.x + p.nx * shift, y: p.y + p.ny * shift, curve: p.curve };
}

/** World bounds of the whole circuit, for the camera and the minimap. */
export function trackBounds() {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of centreline.samples) {
    if (s.x < minX) minX = s.x;
    if (s.y < minY) minY = s.y;
    if (s.x > maxX) maxX = s.x;
    if (s.y > maxY) maxY = s.y;
  }
  return { minX, minY, maxX, maxY };
}

export function centrelineSamples() {
  return centreline.samples;
}
