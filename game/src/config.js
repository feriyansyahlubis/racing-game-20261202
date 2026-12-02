// Every tuning number, colour and car definition in one place. The viewport is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends on
// the screen size. The world is a single closed circuit, Dustline Circuit.

export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** How many laps make a race, and how many cars share the grid (player + AI). */
export const RACE = { laps: 3, cars: 6, countdownStep: 0.75 };

/** The circuit, as control points of a closed Catmull-Rom spline (world coordinates). Its
 * shape is the track's identity: a long main straight, a hairpin, an S-bend and a sweeping
 * carousel, so the minimap alone reads as this track and no other. */
export const TRACK_POINTS = [
  [420, 1560], [760, 1780], [1240, 1820], [1720, 1760], [2140, 1620],
  [2520, 1380], [2760, 1060], [2720, 720], [2440, 460], [2040, 380],
  [1700, 520], [1460, 820], [1180, 900], [900, 760], [620, 520],
  [360, 560], [220, 900], [260, 1240],
];
export const TRACK = { halfWidth: 64, sampleStep: 8 };

/** Car physics, shared by the player and the AI. Speeds are px/s on the world scale. */
export const CAR = {
  length: 44,
  width: 22,
  accel: 520,
  brake: 900,
  reverseAccel: 300,
  maxSpeed: 640,
  maxReverse: 160,
  steerRate: 2.6,
  grip: 7.5,
  driftGrip: 2.2,
  offTrackDrag: 1.6,
  wallBounce: 0.55,
};

/** The six cars on the grid: the player first, then five rivals, each with its own silhouette
 * colour, top speed and cornering nerve, so the field plays differently car to car. */
export const DRIVERS = [
  { name: 'YOU', colour: '#ffcf3f', trim: '#1c1c22', topSpeed: 1.0, corner: 1.0, nerve: 1.0 },
  { name: 'VEX', colour: '#e5484d', trim: '#2a1214', topSpeed: 0.99, corner: 1.04, nerve: 0.92 },
  { name: 'JUNO', colour: '#3f8cff', trim: '#0e1c33', topSpeed: 1.02, corner: 0.96, nerve: 1.05 },
  { name: 'MIRA', colour: '#37c978', trim: '#0c2a1a', topSpeed: 0.97, corner: 1.08, nerve: 0.88 },
  { name: 'ORIN', colour: '#b678f0', trim: '#241233', topSpeed: 1.0, corner: 0.99, nerve: 1.1 },
  { name: 'KETT', colour: '#ff8a3d', trim: '#33180a', topSpeed: 0.97, corner: 1.02, nerve: 0.88 },
];

export const PALETTE = {
  grass: '#3d7a3a',
  grassDark: '#356b33',
  dirt: '#8a6b46',
  asphalt: '#3a3d44',
  asphaltEdge: '#2c2e34',
  curbRed: '#d8443c',
  curbWhite: '#e8e6df',
  line: '#e8e6df',
  runoff: '#c9a35f',
  hudPanel: 'rgba(12, 14, 20, 0.72)',
  hudText: '#f2f0e8',
  hudMuted: '#a9b0bd',
  hudAccent: '#ffcf3f',
  sky: '#10131a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best race time is kept between visits (this browser only). */
export const BEST_KEY = 'dustline-grand-prix.best';
