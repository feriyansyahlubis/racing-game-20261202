// Everything the eye sees: the circuit baked once onto a world canvas (grass, dirt, asphalt,
// curbs, the chequered start line), then each frame the cars, their skid marks and particles,
// the speed feel, and the HUD with lap, position, speed, time and minimap. One clear job:
// paint the race state, never change it.

import { CAR, FONT, PALETTE, RACE, TRACK, VIEW } from './config.js';
import { centrelineSamples, pointAt, trackBounds, TRACK_LENGTH } from './track.js';
import { formatTime, PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACING, PHASE_TITLE, playerPosition, raceStandings } from './race.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const MINIMAP = { x: 24, y: 516, w: 216, h: 156 };

function bakeWorld() {
  const bounds = trackBounds();
  const pad = 620;
  const world = {
    x: bounds.minX - pad,
    y: bounds.minY - pad,
    w: bounds.maxX - bounds.minX + pad * 2,
    h: bounds.maxY - bounds.minY + pad * 2,
  };
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(world.w);
  canvas.height = Math.ceil(world.h);
  const c = canvas.getContext('2d');
  const ox = -world.x;
  const oy = -world.y;
  const random = createRandom(20261202);

  // Grass, with mown stripes and dirt patches so the infield is not a flat green.
  c.fillStyle = PALETTE.grass;
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.fillStyle = PALETTE.grassDark;
  for (let x = 0; x < canvas.width; x += 140) {
    if (Math.floor(x / 140) % 2 === 0) c.fillRect(x, 0, 70, canvas.height);
  }
  for (let i = 0; i < 260; i += 1) {
    c.fillStyle = random() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.04)';
    const r = 12 + random() * 46;
    c.beginPath();
    c.arc(random() * canvas.width, random() * canvas.height, r, 0, Math.PI * 2);
    c.fill();
  }
  for (let i = 0; i < 26; i += 1) {
    c.fillStyle = 'rgba(138,107,70,0.5)';
    const r = 20 + random() * 60;
    c.beginPath();
    c.arc(random() * canvas.width, random() * canvas.height, r, 0, Math.PI * 2);
    c.fill();
  }

  const samples = centrelineSamples();
  const path = () => {
    c.beginPath();
    c.moveTo(samples[0].x + ox, samples[0].y + oy);
    for (let i = 1; i < samples.length; i += 1) c.lineTo(samples[i].x + ox, samples[i].y + oy);
    c.closePath();
  };
  // Runoff gravel outside the asphalt, then the asphalt itself.
  c.lineJoin = 'round';
  c.lineCap = 'round';
  path();
  c.strokeStyle = PALETTE.runoff;
  c.lineWidth = TRACK.halfWidth * 2 + 36;
  c.stroke();
  path();
  c.strokeStyle = PALETTE.asphalt;
  c.lineWidth = TRACK.halfWidth * 2;
  c.stroke();
  path();
  c.strokeStyle = PALETTE.asphaltEdge;
  c.lineWidth = TRACK.halfWidth * 2 - 10;
  c.stroke();
  // Centre dashes, so speed reads even on the straights.
  path();
  c.strokeStyle = 'rgba(232,230,223,0.5)';
  c.lineWidth = 4;
  c.setLineDash([34, 44]);
  c.stroke();
  c.setLineDash([]);
  // Red-and-white curbs along both edges, in alternating segments.
  for (const side of [-1, 1]) {
    for (let i = 0; i < samples.length; i += 6) {
      const a = samples[i];
      const b = samples[(i + 6) % samples.length];
      c.beginPath();
      c.moveTo(a.x + a.nx * side * TRACK.halfWidth + ox, a.y + a.ny * side * TRACK.halfWidth + oy);
      c.lineTo(b.x + b.nx * side * TRACK.halfWidth + ox, b.y + b.ny * side * TRACK.halfWidth + oy);
      c.strokeStyle = Math.floor(i / 6) % 2 === 0 ? PALETTE.curbRed : PALETTE.curbWhite;
      c.lineWidth = 9;
      c.stroke();
    }
  }
  // The start/finish line: a chequered band across the asphalt at s = 0.
  const start = pointAt(0);
  const rows = 2;
  const cols = 8;
  const bandW = TRACK.halfWidth * 2;
  const cellW = bandW / cols;
  const cellH = 12;
  c.save();
  c.translate(start.x + ox, start.y + oy);
  c.rotate(Math.atan2(start.ty, start.tx));
  for (let r = 0; r < rows; r += 1) {
    for (let col = 0; col < cols; col += 1) {
      c.fillStyle = (r + col) % 2 === 0 ? '#111111' : '#f5f3ec';
      c.fillRect(-TRACK.halfWidth + col * cellW, -cellH + r * cellH, cellW, cellH);
    }
  }
  c.restore();
  return { canvas, x: world.x, y: world.y };
}

