// Match engine: players, ball physics, the pass-chain rule, stamina, wind,
// weather, the clock and the penalty shootout. Pure logic, no window or
// canvas, so Node can play-test it headlessly.
import { TEAMS, makeSquad } from './teams.js';
import { randInt, randPick } from './rng.js';

export const STEP = 1 / 60;
export const MATCH_SECONDS = 90;
export const PITCH = { x: 60, y: 112, w: 1160, h: 556 };
export const GOAL_CY = PITCH.y + PITCH.h / 2;
export const GOAL_HALF = 58;
export const PLAYER_R = 11;

export const EVENT_NONE = 0;
export const EVENT_PASS = 1;
export const EVENT_SHOT = 2;
export const EVENT_GOAL = 4;
export const EVENT_SAVE = 8;
export const EVENT_CHAIN_BREAK = 16;
export const EVENT_FULLTIME = 32;

const WEATHERS = ['sunny', 'rain', 'wind'];

/** Goal points for a goal scored on a chain of `chain` passes: 1 base point, +1 per pass, capped at 8. A solo goal is worth 1. */
export function goalPoints(chain) {
  return Math.min(Math.max(chain - 1, 1), 8);
}

/** Pass speed in px/s: every link in the chain makes the ball travel faster. */
export function passSpeed(chain) {
  return 380 + chain * 60;
}

/** Ball speed shown on the HUD, km/h. */
export function ballKmh(speedPx) {
  return Math.round(speedPx * 0.14);
}

function dist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function createMatch(rng, opts = {}) {
  const homeIdx = opts.home ?? 0;
  let awayIdx = opts.away ?? 1;
  if (awayIdx === homeIdx) awayIdx = (homeIdx + 1) % TEAMS.length;
  const weather = opts.weather ?? randPick(rng, WEATHERS);
  const windStrength = weather === 'wind' ? randInt(rng, 8, 18) : weather === 'rain' ? randInt(rng, 3, 8) : randInt(rng, 0, 5);
  const windAngle = rng() * Math.PI * 2;
  const state = {
    rng,
    seed: opts.seed ?? 7,
    mode: opts.mode ?? 'exhibition',
    weather,
    night: opts.night ?? false,
    wind: {
      x: Math.cos(windAngle) * windStrength * 2.2,
      y: Math.sin(windAngle) * windStrength * 2.2,
      kmh: windStrength,
    },
    time: 0,
    phase: 'play',
    homeIdx,
    awayIdx,
    home: makeSquad(homeIdx, rng, PITCH.w, PITCH.h, true),
    away: makeSquad(awayIdx, rng, PITCH.w, PITCH.h, false),
    homePoints: 0,
    awayPoints: 0,
    homeGoals: 0,
    awayGoals: 0,
    ball: {
      x: PITCH.x + PITCH.w / 2, y: GOAL_CY, z: 0,
      vx: 0, vy: 0, vz: 0,
      owner: null, trail: [], passTeam: -1, passTarget: null, shot: false,
      lastTouch: null, freeTime: 0,
    },
    chain: 0,
    longestChain: 0,
    passes: 0,
    shots: 0,
    saves: 0,
    controlled: 6,
    possession: 0,
    goalTimer: 0,
    goalTeam: -1,
    goalScorer: null,
    goalPts: 0,
    pendingFulltime: false,
    crowd: 0,
    confetti: [],
    rain: [],
    commentary: ['Peluit dibunyikan. GARUDA STRIKERS dimulai!'],
    pressing: false,
    tackleTimer: 0,
    factLine: false,
    cup: null,
    penalty: null,
    winner: -1,
    winReason: '',
    passHold: 0,
  };
  // Crowd seats and rain drops are seeded once per match.
  state.crowdSeats = [];
  for (let i = 0; i < 340; i += 1) {
    state.crowdSeats.push({
      x: 40 + rng() * 1200,
      row: i % 2 === 0 ? 0 : 1,
      top: rng() < 0.5,
      hue: rng(),
      phase: rng() * Math.PI * 2,
    });
  }
  for (let i = 0; i < 90; i += 1) {
    state.rain.push({ x: rng() * 1280, y: rng() * 720, s: 500 + rng() * 300 });
  }
  kickoff(state, 0);
  return state;
}

