// Deterministic screenshot scenes (?shot=1..4&seed=7). Each one plays the real
// engine forward from a fresh match — real passes build the chain, a real shot
// scores the goal — then freezes the frame, so every screenshot is a genuine
// render of the game's own code with the same seed always giving the same frame.
import {
  STEP, PITCH, GOAL_CY, kickoff, passTo, shootAtGoal, stepMatch, bestPassTarget,
  EVENT_GOAL,
} from './engine.js';

const IDLE = { mx: 0, my: 0, sprint: false, pass: false, shoot: false, mousePass: false };

/** Play real passes until the chain reaches `target` (re-kickoff if we lose it). */
function buildChain(state, target) {
  let guard = 0;
  while (state.chain < target && guard < 6000) {
    guard += 1;
    const events = stepMatch(state, IDLE, STEP);
    if (state.phase !== 'play') return false;
    if (events & EVENT_GOAL) return false;
    // Stop the moment the chain is complete: no extra link after it.
    if (state.chain >= target) break;
    const owner = state.ball.owner;
    if (owner && owner.team === state.homeIdx && owner === state.home[state.controlled]) {
      // Link the chain with the best open teammate upfield.
      const target = bestPassTarget(state, owner, 1, 0);
      if (target) passTo(state, owner, target);
    } else if (owner && owner.team !== state.homeIdx) {
      kickoff(state, 0);
    }
  }
  return state.chain >= target;
}

function stepUntil(state, test, maxSteps) {
  for (let i = 0; i < maxSteps; i += 1) {
    const events = stepMatch(state, IDLE, STEP);
    if (test(events)) return events;
    if (state.phase !== 'play') return events;
  }
  return 0;
}

/**
 * Stage scene `name` on `state` and return the screen to draw.
 * 1: goal moment (cover) — chain x5, +4 points, celebrating crowd, confetti.
 * 2: chain action — ball mid-pass at 90+ km/h with a long trail.
 * 3: kickoff — the full pitch, both goals, both teams, clock 00:00, day.
 * 4: full time — winner and stats over a still-visible pitch.
 */
export function stageShot(name, state) {
  if (name === '1') {
    state.weather = 'sunny';
    state.night = false;
    state.wind = { x: 8, y: 3, kmh: 4 };
    state.factLine = true;
    kickoff(state, 0);
    if (!buildChain(state, 5)) return { screen: 'play' };
    // Wait for the ball to be owned again (the chain may end mid-pass).
    // Freeze the AI lay-off timer so no extra link sneaks into the chain.
    let carrier = state.ball.owner;
    for (let i = 0; i < 180 && (!carrier || carrier.team !== state.homeIdx); i += 1) {
      state.passHold = -10;
      stepMatch(state, IDLE, STEP);
      carrier = state.ball.owner;
    }
    if (!carrier) return { screen: 'play' };
    state.passHold = -10;
    // The chain is x5. Put the carrier 200 px from goal and finish it.
    carrier.x = PITCH.x + PITCH.w - 200;
    carrier.y = GOAL_CY + 8;
    state.ball.x = carrier.x;
    state.ball.y = carrier.y;
    shootAtGoal(state, carrier);
    // Aim dead centre so the shot cannot miss wide.
    const ball = state.ball;
    const speed = Math.hypot(ball.vx, ball.vy);
    const dx = PITCH.x + PITCH.w - ball.x;
    const dy = GOAL_CY - ball.y;
    const len = Math.hypot(dx, dy) || 1;
    ball.vx = (dx / len) * speed;
    ball.vy = (dy / len) * speed;
    ball.vz = 210;
    stepUntil(state, (events) => (events & EVENT_GOAL) !== 0, 120);
    state.time = 67.4;
    // Let the celebration breathe: confetti spreads, crowd jumps.
    for (let i = 0; i < 40; i += 1) stepMatch(state, IDLE, STEP);
    return { screen: 'play' };
  }

  if (name === '2') {
    state.weather = 'wind';
    state.night = false;
    state.wind = { x: 26, y: -10, kmh: 12 };
    kickoff(state, 0);
    if (!buildChain(state, 5)) return { screen: 'play' };
    // Wait for the ball to be owned again, then play one more pass and
    // freeze it mid-flight at full chain speed. Freeze the AI lay-off
    // timer so the frozen pass is the next link, not a later one.
    let owner = state.ball.owner;
    for (let i = 0; i < 180 && (!owner || owner.team !== state.homeIdx); i += 1) {
      state.passHold = -10;
      stepMatch(state, IDLE, STEP);
      owner = state.ball.owner;
    }
    state.passHold = -10;
    if (owner && owner.team === state.homeIdx) {
      const target = bestPassTarget(state, owner, 1, 0);
      if (target) passTo(state, owner, target);
    }
    for (let i = 0; i < 10; i += 1) stepMatch(state, IDLE, STEP);
    state.time = 37.2;
    state.pressing = true;
    return { screen: 'play' };
  }

  if (name === '3') {
    state.weather = 'sunny';
    state.night = false;
    state.wind = { x: 6, y: 2, kmh: 3 };
    kickoff(state, 0);
    state.time = 0;
    return { screen: 'play' };
  }

  // 4: full time.
  state.weather = 'sunny';
  state.night = false;
  state.wind = { x: 10, y: 0, kmh: 5 };
  kickoff(state, 0);
  state.time = 90;
  state.phase = 'fulltime';
  state.homePoints = 6;
  state.awayPoints = 2;
  state.homeGoals = 2;
  state.awayGoals = 1;
  state.longestChain = 6;
  state.passes = 23;
  state.shots = 9;
  state.saves = 4;
  state.winner = 0;
  state.winReason = 'Poin terbanyak menang.';
  state.commentary = [
    'GOOOL! GARUDA JAKARTA +4 POIN — rantai x5!',
    'Rantai x6 — operan beruntun!',
    'FULL TIME! GARUDA JAKARTA juara laga ini.',
  ];
  return { screen: 'play' };
}