function drawCar(c, car, isPlayer, time) {
  c.save();
  c.translate(car.x, car.y);
  c.rotate(car.angle);
  const L = CAR.length;
  const W = CAR.width;
  const body = car.driver.colour;
  const trim = car.driver.trim;
  // Shadow.
  c.fillStyle = 'rgba(0,0,0,0.35)';
  c.beginPath();
  c.roundRect(-L / 2 + 3, -W / 2 + 4, L, W, 7);
  c.fill();
  // Wheels: four dark blocks, the rears turned out a touch while drifting.
  c.fillStyle = '#14151a';
  const steerOut = car.drifting ? 0.35 : 0.12;
  for (const [wx, wy, turn] of [[-L / 2 + 8, -W / 2 - 2, steerOut], [-L / 2 + 8, W / 2 - 4, -steerOut], [L / 2 - 12, -W / 2 - 2, 0], [L / 2 - 12, W / 2 - 4, 0]]) {
    c.save();
    c.translate(wx, wy);
    c.rotate(turn);
    c.fillRect(-6, -3, 12, 6);
    c.restore();
  }
  // Body: a nose, a cabin and a rear wing — each driver's silhouette reads at a glance.
  c.fillStyle = body;
  c.beginPath();
  c.moveTo(-L / 2 + 2, -W / 2 + 4);
  c.lineTo(L / 2 - 14, -W / 2 + 2);
  c.lineTo(L / 2, -W / 2 + 8);
  c.lineTo(L / 2, W / 2 - 8);
  c.lineTo(L / 2 - 14, W / 2 - 2);
  c.lineTo(-L / 2 + 2, W / 2 - 4);
  c.quadraticCurveTo(-L / 2 - 3, 0, -L / 2 + 2, -W / 2 + 4);
  c.closePath();
  c.fill();
  c.fillStyle = trim;
  c.beginPath();
  c.roundRect(-L / 2 + 12, -W / 2 + 6, L - 26, W - 12, 4);
  c.fill();
  // Windshield and roof stripe.
  c.fillStyle = 'rgba(180,220,255,0.85)';
  c.beginPath();
  c.roundRect(L / 2 - 20, -W / 2 + 7, 8, W - 14, 3);
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.75)';
  c.fillRect(-L / 2 + 14, -2, L - 30, 4);
  // Rear wing.
  c.fillStyle = trim;
  c.fillRect(-L / 2 - 2, -W / 2 - 1, 5, W + 2);
  // Headlight dots so direction reads in a still frame.
  c.fillStyle = '#fff6c9';
  c.fillRect(L / 2 - 2, -W / 2 + 8, 3, 4);
  c.fillRect(L / 2 - 2, W / 2 - 12, 3, 4);
  if (isPlayer) {
    c.strokeStyle = 'rgba(255,255,255,0.95)';
    c.lineWidth = 2.5;
    c.beginPath();
    c.roundRect(-L / 2 - 5, -W / 2 - 5, L + 10, W + 10, 9);
    c.stroke();
    // A small chevron above the player's car, so the eye finds it first.
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.moveTo(0, -W / 2 - 16 - Math.sin(time * 5) * 2);
    c.lineTo(-7, -W / 2 - 26 - Math.sin(time * 5) * 2);
    c.lineTo(7, -W / 2 - 26 - Math.sin(time * 5) * 2);
    c.closePath();
    c.fill();
  }
  c.restore();
}

