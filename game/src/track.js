// The circuit: a closed loop through the config's control points, smoothed with a
// Catmull-Rom spline and sampled into evenly spaced points. Cars, laps and the
// racing line all read the same sampled centreline, so a lap is just distance
// travelled along it.

import { TRACK_HALF_WIDTH, TRACK_POINTS, TRACK_SAMPLES } from './config.js';

/** One centripetal Catmull-Rom segment between points p1 and p2, at parameter t
 * in [0, 1]. Centripetal spacing (knots by the square root of the distance)
 * keeps the curve from overshooting into cusps or loops at sharp corners,
 * where a uniform spline would fold back on itself. */
function splinePoint(p0, p1, p2, p3, t) {
  const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const t0 = 0;
  const t1 = t0 + Math.sqrt(dist(p0, p1));
  const t2 = t1 + Math.sqrt(dist(p1, p2));
  const t3 = t2 + Math.sqrt(dist(p2, p3));
  const tt = t1 + (t2 - t1) * t;
  const lerp = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  const a1 = lerp(p0, p1, (tt - t0) / (t1 - t0 || 1));
  const a2 = lerp(p1, p2, (tt - t1) / (t2 - t1 || 1));
  const a3 = lerp(p2, p3, (tt - t2) / (t3 - t2 || 1));
  const b1 = lerp(a1, a2, (tt - t0) / (t2 - t0 || 1));
  const b2 = lerp(a2, a3, (tt - t1) / (t3 - t1 || 1));
  const c = lerp(b1, b2, (tt - t1) / (t2 - t1 || 1));
  return { x: c[0], y: c[1] };
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Build the sampled track: `samples` holds one point per step with its heading and
 * the distance along the loop, `length` is the loop's length, and `startS` is the
 * distance of the start/finish line (the top straight, near the second control point).
 */
export function createTrack() {
  const count = TRACK_POINTS.length;
  const raw = [];
  const perSegment = Math.floor(TRACK_SAMPLES / count);
  for (let i = 0; i < count; i += 1) {
    const p0 = TRACK_POINTS[(i - 1 + count) % count];
    const p1 = TRACK_POINTS[i];
    const p2 = TRACK_POINTS[(i + 1) % count];
    const p3 = TRACK_POINTS[(i + 2) % count];
    for (let k = 0; k < perSegment; k += 1) {
      raw.push(splinePoint(p0, p1, p2, p3, k / perSegment));
    }
  }
  const samples = [];
  let length = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const next = raw[(i + 1) % raw.length];
    const dx = next.x - raw[i].x;
    const dy = next.y - raw[i].y;
    const heading = Math.atan2(dy, dx);
    samples.push({ x: raw[i].x, y: raw[i].y, heading, s: length, curvature: 0 });
    length += Math.hypot(dx, dy);
  }
  // Curvature at each sample: how sharply the heading turns over the next stretch.
  const look = 14;
  for (let i = 0; i < samples.length; i += 1) {
    const a = samples[i].heading;
    const b = samples[(i + look) % samples.length].heading;
    const run = samples[(i + look) % samples.length].s - samples[i].s;
    const span = run > 0 ? run : run + length;
    samples[i].curvature = Math.abs(wrapAngle(b - a)) / Math.max(span, 1);
  }
  // The start/finish line sits on the top straight, at the sample nearest (640, 100).
  let startIndex = 0;
  let startDist = Infinity;
  for (let i = 0; i < samples.length; i += 1) {
    const d = (samples[i].x - 640) ** 2 + (samples[i].y - 100) ** 2;
    if (d < startDist) {
      startDist = d;
      startIndex = i;
    }
  }
  return {
    samples,
    length,
    halfWidth: TRACK_HALF_WIDTH,
    startS: samples[startIndex].s,
    startIndex,
  };
}

/** The centreline point `distance` along the loop (wraps), with its heading. */
export function pointAt(track, distance) {
  const d = ((distance % track.length) + track.length) % track.length;
  const n = track.samples.length;
  let lo = 0;
  let hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (track.samples[mid].s <= d) lo = mid;
    else hi = mid - 1;
  }
  const a = track.samples[lo];
  const b = track.samples[(lo + 1) % n];
  const span = b.s > a.s ? b.s - a.s : b.s - a.s + track.length;
  const t = span > 0 ? (d - a.s) / span : 0;
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    heading: a.heading + wrapAngle(b.heading - a.heading) * t,
    curvature: a.curvature,
    index: lo,
  };
}

/**
 * The nearest centreline sample to (x, y). Searches a window around `hintIndex`
 * (a car's last sample), so the hairpin's two legs never steal each other, and
 * falls back to a full scan when the car is far from the road.
 */
export function nearestSample(track, x, y, hintIndex) {
  const n = track.samples.length;
  let best = hintIndex;
  let bestD = Infinity;
  const window = 60;
  for (let k = -window; k <= window; k += 1) {
    const i = (((hintIndex + k) % n) + n) % n;
    const dx = track.samples[i].x - x;
    const dy = track.samples[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  if (bestD > (track.halfWidth * 2.5) ** 2) {
    for (let i = 0; i < n; i += 1) {
      const dx = track.samples[i].x - x;
      const dy = track.samples[i].y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
  }
  return { index: best, s: track.samples[best].s, dist: Math.sqrt(bestD) };
}
