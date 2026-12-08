# GARUDA STRIKERS

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Kinanty22/garuda-strikers/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Kinanty22/garuda-strikers/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

**GARUDA STRIKERS — Rantai Operan.** A complete offline soccer game for the
[Make the best soccer game](https://make.fun/bounty/best-soccer-game-20261207-1600)
bounty: 12 Indonesian teams, 3 modes, weather that bends the ball, and one
twist — every consecutive pass speeds the ball up and multiplies the goal's
value. **GOL x RANTAI**: a goal is worth 1 point plus 1 per pass in the chain,
up to 8. Lose the ball or let it out and the chain snaps.

## Play

Serve `game/` with any static server (`node serve.ts`, then open
http://localhost:8080) and play in a desktop browser. No network requests,
no build step, all sounds are synthesised with WebAudio.

- **Move** — WASD / arrow keys. Chasing the ball carrier without possession
  sprints (PRESSING) and drains stamina; holding shape refills it
- **Pass** — Space, or click the mouse to pass toward the cursor
- **Shoot** — Shift, at the opponent's goal with a rising arc
- **Pause** — P · **Start** — Enter

A match lasts 90 seconds of clock (one real second is one match minute);
Exhibition is first to 3 goals.

## Modes

1. **Exhibition** — first to 3 goals, 90-second clock.
2. **Piala Nusantara** — knockout bracket of 8 Indonesian teams.
3. **Adu Penalti** — 5 kicks each; aim with the mouse, the keeper guesses.

## Teams

GARUDA JAKARTA, KOMODO FC, BORNEO UNITED, JAWA TIMUR, SUMATERA SELATAN,
BALI UNITED, PAPUA BINTANG, SULAWESI SELATAN, KALIMANTAN BARAT, LOMBOK FC,
MALUKU UTARA, ACEH DARUSSALAM — each with its own kit colours, ratings and
an 11-player squad with Indonesian names.

## Weather & time

Sunny, rain and wind matches; wind pushes the ball (harder when it is in the
air) and rain makes the pitch slick. Day and night matches with floodlights.

## Screenshots

Deterministic scenes, rendered by the game's own code:

- `1-goal.jpg` — `?shot=1&seed=7`: a chain-x5 goal, +4 points, the crowd on
  its feet and confetti falling.
- `2-chain.jpg` — `?shot=2&seed=7`: a chain-x5 pass in flight at 90+ km/h.
- `3-kickoff.jpg` — `?shot=3&seed=7`: kickoff, full pitch, clock 00:00.
- `4-fulltime.jpg` — `?shot=4&seed=7`: full time, winner and match stats.

## Source layout

- `game/src/rng.js` — seeded random numbers (mulberry32)
- `game/src/teams.js` — the 12 teams, squads, formation, cup bracket
- `game/src/audio.js` — WebAudio synth sound effects
- `game/src/input.js` — keyboard + mouse input
- `game/src/engine.js` — match rules: chain, ball physics, stamina, wind, clock, penalties
- `game/src/render.js` — canvas drawing: pitch, reacting crowd, players, HUD
- `game/src/shots.js` — deterministic screenshot scenes
- `game/src/main.js` — boot, menu, game loop

## License

MIT — see [LICENSE](LICENSE). SPDX-License-Identifier: MIT.