function drawMinimap(c, race, box, big) {
  const samples = centrelineSamples();
  const bounds = trackBounds();
  const scale = Math.min(box.w / (bounds.maxX - bounds.minX), box.h / (bounds.maxY - bounds.minY));
  const ox = box.x + (box.w - (bounds.maxX - bounds.minX) * scale) / 2;
  const oy = box.y + (box.h - (bounds.maxY - bounds.minY) * scale) / 2;
  const px = (x) => ox + (x - bounds.minX) * scale;
  const py = (y) => oy + (y - bounds.minY) * scale;
  c.save();
  c.fillStyle = 'rgba(12,14,20,0.72)';
  c.beginPath();
  c.roundRect(box.x - 8, box.y - 8, box.w + 16, box.h + 16, 10);
  c.fill();
  c.beginPath();
  for (let i = 0; i < samples.length; i += 4) {
    const x = px(samples[i].x);
    const y = py(samples[i].y);
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  c.closePath();
  c.strokeStyle = '#e8e6df';
  c.lineWidth = big ? 5 : 3;
  c.stroke();
  // Start line tick.
  const start = pointAt(0);
  c.strokeStyle = '#ffcf3f';
  c.lineWidth = big ? 4 : 3;
  c.beginPath();
  c.moveTo(px(start.x) - 5, py(start.y));
  c.lineTo(px(start.x) + 5, py(start.y));
  c.stroke();
  for (const car of race.cars) {
    c.fillStyle = car.driver.colour;
    c.beginPath();
    c.arc(px(car.x), py(car.y), car === race.player ? (big ? 7 : 5) : (big ? 5 : 3.5), 0, Math.PI * 2);
    c.fill();
    if (car === race.player) {
      c.strokeStyle = '#ffffff';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(px(car.x), py(car.y), big ? 10 : 8, 0, Math.PI * 2);
      c.stroke();
    }
  }
  c.restore();
}

function panel(c, x, y, w, h) {
  c.fillStyle = PALETTE.hudPanel;
  c.beginPath();
  c.roundRect(x, y, w, h, 10);
  c.fill();
}

function drawCountdownLights(c, race, at) {
  const cx = at?.cx ?? VIEW.width / 2;
  const cy = at?.cy ?? 120;
  const r = at?.r ?? 22;
  for (let i = 0; i < 3; i += 1) {
    c.beginPath();
    c.arc(cx - (r + 34) + i * (r + 34), cy, r, 0, Math.PI * 2);
    c.fillStyle = i < race.lights ? '#ff2e2e' : 'rgba(255,255,255,0.25)';
    c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.5)';
    c.lineWidth = 3;
    c.stroke();
  }
  if (at?.label === false) return;
  c.fillStyle = PALETTE.hudText;
  c.font = `800 22px ${FONT}`;
  c.textAlign = 'center';
  c.fillText('GET READY', cx, cy + 56);
  c.textAlign = 'left';
}

