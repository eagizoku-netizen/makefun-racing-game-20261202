// The renderer: one canvas, one fixed 1280x720 logical field. It paints the
// grass and the circuit, the tyre marks and sparks, the four cars (told apart
// by colour and silhouette), and the HUD that stays off the road: lap, position,
// time and speed on top, the running order down the left.

import { CAR, FIELD, FONT, PALETTE, SPEED_TO_KMH } from './config.js';
import { formatTime, lapText, playerPosition, racePositions } from './race.js';
import { pointAt } from './track.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_FINISHED = 'finished';
export const SCREEN_PAUSED = 'paused';

const ORDINALS = ['1st', '2nd', '3rd', '4th'];

function shade(hex, amount) {
  const n = Number.parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amount));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 0xff) + amount));
  const b = Math.max(0, Math.min(255, (n & 0xff) + amount));
  return `rgb(${r}, ${g}, ${b})`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;

  // Mown stripes across the grass, fixed once: the infield reads as a circuit.
  const stripes = [];
  for (let x = 0; x < FIELD.width; x += 160) {
    stripes.push({ x, light: (x / 160) % 2 === 0 });
  }

  function drawGrass() {
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const stripe of stripes) {
      if (!stripe.light) continue;
      ctx.fillStyle = PALETTE.grassDark;
      ctx.fillRect(stripe.x, 0, 160, FIELD.height);
    }
  }

  function trackPath(track) {
    ctx.beginPath();
    ctx.moveTo(track.samples[0].x, track.samples[0].y);
    for (let i = 1; i < track.samples.length; i += 1) {
      ctx.lineTo(track.samples[i].x, track.samples[i].y);
    }
    ctx.closePath();
  }

  function drawTrack(track) {
    // White edge, then asphalt, then the dashed centreline.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    trackPath(track);
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = track.halfWidth * 2 + 8;
    ctx.stroke();
    trackPath(track);
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = track.halfWidth * 2;
    ctx.stroke();
    trackPath(track);
    ctx.strokeStyle = PALETTE.centreDash;
    ctx.lineWidth = 3;
    ctx.setLineDash([20, 26]);
    ctx.stroke();
    ctx.setLineDash([]);
    drawCurbs(track);
    drawFinishLine(track);
  }

  /** Red and white curbs on the outside of the sharp corners. */
  function drawCurbs(track) {
    const n = track.samples.length;
    for (let i = 0; i < n; i += 3) {
      const p = track.samples[i];
      if (p.curvature < 0.0011) continue;
      const nx = -Math.sin(p.heading);
      const ny = Math.cos(p.heading);
      const side = p.curvature > 0 ? 1 : -1;
      const red = Math.floor(p.s / 26) % 2 === 0;
      ctx.fillStyle = red ? PALETTE.curbRed : PALETTE.curbWhite;
      ctx.save();
      ctx.translate(p.x + nx * side * (track.halfWidth + 3), p.y + ny * side * (track.halfWidth + 3));
      ctx.rotate(p.heading);
      ctx.fillRect(-7, -3, 14, 6);
      ctx.restore();
    }
  }

  /** The chequered start/finish band across the top straight. */
  function drawFinishLine(track) {
    const at = pointAt(track, track.startS);
    const nx = -Math.sin(at.heading);
    const ny = Math.cos(at.heading);
    const cols = 12;
    const cell = (track.halfWidth * 2) / cols;
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const black = (row + col) % 2 === 0;
        ctx.fillStyle = black ? PALETTE.finishBlack : PALETTE.finishWhite;
        const cx = at.x + nx * (-track.halfWidth + col * cell) - Math.cos(at.heading) * (row - 0.5) * 9;
        const cy = at.y + ny * (-track.halfWidth + col * cell) - Math.sin(at.heading) * (row - 0.5) * 9;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(at.heading);
        ctx.fillRect(-cell / 2, -4.5, cell, 9);
        ctx.restore();
      }
    }
  }

  function drawMarks(marks) {
    ctx.lineCap = 'round';
    for (const mark of marks) {
      ctx.strokeStyle = `rgba(18, 18, 20, ${mark.alpha})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(mark.x1, mark.y1);
      ctx.lineTo(mark.x2, mark.y2);
      ctx.stroke();
    }
  }

  /** One car, top-down, its nose and wing giving it its silhouette. */
  function drawCar(car, frame) {
    const driver = car.driver;
    const half = CAR.length / 2;
    const halfW = CAR.width / 2;
    ctx.save();
    ctx.translate(car.x, car.y);
    // Soft shadow under the car.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.30)';
    ctx.beginPath();
    ctx.ellipse(2, 3, half + 2, halfW + 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(car.angle);
    // Wheels.
    ctx.fillStyle = '#101216';
    for (const [wx, wy] of [[11, -halfW - 1], [11, halfW - 4], [-11, -halfW - 1], [-11, halfW - 4]]) {
      ctx.fillRect(wx - 5, wy, 10, 5);
    }
    // Body: the nose shape is the silhouette that tells the cars apart.
    ctx.fillStyle = driver.color;
    ctx.beginPath();
    if (driver.nose === 'pointed') {
      ctx.moveTo(half, 0);
      ctx.lineTo(half - 8, -halfW + 2);
      ctx.lineTo(-half + 4, -halfW);
      ctx.lineTo(-half + 4, halfW);
      ctx.lineTo(half - 8, halfW - 2);
    } else if (driver.nose === 'rounded') {
      ctx.moveTo(half - 4, 0);
      ctx.quadraticCurveTo(half, -halfW + 2, half - 8, -halfW);
      ctx.lineTo(-half + 4, -halfW);
      ctx.lineTo(-half + 4, halfW);
      ctx.lineTo(half - 8, halfW);
      ctx.quadraticCurveTo(half, halfW - 2, half - 4, 0);
    } else {
      ctx.moveTo(half - 2, -halfW + 3);
      ctx.lineTo(half - 2, halfW - 3);
      ctx.lineTo(-half + 4, halfW);
      ctx.lineTo(-half + 4, -halfW);
    }
    ctx.closePath();
    ctx.fill();
    // Centre stripe and cockpit.
    ctx.fillStyle = shade(driver.color, 42);
    ctx.fillRect(-half + 6, -2, half * 2 - 12, 4);
    ctx.fillStyle = '#16202a';
    ctx.beginPath();
    ctx.ellipse(1, 0, 8, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.beginPath();
    ctx.ellipse(3, -2, 3, 2, 0, 0, Math.PI * 2);
    ctx.fill();
    // Rear wing: wide or narrow, by driver.
    const wingSpan = driver.wing === 'wide' ? halfW + 4 : halfW - 2;
    ctx.fillStyle = shade(driver.color, -48);
    ctx.fillRect(-half - 2, -wingSpan, 5, wingSpan * 2);
    ctx.restore();
    // The player's tag, drawn upright in screen space: under the car near the
    // top of the frame (where the HUD bar would cover it), above it elsewhere.
    if (car.isPlayer) {
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 11px ${FONT}`;
      ctx.textAlign = 'center';
      const below = car.y < 110;
      ctx.fillText('YOU', car.x, below ? car.y + halfW + 18 : car.y - halfW - 12);
    }
    // A bump flashes the car for a beat.
    if (car.bumped > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.8, car.bumped);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(car.x, car.y, CAR.bumpRadius + 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    void frame;
  }

  function drawSparks(sparks) {
    for (const spark of sparks) {
      ctx.fillStyle = `rgba(255, 196, 66, ${Math.max(0, spark.life * 2)})`;
      ctx.beginPath();
      ctx.arc(spark.x, spark.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Speed lines at the frame's edges when the player is flat out. */
  function drawSpeedLines(player, frame) {
    const ratio = Math.max(0, (Math.abs(player.speed) - 360) / 160);
    if (ratio <= 0) return;
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.28 * ratio})`;
    ctx.lineWidth = 2;
    for (let i = 0; i < 16; i += 1) {
      const a = Math.sin(i * 127.1 + frame * 0.11) * Math.PI;
      const edge = i % 2 === 0;
      const x = edge ? (Math.sin(i * 311.7) * 0.5 + 0.5) * FIELD.width : (i % 4 < 2 ? 8 : FIELD.width - 8);
      const y = edge ? (i % 4 < 2 ? 8 : FIELD.height - 8) : (Math.sin(i * 197.3) * 0.5 + 0.5) * FIELD.height;
      const len = 26 + ratio * 40;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      ctx.stroke();
    }
  }

  function drawHud(race) {
    const player = race.cars[0];
    const position = playerPosition(race);
    const speedKmh = Math.round(Math.abs(player.speed) * SPEED_TO_KMH);
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.fillRect(0, 0, FIELD.width, 64);
    ctx.textBaseline = 'alphabetic';

    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `bold 12px ${FONT}`;
    ctx.fillText('CINDER RIDGE RUSH', 18, 22);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 26px ${FONT}`;
    ctx.fillText(lapText(player), 18, 52);

    ctx.fillStyle = position === 1 ? '#ffd94d' : PALETTE.hudText;
    ctx.font = `bold 26px ${FONT}`;
    ctx.fillText(`POS ${position}/4`, 190, 52);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `bold 12px ${FONT}`;
    ctx.fillText('POSITION', 190, 22);

    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `bold 12px ${FONT}`;
    ctx.fillText('TIME', FIELD.width / 2, 22);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 26px ${FONT}`;
    ctx.fillText(formatTime(race.raceTime), FIELD.width / 2, 52);

    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `bold 12px ${FONT}`;
    ctx.fillText('BEST LAP', FIELD.width / 2 + 170, 22);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText(formatTime(player.bestLapTime), FIELD.width / 2 + 170, 50);

    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 34px ${FONT}`;
    ctx.fillText(`${speedKmh}`, FIELD.width - 78, 46);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `bold 13px ${FONT}`;
    ctx.fillText('km/h', FIELD.width - 18, 46);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(FIELD.width - 238, 54, 160, 5);
    ctx.fillStyle = PALETTE.speedBar;
    ctx.fillRect(FIELD.width - 238, 54, 160 * Math.min(1, Math.abs(player.speed) / (CAR.topSpeed)), 5);

    if (player.offTrack && (race.phase === 'race')) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffb02e';
      ctx.font = `bold 18px ${FONT}`;
      ctx.fillText('OFF TRACK — SLOWING', FIELD.width / 2, 92);
    }
    drawStandings(race);
  }

  /** The running order down the left, over the grass and off the road. */
  function drawStandings(race) {
    const ordered = racePositions(race);
    const leader = ordered[0];
    ctx.textAlign = 'left';
    ctx.font = `bold 14px ${FONT}`;
    let y = 92;
    for (const car of ordered) {
      const gap = car === leader ? 'LEADER' : `+${gapToLeaderFor(race, leader, car).toFixed(1)}s`;
      const rowY = y;
      if (car.isPlayer) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.fillRect(14, rowY - 15, 168, 22);
      }
      ctx.fillStyle = car.driver.color;
      ctx.fillRect(18, rowY - 12, 12, 12);
      ctx.fillStyle = PALETTE.hudText;
      ctx.fillText(`${ORDINALS[ordered.indexOf(car)]}  ${car.driver.name}`, 36, rowY);
      ctx.fillStyle = PALETTE.hudMuted;
      ctx.textAlign = 'right';
      ctx.fillText(gap, 178, rowY);
      ctx.textAlign = 'left';
      y += 24;
    }
  }

  function gapToLeaderFor(race, leader, car) {
    return (leader.distanceCovered - car.distanceCovered) / Math.max(Math.abs(leader.speed), 200);
  }

  function panel(width, height) {
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    ctx.fillStyle = 'rgba(10, 14, 19, 0.88)';
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 176, 46, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
    return { x, y };
  }

  function drawTitle(race, best) {
    const { x, y } = panel(560, 330);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.title;
    ctx.font = `bold 54px ${FONT}`;
    ctx.fillText('CINDER RIDGE', FIELD.width / 2, y + 78);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 54px ${FONT}`;
    ctx.fillText('RUSH', FIELD.width / 2, y + 138);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `17px ${FONT}`;
    ctx.fillText('3 laps · 4 cars · brake early, drift the corners', FIELD.width / 2, y + 176);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `16px ${FONT}`;
    ctx.fillText('↑ / W accelerate · ↓ / S brake · ← → / A D steer · mouse steers too', FIELD.width / 2, y + 214);
    ctx.fillText('P pause · M mute · R restart', FIELD.width / 2, y + 240);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText('PRESS SPACE OR CLICK TO START', FIELD.width / 2, y + 288);
    if (best > 0) {
      ctx.fillStyle = PALETTE.hudMuted;
      ctx.font = `15px ${FONT}`;
      ctx.fillText(`Best race: ${formatTime(best)}`, FIELD.width / 2, y + 314);
    }
    void race;
  }

  function drawCountdown(race) {
    const count = Math.ceil(race.countdown);
    ctx.textAlign = 'center';
    ctx.fillStyle = count <= 0 ? '#7dff6a' : '#ffffff';
    ctx.font = `bold 120px ${FONT}`;
    ctx.fillText(count <= 0 ? 'GO!' : String(count), FIELD.width / 2, FIELD.height / 2 + 40);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText('3 LAPS · FIRST TO THE LINE WINS', FIELD.width / 2, FIELD.height / 2 + 84);
  }

  function drawFinished(race) {
    const player = race.cars[0];
    const position = playerPosition(race);
    const { x, y } = panel(560, 330);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.title;
    ctx.font = `bold 52px ${FONT}`;
    ctx.fillText(position === 1 ? 'YOU WIN!' : 'FINISH!', FIELD.width / 2, y + 76);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillText(`${ORDINALS[position - 1]} place of 4`, FIELD.width / 2, y + 122);
    ctx.font = `22px ${FONT}`;
    ctx.fillText(`Final time  ${formatTime(player.finishTime)}`, FIELD.width / 2, y + 168);
    ctx.fillText(`Best lap  ${formatTime(player.bestLapTime)}`, FIELD.width / 2, y + 200);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `16px ${FONT}`;
    const ordered = racePositions(race);
    ctx.fillText(ordered.map((car) => `${ORDINALS[ordered.indexOf(car)]} ${car.driver.name}`).join('   '), FIELD.width / 2, y + 238);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText('PRESS R OR CLICK TO RACE AGAIN', FIELD.width / 2, y + 290);
    void x;
  }

  function drawPaused() {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10, 14, 19, 0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 52px ${FONT}`;
    ctx.fillText('PAUSED', FIELD.width / 2, FIELD.height / 2);
    ctx.font = `20px ${FONT}`;
    ctx.fillText('Press P to resume', FIELD.width / 2, FIELD.height / 2 + 44);
  }

  return {
    draw(race, screen, best, frame) {
      drawGrass();
      drawTrack(race.track);
      drawMarks(race.marks);
      for (const car of race.cars) drawCar(car, frame);
      drawSparks(race.sparks);
      if (screen === SCREEN_RACE || screen === SCREEN_COUNTDOWN) {
        drawSpeedLines(race.cars[0], frame);
      }
      drawHud(race);
      if (screen === SCREEN_TITLE) drawTitle(race, best);
      else if (screen === SCREEN_COUNTDOWN) drawCountdown(race);
      else if (screen === SCREEN_FINISHED) drawFinished(race);
      else if (screen === SCREEN_PAUSED) drawPaused();
    },
  };
}
