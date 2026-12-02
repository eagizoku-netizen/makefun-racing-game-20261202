[![bounty](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/eagizoku-netizen/makefun-racing-game-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/eagizoku-netizen/makefun-racing-game-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

# Cinder Ridge Rush

A top-down 2D racing game: three laps round the Cinder Ridge circuit against
three rivals, with corners that reward braking early and a drift that pays
when you hold it through the turn. Brake late and the grass eats your speed;
brake early and you carry it out of the turn.

## How to play

- **↑ / W** accelerate, **↓ / S** brake and reverse
- **← → / A D** steer — or hold the mouse down and steer toward it
- **P** pause, **M** mute, **R** restart
- The race is 3 laps. The HUD shows your lap, position, race time, best lap
  and speed; the board down the left shows the running order and the gaps.
- Finish all three laps to see your final time and place.

## The circuit

Cinder Ridge is a closed loop with a long top straight, a fast right-hand
sweeper, a gentle wiggle on the bottom straight and a tight top-left corner —
the corner where the race is won. The start/finish line is the chequered band on
the top straight. Four cars, four silhouettes: yours is the orange pointed
nose with the wide wing, marked YOU.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. The game is static
files only and plays offline; the engine sound is synthesised with WebAudio,
no audio files.

## Files

- `game/index.html` — the page, a full-window canvas
- `game/src/config.js` — tuning numbers, the circuit points, the drivers
- `game/src/track.js` — the circuit: a smoothed closed loop and lap distances
- `game/src/car.js` — car physics: throttle, braking, drift, tyre marks, bumps
- `game/src/autopilot.js` — how the rivals drive (and the screenshot driver)
- `game/src/race.js` — the race: countdown, laps, positions, timing
- `game/src/input.js` — keyboard and pointer input
- `game/src/audio.js` — synthesised engine hum, beeps and fanfare
- `game/src/render.js` — everything drawn: track, cars, HUD, screens
- `game/src/shots.js` — the four screenshot scenes
- `game/src/main.js` — boot and the one loop
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to
  `/output` and writes `/output/dossier.json`

Built for the [best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000)
on make.fun. MIT licensed.
