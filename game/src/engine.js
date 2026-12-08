// engine.js — the match simulation. Pure logic, no DOM, no canvas: Node can import
// it and play-test a whole match. The twist: CHAIN — every consecutive pass by
// one team raises the chain (x1, x2, x3...), speeds the ball up, and multiplies
// the value of the next goal: a goal is worth GOL x RANTAI points. Losing the
// ball or letting it out of play breaks the chain.
import { makeRng } from './rng.js';
import { TEAMS, buildSquad } from './teams.js';

export const PITCH = { x: 60, y: 100, w: 1160, h: 540 };
export const GOAL_HALF = 78; // half-height of the goal mouth, in px
export const GOAL_DEPTH = 30;
export const MATCH_MINUTES = 90;
export const CUP_MINUTES = 45;
export const CENTER = { x: PITCH.x + PITCH.w / 2, y: PITCH.y + PITCH.h / 2 };
export const WEATHERS = [
  { name: 'Cerah', wind: { x: 0, y: 0 }, windLabel: 'Tenang', rain: false },
  { name: 'Berangin', wind: { x: 55, y: -18 }, windLabel: 'Timur Laut 55', rain: false },
  { name: 'Hujan', wind: { x: -25, y: 30 }, windLabel: 'Barat Daya 30', rain: true },
  { name: 'Angin Kencang', wind: { x: -80, y: 12 }, windLabel: 'Barat 80', rain: false },
];

export const CUP_ROUNDS = ['Perempat Final', 'Semifinal', 'Final'];

export const GOAL_VALUE_CAP = 8; // a goal is worth at most GOL x8, however long the chain

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}
function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Create a fresh match. `mode`: 'exhibition' | 'cup' | 'penalty'. */
export function createMatch(homeIdx, awayIdx, opts = {}) {
  const seed = opts.seed ?? 20261207;
  const rng = makeRng(seed);
  const mode = opts.mode ?? 'exhibition';
  const weather = opts.weather ?? rng.pick(WEATHERS);
  const night = opts.night ?? rng.chance(0.3);
  const state = {
    mode,
    seed,
    rng,
    home: TEAMS[homeIdx],
    away: TEAMS[awayIdx],
    homePlayers: buildSquad(TEAMS[homeIdx], true, rng),
    awayPlayers: buildSquad(TEAMS[awayIdx], false, rng),
    ball: { x: CENTER.x, y: CENTER.y, vx: 0, vy: 0, z: 0, vz: 0, owner: null, flight: null, lastTouch: 'home', saveRolled: false },
    goals: { home: 0, away: 0 },
    points: { home: 0, away: 0 },
    chain: 0,
    chainTeam: null,
    clock: 0,
    duration: opts.duration ?? (mode === 'cup' ? CUP_MINUTES : MATCH_MINUTES),
    phase: 'kickoff',
    phaseT: 0,
    weather: weather.name,
    wind: weather.wind,
    windLabel: weather.windLabel,
    rain: weather.rain,
    night,
    commentary: [`Kick-off! ${TEAMS[homeIdx].name} vs ${TEAMS[awayIdx].name}.`],
    events: [],
    controlled: 9, // index into homePlayers: a forward, near the ball at kickoff
    goalBanner: null,
    kickoffTeam: 'home',
    firstTo: mode === 'exhibition' ? 3 : null,
    stats: { passes: 0, shots: 0, saves: 0, turnovers: 0, topChain: 0 },
    cup: opts.cup ?? null,
    shootout: mode === 'penalty' ? createShootoutState(rng) : null,
    winner: null,
    scorers: [],
  };
  placePlayers(state);
  resetKickoff(state, 'home');
  return state;
}

export function placePlayers(state) {
  for (const p of [...state.homePlayers, ...state.awayPlayers]) {
    const u = p.home ? p.u : 1 - p.u;
    p.x = PITCH.x + u * PITCH.w;
    p.y = PITCH.y + p.v * PITCH.h;
    p.vx = 0;
    p.vy = 0;
    p.hasBall = false;
    p.stamina = 100;
  }
}

