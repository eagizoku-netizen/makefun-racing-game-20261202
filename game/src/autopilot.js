// The autopilot: how the rivals drive, and how the screenshot scenes drive the
// player. It steers toward a point ahead on the centreline and brakes before a
// corner it cannot take at its current speed, so early braking is what keeps it
// quick. `pace` scales its top speed; `nerve` scales how late it brakes.

import { CAR } from './config.js';
import { pointAt } from './track.js';

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * The fastest the car can carry through the corner `ahead` metres along the
 * track: tighter curvature means a slower corner, from the same lateral grip
 * that limits the player's steering (about 700 px/s^2 at racing speed).
 */
function cornerSpeed(curvature, topSpeed) {
  if (curvature < 0.0004) return topSpeed;
  const speed = Math.sqrt(550 / Math.max(curvature, 0.0004));
  return clamp(speed, 170, topSpeed);
}

export function autopilotInput(car, track, pace, nerve) {
  const top = CAR.topSpeed * car.driver.topSpeed * pace;
  const speed = Math.abs(car.speed);
  // Look ahead further the faster the car goes, and hold its own lane across
  // the road so the field spreads out instead of queueing on one line.
  const lookAhead = 46 + speed * 0.42;
  const ahead = pointAt(track, car.s + lookAhead);
  const lane = car.driver.lane ?? 0;
  const targetX = ahead.x - Math.sin(ahead.heading) * lane;
  const targetY = ahead.y + Math.cos(ahead.heading) * lane;
  const targetAngle = Math.atan2(targetY - car.y, targetX - car.x);
  const steer = clamp(wrapAngle(targetAngle - car.angle) * 2.4, -1, 1);

  // The corner ahead: brake early when the speed it allows is below ours.
  let allowed = top;
  const scan = 90 + speed * 0.55 * nerve;
  for (let d = 30; d <= scan; d += 18) {
    const p = pointAt(track, car.s + d);
    allowed = Math.min(allowed, cornerSpeed(p.curvature, top));
  }
  // Leave room to slow down: the further the corner, the less braking it needs.
  const brake = speed > allowed + 26 ? 1 : 0;
  const throttle = brake ? 0 : speed < top ? 1 : 0.25;
  return { steer, throttle, brake };
}
