// shots.js — deterministic scenes for the four screenshots, driven by
// ?shot=1..4&seed=N. Each scene is built from the real match engine, frozen
// in place, so every screenshot is a true render of the game's own code.
import { createMatch, PITCH, CENTER, GOAL_HALF } from './engine.js';
import { TEAMS } from './teams.js';

/** Build the frozen scene for one screenshot. Returns { state, screen }. */
export function applyShot(shot, seed) {
  const s = seed ?? 7;
  if (shot === 1) {
    // Kick-off: full HUD, both teams in formation, ball at the centre spot.
    const state = createMatch(0, 1, { seed: s, weather: { name: 'Cerah', wind: { x: 0, y: 0 }, windLabel: 'Tenang', rain: false }, night: false });
    state.phase = 'play';
    state.phaseT = 0;
    state.clock = 0;
    return { state, screen: 'match' };
  }
  if (shot === 2) {
    // A long passing chain in full flow: CHAIN x5, ball mid-pass, rain + wind.
    const state = createMatch(0, 6, {
      seed: s,
      weather: { name: 'Hujan', wind: { x: -25, y: 30 }, windLabel: 'Barat Daya 30', rain: true },
      night: false,
    });
    state.phase = 'play';
    state.clock = 34;
    state.goals = { home: 1, away: 0 };
    state.points = { home: 2, away: 0 };
    state.chain = 5;
    state.chainTeam = 'home';
    state.stats.topChain = 5;
    state.stats.passes = 14;
    // Ball flying from a home midfielder toward a forward.
    const from = state.homePlayers[6];
    const to = state.homePlayers[10];
    from.x = 560;
    from.y = 300;
    to.x = 980;
    to.y = 260;
    state.ball.owner = null;
    state.ball.x = 780;
    state.ball.y = 278;
    state.ball.vx = 620;
    state.ball.vy = -40;
    state.ball.flight = { team: 'home', target: to, from, shot: false };
    state.ball.lastTouch = 'home';
    state.controlled = 10;
    state.commentary = [
      "34'  Operan berantai x5! Bola mengalir dari kaki ke kaki.",
      "33'  Angin barat daya mendorong bola ke kiri.",
      "32'  GOL Garuda Jakarta! Rantai x2 melipatgandakan gol jadi +2 poin!",
    ];
    return { state, screen: 'match' };
  }
  if (shot === 3) {
    // The goal moment: night match, GOOOL banner, a x4 chain just multiplied.
    const state = createMatch(0, 2, {
      seed: s,
      weather: { name: 'Berangin', wind: { x: 55, y: -18 }, windLabel: 'Timur Laut 55', rain: false },
      night: true,
    });
    state.phase = 'goal';
    state.phaseT = 0.6;
    state.clock = 67;
    state.goals = { home: 2, away: 1 };
    state.points = { home: 6, away: 1 };
    state.chain = 0;
    state.chainTeam = null;
    state.stats.topChain = 4;
    state.stats.passes = 31;
    state.stats.shots = 7;
    state.goalBanner = { team: 'home', value: 4, chain: 4, text: 'GOOOL! +4 POIN — RANTAI x4' };
    state.scorers = [
      { team: 'home', value: 2, chain: 2, minute: 23, scorer: 'Rizky Pratama' },
      { team: 'away', value: 1, chain: 0, minute: 41, scorer: 'Fajar Nugroho' },
      { team: 'home', value: 4, chain: 4, minute: 67, scorer: 'Dimas Wijaya' },
    ];
    state.ball.x = PITCH.x + PITCH.w - 12;
    state.ball.y = CENTER.y + 10;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.owner = null;
    state.commentary = [
      "67'  GOL Garuda Jakarta! Rantai x4 melipatgandakan gol jadi +4 poin!",
      "66'  Operan berantai x4! Dimas Wijaya menusuk ke kotak penalti.",
      "65'  Angin timur laut menambah kecepatan bola.",
    ];
    return { state, screen: 'match' };
  }
  // Shot 4: full time — the match can end, with the final score and stats.
  const state = createMatch(0, 3, {
    seed: s,
    weather: { name: 'Cerah', wind: { x: 0, y: 0 }, windLabel: 'Tenang', rain: false },
    night: false,
  });
  state.phase = 'fulltime';
  state.phaseT = 0;
  state.clock = 90;
  state.goals = { home: 3, away: 2 };
  state.points = { home: 7, away: 3 };
  state.winner = 'home';
  state.stats = { passes: 46, shots: 11, saves: 4, turnovers: 9, topChain: 6 };
  state.scorers = [
    { team: 'home', value: 1, chain: 0, minute: 12, scorer: 'Agus Santoso' },
    { team: 'away', value: 1, chain: 0, minute: 28, scorer: 'Budi Saputra' },
    { team: 'home', value: 3, chain: 3, minute: 55, scorer: 'Rizky Pratama' },
    { team: 'away', value: 2, chain: 2, minute: 71, scorer: 'Eko Hidayat' },
    { team: 'home', value: 3, chain: 3, minute: 84, scorer: 'Dimas Wijaya' },
  ];
  state.commentary = [
    "90'  Peluit panjang! Garuda Jakarta memenangkan laga.",
    "84'  GOL! Rantai x3 melipatgandakan gol jadi +3 poin!",
  ];
  return { state, screen: 'fulltime' };
}

export { TEAMS };
