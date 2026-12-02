// The screenshot scenes behind ?shot=start|race|drift|finish. Each one plays the
// real rules forward from a fresh race for a fixed number of steps, steered by
// the autopilot, so the frame is what a short game really looks like and the
// same seed always gives the same frame.

import { STEP } from './config.js';
import { autopilotInput } from './autopilot.js';
import { PHASE_COUNTDOWN, PHASE_FINISHED, resetRace, startCountdown, stepRace } from './race.js';
import { SCREEN_FINISHED, SCREEN_RACE, SCREEN_TITLE } from './render.js';

const RACE_SECONDS = 12;
const DRIFT_SEARCH_SECONDS = 90;
const FINISH_LIMIT_SECONDS = 240;

/** Drive the player with the autopilot for `seconds`, rivals included. */
function driveForward(race, seconds, playerPace) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (race.phase === PHASE_FINISHED) break;
    const input = autopilotInput(race.cars[0], race.track, playerPace, 0.9);
    stepRace(race, input);
  }
}

/** Run the countdown out without moving: the lights, then the green. */
function runCountdownOut(race) {
  while (race.phase === PHASE_COUNTDOWN) {
    stepRace(race, { steer: 0, throttle: 0, brake: 0 });
  }
}

/**
 * Set `race` to the named scene and return the screen to draw over it.
 * start: the title with the cars on the grid. race: mid-race on lap 2, the
 * field close. drift: the player sliding through the hairpin, tyre marks
 * behind it. finish: the chequered flag, final time and place on screen.
 */
export function stageShot(name, race) {
  if (name === 'start') {
    resetRace(race);
    race.phase = 'title';
    return { screen: SCREEN_TITLE };
  }
  if (name === 'race') {
    startCountdown(race);
    runCountdownOut(race);
    driveForward(race, RACE_SECONDS, 1.0);
    return { screen: SCREEN_RACE };
  }
  if (name === 'drift') {
    startCountdown(race);
    runCountdownOut(race);
    // Drive until the player is sliding through a corner on lap 2 or later,
    // when the field has spread out, then freeze the frame. The player must
    // be clear of the others (no overlap), but close racing in the same
    // corner is fine: drifting happens exactly where the field bunches.
    const steps = Math.floor(DRIFT_SEARCH_SECONDS / STEP);
    for (let i = 0; i < steps; i += 1) {
      const input = autopilotInput(race.cars[0], race.track, 1.0, 0.9);
      stepRace(race, input);
      const clear = race.cars.slice(1).every((other) => Math.hypot(other.x - race.cars[0].x, other.y - race.cars[0].y) > 42);
      if (race.raceTime > 9 && race.cars[0].drifting && Math.abs(race.cars[0].speed) > 300 && clear) break;
    }
    return { screen: SCREEN_RACE };
  }
  // finish: drive the whole race out to the flag.
  startCountdown(race);
  runCountdownOut(race);
  driveForward(race, FINISH_LIMIT_SECONDS, 0.98);
  if (race.phase !== PHASE_FINISHED) {
    // The autopilot should have finished by now; force the flag if it has not.
    race.phase = PHASE_FINISHED;
    const player = race.cars[0];
    if (!player.finished) {
      player.finished = true;
      player.finishTime = race.raceTime;
    }
  }
  return { screen: SCREEN_FINISHED };
}