/** Place both teams in formation and give the ball to `team` (0 home, 1 away). */
export function kickoff(state, team) {
  const place = (players, attackingRight) => {
    players.forEach((p) => {
      p.x = PITCH.x + p.homeX;
      p.y = PITCH.y + p.homeY;
      p.vx = 0;
      p.vy = 0;
      p.stamina = Math.min(100, p.stamina + 25);
    });
  };
  place(state.home, true);
  place(state.away, false);
  const takers = team === 0 ? state.home : state.away;
  const taker = takers[9];
  taker.x = PITCH.x + PITCH.w / 2 - (team === 0 ? 26 : -26);
  taker.y = GOAL_CY;
  state.ball.x = PITCH.x + PITCH.w / 2;
  state.ball.y = GOAL_CY;
  state.ball.z = 0;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.vz = 0;
  state.ball.owner = taker;
  state.ball.trail = [];
  state.ball.passTeam = -1;
  state.ball.passTarget = null;
  state.ball.shot = false;
  state.ball.lastTouch = null;
  state.ball.freeTime = 0;
  state.chain = 0;
  state.possession = team;
  state.controlled = nearestOutfield(state.home, state.ball.x, state.ball.y);
  state.passHold = 0;
}

function nearestOutfield(players, x, y) {
  let best = 1;
  let bestD = Infinity;
  for (let i = 1; i < players.length; i += 1) {
    const d = dist(players[i].x, players[i].y, x, y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

function nearestPlayer(players, x, y, exclude) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (p === exclude) continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function say(state, text) {
  state.commentary.push(text);
  if (state.commentary.length > 4) state.commentary.shift();
}

function spawnConfetti(state) {
  state.confetti = [];
  for (let i = 0; i < 90; i += 1) {
    state.confetti.push({
      x: 300 + state.rng() * 680,
      y: 120 + state.rng() * 120,
      vx: (state.rng() - 0.5) * 120,
      vy: 40 + state.rng() * 120,
      color: ['#ffd94d', '#e11d2e', '#ffffff', '#1f6feb', '#1e9e4a'][i % 5],
      life: 2.2 + state.rng(),
      size: 4 + state.rng() * 5,
    });
  }
}

/** Kick the ball from `passer` to `target`. The chain grows when a teammate takes it. */
export function passTo(state, passer, target) {
  const ball = state.ball;
  const d = Math.max(1, dist(passer.x, passer.y, target.x, target.y));
  const speed = passSpeed(state.chain);
  ball.vx = ((target.x - passer.x) / d) * speed;
  ball.vy = ((target.y - passer.y) / d) * speed;
  ball.vz = d > 260 ? 320 : 260;
  ball.x = passer.x;
  ball.y = passer.y;
  ball.owner = null;
  ball.passTeam = passer.team === state.homeIdx ? 0 : 1;
  ball.passTarget = target;
  ball.shot = false;
  ball.lastTouch = passer;
  ball.freeTime = 0;
  state.possession = ball.passTeam;
}

/** Shoot at the opponent's goal from `shooter`, with a rising arc. */
export function shootAtGoal(state, shooter) {
  const ball = state.ball;
  const attackingRight = shooter.team === state.homeIdx;
  const goalX = attackingRight ? PITCH.x + PITCH.w : PITCH.x;
  const aimY = GOAL_CY + (state.rng() - 0.5) * (GOAL_HALF * 1.5);
  const d = Math.max(1, dist(shooter.x, shooter.y, goalX, aimY));
  const speed = 700 + state.chain * 40;
  ball.vx = ((goalX - shooter.x) / d) * speed;
  ball.vy = ((aimY - shooter.y) / d) * speed;
  ball.vz = 200 + state.rng() * 90;
  ball.x = shooter.x;
  ball.y = shooter.y;
  ball.owner = null;
  ball.passTeam = -1;
  ball.passTarget = null;
  ball.shot = true;
  ball.lastTouch = shooter;
  ball.freeTime = 0;
  state.shots += 1;
  return EVENT_SHOT;
}

/** Best teammate to pass to from `passer` in direction (`dirX`, `dirY`): aligned, forward and open. */
export function bestPassTarget(state, passer, dirX, dirY) {
  const mates = (passer.team === state.homeIdx ? state.home : state.away).filter((p) => p !== passer);
  let best = null;
  let bestScore = -Infinity;
  for (const m of mates) {
    const dx = m.x - passer.x;
    const dy = m.y - passer.y;
    const d = Math.hypot(dx, dy) || 1;
    const align = (dx * dirX + dy * dirY) / d;
    const forward = passer.team === state.homeIdx ? dx / d : -dx / d;
    const foes = passer.team === state.homeIdx ? state.away : state.home;
    const nearestFoe = nearestPlayer(foes, m.x, m.y, null);
    const openness = nearestFoe ? dist(m.x, m.y, nearestFoe.x, nearestFoe.y) : 200;
    const score = align * 2 + forward * 0.8 + Math.min(openness, 200) / 200 - d / 900 + (m.role === 'FW' ? 0.3 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

function movePlayer(p, tx, ty, dt, maxSpeed) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) {
    p.vx *= 0.8;
    p.vy *= 0.8;
    return;
  }
  const sp = Math.min(maxSpeed, d * 6);
  p.vx = (dx / d) * sp;
  p.vy = (dy / d) * sp;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.x = clamp(p.x, PITCH.x, PITCH.x + PITCH.w);
  p.y = clamp(p.y, PITCH.y, PITCH.y + PITCH.h);
}

function teamOf(state, player) {
  return player.team === state.homeIdx ? 0 : 1;
}

function goalScored(state, team) {
  const pts = goalPoints(state.chain);
  if (team === 0) {
    state.homePoints += pts;
    state.homeGoals += 1;
  } else {
    state.awayPoints += pts;
    state.awayGoals += 1;
  }
  state.goalTeam = team;
  state.goalPts = pts;
  state.goalScorer = state.ball.shot ? 'tendangan keras' : 'penyelesaian dingin';
  state.longestChain = Math.max(state.longestChain, state.chain);
  state.phase = 'goal';
  state.goalTimer = 3.0;
  state.crowd = 1;
  spawnConfetti(state);
  const scorer = TEAMS[team === 0 ? state.homeIdx : state.awayIdx].name;
  say(state, `GOOOL! ${scorer} +${pts} POIN — rantai x${state.chain}!`);
  if (state.mode === 'exhibition' && (state.homeGoals >= 3 || state.awayGoals >= 3)) {
    state.pendingFulltime = true;
  }
  return EVENT_GOAL;
}

function endMatch(state) {
  state.phase = 'fulltime';
  state.crowd = 0.4;
  let winner = -1;
  let reason = 'Skor imbang — rantai terpanjang jadi penentu.';
  if (state.homePoints !== state.awayPoints) {
    winner = state.homePoints > state.awayPoints ? 0 : 1;
    reason = 'Poin terbanyak menang.';
  } else if (state.homeGoals !== state.awayGoals) {
    winner = state.homeGoals > state.awayGoals ? 0 : 1;
    reason = 'Gol terbanyak menang.';
  } else if (state.longestChain > 0) {
    winner = state.rng() < 0.5 ? 0 : 1;
    reason = 'Imbang — pemenang diundi dari rantai terpanjang.';
  }
  state.winner = winner;
  state.winReason = reason;
  const name = winner >= 0 ? TEAMS[winner === 0 ? state.homeIdx : state.awayIdx].name : '—';
  say(state, `FULL TIME! ${name} juara laga ini.`);
  return EVENT_FULLTIME;
}

function stepPenalty(state, input, dt) {
  const pen = state.penalty;
  if (!pen) return EVENT_NONE;
  pen.timer += dt;
  if (pen.stage === 'aim') {
    if (input.mouseX !== undefined) {
      pen.aimX = clamp(input.mouseX, PITCH.x + PITCH.w - 60, PITCH.x + PITCH.w + 10);
      pen.aimY = clamp(input.mouseY, GOAL_CY - GOAL_HALF + 8, GOAL_CY + GOAL_HALF - 8);
    }
    if (input.shoot || input.mousePass) {
      pen.stage = 'flight';
      pen.timer = 0;
      pen.keeperZone = Math.floor(state.rng() * 3); // 0 kiri, 1 tengah, 2 kanan
      const aimZone = pen.aimY < GOAL_CY - 20 ? 0 : pen.aimY > GOAL_CY + 20 ? 2 : 1;
      pen.scored = pen.keeperZone !== aimZone || state.rng() < 0.35;
      pen.ballX = PITCH.x + PITCH.w - 150;
      pen.ballY = GOAL_CY;
    }
    return EVENT_NONE;
  }
  if (pen.stage === 'flight') {
    const t = Math.min(1, pen.timer / 0.45);
    pen.ballX = (PITCH.x + PITCH.w - 150) + (pen.aimX - (PITCH.x + PITCH.w - 150)) * t;
    pen.ballY = GOAL_CY + (pen.aimY - GOAL_CY) * t;
    pen.keeperX = PITCH.x + PITCH.w - 8;
    pen.keeperY = GOAL_CY + (pen.keeperZone - 1) * 34 * t;
    if (pen.timer >= 0.45) {
      pen.stage = 'result';
      pen.timer = 0;
      if (pen.scored) {
        if (pen.turn === 'home') pen.homePen += 1;
        else pen.awayPen += 1;
        say(state, `Penalti ${pen.turn === 'home' ? 'GARUDA' : 'lawan'}: GOL!`);
      } else {
        state.saves += 1;
        say(state, `Penalti ${pen.turn === 'home' ? 'GARUDA' : 'lawan'}: DISELAMATKAN kiper!`);
      }
    }
    return EVENT_NONE;
  }
  // result stage
  if (pen.timer >= 1.3) {
    if (pen.turn === 'home') pen.homeKicks += 1;
    else pen.awayKicks += 1;
    const done = pen.homeKicks >= 5 && pen.awayKicks >= 5;
    const earlyHome = pen.homePen > pen.awayPen + (5 - pen.awayKicks);
    const earlyAway = pen.awayPen > pen.homePen + (5 - pen.homeKicks);
    if (done || earlyHome || earlyAway) {
      state.homePoints = pen.homePen;
      state.awayPoints = pen.awayPen;
      state.homeGoals = pen.homePen;
      state.awayGoals = pen.awayPen;
      state.winner = pen.homePen === pen.awayPen ? -1 : pen.homePen > pen.awayPen ? 0 : 1;
      state.winReason = 'Adu penalti menentukan juara.';
      state.phase = 'fulltime';
      say(state, `FULL TIME! Adu penalti ${pen.homePen}-${pen.awayPen}.`);
      return EVENT_FULLTIME;
    }
    pen.turn = pen.turn === 'home' ? 'away' : 'home';
    pen.stage = 'aim';
    pen.timer = 0;
    pen.aimX = PITCH.x + PITCH.w - 6;
    pen.aimY = GOAL_CY;
    pen.ballX = PITCH.x + PITCH.w - 150;
    pen.ballY = GOAL_CY;
    pen.keeperY = GOAL_CY;
    state.penaltyRound = pen.homeKicks + pen.awayKicks + 1;
  }
  return EVENT_NONE;
}

export function startPenaltyShootout(state) {
  state.phase = 'penalty';
  state.penalty = {
    turn: 'home',
    stage: 'aim',
    timer: 0,
    round: 1,
    homeKicks: 0,
    awayKicks: 0,
    homePen: 0,
    awayPen: 0,
    aimX: PITCH.x + PITCH.w - 6,
    aimY: GOAL_CY,
    keeperZone: 1,
    keeperX: PITCH.x + PITCH.w - 8,
    keeperY: GOAL_CY,
    ballX: PITCH.x + PITCH.w - 150,
    ballY: GOAL_CY,
    scored: false,
  };
  state.penaltyRound = 1;
  say(state, 'Adu penalti! Arahkan dengan mouse, Spasi/klik untuk menendang.');
}

/** Advance the match one fixed step. `input` carries the human player's intent. */
export function stepMatch(state, input, dt = STEP) {
  let events = EVENT_NONE;
  // Confetti and rain always fall; the crowd calms down after a goal.
  for (const c of state.confetti) {
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 30 * dt;
    c.life -= dt;
  }
  state.confetti = state.confetti.filter((c) => c.life > 0 && c.y < 720);
  state.crowd = Math.max(0, state.crowd - dt * 0.12);
  if (state.weather === 'rain') {
    for (const r of state.rain) {
      r.y += r.s * dt;
      r.x -= 40 * dt;
      if (r.y > 720) {
        r.y = -10;
        r.x = state.rng() * 1280;
      }
    }
  }

  if (state.phase === 'goal') {
    state.goalTimer -= dt;
    if (state.goalTimer <= 0) {
      if (state.pendingFulltime) return endMatch(state);
      kickoff(state, state.goalTeam === 0 ? 1 : 0);
      state.phase = 'play';
      say(state, 'Kick-off lagi. Rantai kembali dari nol.');
    }
    return EVENT_NONE;
  }
  if (state.phase === 'fulltime') return EVENT_NONE;
  if (state.phase === 'penalty') return stepPenalty(state, input, dt);

  // The clock runs: one real second is one match minute, 90 seconds a match.
  state.time += dt;
  if (state.time >= MATCH_SECONDS) {
    state.time = MATCH_SECONDS;
    return endMatch(state);
  }

  const ball = state.ball;
  const home = state.home;
  const away = state.away;
  const controlled = home[state.controlled];
  const owner = ball.owner;
  const userHasBall = owner && teamOf(state, owner) === 0;

  // --- human player: move, sprint while pressing, stamina ---
  // Sprint is automatic: chasing the carrier without possession sprints
  // (PRESSING) and drains stamina; holding shape refills it.
  const moving = input.mx !== 0 || input.my !== 0;
  const chase = !userHasBall && owner && dist(controlled.x, controlled.y, owner.x, owner.y) < 280 && moving;
  const sprint = chase;
  controlled.sprinting = sprint;
  const staminaFactor = 0.72 + (controlled.stamina / 100) * 0.28;
  const speed = controlled.speed * (sprint ? 1.35 : 1) * staminaFactor;
  if (input.mx !== 0 || input.my !== 0) {
    controlled.x += input.mx * speed * dt;
    controlled.y += input.my * speed * dt;
    controlled.x = clamp(controlled.x, PITCH.x, PITCH.x + PITCH.w);
    controlled.y = clamp(controlled.y, PITCH.y, PITCH.y + PITCH.h);
  }
  if (sprint) controlled.stamina = Math.max(0, controlled.stamina - 14 * dt);
  else controlled.stamina = Math.min(100, controlled.stamina + 7 * dt);
  state.pressing = chase;

  // --- human actions: pass / shoot / click-pass ---
  if (owner === controlled) {
    if (input.pass) {
      const dirX = input.mx !== 0 || input.my !== 0 ? input.mx : 1;
      const dirY = input.mx !== 0 || input.my !== 0 ? input.my : 0;
      const target = bestPassTarget(state, controlled, dirX, dirY);
      if (target) {
        passTo(state, controlled, target);
        events |= EVENT_PASS;
        say(state, `Operan ${controlled.name.split(' ')[0]} ke ${target.name.split(' ')[0]}.`);
      }
    } else if (input.shoot) {
      events |= shootAtGoal(state, controlled);
      say(state, `${controlled.name.split(' ')[0]} MELEPAS TEMBAKAN!`);
    } else if (input.mousePass) {
      const dirX = input.mouseX - controlled.x;
      const dirY = input.mouseY - controlled.y;
      const len = Math.hypot(dirX, dirY) || 1;
      const target = bestPassTarget(state, controlled, dirX / len, dirY / len);
      if (target) {
        passTo(state, controlled, target);
        events |= EVENT_PASS;
      }
    }
  }

  // --- AI teammates: hold shape, drift toward the ball, support the carrier ---
  const allPlayers = [...home, ...away];
  for (const p of allPlayers) {
    if (p === controlled) continue;
    const myTeam = teamOf(state, p);
    const mates = myTeam === 0 ? home : away;
    const foes = myTeam === 0 ? away : home;
    const isKeeper = p.role === 'GK';
    let tx = p.homeX + PITCH.x + (ball.x - (PITCH.x + p.homeX)) * 0.22;
    let ty = p.homeY + PITCH.y + (ball.y - (PITCH.y + p.homeY)) * 0.22;
    if (isKeeper) {
      const goalX = myTeam === 0 ? PITCH.x + 26 : PITCH.x + PITCH.w - 26;
      tx = goalX;
      ty = clamp(ball.y, GOAL_CY - 70, GOAL_CY + 70);
    } else if (ball.owner && teamOf(state, ball.owner) !== myTeam) {
      // Defending: the closest outfield player hunts the carrier.
      const closest = nearestPlayer(mates.filter((m) => m.role !== 'GK'), ball.x, ball.y, null);
      if (closest === p) {
        tx = ball.x;
        ty = ball.y;
      }
    } else if (ball.owner === p) {
      // AI carrier: dribble upfield, then lay it off to the human.
      const goalX = myTeam === 0 ? PITCH.x + PITCH.w : PITCH.x;
      const dGoal = dist(p.x, p.y, goalX, GOAL_CY);
      state.passHold += dt;
      if (dGoal < 300 && state.rng() < 0.02) {
        events |= shootAtGoal(state, p);
        say(state, `${p.name.split(' ')[0]} menembak dari jauh!`);
      } else if (state.passHold > 0.9) {
        const human = home[state.controlled];
        if (myTeam === 0 && human !== p) {
          passTo(state, p, human);
          events |= EVENT_PASS;
          state.passHold = 0;
        } else if (myTeam === 1) {
          const mate = bestPassTarget(state, p, myTeam === 0 ? 1 : -1, 0);
          if (mate) {
            passTo(state, p, mate);
            events |= EVENT_PASS;
            state.passHold = 0;
          }
        }
      }
      tx = p.x + (myTeam === 0 ? 60 : -60) * dt * 10;
      ty = p.y;
    } else if (!ball.owner) {
      // The pass target runs to meet the ball's landing point; everyone
      // else chases the ball itself.
      if (ball.passTarget === p) {
        tx = ball.x + ball.vx * 0.3;
        ty = ball.y + ball.vy * 0.3;
      } else {
        const closest = nearestPlayer(mates.filter((m) => m.role !== 'GK'), ball.x, ball.y, null);
        if (closest === p) {
          tx = ball.x;
          ty = ball.y;
        }
      }
    }
    const sp = p.speed * (0.72 + (p.stamina / 100) * 0.28);
    movePlayer(p, tx, ty, dt, sp);
    p.stamina = Math.min(100, p.stamina + 5 * dt);
  }

  // --- tackle: a defender glued to the carrier for 1.4 s wins the ball ---
  if (ball.owner) {
    const ownerTeam = teamOf(state, ball.owner);
    const foes = ownerTeam === 0 ? away : home;
    const hunter = nearestPlayer(foes, ball.owner.x, ball.owner.y, null);
    if (hunter && dist(hunter.x, hunter.y, ball.owner.x, ball.owner.y) < 15) {
      state.tackleTimer += dt;
      if (state.tackleTimer > 1.4) {
        if (state.chain > 0) events |= EVENT_CHAIN_BREAK;
        state.chain = 0;
        state.possession = teamOf(state, hunter);
        ball.owner = hunter;
        ball.lastTouch = null;
        state.tackleTimer = 0;
        say(state, `Direbut! ${hunter.name.split(' ')[0]} merebut bola.`);
      }
    } else {
      state.tackleTimer = 0;
    }
  }

  // --- ball: dribble, flight, wind, bounce, trail ---
  if (ball.owner) {
    ball.x = ball.owner.x;
    ball.y = ball.owner.y;
    ball.z = 0;
    ball.trail.push({ x: ball.x, y: ball.y, z: 0 });
  } else {
    ball.freeTime += dt;
    ball.vx += state.wind.x * dt * (ball.z > 0 ? 1 : 0.25);
    ball.vy += state.wind.y * dt * (ball.z > 0 ? 1 : 0.25);
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    if (ball.z > 0 || ball.vz !== 0) {
      ball.z += ball.vz * dt;
      ball.vz -= 520 * dt;
      if (ball.z <= 0) {
        ball.z = 0;
        if (Math.abs(ball.vz) > 60) ball.vz = -ball.vz * 0.45;
        else ball.vz = 0;
      }
    }
    const friction = state.weather === 'rain' ? 0.55 : 0.4;
    ball.vx *= 1 - friction * dt;
    ball.vy *= 1 - friction * dt;
    // A pass settles at its target's feet instead of rolling away.
    if (ball.passTarget) {
      const dTarget = dist(ball.x, ball.y, ball.passTarget.x, ball.passTarget.y);
      if (dTarget < 80) {
        ball.vx *= 1 - 2.2 * dt;
        ball.vy *= 1 - 2.2 * dt;
      }
    }
    ball.trail.push({ x: ball.x, y: ball.y, z: ball.z });
  }
  const trailMax = 8 + Math.min(state.chain, 9) * 2;
  while (ball.trail.length > trailMax) ball.trail.shift();

  // --- loose ball: first player to it owns it ---
  // The player who just kicked it cannot take it straight back. The intended
  // receiver traps the pass cleanly from further out, even while it is still
  // in the air; anyone else must meet a ball on the ground.
  if (!ball.owner) {
    for (const p of allPlayers) {
      if (p === ball.lastTouch && ball.freeTime < 0.35) continue;
      const pTeam = teamOf(state, p);
      // A fresh pass leaves the foot cleanly: opponents cannot cut it in
      // its first 0.15 s.
      if (ball.passTeam >= 0 && ball.freeTime < 0.15 && pTeam !== ball.passTeam) continue;
      const isTarget = p === ball.passTarget;
      const catchR = isTarget ? 30 : 17;
      const catchZ = isTarget ? 80 : 24;
      if (ball.z >= catchZ) continue;
      if (dist(p.x, p.y, ball.x, ball.y) < catchR) {
        if (ball.shot) {
          // Keeper save: a keeper close to a shot smothers it.
          if (p.role === 'GK' || state.rng() < 0.5) {
            ball.owner = p;
            ball.vx = 0;
            ball.vy = 0;
            ball.vz = 0;
            ball.z = 0;
            ball.shot = false;
            ball.passTeam = -1;
            ball.passTarget = null;
            if (state.chain > 0) {
              state.chain = 0;
              events |= EVENT_CHAIN_BREAK;
            }
            if (p.role === 'GK') {
              state.saves += 1;
              events |= EVENT_SAVE;
              say(state, `PENYELAMATAN! Kiper ${p.name.split(' ')[0]} menangkap bola.`);
            }
            state.possession = pTeam;
            break;
          }
        }
        if (ball.passTeam === pTeam) {
          // Teammate takes the pass: the chain grows by one link.
          state.chain += 1;
          state.longestChain = Math.max(state.longestChain, state.chain);
          state.passes += 1;
          state.possession = pTeam;
          say(state, `Rantai x${state.chain} — operan beruntun!`);
          events |= EVENT_PASS;
        } else {
          // Interception: the chain snaps.
          if (state.chain > 0) {
            events |= EVENT_CHAIN_BREAK;
            say(state, 'Rantai putus! Bola direbut lawan.');
          }
          state.chain = 0;
          state.possession = pTeam;
        }
        ball.owner = p;
        ball.vx = 0;
        ball.vy = 0;
        ball.vz = 0;
        ball.z = 0;
        ball.shot = false;
        ball.passTeam = -1;
        ball.passTarget = null;
        break;
      }
    }
  }

  // --- goals, goal kicks, side bounces ---
  if (!ball.owner) {
    if (ball.x <= PITCH.x || ball.x >= PITCH.x + PITCH.w) {
      const inMouth = Math.abs(ball.y - GOAL_CY) < GOAL_HALF;
      if (inMouth && ball.z < 55) {
        const team = ball.x <= PITCH.x ? 1 : 0;
        return events | goalScored(state, team);
      }
      // Wide of the goal: goal kick to the defending keeper.
      const defending = ball.x <= PITCH.x ? 0 : 1;
      const keeper = (defending === 0 ? home : away)[0];
      ball.owner = keeper;
      ball.x = keeper.x;
      ball.y = keeper.y;
      ball.z = 0;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      ball.shot = false;
      ball.passTeam = -1;
      if (state.chain > 0) {
        state.chain = 0;
        events |= EVENT_CHAIN_BREAK;
      }
      state.possession = defending;
      say(state, 'Tendangan gawang. Rantai putus.');
    }
    if (ball.y <= PITCH.y || ball.y >= PITCH.y + PITCH.h) {
      ball.vy *= -0.55;
      ball.y = clamp(ball.y, PITCH.y + 2, PITCH.y + PITCH.h - 2);
    }
  }

  // --- control follows the ball when our team has it ---
  if (state.possession === 0 && (!ball.owner || teamOf(state, ball.owner) === 0)) {
    state.controlled = nearestOutfield(home, ball.x, ball.y);
  } else if (state.possession === 1) {
    state.controlled = nearestOutfield(home, ball.x, ball.y);
  }

  return events;
}

/** Human-readable clock: one real second is one match minute. */
export function clockText(time) {
  const m = Math.floor(time);
  const s = Math.floor((time - m) * 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** Current ball speed in km/h for the HUD (0 when dribbled). */
export function currentBallKmh(state) {
  const b = state.ball;
  if (b.owner) return 0;
  return ballKmh(Math.hypot(b.vx, b.vy));
}
