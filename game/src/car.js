// One race car: position, heading, forward speed and lateral slip. Steering at
// speed builds slip, which is the drift: the car slides sideways, leaves tyre
// marks and keeps more speed through a corner than braking flat out would, while
// the grass beyond the tarmac scrubs speed hard. Braking early is what pays.

import { CAR } from './config.js';
import { nearestSample, pointAt } from './track.js';

/**
 * Make a car for `driver` on `track`, parked on the grid `slot` (0 is pole).
 * The grid sits just behind the start/finish line, two rows of two.
 */
export function createCar(track, driver, slot, isPlayer) {
  const row = Math.floor(slot / 2);
  const side = slot % 2 === 0 ? -1 : 1;
  const behind = 46 + row * 52;
  const across = side * 30;
  const at = track.samples[track.startIndex];
  const nx = -Math.sin(at.heading);
  const ny = Math.cos(at.heading);
  return {
    driver,
    isPlayer,
    x: at.x - Math.cos(at.heading) * behind + nx * across,
    y: at.y - Math.sin(at.heading) * behind + ny * across,
    angle: at.heading,
    speed: 0,
    slip: 0,
    sampleIndex: track.startIndex,
    s: track.startS - behind,
    lap: 0,
    totalProgress: -behind,
    /** Distance actually covered racing forward: only forward motion along the
     * circuit counts, so driving the wrong way or cutting across never gains. */
    distanceCovered: -behind,
    finished: false,
    finishTime: 0,
    lapStartTime: 0,
    lastLapTime: 0,
    bestLapTime: 0,
    offTrack: false,
    drifting: false,
    bumped: 0,
  };
}

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

/**
 * Advance one car a fixed step. `input` is { steer (-1..1), throttle (0..1),
 * brake (0..1) }. Returns tyre-mark segments the renderer keeps, if any.
 */
export function stepCar(car, input, dt, track, marks) {
  const top = CAR.topSpeed * car.driver.topSpeed;
  const steer = clamp(input.steer, -1, 1);
  const forward = car.speed >= 0 ? 1 : -1;

  if (input.throttle > 0 && car.speed < top) {
    car.speed += CAR.accel * input.throttle * dt * (1 - Math.max(car.speed, 0) / top * 0.55);
  }
  if (input.brake > 0) {
    car.speed -= CAR.brake * input.brake * dt * (car.speed > 0 ? 1 : 0.45);
    if (car.speed < -CAR.reverseSpeed) car.speed = -CAR.reverseSpeed;
  }
  // Drag and rolling resistance, then the grass when the car leaves the tarmac.
  car.speed -= car.speed * CAR.drag * dt;
  if (car.offTrack) car.speed -= car.speed * CAR.grassDrag * dt;
  if (Math.abs(car.speed) < 4 && input.throttle === 0) car.speed = 0;

  // Steering bites harder as the car gathers speed, then washes out near the top.
  const speedFactor = clamp(Math.abs(car.speed) / 230, 0, 1) * (1 - Math.abs(car.speed) / top * 0.42);
  car.angle += steer * CAR.maxTurn * speedFactor * forward * dt * car.driver.grip;

  // Drift: hard steering at speed throws the tail out; the slip is the slide.
  // The slide grows with steering and speed, so a committed turn through a
  // corner leaves the car sliding and marking the road behind it.
  const wantSlip = Math.abs(steer) > 0.35 && Math.abs(car.speed) > 240
    ? steer * car.speed * 0.45
    : 0;
  const gripRate = wantSlip !== 0 ? 4.0 : 7.5;
  car.slip += (wantSlip - car.slip) * Math.min(1, gripRate * dt);
  car.drifting = Math.abs(car.slip) > 45 && Math.abs(car.speed) > 240;

  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const px = -fy;
  const py = fx;
  const vx = fx * car.speed + px * car.slip;
  const vy = fy * car.speed + py * car.slip;
  const oldX = car.x;
  const oldY = car.y;
  car.x += vx * dt;
  car.y += vy * dt;

  // Keep the car inside the field.
  car.x = clamp(car.x, 14, 1266);
  car.y = clamp(car.y, 14, 706);

  // Where the car sits on the circuit, and whether it is on the tarmac. The
  // centreline distance cannot jump further than the car travelled this step:
  // a bigger jump means the nearest sample leapt to another leg (cutting
  // across the infield), so put the car back on the road where it left it
  // instead of crediting the shortcut.
  const near = nearestSample(track, car.x, car.y, car.sampleIndex);
  const jump = Math.abs(((near.s - car.s + track.length / 2) % track.length + track.length) % track.length - track.length / 2);
  const plausible = (Math.abs(car.speed) + Math.abs(car.slip)) * dt + 25;
  if (jump > plausible) {
    const back = pointAt(track, car.s);
    car.x = back.x;
    car.y = back.y;
    car.angle = back.heading;
    car.speed *= 0.5;
    car.slip = 0;
    car.offTrack = false;
  } else {
    car.sampleIndex = near.index;
    // Only forward motion along the circuit counts toward the race distance:
    // reversing, or driving the wrong way round, gains nothing.
    const forwardStep = ((near.s - car.s + track.length / 2) % track.length + track.length) % track.length - track.length / 2;
    if (forwardStep > 0) car.distanceCovered += forwardStep;
    car.s = near.s;
    car.offTrack = near.dist > track.halfWidth - 8;
  }

  // Tyre marks from the rear wheels while drifting or sliding on the grass.
  // One segment every third step is plenty: the marks stay readable instead
  // of scribbling the whole road black.
  car.markTick = (car.markTick ?? 0) + 1;
  if ((car.drifting || (car.offTrack && Math.abs(car.speed) > 180)) && marks.length < 300 && car.markTick % 3 === 0) {
    const rearX = car.x - fx * (CAR.length / 2 - 4);
    const rearY = car.y - fy * (CAR.length / 2 - 4);
    const oldRearX = oldX - fx * (CAR.length / 2 - 4);
    const oldRearY = oldY - fy * (CAR.length / 2 - 4);
    for (const side of [-1, 1]) {
      marks.push({
        x1: oldRearX + px * side * 7,
        y1: oldRearY + py * side * 7,
        x2: rearX + px * side * 7,
        y2: rearY + py * side * 7,
        alpha: 0.55,
      });
    }
  }
  return car;
}

/** Push two overlapping cars apart and trade a little speed: the scrape.
 * The push is positional; the speed trade is small and conserves momentum, so
 * cars rubbing side by side do not grind each other to a halt. Returns true
 * when the cars actually touched, and how hard, for the sparks. */
export function bumpCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = CAR.bumpRadius * 2;
  if (dist === 0 || dist >= min) return 0;
  const nx = dx / dist;
  const ny = dy / dist;
  const push = (min - dist) / 2;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const closing = Math.abs(a.speed - b.speed);
  const swap = (a.speed + b.speed) / 2;
  a.speed = a.speed + (swap - a.speed) * 0.15;
  b.speed = b.speed + (swap - b.speed) * 0.15;
  a.bumped = 0.35;
  b.bumped = 0.35;
  return closing;
}