export function resetKickoff(state, team) {
  placePlayers(state);
  state.ball.x = CENTER.x;
  state.ball.y = CENTER.y;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.z = 0;
  state.ball.vz = 0;
  state.ball.flight = null;
  state.ball.saveRolled = false;
  const kickers = team === 'home' ? state.homePlayers : state.awayPlayers;
  const kicker = kickers[9];
  kicker.x = CENTER.x - (team === 'home' ? 14 : -14);
  kicker.y = CENTER.y;
  state.ball.owner = kicker;
  kicker.hasBall = true;
  state.ball.lastTouch = team;
  state.kickoffTeam = team;
  state.phase = 'kickoff';
  state.phaseT = 0;
  state.goalBanner = null;
  state.controlled = team === 'home' ? 9 : state.controlled;
}

function say(state, text) {
  state.commentary.push(text);
  if (state.commentary.length > 4) state.commentary.shift();
}

function speedOf(p) {
  return (150 + p.pace * 1.1) * (0.65 + 0.35 * (p.stamina / 100));
}

function nearestPlayer(players, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function teamPlayers(state, team) {
  return team === 'home' ? state.homePlayers : state.awayPlayers;
}

function otherTeam(team) {
  return team === 'home' ? 'away' : 'home';
}

/** Choose the best pass target: a teammate ahead in the given direction. */
export function choosePassTarget(state, passer, dirX, dirY) {
  const mates = teamPlayers(state, passer.team).filter((p) => p !== passer);
  let best = null;
  let bestScore = -Infinity;
  for (const m of mates) {
    const dx = m.x - passer.x;
    const dy = m.y - passer.y;
    const d = Math.hypot(dx, dy) || 1;
    const align = (dx * dirX + dy * dirY) / d; // 1 = straight ahead
    const openness = 60 / (1 + nearestOpponentDist(state, m));
    const score = align * 2 - d / 400 - openness;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

function nearestOpponentDist(state, player) {
  const foes = teamPlayers(state, otherTeam(player.team));
  let best = Infinity;
  for (const f of foes) best = Math.min(best, dist(f.x, f.y, player.x, player.y));
  return best;
}

/** Pass the ball from its owner toward a target teammate (or a point). */
export function doPass(state, targetX, targetY) {
  const ball = state.ball;
  if (!ball.owner) return false;
  const passer = ball.owner;
  let target = null;
  if (targetX !== undefined && targetY !== undefined) {
    target = nearestPlayer(teamPlayers(state, passer.team).filter((p) => p !== passer), targetX, targetY);
  } else {
    target = choosePassTarget(state, passer, passer.face, 0);
  }
  if (!target) return false;
  const dx0 = target.x - passer.x;
  const dy0 = target.y - passer.y;
  const d0 = Math.hypot(dx0, dy0) || 1;
  // Longer chains are riskier: the ball flies faster but wilder, so a long
  // chain can die on an off-target pass. Error grows with the chain.
  const errMag = Math.min(64, 8 + state.chain * 4);
  const errA = state.rng.range(0, Math.PI * 2);
  const aimX = target.x + Math.cos(errA) * state.rng.range(0, errMag);
  const aimY = target.y + Math.sin(errA) * state.rng.range(0, errMag);
  const dx = aimX - passer.x;
  const dy = aimY - passer.y;
  const d = Math.hypot(dx, dy) || 1;
  // CHAIN speeds the ball: +12% per link, capped at +120%.
  const boost = 1 + Math.min(1.2, 0.12 * state.chain);
  const speed = Math.min(920, 430 * boost);
  ball.owner = null;
  passer.hasBall = false;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.z = 0;
  ball.vz = 0;
  ball.flight = { team: passer.team, target, from: passer, startedAt: state.clock };
  ball.lastTouch = passer.team;
  state.events.push({ type: 'pass' });
  return true;
}

/** Shoot at the opponent goal. A shot rises (z arc) and flies faster with chain. */
export function doShoot(state) {
  const ball = state.ball;
  if (!ball.owner) return false;
  const shooter = ball.owner;
  const attackingRight = shooter.team === 'home';
  const goalX = attackingRight ? PITCH.x + PITCH.w : PITCH.x;
  const goalY = CENTER.y + (state.rng.range(-1, 1) * GOAL_HALF * 0.6);
  const dx = goalX - shooter.x;
  const dy = goalY - shooter.y;
  const d = Math.hypot(dx, dy) || 1;
  const boost = 1 + Math.min(1.0, 0.1 * state.chain);
  const speed = Math.min(980, 640 * boost);
  ball.owner = null;
  shooter.hasBall = false;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.z = 1;
  ball.vz = 260;
  ball.flight = { team: shooter.team, target: null, from: shooter, shot: true };
  ball.lastTouch = shooter.team;
  ball.saveRolled = false;
  state.stats.shots++;
  state.events.push({ type: 'kick' });
  return true;
}

function receiveBall(state, player, viaPass) {
  const ball = state.ball;
  ball.owner = player;
  player.hasBall = true;
  ball.vx = 0;
  ball.vy = 0;
  ball.z = 0;
  ball.vz = 0;
  ball.flight = null;
  ball.lastTouch = player.team;
  if (viaPass) {
    // Only a completed pass to its intended target extends the chain.
    if (state.chainTeam === player.team) {
      state.chain += 1;
    } else {
      state.chain = 1;
      state.chainTeam = player.team;
    }
    state.stats.topChain = Math.max(state.stats.topChain, state.chain);
    state.stats.passes++;
    if (state.chain >= 3) {
      say(state, `Rantai operan x${state.chain}! ${player.name} menjaga bola tetap hidup.`);
    }
  } else if (state.chainTeam !== null && state.chainTeam !== player.team) {
    // A loose ball picked up by the other team ends the chain without a pass.
    state.chain = 0;
    state.chainTeam = null;
  }
}

function breakChain(state, why) {
  if (state.chain > 0) {
    say(state, `Rantai x${state.chain} putus — ${why}.`);
    state.events.push({ type: 'turnover' });
    state.stats.turnovers++;
  }
  state.chain = 0;
  state.chainTeam = null;
}

function awardGoal(state, team) {
  const value = Math.min(GOAL_VALUE_CAP, Math.max(1, state.chain));
  state.goals[team]++;
  state.points[team] += value;
  const scorer = state.ball.lastTouch === team ? state.ball.flight?.from?.name : null;
  state.scorers.push({ team, value, chain: state.chain, minute: Math.floor(state.clock) + 1, scorer });
  state.goalBanner = {
    team,
    value,
    chain: state.chain,
    text: value > 1 ? `GOOOL! +${value} POIN — RANTAI x${state.chain}` : 'GOOOL!',
  };
  say(state, `GOL ${state[team].name}! ${value > 1 ? `Rantai x${state.chain} melipatgandakan gol jadi +${value} poin!` : 'Skor bertambah 1 poin.'}`);
  state.events.push({ type: 'goal' });
  state.chain = 0;
  state.chainTeam = null;
  state.phase = 'goal';
  state.phaseT = 0;
}

function giveThrowIn(state, team, x, y) {
  const ball = state.ball;
  ball.vx = 0;
  ball.vy = 0;
  ball.z = 0;
  ball.vz = 0;
  ball.flight = null;
  ball.x = clamp(x, PITCH.x + 20, PITCH.x + PITCH.w - 20);
  ball.y = clamp(y, PITCH.y + 20, PITCH.y + PITCH.h - 20);
  const taker = nearestPlayer(teamPlayers(state, team), ball.x, ball.y);
  taker.x = ball.x;
  taker.y = ball.y;
  ball.owner = taker;
  taker.hasBall = true;
  ball.lastTouch = team;
  say(state, `Bola keluar — lemparan ke dalam untuk ${state[team].name}.`);
}

function keeperSaveRoll(state) {
  const ball = state.ball;
  const defending = ball.vx > 0 ? 'away' : 'home'; // ball flying right: away defends
  const keeper = teamPlayers(state, defending)[0];
  const shotPower = Math.hypot(ball.vx, ball.vy);
  if (shotPower < 500) return false;
  const saveProb = clamp(0.2 + (keeper.skill - 78) * 0.006 - state.chain * 0.012, 0.05, 0.5);
  if (state.rng.chance(saveProb)) {
    ball.owner = keeper;
    keeper.hasBall = true;
    ball.vx = 0;
    ball.vy = 0;
    ball.z = 0;
    ball.vz = 0;
    ball.flight = null;
    state.stats.saves++;
    breakChain(state, 'kiper menangkap tembakan');
    say(state, `Penyelamatan gemilang ${keeper.name}!`);
    state.events.push({ type: 'save' });
    return true;
  }
  return false;
}

function stepBall(state, dt) {
  const ball = state.ball;
  if (ball.owner) {
    const o = ball.owner;
    ball.x = o.x + o.face * 12;
    ball.y = o.y + 6;
    ball.z = 0;
    return;
  }
  // Wind pushes a free ball; rain makes the pitch heavier.
  const friction = state.rain ? 0.55 : 0.35;
  ball.vx += state.wind.x * dt * 0.35;
  ball.vy += state.wind.y * dt * 0.35;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const decay = Math.exp(-friction * dt);
  ball.vx *= decay;
  ball.vy *= decay;
  if (ball.z > 0 || ball.vz > 0) {
    ball.vz -= 900 * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = Math.abs(ball.vz) > 120 ? -ball.vz * 0.35 : 0;
      if (Math.abs(ball.vz) > 0) state.events.push({ type: 'bounce' });
    }
  }
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed < 12 && !ball.flight) {
    ball.vx = 0;
    ball.vy = 0;
  }

  // Goal-line crossing (only a free ball can score). Outside the mouth it is out.
  const inMouth = Math.abs(ball.y - CENTER.y) < GOAL_HALF;
  if (ball.x <= PITCH.x && ball.vx < 0) {
    if (inMouth && ball.z < 26) {
      awardGoal(state, 'away');
      return;
    }
    breakChain(state, 'bola keluar lapangan');
    giveThrowIn(state, otherTeam(ball.lastTouch), PITCH.x + 60, ball.y);
    return;
  }
  if (ball.x >= PITCH.x + PITCH.w && ball.vx > 0) {
    if (inMouth && ball.z < 26) {
      awardGoal(state, 'home');
      return;
    }
    breakChain(state, 'bola keluar lapangan');
    giveThrowIn(state, otherTeam(ball.lastTouch), PITCH.x + PITCH.w - 60, ball.y);
    return;
  }
  // Side lines: out of play, chain broken, throw-in.
  if (ball.y <= PITCH.y || ball.y >= PITCH.y + PITCH.h) {
    breakChain(state, 'bola keluar lapangan');
    giveThrowIn(state, otherTeam(ball.lastTouch), ball.x, ball.y <= PITCH.y ? PITCH.y + 60 : PITCH.y + PITCH.h - 60);
    return;
  }

  // Keeper save roll on a shot near the goal.
  if (ball.flight?.shot && !ball.saveRolled) {
    const nearRight = ball.x > PITCH.x + PITCH.w - 150 && ball.vx > 0;
    const nearLeft = ball.x < PITCH.x + 150 && ball.vx < 0;
    if (nearRight || nearLeft) {
      ball.saveRolled = true;
      if (keeperSaveRoll(state)) return;
    }
  }

  // Flight: a pass finds its receiver, or an opponent cuts it out.
  if (ball.flight) {
    const flight = ball.flight;
    const mates = teamPlayers(state, flight.team);
    const foes = teamPlayers(state, otherTeam(flight.team));
    let receiver = null;
    let receiverD = Infinity;
    for (const m of mates) {
      if (m === flight.from) continue;
      const d = dist(m.x, m.y, ball.x, ball.y);
      if (d < receiverD) {
        receiverD = d;
        receiver = m;
      }
    }
    let interceptor = null;
    let interD = Infinity;
    for (const f of foes) {
      const d = dist(f.x, f.y, ball.x, ball.y);
      if (d < interD) {
        interD = d;
        interceptor = f;
      }
    }
    if (flight.shot) {
      // A shot is only received if it dies down; otherwise it flies on.
      if (speed < 60 && receiverD < 40) receiveBall(state, receiver, false);
      return;
    }
    if (receiverD < 26) {
      if (receiver === flight.target) {
        receiveBall(state, receiver, true);
      } else {
        // The pass missed its man: possession stays, but the chain breaks.
        breakChain(state, 'operan tidak sampai ke tujuan');
        receiveBall(state, receiver, false);
        say(state, `${receiver.name} menyambut operan liar itu.`);
      }
      return;
    }
    if (interD < 30 && speed > 40) {
      ball.flight = null;
      ball.owner = interceptor;
      interceptor.hasBall = true;
      ball.vx = 0;
      ball.vy = 0;
      ball.lastTouch = interceptor.team;
      breakChain(state, `${interceptor.name} memotong operan`);
      say(state, `${interceptor.name} memotong operan!`);
      return;
    }
    // Pass died without a receiver: nearest player picks it up loose.
    if (speed < 25) {
      ball.flight = null;
      const all = [...mates, ...foes];
      const near = nearestPlayer(all, ball.x, ball.y);
      if (near && dist(near.x, near.y, ball.x, ball.y) < 46) {
        if (near.team !== flight.team) breakChain(state, 'operan mati di tengah jalan');
        receiveBall(state, near, false);
      }
    }
  } else if (!ball.owner && speed < 25) {
    // Loose ball: the closest player traps it.
    const all = [...state.homePlayers, ...state.awayPlayers];
    const near = nearestPlayer(all, ball.x, ball.y);
    if (near && dist(near.x, near.y, ball.x, ball.y) < 30) {
      receiveBall(state, near, false);
    }
  }
}

function aiMovePlayer(state, p, dt, hasBallTeam) {
  const ball = state.ball;
  const attackingRight = p.team === 'home';
  const goalX = attackingRight ? PITCH.x + PITCH.w : PITCH.x;
  const anchorU = p.home ? p.u : 1 - p.u;
  let tx = PITCH.x + anchorU * PITCH.w;
  let ty = PITCH.y + p.v * PITCH.h;
  const ballPull = 0.3;
  tx = tx + (ball.x - tx) * ballPull;
  ty = ty + (ball.y - ty) * ballPull;
  let speedMul = 0.8;

  if (p.role === 'GK') {
    tx = attackingRight ? PITCH.x + 46 : PITCH.x + PITCH.w - 46;
    ty = clamp(ball.y, CENTER.y - 70, CENTER.y + 70);
    speedMul = 1.0;
  } else if (ball.flight && !ball.flight.shot && p.team === ball.flight.team) {
    // During a pass only the intended receiver runs onto the ball; the rest
    // hold their shape, so a pass finds its man instead of the nearest body.
    if (p === ball.flight.target) {
      tx = ball.x + ball.vx * 0.2;
      ty = ball.y + ball.vy * 0.2;
      speedMul = 1.0;
    } else {
      tx = PITCH.x + anchorU * PITCH.w + (attackingRight ? 30 : -30);
      ty = PITCH.y + p.v * PITCH.h;
      speedMul = 0.5;
    }
  } else if (ball.owner === p) {
    // Dribble toward goal, veering away from the nearest foe.
    const foes = teamPlayers(state, otherTeam(p.team));
    const foe = nearestPlayer(foes, p.x, p.y);
    tx = goalX;
    ty = p.y + (foe && foe.y > p.y ? -70 : 70);
    speedMul = 0.62;
    // AI shoots when close, passes when crowded.
    const dGoal = Math.abs(goalX - p.x);
    if (dGoal < 320 && state.rng.chance(0.035)) {
      doShoot(state);
      return;
    }
    if (foe && dist(foe.x, foe.y, p.x, p.y) < 90 && state.rng.chance(0.05)) {
      doPass(state);
      return;
    }
  } else if (ball.owner && ball.owner.team === p.team) {
    // Support the carrier: spread out, stay onside-ish.
    tx = PITCH.x + anchorU * PITCH.w + (attackingRight ? 40 : -40);
    ty = PITCH.y + p.v * PITCH.h;
    speedMul = 0.55;
  } else if (!ball.owner || ball.owner.team !== p.team) {
    // Defend: the two closest press the ball (or cut a pass lane), the rest hold shape.
    const mates = teamPlayers(state, p.team);
    const sorted = [...mates].sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
    if (sorted[0] === p || sorted[1] === p) {
      if (ball.flight && !ball.flight.shot) {
        // Cut the pass: run at where the ball is going, not where it is.
        tx = ball.x + ball.vx * 0.25;
        ty = ball.y + ball.vy * 0.25;
      } else {
        tx = ball.x;
        ty = ball.y;
      }
      speedMul = 0.97;
    }
  }
  moveToward(p, tx, ty, speedOf(p) * speedMul, dt);
  if (p.role !== 'GK') p.face = attackingRight ? 1 : -1;
}

function moveToward(p, tx, ty, speed, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) {
    p.vx = 0;
    p.vy = 0;
    return;
  }
  const s = Math.min(speed, (d / dt) * 0.9);
  p.vx = (dx / d) * s;
  p.vy = (dy / d) * s;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  const moving = Math.hypot(p.vx, p.vy) > 120;
  p.stamina = clamp(p.stamina + (moving ? -2.2 : 4.5) * dt, 8, 100);
}

