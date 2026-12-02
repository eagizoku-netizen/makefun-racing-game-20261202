// Every tuning number and colour in one place for Cinder Ridge Rush, a top-down
// 2D racing game. The playfield is a fixed 1280x720 logical area; the renderer
// scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A 3-lap race with 4 cars on the grid. */
export const RACE = { laps: 3, cars: 4 };

export const CAR = {
  length: 36,
  width: 20,
  /** px/s^2 of engine force at full throttle. */
  accel: 300,
  /** px/s^2 of braking force. */
  brake: 520,
  /** Top speed on tarmac, px/s (about 220 km/h on the HUD). */
  topSpeed: 520,
  /** Reverse top speed, px/s. */
  reverseSpeed: 130,
  /** How fast the car scrubs speed off the throttle (per second). */
  drag: 0.22,
  /** Steering: radians per second at full lock and full grip. */
  maxTurn: 2.9,
  /** How much speed the grass takes, per second off the tarmac. */
  grassDrag: 1.9,
  /** Radius used for car-to-car bumps. */
  bumpRadius: 17,
};

/** The circuit: control points of the closed loop, clockwise from the top straight.
 * Points are dense round the corners (60-100 px apart) so each turn spreads
 * over a long arc, and no two legs run close together: a car never has another
 * leg inside its nearest-sample window. The right side bulges out in one long
 * sweeper; the bottom straight has a gentle wiggle. */
export const TRACK_POINTS = [
  [300, 140],
  [640, 105],
  [950, 125],
  [1040, 165],
  [1100, 240],
  [1115, 330],
  [1100, 430],
  [1050, 520],
  [980, 595],
  [860, 625],
  [700, 620],
  [560, 640],
  [430, 620],
  [290, 595],
  [210, 530],
  [175, 430],
  [160, 320],
  [205, 220],
  [250, 165],
];

/** Half the road width, in px: the tarmac is TRACK_WIDTH wide. */
export const TRACK_HALF_WIDTH = 62;

/** How many samples the smoothed centreline is cut into. */
export const TRACK_SAMPLES = 720;

export const PALETTE = {
  grass: '#2e4d2a',
  grassDark: '#274423',
  asphalt: '#3a3f47',
  asphaltEdge: '#e8e4d8',
  curbRed: '#d84a3a',
  curbWhite: '#f2efe6',
  centreDash: '#c9c4b2',
  finishBlack: '#141414',
  finishWhite: '#f5f5f5',
  hudPanel: 'rgba(12, 16, 22, 0.78)',
  hudText: '#f4f6f8',
  hudMuted: '#9aa5b1',
  hudAccent: '#ffb02e',
  title: '#ffb02e',
  speedBar: '#ffb02e',
};

/** km/h shown for one px/s of speed. */
export const SPEED_TO_KMH = 0.42;

/** The four drivers: the player first, then the three rivals. Silhouettes differ. */
export const DRIVERS = [
  { name: 'YOU', color: '#ff7a1a', nose: 'pointed', wing: 'wide', topSpeed: 1.0, grip: 1.0, aggression: 1.0, lane: -36 },
  { name: 'MIRA', color: '#19c2b8', nose: 'rounded', wing: 'narrow', topSpeed: 0.985, grip: 0.99, aggression: 0.95, lane: -12 },
  { name: 'JUNO', color: '#9b6bff', nose: 'flat', wing: 'wide', topSpeed: 0.97, grip: 1.02, aggression: 0.9, lane: 12 },
  { name: 'KITO', color: '#a8e10c', nose: 'pointed', wing: 'narrow', topSpeed: 0.955, grip: 0.97, aggression: 0.85, lane: 36 },
];

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best race time is kept between visits (this browser only). */
export const BEST_KEY = 'cinder-ridge-rush.best';