function drawHud(c, race, screen, best) {
  const player = race.player;
  const kmh = Math.round(Math.abs(player.speed) * 0.42);
  const pos = playerPosition(race);
  // Top-left: lap and position.
  panel(c, 20, 18, 210, 96);
  c.fillStyle = PALETTE.hudMuted;
  c.font = `600 15px ${FONT}`;
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  c.fillText('LAP', 38, 46);
  c.fillStyle = PALETTE.hudText;
  c.font = `800 34px ${FONT}`;
  const lapText = player.finished ? `${RACE.laps}/${RACE.laps}` : `${Math.min(player.lap, RACE.laps)}/${RACE.laps}`;
  c.fillText(lapText, 92, 50);
  c.fillStyle = PALETTE.hudMuted;
  c.font = `600 15px ${FONT}`;
  c.fillText('POS', 38, 94);
  c.fillStyle = pos === 1 ? PALETTE.hudAccent : PALETTE.hudText;
  c.font = `800 34px ${FONT}`;
  c.fillText(`${pos}/${race.cars.length}`, 92, 98);
  // Top-centre: race time and best lap.
  panel(c, VIEW.width / 2 - 130, 18, 260, 64);
  c.textAlign = 'center';
  c.fillStyle = PALETTE.hudText;
  c.font = `800 26px ${FONT}`;
  c.fillText(formatTime(race.timeMs), VIEW.width / 2, 46);
  c.fillStyle = PALETTE.hudMuted;
  c.font = `600 13px ${FONT}`;
  c.fillText(`BEST LAP ${formatTime(player.bestLapMs)}`, VIEW.width / 2, 68);
  // Top-right: speed.
  panel(c, VIEW.width - 210, 18, 190, 96);
  c.textAlign = 'right';
  c.fillStyle = PALETTE.hudText;
  c.font = `800 52px ${FONT}`;
  c.fillText(String(kmh), VIEW.width - 66, 72);
  c.fillStyle = PALETTE.hudMuted;
  c.font = `600 15px ${FONT}`;
  c.fillText('km/h', VIEW.width - 32, 72);
  c.textAlign = 'left';
  c.fillStyle = PALETTE.hudMuted;
  c.font = `600 13px ${FONT}`;
  c.fillText(player.offTrack ? 'OFF TRACK' : player.drifting ? 'DRIFT!' : 'DUSTLINE CIRCUIT', VIEW.width - 192, 102);
  // Countdown lights.
  if (race.phase === PHASE_COUNTDOWN) drawCountdownLights(c, race);
  // GO! — the green light, held on screen for a beat so the start reads.
  if (race.phase === PHASE_RACING && race.goFlash > 0) {
    const alpha = Math.min(1, race.goFlash);
    c.save();
    c.globalAlpha = alpha;
    c.font = `800 72px ${FONT}`;
    c.textAlign = 'center';
    c.fillStyle = 'rgba(0,0,0,0.55)';
    c.fillText('GO!', VIEW.width / 2 + 4, 304);
    c.fillStyle = PALETTE.hudAccent;
    c.fillText('GO!', VIEW.width / 2, 300);
    c.restore();
    c.textAlign = 'left';
  }
  // Lap flash.
  if (race.lapFlash > 0 && race.phase === PHASE_RACING) {
    const alpha = Math.min(1, race.lapFlash);
    c.save();
    c.globalAlpha = alpha;
    c.fillStyle = PALETTE.hudAccent;
    c.font = `800 64px ${FONT}`;
    c.textAlign = 'center';
    c.fillText(race.lapFlashText, VIEW.width / 2, 300);
    c.restore();
    c.textAlign = 'left';
  }
  // Minimap.
  drawMinimap(c, race, MINIMAP, false);
  c.fillStyle = PALETTE.hudMuted;
  c.font = `600 13px ${FONT}`;
  c.fillText('DUSTLINE CIRCUIT', MINIMAP.x - 4, MINIMAP.y + MINIMAP.h + 24);
  // Bottom-right hints.
  c.fillStyle = PALETTE.hudMuted;
  c.font = `600 13px ${FONT}`;
  c.textAlign = 'right';
  c.fillText('WASD / Arrows — drive · P pause · R restart · M mute', VIEW.width - 24, VIEW.height - 22);
  c.textAlign = 'left';
}