function separatePlayers(state) {
  const all = [...state.homePlayers, ...state.awayPlayers];
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i];
      const b = all[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < 26) {
        const push = (26 - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
  for (const p of all) {
    p.x = clamp(p.x, PITCH.x + 8, PITCH.x + PITCH.w - 8);
    p.y = clamp(p.y, PITCH.y + 8, PITCH.y + PITCH.h - 8);
  }
}

function updateControlled(state, input, dt) {
  const p = state.homePlayers[state.controlled];
  if (!p) return;
  // Switch control to the home player nearest the ball when we don't have it.
  if (!state.ball.owner || state.ball.owner.team !== 'home') {
    const near = nearestPlayer(state.homePlayers.filter((q) => q.role !== 'GK'), state.ball.x, state.ball.y);
    if (near) state.controlled = state.homePlayers.indexOf(near);
  }
  const me = state.homePlayers[state.controlled];
  const mx = input.move?.x ?? 0;
  const my = input.move?.y ?? 0;
  if (mx !== 0 || my !== 0) {
    const len = Math.hypot(mx, my) || 1;
    const s = speedOf(me);
    me.x += (mx / len) * s * dt;
    me.y += (my / len) * s * dt;
    me.face = mx !== 0 ? Math.sign(mx) : me.face;
    me.stamina = clamp(me.stamina - 2.2 * dt, 8, 100);
    me.x = clamp(me.x, PITCH.x + 8, PITCH.x + PITCH.w - 8);
    me.y = clamp(me.y, PITCH.y + 8, PITCH.y + PITCH.h - 8);
  } else {
    me.stamina = clamp(me.stamina + 4.5 * dt, 8, 100);
  }
  if (input.pass && state.ball.owner === me) {
    if (input.passPoint) doPass(state, input.passPoint.x, input.passPoint.y);
    else doPass(state);
  }
  if (input.shoot && state.ball.owner === me) {
    doShoot(state);
  }
}

/** A defender tight on the ball carrier can win it back: tackling is how
 * possession changes without a pass, and a tackle breaks the chain. */
function tackleCheck(state) {
  const ball = state.ball;
  if (!ball.owner || state.phase !== 'play') return;
  const carrier = ball.owner;
  const foes = teamPlayers(state, otherTeam(carrier.team));
  for (const foe of foes) {
    if (foe.role === 'GK') continue;
    if (dist(foe.x, foe.y, carrier.x, carrier.y) < 18 && state.rng.chance(0.008)) {
      carrier.hasBall = false;
      ball.owner = foe;
      foe.hasBall = true;
      ball.lastTouch = foe.team;
      breakChain(state, `${foe.name} merebut bola`);
      say(state, `${foe.name} merebut bola dari ${carrier.name}!`);
      return;
    }
  }
}

/** Advance the match by dt seconds of real time. `input` is the user's control. */
export function stepMatch(state, dt, input = {}) {
  if (state.phase === 'fulltime') return;
  if (state.mode === 'penalty') {
    stepShootout(state, dt, input);
    return;
  }
  state.phaseT += dt;
  if (state.phase === 'kickoff') {
    if (state.phaseT >= 0.9) {
      state.phase = 'play';
      state.phaseT = 0;
      state.events.push({ type: 'whistle' });
    }
    return;
  }
  if (state.phase === 'goal') {
    if (state.phaseT >= 2.6) {
      // The team that conceded kicks off.
      resetKickoff(state, otherTeam(state.ball.lastTouch));
    }
    return;
  }
  // phase === 'play'
  state.clock += dt; // 1 real second = 1 match minute
  updateControlled(state, input, dt);
  const all = [...state.homePlayers, ...state.awayPlayers];
  for (const p of all) {
    if (p === state.homePlayers[state.controlled]) continue;
    aiMovePlayer(state, p, dt, state.ball.owner?.team ?? null);
  }
  separatePlayers(state);
  stepBall(state, dt);
  tackleCheck(state);

  // Match can end: full time, or first-to-3 in Exhibition.
  const firstToReached = state.firstTo !== null && (state.goals.home >= state.firstTo || state.goals.away >= state.firstTo);
  if (state.clock >= state.duration || firstToReached) {
    endMatch(state, firstToReached ? 'first-to-3' : 'fulltime');
  }
}

function endMatch(state, reason) {
  state.phase = 'fulltime';
  state.phaseT = 0;
  state.clock = Math.min(state.clock, state.duration);
  const h = state.points.home;
  const a = state.points.away;
  state.winner = h === a ? 'draw' : h > a ? 'home' : 'away';
  say(state, reason === 'first-to-3'
    ? `Tiga gol pertama! ${state[state.winner].name} memenangkan laga.`
    : `Peluit panjang! ${state.winner === 'draw' ? 'Laga berakhir imbang.' : `${state[state.winner].name} memenangkan laga.`}`);
  state.events.push({ type: 'whistle', times: 3 });
}

// ---- Penalty shootout -------------------------------------------------------

function createShootoutState(rng) {
  return {
    homeKicks: 0,
    awayKicks: 0,
    homeGoals: 0,
    awayGoals: 0,
    turn: 'home', // who shoots now
    phase: 'aim', // aim | flight | result | done
    phaseT: 0,
    aim: { col: 1, row: 1 }, // 3x3 grid over the goal mouth
    keeperDive: { col: 1, row: 1 },
    lastResult: null,
    winner: null,
    round: 1,
  };
}

/** One kick: aim cell vs keeper dive cell; same cell usually saved. */
function resolveKick(state) {
  const s = state.shootout;
  const same = s.aim.col === s.keeperDive.col && s.aim.row === s.keeperDive.row;
  const scored = !same || state.rng.chance(0.22);
  if (s.turn === 'home') {
    s.homeKicks++;
    if (scored) s.homeGoals++;
  } else {
    s.awayKicks++;
    if (scored) s.awayGoals++;
  }
  s.lastResult = { turn: s.turn, scored, aim: { ...s.aim }, dive: { ...s.keeperDive } };
  say(state, scored
    ? `Penalti ${s.turn === 'home' ? state.home.name : state.away.name}: GOL!`
    : `Penalti ${s.turn === 'home' ? state.home.name : state.away.name}: GAGAL — kiper membaca arahnya!`);
  state.events.push({ type: scored ? 'goal' : 'save' });
  const decided = shootoutDecided(s);
  if (decided) {
    s.winner = decided;
    state.winner = decided;
    state.phase = 'fulltime';
    state.phaseT = 0;
    say(state, `${state[decided].name} memenangkan adu penalti ${s.homeGoals}-${s.awayGoals}!`);
    state.events.push({ type: 'whistle', times: 3 });
  }
}

function shootoutDecided(s) {
  const hLeft = 5 - s.homeKicks;
  const aLeft = 5 - s.awayKicks;
  if (s.homeKicks >= 5 && s.awayKicks >= 5) {
    if (s.homeGoals !== s.awayGoals) return s.homeGoals > s.awayGoals ? 'home' : 'away';
    return null; // sudden death continues
  }
  if (s.homeGoals > s.awayGoals + aLeft) return 'home';
  if (s.awayGoals > s.homeGoals + hLeft) return 'away';
  return null;
}

function stepShootout(state, dt, input) {
  const s = state.shootout;
  if (!s || s.phase === 'done' || state.phase === 'fulltime') return;
  s.phaseT += dt;
  if (s.phase === 'aim') {
    if (s.turn === 'home') {
      // User aims with arrows/mouse, confirms with Space or click.
      if (input.aim) {
        s.aim.col = clamp(input.aim.col, 0, 2);
        s.aim.row = clamp(input.aim.row, 0, 2);
      }
      if (input.confirm) {
        // Keeper dives: weighted toward the corners.
        s.keeperDive = {
          col: state.rng.pick([0, 0, 1, 2, 2]),
          row: state.rng.pick([0, 0, 1, 1, 2]),
        };
        s.phase = 'flight';
        s.phaseT = 0;
        state.events.push({ type: 'kick' });
      }
    } else {
      // AI shoots; the user dives with the keeper.
      s.aim = { col: state.rng.int(0, 2), row: state.rng.int(0, 2) };
      if (input.aim) {
        s.keeperDive.col = clamp(input.aim.col, 0, 2);
        s.keeperDive.row = clamp(input.aim.row, 0, 2);
      }
      if (input.confirm || s.phaseT > 4) {
        s.phase = 'flight';
        s.phaseT = 0;
        state.events.push({ type: 'kick' });
      }
    }
    return;
  }
  if (s.phase === 'flight') {
    if (s.phaseT >= 0.7) {
      resolveKick(state);
      if (state.phase === 'fulltime') {
        s.phase = 'done';
        return;
      }
      s.phase = 'result';
      s.phaseT = 0;
    }
    return;
  }
  if (s.phase === 'result') {
    if (s.phaseT >= 1.4) {
      s.turn = s.turn === 'home' ? 'away' : 'home';
      if (s.turn === 'home') s.round++;
      s.phase = 'aim';
      s.phaseT = 0;
      s.aim = { col: 1, row: 1 };
      s.keeperDive = { col: 1, row: 1 };
    }
  }
}

// ---- Piala Nusantara (knockout cup) ----------------------------------------

/** 8-team single-elimination bracket; the user's team plays every round. */
export function createCup(userTeamIdx, rng) {
  const others = TEAMS.map((_, i) => i).filter((i) => i !== userTeamIdx);
  // Shuffle the others, keep 7: an 8-team bracket with the user in slot 0.
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [others[i], others[j]] = [others[j], others[i]];
  }
  const bracket = [userTeamIdx, ...others.slice(0, 7)];
  return { bracket, round: 0, results: [], champion: null, userOut: false };
}

