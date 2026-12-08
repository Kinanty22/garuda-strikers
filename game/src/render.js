// render.js — everything the player sees, drawn on one 1280x720 canvas:
// the striped pitch with chalk lines, two goals, two teams in readable kits,
// the ball with its trail, the gold HUD (scoreboard, clock, CHAIN meter, wind,
// stamina), the commentary log, and the menu / cup / penalty / full-time screens.
import { PITCH, GOAL_HALF, GOAL_DEPTH, CENTER, CUP_ROUNDS } from './engine.js';
import { TEAMS } from './teams.js';

const TEAM_NAMES = TEAMS.map((t) => t.name);

export const W = 1280;
export const H = 720;

const GOLD = '#f5c542';
const GOLD_DARK = '#b8912a';
const INK = '#141414';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, s, x, y, size, color, weight = 'bold', align = 'center', font = 'Arial') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${font}, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
  const b = Math.min(255, Math.round((n & 255) * f));
  return `rgb(${r},${g},${b})`;
}

export function drawPitch(ctx, state) {
  const night = state.night;
  // Sky / stands backdrop above and below the pitch.
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  if (night) {
    bg.addColorStop(0, '#0b1526');
    bg.addColorStop(1, '#101d33');
  } else {
    bg.addColorStop(0, '#1c6b34');
    bg.addColorStop(1, '#14532a');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Crowd dots in the stands: vertical strips beside the pitch.
  ctx.save();
  for (let i = 0; i < 340; i++) {
    const left = i % 2 === 0;
    const x = left ? 8 + ((i * 37.3) % 40) : W - 48 + ((i * 41.7) % 40);
    const y = 110 + ((i * 53.7) % 510);
    const hue = (i * 47) % 360;
    ctx.fillStyle = `hsl(${hue}, 55%, ${night ? 42 : 58}%)`;
    ctx.fillRect(x, y, 4, 4);
  }
  ctx.restore();

  // Rain streaks.
  if (state.rain) {
    ctx.strokeStyle = 'rgba(200,220,255,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 90; i++) {
      const x = (i * 137.5 + (state.clock * 173) % 1280) % W;
      const y = (i * 89.3) % H;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 6, y + 14);
    }
    ctx.stroke();
  }

  // Mown stripes.
  const stripes = 10;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0
      ? (night ? '#1f7a37' : '#2fa04a')
      : (night ? '#1a6b30' : '#279140');
    ctx.fillRect(PITCH.x + (i * PITCH.w) / stripes, PITCH.y, PITCH.w / stripes, PITCH.h);
  }
  // Night floodlight glow.
  if (night) {
    const glow = ctx.createRadialGradient(CENTER.x, CENTER.y, 80, CENTER.x, CENTER.y, 700);
    glow.addColorStop(0, 'rgba(255,244,190,0.20)');
    glow.addColorStop(1, 'rgba(255,244,190,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  }

  // Chalk lines.
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  ctx.beginPath();
  ctx.moveTo(CENTER.x, PITCH.y);
  ctx.lineTo(CENTER.x, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(CENTER.x, CENTER.y, 80, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.arc(CENTER.x, CENTER.y, 5, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes and six-yard boxes, both ends.
  for (const left of [true, false]) {
    const x0 = left ? PITCH.x : PITCH.x + PITCH.w;
    const dir = left ? 1 : -1;
    ctx.strokeRect(Math.min(x0, x0 + dir * 150), CENTER.y - 170, 150, 340);
    ctx.strokeRect(Math.min(x0, x0 + dir * 60), CENTER.y - 100, 60, 200);
    ctx.beginPath();
    ctx.arc(x0 + dir * 105, CENTER.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Corner arcs.
  for (const [cx, cy] of [
    [PITCH.x, PITCH.y], [PITCH.x + PITCH.w, PITCH.y],
    [PITCH.x, PITCH.y + PITCH.h], [PITCH.x + PITCH.w, PITCH.y + PITCH.h],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 14, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawGoal(ctx, true, state);
  drawGoal(ctx, false, state);
}

function drawGoal(ctx, left, state) {
  const x = left ? PITCH.x - GOAL_DEPTH : PITCH.x + PITCH.w;
  const y = CENTER.y - GOAL_HALF;
  // Net.
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(x, y, GOAL_DEPTH, GOAL_HALF * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 6; i++) {
    ctx.beginPath();
    ctx.moveTo(x, y + (i * GOAL_HALF * 2) / 6);
    ctx.lineTo(x + GOAL_DEPTH, y + (i * GOAL_HALF * 2) / 6);
    ctx.stroke();
  }
  // Posts and crossbar.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(x + (left ? GOAL_DEPTH : 0), y);
  ctx.lineTo(x + (left ? GOAL_DEPTH : 0), y + GOAL_HALF * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + GOAL_DEPTH, y);
  ctx.moveTo(x, y + GOAL_HALF * 2);
  ctx.lineTo(x + GOAL_DEPTH, y + GOAL_HALF * 2);
  ctx.stroke();
  // (No text label on the goals: the white posts and net read clearly on their own.)
}

function drawPlayer(ctx, p, state, controlled) {
  const isControlled = state.homePlayers[state.controlled] === p;
  const team = p.team === 'home' ? state.home : state.away;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 14, 13, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Control ring.
  if (isControlled) {
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 20, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 30);
    ctx.lineTo(p.x - 7, p.y - 20);
    ctx.lineTo(p.x + 7, p.y - 20);
    ctx.closePath();
    ctx.fill();
  }
  // Body: circle kit with trim ring and number.
  ctx.fillStyle = team.color;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 14, 0, Math.PI * 2);
  ctx.stroke();
  text(ctx, String(p.num), p.x, p.y + 0.5, 12, team.trim);
  // Stamina tick under the controlled player.
  if (isControlled) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(p.x - 16, p.y + 22, 32, 5);
    ctx.fillStyle = p.stamina > 40 ? '#7CFC66' : '#ff5d5d';
    ctx.fillRect(p.x - 16, p.y + 22, 32 * (p.stamina / 100), 5);
  }
  // Ball carrier marker.
  if (p.hasBall) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 17.5, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawBall(ctx, state) {
  const b = state.ball;
  const y = b.y - (b.z || 0) * 0.35;
  // Pass trail: the ball reads at speed.
  if (b.flight && !b.owner) {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(b.x - b.vx * 0.09, y - b.vy * 0.09);
    ctx.lineTo(b.x, y);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(b.x, b.y + 8, 9, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  const r = 9 + (b.z || 0) * 0.02;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(b.x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(b.x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#222';
  ctx.beginPath();
  ctx.arc(b.x, y, 3.2, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.5;
    ctx.beginPath();
    ctx.arc(b.x + Math.cos(a) * 6, y + Math.sin(a) * 6, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

function formatClock(state) {
  const m = Math.floor(state.clock);
  const s = Math.floor((state.clock - m) * 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function drawHUD(ctx, state) {
  // Gold top bar.
  const bar = ctx.createLinearGradient(0, 0, 0, 92);
  bar.addColorStop(0, '#f7d774');
  bar.addColorStop(1, '#d9a92c');
  ctx.fillStyle = bar;
  ctx.fillRect(0, 0, W, 92);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(0, 90, W, 2);

  // Team names + goals.
  text(ctx, state.home.short, 150, 34, 30, INK, 'bold', 'center');
  text(ctx, state.home.name, 150, 62, 13, '#4a3600', 'bold', 'center');
  text(ctx, String(state.goals.home), 268, 40, 44, INK, 'bold', 'center');
  text(ctx, 'VS', 320, 40, 20, '#6b4e00', 'bold', 'center');
  text(ctx, String(state.goals.away), 372, 40, 44, INK, 'bold', 'center');
  text(ctx, state.away.short, 490, 34, 30, INK, 'bold', 'center');
  text(ctx, state.away.name, 490, 62, 13, '#4a3600', 'bold', 'center');

  // Points (GOL x RANTAI) under each goal count.
  text(ctx, `${state.points.home} pts`, 268, 74, 14, '#4a3600', 'bold', 'center');
  text(ctx, `${state.points.away} pts`, 372, 74, 14, '#4a3600', 'bold', 'center');

  // Clock in the middle.
  ctx.fillStyle = INK;
  rr(ctx, 560, 12, 160, 68, 10);
  ctx.fill();
  text(ctx, formatClock(state), 640, 34, 30, '#ffffff', 'bold', 'center');
  text(ctx, state.mode === 'cup' ? `PIALA NUSANTARA · ${CUP_ROUNDS[state.cup?.round ?? 0] ?? ''}` : state.mode === 'penalty' ? 'ADU PENALTI' : 'EXHIBITION · FIRST TO 3', 640, 64, 12, GOLD, 'bold', 'center');

  // CHAIN meter — the heart of the game.
  const chainX = 760;
  ctx.fillStyle = state.chain >= 3 ? '#7a1f1f' : INK;
  rr(ctx, chainX, 12, 210, 68, 10);
  ctx.fill();
  text(ctx, 'CHAIN', chainX + 14, 30, 13, GOLD, 'bold', 'left');
  text(ctx, `x${state.chain}`, chainX + 196, 38, 34, state.chain >= 3 ? '#ffd23f' : '#ffffff', 'bold', 'right');
  text(ctx, state.chain > 0 ? `GOL x${Math.max(1, state.chain)} = +${Math.max(1, state.chain)} PTS` : 'OPERAN BERUNTUN = GOL BERLIPAT', chainX + 105, 64, 11, '#cccccc', 'bold', 'center');

  // Ball speed + wind.
  const speed = state.ball.owner ? 0 : Math.round(Math.hypot(state.ball.vx, state.ball.vy) * 0.12);
  text(ctx, `BOLA ${speed} km/j`, 1010, 30, 15, INK, 'bold', 'left');
  text(ctx, `ANGIN ${state.windLabel}`, 1010, 54, 13, INK, 'bold', 'left');
  text(ctx, `${state.weather}${state.night ? ' · Malam' : ' · Siang'}`, 1010, 74, 13, '#4a3600', 'bold', 'left');
  // Wind arrow.
  const wx = 1240;
  const wy = 40;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(wx - state.wind.x * 0.18, wy - state.wind.y * 0.18);
  ctx.lineTo(wx + state.wind.x * 0.18, wy + state.wind.y * 0.18);
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(wx + state.wind.x * 0.18, wy + state.wind.y * 0.18, 4, 0, Math.PI * 2);
  ctx.fill();

  // Formula strip: the score rule, readable in every screenshot.
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  rr(ctx, 380, H - 26, 520, 22, 8);
  ctx.fill();
  text(ctx, 'SKOR: GOL × RANTAI (maks ×8)  ·  operan beruntun mempercepat bola & melipatgandakan gol', 640, H - 14, 13, '#ffe9a8', 'bold', 'center');
}

export function drawCommentary(ctx, state) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  rr(ctx, 14, H - 108, 430, 78, 10);
  ctx.fill();
  text(ctx, 'KOMENTAR', 28, H - 94, 11, GOLD, 'bold', 'left');
  state.commentary.slice(-3).forEach((line, i) => {
    const shown = line.length > 54 ? line.slice(0, 51) + '…' : line;
    text(ctx, shown, 28, H - 74 + i * 18, 13, '#ffffff', 'normal', 'left');
  });
  // Controls hint, above the formula strip.
  text(ctx, 'WASD/Panah gerak · Spasi operan · Shift tembak · Klik operan ke kursor', W - 16, H - 40, 12, 'rgba(255,255,255,0.85)', 'normal', 'right');
}

export function drawGoalBanner(ctx, state) {
  const b = state.goalBanner;
  if (!b || state.phase !== 'goal') return;
  const pulse = 1 + Math.sin(state.phaseT * 6) * 0.03;
  ctx.save();
  ctx.translate(CENTER.x, 300);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  rr(ctx, -330, -58, 660, 116, 18);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 4;
  rr(ctx, -330, -58, 660, 116, 18);
  ctx.stroke();
  text(ctx, b.text, 0, -14, 44, GOLD, 'bold', 'center');
  text(ctx, `${state[b.team].name}  ${state.goals.home} - ${state.goals.away}  ·  Poin ${state.points.home} - ${state.points.away}`, 0, 32, 18, '#ffffff', 'bold', 'center');
  ctx.restore();
}

export function drawMatch(ctx, state) {
  drawPitch(ctx, state);
  const all = [...state.homePlayers, ...state.awayPlayers].sort((a, b) => a.y - b.y);
  for (const p of all) drawPlayer(ctx, p, state);
  drawBall(ctx, state);
  drawHUD(ctx, state);
  drawCommentary(ctx, state);
  drawGoalBanner(ctx, state);
  if (state.phase === 'kickoff') {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 92, W, H - 92);
    text(ctx, 'KICK-OFF', CENTER.x, 300, 54, '#ffffff', 'bold', 'center');
    text(ctx, `${state.home.name} vs ${state.away.name}`, CENTER.x, 350, 22, GOLD, 'bold', 'center');
    text(ctx, 'Spasi = operan · Shift = tembak · Klik = operan ke kursor', CENTER.x, 388, 16, '#ffffff', 'normal', 'center');
  }
}

export function drawMenu(ctx, state, selection) {
  drawPitch(ctx, state);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'GARUDA STRIKERS', CENTER.x, 150, 64, GOLD, 'bold', 'center');
  text(ctx, '— RANTAI OPERAN —', CENTER.x, 200, 24, '#ffffff', 'bold', 'center');
  text(ctx, 'Setiap operan beruntun mempercepat bola dan melipatgandakan nilai gol.', CENTER.x, 240, 18, '#ffe9a8', 'normal', 'center');
  text(ctx, 'Rantai operan (CHAIN) adalah mata uang permainan: GOL × RANTAI.', CENTER.x, 268, 18, '#ffe9a8', 'normal', 'center');

  const modes = [
    { key: '1', title: 'EXHIBITION', desc: 'Satu laga 90 menit · first-to-3 gol' },
    { key: '2', title: 'PIALA NUSANTARA', desc: 'Knockout 8 tim · menangkan 3 ronde jadi juara' },
    { key: '3', title: 'ADU PENALTI', desc: 'Best-of-5 · bidik sudut, baca gerakan kiper' },
  ];
  modes.forEach((m, i) => {
    const y = 320 + i * 92;
    const sel = selection === i;
    ctx.fillStyle = sel ? GOLD : 'rgba(255,255,255,0.12)';
    rr(ctx, 340, y, 600, 72, 12);
    ctx.fill();
    if (sel) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      rr(ctx, 340, y, 600, 72, 12);
      ctx.stroke();
    }
    text(ctx, `${m.key}  ${m.title}`, 370, y + 26, 24, sel ? INK : '#ffffff', 'bold', 'left');
    text(ctx, m.desc, 370, y + 52, 15, sel ? '#4a3600' : '#dddddd', 'normal', 'left');
  });
  text(ctx, '12 TIM INDONESIA · CUACA & ANGIN MENGUBAH ARAH BOLA · SIANG / MALAM', CENTER.x, 620, 15, '#ffffff', 'bold', 'center');
  text(ctx, 'Tekan 1 / 2 / 3 atau klik mode — WASD gerak, Spasi operan, Shift tembak', CENTER.x, 648, 14, '#cccccc', 'normal', 'center');
}

export function drawFullTime(ctx, state) {
  drawPitch(ctx, state);
  ctx.fillStyle = 'rgba(0,0,0,0.62)';
  ctx.fillRect(0, 0, W, H);
  const title = state.mode === 'penalty'
    ? (state.winner === 'draw' ? 'IMBANG' : `${state[state.winner].name} MENANG PENALTI!`)
    : state.winner === 'draw'
      ? 'LAGA BERAKHIR IMBANG'
      : `${state[state.winner].name} MEMENANGKAN LAGA!`;
  text(ctx, 'FULL TIME', CENTER.x, 130, 30, GOLD, 'bold', 'center');
  text(ctx, title, CENTER.x, 190, 40, '#ffffff', 'bold', 'center');
  text(ctx, `${state.home.name}  ${state.goals.home} - ${state.goals.away}  ${state.away.name}`, CENTER.x, 250, 30, '#ffffff', 'bold', 'center');
  text(ctx, `POIN: ${state.points.home} - ${state.points.away}  (GOL × RANTAI)`, CENTER.x, 292, 20, GOLD, 'bold', 'center');
  if (state.mode === 'penalty' && state.shootout) {
    const s = state.shootout;
    text(ctx, `ADU PENALTI ${s.homeGoals} - ${s.awayGoals}`, CENTER.x, 330, 20, '#ffffff', 'bold', 'center');
  }
  text(ctx, `Rantai operan terpanjang: x${state.stats.topChain}  ·  Operan: ${state.stats.passes}  ·  Tembakan: ${state.stats.shots}  ·  Penyelamatan: ${state.stats.saves}`, CENTER.x, 340, 16, '#dddddd', 'normal', 'center');
  if (state.scorers.length > 0) {
    text(ctx, 'PENCETAK GOL', CENTER.x, 390, 15, GOLD, 'bold', 'center');
    state.scorers.slice(0, 5).forEach((g, i) => {
      text(ctx, `${g.minute}'  ${state[g.team].name}  +${g.value} pts${g.chain > 1 ? ` (rantai x${g.chain})` : ''}`, CENTER.x, 416 + i * 22, 15, '#ffffff', 'normal', 'center');
    });
  }
  if (state.cup) {
    const cup = state.cup;
    text(ctx, cup.champion !== null
      ? 'JUARA PIALA NUSANTARA!'
      : cup.userOut ? 'TERHENTI DI PIALA NUSANTARA' : `LANJUT KE ${CUP_ROUNDS[cup.round] ?? 'FINAL'}`, CENTER.x, 540, 20, GOLD, 'bold', 'center');
  }
  text(ctx, 'Tekan R untuk main lagi · M untuk kembali ke menu', CENTER.x, 600, 16, '#ffffff', 'normal', 'center');
}

export function drawShootout(ctx, state) {
  drawPitch(ctx, state);
  const s = state.shootout;
  // Penalty scene: shooter on the spot, keeper on the line, aim grid on the goal.
  const goalX = PITCH.x + PITCH.w;
  const shooter = { x: goalX - 260, y: CENTER.y };
  const keeper = { x: goalX - 24, y: CENTER.y + (s.keeperDive.col - 1) * 34 * (s.phase === 'flight' || s.phase === 'result' ? 1 : 0) };
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(0, 92, W, 60);
  text(ctx, `ADU PENALTI — RONDE ${Math.min(s.round, 5)}  ·  ${state.home.short} ${s.homeGoals} - ${s.awayGoals} ${state.away.short}`, CENTER.x, 122, 22, '#ffffff', 'bold', 'center');
  // Aim grid over the goal mouth.
  const cellW = GOAL_DEPTH + 6;
  const cellH = (GOAL_HALF * 2) / 3;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const gx = PITCH.x + PITCH.w - 4;
      const gy = CENTER.y - GOAL_HALF + r * cellH;
      const isAim = s.turn === 'home' && s.aim.row === r && s.aim.col === c;
      ctx.fillStyle = isAim ? 'rgba(245,197,66,0.75)' : 'rgba(255,255,255,0.10)';
      ctx.fillRect(gx, gy, cellW, cellH);
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.strokeRect(gx, gy, cellW, cellH);
      if (isAim) text(ctx, '◎', gx + cellW / 2, gy + cellH / 2, 18, INK, 'bold', 'center');
    }
  }
  // Shooter + keeper as kit circles.
  const shooterTeam = s.turn === 'home' ? state.home : state.away;
  ctx.fillStyle = shooterTeam.color;
  ctx.beginPath();
  ctx.arc(shooter.x, shooter.y, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = shooterTeam.trim;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(shooter.x, shooter.y, 15, 0, Math.PI * 2);
  ctx.stroke();
  text(ctx, '9', shooter.x, shooter.y, 13, shooterTeam.trim);
  const keeperTeam = s.turn === 'home' ? state.away : state.home;
  ctx.fillStyle = keeperTeam.color;
  ctx.beginPath();
  ctx.arc(keeper.x, keeper.y, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = keeperTeam.trim;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(keeper.x, keeper.y, 15, 0, Math.PI * 2);
  ctx.stroke();
  text(ctx, '1', keeper.x, keeper.y, 13, keeperTeam.trim);
  // Ball: on the spot, or flying to the aim cell.
  let bx = shooter.x + 20;
  let by = shooter.y + 10;
  if (s.phase === 'flight' || s.phase === 'result') {
    const t = s.phase === 'flight' ? Math.min(1, s.phaseT / 0.7) : 1;
    const aimX = PITCH.x + PITCH.w - 8;
    const aimY = CENTER.y - GOAL_HALF + (s.aim.row + 0.5) * cellH;
    bx = shooter.x + 20 + (aimX - (shooter.x + 20)) * t;
    by = shooter.y + 10 + (aimY - (shooter.y + 10)) * t;
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(bx, by, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222';
  ctx.beginPath();
  ctx.arc(bx, by, 9, 0, Math.PI * 2);
  ctx.stroke();
  if (s.phase === 'result' && s.lastResult) {
    text(ctx, s.lastResult.scored ? 'GOOOL!' : 'GAGAL!', CENTER.x, 300, 56, s.lastResult.scored ? GOLD : '#ff6b6b', 'bold', 'center');
  }
  if (s.phase === 'aim') {
    text(ctx, s.turn === 'home'
      ? 'BIDIK SUDUT DENGAN MOUSE / PANAH, LALU SPASI ATAU KLIK UNTUK MENEMBAK'
      : 'KIPER LAWAN MENEMBAK — PILIH ARAH TERJUN DENGAN MOUSE / PANAH, LALU SPASI', CENTER.x, 640, 18, '#ffffff', 'bold', 'center');
  }
  drawHUD(ctx, state);
  drawCommentary(ctx, state);
}

export function drawCupBracket(ctx, state) {
  drawPitch(ctx, state);
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'PIALA NUSANTARA', CENTER.x, 120, 44, GOLD, 'bold', 'center');
  text(ctx, 'Knockout 8 tim — menangkan 3 ronde untuk jadi juara', CENTER.x, 162, 18, '#ffffff', 'normal', 'center');
  const cup = state.cup;
  const names = cup.bracket.map((i) => TEAM_NAMES[i]);
  cup.bracket.forEach((teamIdx, i) => {
    const y = 220 + i * 52;
    const isUser = i === 0;
    ctx.fillStyle = isUser ? GOLD : 'rgba(255,255,255,0.14)';
    rr(ctx, 340, y, 600, 40, 8);
    ctx.fill();
    text(ctx, `${isUser ? '★ ' : ''}${names[i]}`, 360, y + 20, 18, isUser ? INK : '#ffffff', 'bold', 'left');
    text(ctx, i === 0 ? 'TIM KAMU' : i === 1 ? `LAWAN: ${CUP_ROUNDS[cup.round]}` : '—', 920, y + 20, 14, isUser ? '#4a3600' : '#cccccc', 'bold', 'right');
  });
  text(ctx, 'Klik / tekan Spasi untuk memulai laga', CENTER.x, 640, 16, '#ffffff', 'normal', 'center');
}