function drawTitle(c, race, best) {
  c.fillStyle = 'rgba(8,10,16,0.62)';
  c.fillRect(0, 0, VIEW.width, VIEW.height);
  c.textAlign = 'center';
  c.fillStyle = PALETTE.hudAccent;
  c.font = `800 72px ${FONT}`;
  c.fillText('DUSTLINE', VIEW.width / 2, 190);
  c.fillStyle = PALETTE.hudText;
  c.fillText('GRAND PRIX', VIEW.width / 2, 262);
  c.fillStyle = PALETTE.hudMuted;
  c.font = `600 20px ${FONT}`;
  c.fillText('3 laps · 6 cars · one dusty circuit — brake early, drift the hairpin, own the line', VIEW.width / 2, 306);
  drawMinimap(c, race, { x: VIEW.width / 2 - 130, y: 350, w: 260, h: 120 }, true);
  c.fillStyle = PALETTE.hudText;
  c.font = `700 24px ${FONT}`;
  const pulse = 0.65 + Math.sin(Date.now() / 350) * 0.35;
  c.save();
  c.globalAlpha = pulse;
  c.fillText('PRESS ENTER OR CLICK TO RACE', VIEW.width / 2, 540);
  c.restore();
  c.fillStyle = PALETTE.hudMuted;
  c.font = `600 16px ${FONT}`;
  c.fillText('↑ accelerate · ↓ brake / reverse · ← → steer · drift with a hard turn at speed', VIEW.width / 2, 580);
  if (best > 0) {
    c.fillStyle = PALETTE.hudAccent;
    c.font = `700 18px ${FONT}`;
    c.fillText(`BEST RACE ${formatTime(best)}`, VIEW.width / 2, 616);
  }
  c.textAlign = 'left';
}

function drawPaused(c) {
  c.fillStyle = 'rgba(8,10,16,0.6)';
  c.fillRect(0, 0, VIEW.width, VIEW.height);
  c.textAlign = 'center';
  c.fillStyle = PALETTE.hudText;
  c.font = `800 56px ${FONT}`;
  c.fillText('PAUSED', VIEW.width / 2, 340);
  c.fillStyle = PALETTE.hudMuted;
  c.font = `600 20px ${FONT}`;
  c.fillText('P to resume · R to restart', VIEW.width / 2, 384);
  c.textAlign = 'left';
}