export function cupOpponent(cup) {
  // User is bracket[0]; opponent is the next team in the current round's pairing.
  const roundSize = 8 >> cup.round;
  const pairBase = 0;
  return cup.bracket[pairBase + 1];
}

export function simulateCupMatch(rng, aIdx, bIdx) {
  const a = TEAMS[aIdx];
  const b = TEAMS[bIdx];
  const aGoals = Math.max(0, Math.round((a.attack - b.defense) / 22 + rng.range(0, 3)));
  const bGoals = Math.max(0, Math.round((b.attack - a.defense) / 22 + rng.range(0, 3)));
  if (aGoals === bGoals) return { a: aGoals + 1, b: bGoals, penalties: true };
  return { a: aGoals, b: bGoals, penalties: false };
}

/** After a cup match ends: advance the bracket, or end the cup run. */
export function advanceCup(state) {
  const cup = state.cup;
  if (!cup) return null;
  const userWon = state.winner === 'home';
  cup.results.push({
    round: CUP_ROUNDS[cup.round],
    home: state.home.name,
    away: state.away.name,
    goals: { ...state.goals },
    points: { ...state.points },
    userWon,
  });
  if (!userWon) {
    cup.userOut = true;
    return 'out';
  }
  // Simulate the other ties of this round.
  const roundSize = 8 >> cup.round;
  const nextBracket = [cup.bracket[0]];
  for (let i = 2; i < roundSize; i += 2) {
    const r = simulateCupMatch(state.rng, cup.bracket[i], cup.bracket[i + 1]);
    nextBracket.push(r.a > r.b ? cup.bracket[i] : cup.bracket[i + 1]);
  }
  cup.bracket = nextBracket;
  cup.round++;
  if (cup.round >= CUP_ROUNDS.length) {
    cup.champion = cup.bracket[0];
    return 'champion';
  }
  return 'next';
}

// ---- Bot input for Node play-tests ------------------------------------------

/** Simple bot: chase the ball, pass when crowded, shoot when close. */
export function botInput(state) {
  const me = state.homePlayers[state.controlled];
  if (!me || state.phase !== 'play') return { move: { x: 0, y: 0 } };
  const ball = state.ball;
  const input = { move: { x: 0, y: 0 }, pass: false, shoot: false };
  const hasBall = ball.owner === me;
  if (hasBall) {
    const goalX = PITCH.x + PITCH.w;
    const dGoal = Math.abs(goalX - me.x);
    if (dGoal < 300) {
      input.shoot = true;
      return input;
    }
    const foe = nearestPlayer(state.awayPlayers, me.x, me.y);
    if (foe && dist(foe.x, foe.y, me.x, me.y) < 90) {
      input.pass = true;
      return input;
    }
    input.move = { x: 1, y: me.y > CENTER.y ? -0.3 : 0.3 };
    return input;
  }
  const dx = ball.x - me.x;
  const dy = ball.y - me.y;
  const d = Math.hypot(dx, dy) || 1;
  input.move = { x: dx / d, y: dy / d };
  return input;
}
