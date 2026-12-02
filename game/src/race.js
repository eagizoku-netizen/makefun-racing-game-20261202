// The race itself: the title screen, the 3-2-1-GO countdown, three laps, and the
// finish. Laps are counted by crossing the start/finish line moving forward;
// positions come from total distance covered, so a car a lap down still reads
// behind, and the field stays close because the rivals run near the player's pace.

import { DRIVERS, RACE, STEP } from './config.js';
import { bumpCars, createCar, stepCar } from './car.js';
import { autopilotInput } from './autopilot.js';
import { createTrack } from './track.js';

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACE = 'race';
export const PHASE_FINISHED = 'finished';

const COUNTDOWN_SECONDS = 3.6;

/** Distance along the loop measured from the start/finish line. */
export function progressOnTrack(track, s) {
  return (((s - track.startS) % track.length) + track.length) % track.length;
}

export function createRace(random) {
  const track = createTrack();
  const race = {
    track,
    random,
    phase: PHASE_TITLE,
    countdown: 0,
    raceTime: 0,
    cars: [],
    marks: [],
    sparks: [],
    events: 0,
    bestTime: 0,
    message: '',
    messageTime: 0,
  };
  resetRace(race);
  return race;
}

/** Park every car on the grid and clear the lap sheets. */
export function resetRace(race) {
  race.cars = DRIVERS.map((driver, index) => createCar(race.track, driver, index, index === 0));
  race.marks = [];
  race.sparks = [];
  race.countdown = 0;
  race.raceTime = 0;
  race.events = 0;
  race.message = '';
  race.messageTime = 0;
  for (const car of race.cars) {
    car.prevProgress = progressOnTrack(race.track, car.s);
    car.totalProgress = car.prevProgress - race.track.length;
    car.passedHalf = false;
  }
}

export function startCountdown(race) {
  resetRace(race);
  race.phase = PHASE_COUNTDOWN;
  race.countdown = COUNTDOWN_SECONDS;
}

/** Positions by distance actually covered racing forward. */
export function racePositions(race) {
  return [...race.cars].sort((a, b) => b.distanceCovered - a.distanceCovered);
}

export function playerPosition(race) {
  return racePositions(race).findIndex((car) => car.isPlayer) + 1;
}

/** The gap, in seconds at the leader's pace, from the player to the car ahead. */
export function gapToLeader(race) {
  const ordered = racePositions(race);
  const player = race.cars[0];
  const leader = ordered[0];
  if (leader === player) return 0;
  return (leader.distanceCovered - player.distanceCovered) / Math.max(Math.abs(leader.speed), 200);
}

function crossLine(car, race) {
  const progress = progressOnTrack(race.track, car.s);
  // Halfway round arms the line: the start straight's own crossing, just after
  // the lights, is not a lap.
  if (car.prevProgress < race.track.length / 2 && progress >= race.track.length / 2) {
    car.passedHalf = true;
  }
  const wrapped = car.passedHalf
    && car.prevProgress > race.track.length * 0.85
    && progress < race.track.length * 0.15;
  if (wrapped && car.speed > 0) {
    car.lap += 1;
    car.passedHalf = false;
    if (car.isPlayer) {
      const lapTime = race.raceTime - car.lapStartTime;
      car.lastLapTime = lapTime;
      if (car.bestLapTime === 0 || lapTime < car.bestLapTime) car.bestLapTime = lapTime;
      car.lapStartTime = race.raceTime;
    }
    if (car.lap >= RACE.laps) {
      car.finished = true;
      car.finishTime = race.raceTime;
    }
  }
  car.prevProgress = progress;
  car.totalProgress = car.lap * race.track.length + progress;
}

function addSparks(race, x, y) {
  for (let i = 0; i < 10; i += 1) {
    const a = race.random() * Math.PI * 2;
    const v = 60 + race.random() * 160;
    race.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.4 + race.random() * 0.3 });
  }
}

/**
 * Advance the race one fixed step. `playerInput` is the player's { steer,
 * throttle, brake }; the rivals drive themselves. Returns event flags for sound.
 */
export function stepRace(race, playerInput, onBeep) {
  if (race.phase === PHASE_COUNTDOWN) {
    const before = Math.ceil(race.countdown);
    race.countdown -= STEP;
    const after = Math.ceil(race.countdown);
    if (after !== before && after >= 1 && after <= 3 && onBeep) onBeep(440, 0.12);
    if (race.countdown <= 0) {
      race.phase = PHASE_RACE;
      race.raceTime = 0;
      for (const car of race.cars) {
        car.lapStartTime = 0;
        car.prevProgress = progressOnTrack(race.track, car.s);
        car.totalProgress = car.prevProgress - race.track.length;
        car.passedHalf = false;
      }
      if (onBeep) onBeep(880, 0.3);
    }
    return 0;
  }
  if (race.phase !== PHASE_RACE) return 0;

  race.raceTime += STEP;
  let events = 0;
  for (const car of race.cars) {
    const input = car.isPlayer
      ? playerInput
      : autopilotInput(car, race.track, 0.93 + car.driver.aggression * 0.04, car.driver.aggression);
    stepCar(car, input, STEP, race.track, race.marks);
    crossLine(car, race);
  }
  // Car-to-car bumps: a scrape both cars feel, with sparks when it is a real hit.
  for (let i = 0; i < race.cars.length; i += 1) {
    for (let j = i + 1; j < race.cars.length; j += 1) {
      const closing = bumpCars(race.cars[i], race.cars[j]);
      if (closing > 60) {
        events |= 1;
        addSparks(race, (race.cars[i].x + race.cars[j].x) / 2, (race.cars[i].y + race.cars[j].y) / 2);
      }
    }
  }
  // Tyre marks fade slowly; sparks burn out fast.
  for (const mark of race.marks) mark.alpha *= 0.997;
  race.marks = race.marks.filter((mark) => mark.alpha > 0.08);
  for (const spark of race.sparks) {
    spark.x += spark.vx * STEP;
    spark.y += spark.vy * STEP;
    spark.life -= STEP;
  }
  race.sparks = race.sparks.filter((spark) => spark.life > 0);

  const player = race.cars[0];
  if (player.finished && race.phase === PHASE_RACE) {
    race.phase = PHASE_FINISHED;
    race.events = events;
    if (player.finishTime > 0 && (race.bestTime === 0 || player.finishTime < race.bestTime)) {
      race.bestTime = player.finishTime;
    }
  }
  return events;
}

/** mm:ss.mmm for a time in seconds. */
export function formatTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}

/** Lap counter text, clamped to the race's laps. */
export function lapText(car) {
  return `LAP ${Math.min(car.lap + 1, RACE.laps)}/${RACE.laps}`;
}
