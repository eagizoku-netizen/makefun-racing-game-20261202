// Boot and the one loop: input is read every frame, the race advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between five screens: title, countdown,
// race, paused and finished.
//
// ?seed=N fixes the race. ?shot=start|race|drift|finish (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACE, PHASE_TITLE, createRace, formatTime, startCountdown, stepRace } from './race.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_PAUSED, SCREEN_RACE, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const race = createRace(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();
let frame = 0;

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, race);
  let painted = 0;
  function paint() {
    renderer.draw(race, scene.screen, readBest(), frame);
    frame += 1;
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  // When the lights go green, the GO! flash stays up briefly before the race screen takes over.
  let goFlashUntil = 0;

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function beginRace() {
    audio.unlock();
    startCountdown(race);
    screen = SCREEN_COUNTDOWN;
    announce('Countdown. Three laps.');
  }

  function finishRace() {
    screen = SCREEN_FINISHED;
    const player = race.cars[0];
    if (player.finishTime > 0 && (best === 0 || player.finishTime < best)) {
      best = player.finishTime;
      saveBest(best);
    }
    audio.fanfare();
    announce(`Finished. Final time ${formatTime(player.finishTime)}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && (race.phase === PHASE_RACE || race.phase === PHASE_FINISHED)) {
      beginRace();
      return;
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (race.phase === PHASE_TITLE || race.phase === PHASE_FINISHED) beginRace();
      else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_RACE;
        announce('Racing.');
      }
    } else if (actions & ACTION_PAUSE) {
      if (race.phase === PHASE_RACE && screen === SCREEN_RACE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_RACE;
        announce('Racing.');
      }
    }
  }

  function step() {
    if (race.phase === PHASE_TITLE) return;
    const player = race.cars[0];
    const driving = input.driving(player.x);
    const events = stepRace(race, driving, (frequency, seconds) => audio.beep(frequency, seconds));
    if (events & 1) audio.beep(180, 0.08);
    // The countdown ends inside stepRace: hold the GO! flash briefly, then
    // drop the countdown screen for the race screen.
    if (race.phase === PHASE_RACE && screen === SCREEN_COUNTDOWN && goFlashUntil === 0) {
      goFlashUntil = performance.now() + 700;
      announce('Go! Racing.');
    }
    if (race.phase === PHASE_FINISHED && screen !== SCREEN_FINISHED) finishRace();
  }

  function frameLoop(now) {
    requestAnimationFrame(frameLoop);
    frame += 1;
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    audio.engine(race.cars[0].speed, 520, race.phase === PHASE_RACE);
    if (race.phase === PHASE_COUNTDOWN || race.phase === PHASE_RACE) {
      while (accumulator >= STEP && (race.phase === PHASE_COUNTDOWN || race.phase === PHASE_RACE)) {
        step();
        accumulator -= STEP;
      }
      if (goFlashUntil > 0 && now >= goFlashUntil) {
        goFlashUntil = 0;
        if (screen === SCREEN_COUNTDOWN) screen = SCREEN_RACE;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(race, screen, best, frame);
  }

  // Leaving the tab pauses a running race rather than letting it run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && race.phase === PHASE_RACE && screen === SCREEN_RACE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Cinder Ridge Rush. Press Space or click to start.');
  requestAnimationFrame(frameLoop);
}

if (shot) runShot(shot);
else runGame();