function drawOver(c, race) {
  c.fillStyle = 'rgba(8,10,16,0.68)';
  c.fillRect(0, 0, VIEW.width, VIEW.height);
  const standings = raceStandings(race);
  const panelW = 560;
  const panelH = 120 + standings.length * 44;
  const px = (VIEW.width - panelW) / 2;
  const py = (VIEW.height - panelH) / 2;
  panel(c, px, py, panelW, panelH);
  c.textAlign = 'center';
  c.fillStyle = PALETTE.hudAccent;
  c.font = `800 40px ${FONT}`;
  c.fillText('RACE OVER', VIEW.width / 2, py + 58);
  c.font = `600 16px ${FONT}`;
  c.fillStyle = PALETTE.hudMuted;
  const playerPlace = standings.indexOf(race.player) + 1;
  c.fillText(`You finished ${playerPlace}${playerPlace === 1 ? 'st' : playerPlace === 2 ? 'nd' : playerPlace === 3 ? 'rd' : 'th'} — best lap ${formatTime(race.player.bestLapMs)}`, VIEW.width / 2, py + 88);
  c.textAlign = 'left';
  standings.forEach((car, i) => {
    const y = py + 118 + i * 44;
    c.fillStyle = car === race.player ? PALETTE.hudAccent : PALETTE.hudText;
    c.font = `800 22px ${FONT}`;
    c.fillText(`${i + 1}`, px + 28, y);
    c.fillStyle = car.driver.colour;
    c.beginPath();
    c.arc(px + 66, y - 7, 8, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = car === race.player ? PALETTE.hudAccent : PALETTE.hudText;
    c.font = `700 22px ${FONT}`;
    c.fillText(car.driver.name, px + 88, y);
    c.textAlign = 'right';
    c.fillStyle = PALETTE.hudMuted;
    c.font = `600 20px ${FONT}`;
    const gap = i === 0 ? formatTime(car.finishMs) : `+${((car.finishMs - standings[0].finishMs) / 1000).toFixed(1)}s`;
    c.fillText(car.finished ? gap : 'DNF', px + panelW - 28, y);
    c.textAlign = 'left';
  });
  c.textAlign = 'center';
  c.fillStyle = PALETTE.hudText;
  c.font = `700 22px ${FONT}`;
  const pulse = 0.65 + Math.sin(Date.now() / 350) * 0.35;
  c.save();
  c.globalAlpha = pulse;
  c.fillText('PRESS R TO RACE AGAIN', VIEW.width / 2, py + panelH + 44);
  c.restore();
  c.textAlign = 'left';
}

/** Spawn particles and skid marks from the race's event queue, then age them. Pure on the
 * race state, so the screenshot stager can run it while it plays a scene forward. */
export function updateEffects(race, dt) {
  for (const event of race.events) {
        if (event.kind === 'dust') {
          // Faster through the dirt, more dust: a slow crawl kicks up almost
          // nothing, flat out throws a proper cloud.
          const count = 2 + Math.min(3, Math.floor((event.speed || 0) / 240));
          for (let i = 0; i < count; i += 1) {
            race.particles.push({
              kind: 'dust',
              x: event.x + (race.random() - 0.5) * 24,
              y: event.y + (race.random() - 0.5) * 24,
              vx: (race.random() - 0.5) * 40,
              vy: (race.random() - 0.5) * 40 - 12,
              life: 0.7,
              maxLife: 0.7,
              size: 7 + race.random() * 9,
            });
          }
        } else if (event.kind === 'spark') {
          for (let i = 0; i < 3; i += 1) {
            race.particles.push({
              kind: 'spark',
              x: event.x,
              y: event.y,
              vx: (race.random() - 0.5) * 260,
              vy: (race.random() - 0.5) * 260,
              life: 0.3,
              maxLife: 0.3,
              size: 2.5,
            });
          }
        }
      }
      race.events.length = 0;
      for (const car of race.cars) {
        if (car.drifting && Math.abs(car.speed) > 200) {
          for (let i = 0; i < 2; i += 1) {
            race.particles.push({
              kind: 'smoke',
              x: car.x - Math.cos(car.angle) * 16 + (race.random() - 0.5) * 10,
              y: car.y - Math.sin(car.angle) * 16 + (race.random() - 0.5) * 10,
              vx: (race.random() - 0.5) * 30,
              vy: (race.random() - 0.5) * 30,
              life: 0.8,
              maxLife: 0.8,
              size: 8 + race.random() * 8,
            });
          }
          const rearX = car.x - Math.cos(car.angle) * 18;
          const rearY = car.y - Math.sin(car.angle) * 18;
          const nx = -Math.sin(car.angle);
          const ny = Math.cos(car.angle);
          for (const side of [-1, 1]) {
            const x = rearX + nx * side * 9;
            const y = rearY + ny * side * 9;
            const last = car[`_skid${side}`];
            if (last) {
              race.skids.push({ x1: last.x, y1: last.y, x2: x, y2: y, life: 6 });
              if (race.skids.length > 500) race.skids.splice(0, race.skids.length - 500);
            }
            car[`_skid${side}`] = { x, y };
          }
        } else {
          car['_skid-1'] = null;
          car._skid1 = null;
        }
      }
      for (let i = race.particles.length - 1; i >= 0; i -= 1) {
        const p = race.particles[i];
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.life <= 0) race.particles.splice(i, 1);
      }
      for (let i = race.skids.length - 1; i >= 0; i -= 1) {
        race.skids[i].life -= dt;
        if (race.skids[i].life <= 0) race.skids.splice(i, 1);
      }
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const world = bakeWorld();
  const cam = { x: 0, y: 0 };
  const shakeRandom = createRandom(99);
  let time = 0;

  function cameraFor(race, dt) {
    const player = race.player;
    const targetX = player.x + player.vx * 0.18;
    const targetY = player.y + player.vy * 0.18;
    const k = 1 - Math.exp(-5 * dt);
    cam.x += (targetX - cam.x) * k;
    cam.y += (targetY - cam.y) * k;
  }

  return {
    updateEffects,
    /** Put the camera on the player at once (screenshot scenes paint only a few frames,
     * so the usual smooth follow would never arrive). */
    snapCamera(race) {
      cam.x = race.player.x + race.player.vx * 0.18;
      cam.y = race.player.y + race.player.vy * 0.18;
    },
    draw(race, screen, best, dt) {
      time += dt;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      // Grass everywhere, so the frame never shows void beyond the baked world.
      ctx.fillStyle = PALETTE.grass;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      if (screen !== SCREEN_TITLE) cameraFor(race, dt);
      else {
        // Title: the grid sits right of the centred track map, not under it.
        cam.x = race.player.x - 300;
        cam.y = race.player.y;
      }
      const zoom = race.cameraZoom;
      let shakeX = 0;
      let shakeY = 0;
      const speed = Math.abs(race.player.speed);
      if (speed > 480 && screen === SCREEN_PLAY) {
        shakeX = (shakeRandom() - 0.5) * 4 * (speed / 640);
        shakeY = (shakeRandom() - 0.5) * 4 * (speed / 640);
      }
      ctx.setTransform(
        zoom, 0, 0, zoom,
        VIEW.width / 2 - (cam.x + shakeX) * zoom,
        VIEW.height / 2 - (cam.y + shakeY) * zoom,
      );
      // The baked world.
      ctx.drawImage(world.canvas, world.x, world.y);
      // Skid marks.
      ctx.lineCap = 'round';
      for (const skid of race.skids) {
        ctx.strokeStyle = `rgba(20,20,24,${Math.min(0.5, skid.life / 6 * 0.5)})`;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(skid.x1, skid.y1);
        ctx.lineTo(skid.x2, skid.y2);
        ctx.stroke();
      }
      // Cars, slowest first so the player draws on top.
      const ordered = [...race.cars].sort((a, b) => a.totalProgress - b.totalProgress);
      for (const car of ordered) drawCar(ctx, car, car === race.player, time);
      // Particles above the cars.
      for (const p of race.particles) {
        const alpha = Math.max(0, p.life / p.maxLife);
        if (p.kind === 'spark') {
          ctx.fillStyle = `rgba(255,200,60,${alpha})`;
          ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        } else {
          ctx.fillStyle = p.kind === 'smoke' ? `rgba(230,230,230,${alpha * 0.5})` : `rgba(190,160,110,${alpha * 0.55})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (1.6 - alpha * 0.6), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Speed streaks at the screen edges when flat out.
      if (speed > 500 && screen === SCREEN_PLAY) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        const streaks = Math.floor((speed - 500) / 20);
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 2;
        for (let i = 0; i < streaks; i += 1) {
          const y = ((i * 137 + Math.floor(time * 900)) % VIEW.height);
          const len = 40 + (i % 3) * 26;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(len, y);
          ctx.moveTo(VIEW.width, VIEW.height - y);
          ctx.lineTo(VIEW.width - len, VIEW.height - y);
          ctx.stroke();
        }
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (screen === SCREEN_TITLE) {
        drawTitle(ctx, race, best);
        // The staged start shows the grid under the lights, so the lights draw
        // above the title overlay — tucked above the title, without a label, so
        // they never strike through the title text.
        if (race.phase === PHASE_COUNTDOWN) drawCountdownLights(ctx, race, { cx: VIEW.width / 2, cy: 68, r: 19, label: false });
      } else {
        drawHud(ctx, race, screen, best);
        if (screen === SCREEN_PAUSED) drawPaused(ctx);
        if (screen === SCREEN_OVER) drawOver(ctx, race);
      }
    },
  };
}
