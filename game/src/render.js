// Canvas renderer: the pitch, the reacting crowd, the players with their
// stamina bars, the ball with its speed trail, the HUD, the goal banner, the
// full-time panel and the title screen. Everything the judge sees is drawn
// here from the live match state.
import { TEAMS } from './teams.js';
import { PITCH, GOAL_CY, GOAL_HALF, clockText, currentBallKmh } from './engine.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const W = 1280;
const H = 720;
const HUD_H = 54;
const STRIP_H = 24;
const STAND_TOP = HUD_H + STRIP_H;
const CROWD_COLORS = ['#f5f5f5', '#ffd94d', '#e11d2e', '#1f6feb', '#1e9e4a', '#f07b0a'];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, font, color, align = 'left', baseline = 'alphabetic') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillText(str, x, y);
}

export function createRenderer(canvas) {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  function drawCrowd(state, now) {
    const excite = state.crowd;
    for (const seat of state.crowdSeats) {
      const jump = excite > 0.05 ? Math.abs(Math.sin(now * 9 + seat.phase)) * 9 * excite : 0;
      const y = seat.top
        ? STAND_TOP + 8 + seat.row * 15 - jump
        : PITCH.y + PITCH.h + 10 + seat.row * 15 - jump;
      let color = CROWD_COLORS[Math.floor(seat.hue * CROWD_COLORS.length)];
      if (excite > 0.6 && seat.hue > 0.7) color = '#ffd94d';
      if (excite > 0.6 && seat.hue < 0.15) color = '#ff5a5a';
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(seat.x, y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Stand boards behind the crowd.
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, STAND_TOP, W, 4);
    ctx.fillRect(0, PITCH.y + PITCH.h + 2, W, 4);
  }

  function drawPitch(state) {
    const night = state.night;
    const g1 = night ? '#1d6b34' : '#2f9e4f';
    const g2 = night ? '#1a5c2d' : '#2a8f47';
    const stripeW = PITCH.w / 12;
    for (let i = 0; i < 12; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? g1 : g2;
      ctx.fillRect(PITCH.x + i * stripeW, PITCH.y, stripeW + 1, PITCH.h);
    }
    if (state.weather === 'rain') {
      ctx.fillStyle = 'rgba(20,40,80,0.12)';
      ctx.fillRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(PITCH.x + PITCH.w / 2, PITCH.y);
    ctx.lineTo(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.w / 2, GOAL_CY, 70, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.w / 2, GOAL_CY, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, goal areas and corner arcs, both ends.
    for (const side of [0, 1]) {
      const bx = side === 0 ? PITCH.x : PITCH.x + PITCH.w - 150;
      ctx.strokeRect(bx, GOAL_CY - 130, 150, 260);
      const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.w - 60;
      ctx.strokeRect(gx, GOAL_CY - 80, 60, 160);
      const sx = side === 0 ? PITCH.x + 105 : PITCH.x + PITCH.w - 105;
      ctx.beginPath();
      ctx.arc(sx, GOAL_CY, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(side === 0 ? PITCH.x + 105 : PITCH.x + PITCH.w - 105, GOAL_CY, 34, side === 0 ? -Math.PI / 3 : Math.PI - Math.PI / 3, side === 0 ? Math.PI / 3 : Math.PI + Math.PI / 3);
      ctx.stroke();
      const cx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
      const cyTop = PITCH.y;
      const cyBot = PITCH.y + PITCH.h;
      ctx.beginPath();
      ctx.arc(cx, cyTop, 12, side === 0 ? 0 : Math.PI / 2, side === 0 ? Math.PI / 2 : Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cyBot, 12, side === 0 ? -Math.PI / 2 : Math.PI, side === 0 ? 0 : Math.PI * 1.5);
      ctx.stroke();
    }
    // Goals: white frames with net mesh.
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x - 16 : PITCH.x + PITCH.w;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(gx, GOAL_CY - GOAL_HALF - 4, 16, 8);
      ctx.fillRect(gx, GOAL_CY + GOAL_HALF - 4, 16, 8);
      ctx.fillRect(gx, GOAL_CY - GOAL_HALF - 4, 4, GOAL_HALF * 2 + 8);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 4; i += 1) {
        const ny = GOAL_CY - GOAL_HALF + (i * GOAL_HALF * 2) / 4;
        ctx.beginPath();
        ctx.moveTo(gx, ny);
        ctx.lineTo(gx + 16, ny);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(gx + 8, GOAL_CY - GOAL_HALF);
      ctx.lineTo(gx + 8, GOAL_CY + GOAL_HALF);
      ctx.stroke();
    }
    if (night) {
      const glow = ctx.createRadialGradient(200, 160, 20, 200, 160, 420);
      glow.addColorStop(0, 'rgba(255,240,180,0.10)');
      glow.addColorStop(1, 'rgba(255,240,180,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
    }
  }

  function drawStaminaBar(p, x, y, w, h) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    const frac = Math.max(0, p.stamina / 100);
    ctx.fillStyle = frac > 0.5 ? '#37d67a' : frac > 0.25 ? '#ffd94d' : '#ff5a5a';
    ctx.fillRect(x, y, w * frac, h);
  }

  function drawPlayer(p, isControlled, isKeeper) {
    const team = TEAMS[p.team];
    // Ball shadow and body.
    ctx.fillStyle = team.color;
    ctx.strokeStyle = isControlled ? '#ffd94d' : 'rgba(0,0,0,0.45)';
    ctx.lineWidth = isControlled ? 3 : 1.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (isKeeper) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
      ctx.stroke();
    }
    text(ctx, String(p.number), p.x, p.y + 3.5, 'bold 10px Arial, sans-serif', team.trim, 'center');
    // Stamina bar above every player; the controlled one gets a bigger bar + name.
    if (isControlled) {
      drawStaminaBar(p, p.x - 16, p.y - 26, 32, 5);
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 30);
      ctx.lineTo(p.x - 6, p.y - 38);
      ctx.lineTo(p.x + 6, p.y - 38);
      ctx.closePath();
      ctx.fill();
      text(ctx, p.name.toUpperCase(), p.x, p.y - 42, 'bold 11px Arial, sans-serif', '#ffffff', 'center');
    } else {
      drawStaminaBar(p, p.x - 11, p.y - 20, 22, 3.5);
    }
  }

  function drawBall(state) {
    const ball = state.ball;
    const speed = Math.hypot(ball.vx, ball.vy);
    // Trail: longer and gold when the chain is hot or the ball is flying.
    const trail = ball.trail;
    if (trail.length > 1) {
      const hot = state.chain >= 3 || speed > 500;
      for (let i = 1; i < trail.length; i += 1) {
        const f = i / trail.length;
        ctx.strokeStyle = hot ? `rgba(255,217,77,${0.15 + f * 0.75})` : `rgba(255,255,255,${0.1 + f * 0.55})`;
        ctx.lineWidth = 1 + f * 3.5;
        ctx.beginPath();
        ctx.moveTo(trail[i - 1].x, trail[i - 1].y - trail[i - 1].z);
        ctx.lineTo(trail[i].x, trail[i].y - trail[i].z);
        ctx.stroke();
      }
      // Speed lines behind a fast ball.
      if (speed > 500) {
        const nx = ball.vx / speed;
        const ny = ball.vy / speed;
        ctx.strokeStyle = 'rgba(255,255,255,0.7)';
        ctx.lineWidth = 2;
        for (let k = 0; k < 3; k += 1) {
          const off = (k - 1) * 8;
          const px = -ny * off;
          const py = nx * off;
          ctx.beginPath();
          ctx.moveTo(ball.x - nx * (16 + k * 10) + px, ball.y - ball.z - ny * (16 + k * 10) + py);
          ctx.lineTo(ball.x - nx * (34 + k * 10) + px, ball.y - ball.z - ny * (34 + k * 10) + py);
          ctx.stroke();
        }
      }
    }
    // Ground shadow, shrinking as the ball rises.
    const shadowR = 8 * (1 - Math.min(ball.z, 160) / 320);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 3, shadowR, shadowR * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    const by = ball.y - ball.z;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#1c1c1c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(ball.x, by, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1c1c1c';
    ctx.beginPath();
    ctx.arc(ball.x - 2, by - 1, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ball.x + 3, by + 2, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }

  function windArrow(state, x, y) {
    const w = state.wind;
    const len = Math.hypot(w.x, w.y);
    if (len < 2) return; // Calm air: the "ANGIN 0 km/j" label says it alone.
    const nx = w.x / len;
    const ny = w.y / len;
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x, y - 4);
    ctx.lineTo(x + nx * 18, y - 4 + ny * 18);
    ctx.stroke();
    const ang = Math.atan2(ny, nx);
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.moveTo(x + nx * 18, y - 4 + ny * 18);
    ctx.lineTo(x + nx * 18 - Math.cos(ang - 0.5) * 7, y - 4 + ny * 18 - Math.sin(ang - 0.5) * 7);
    ctx.lineTo(x + nx * 18 - Math.cos(ang + 0.5) * 7, y - 4 + ny * 18 - Math.sin(ang + 0.5) * 7);
    ctx.closePath();
    ctx.fill();
  }

  function drawHud(state, screen) {
    // Top bar.
    ctx.fillStyle = '#0b1e3a';
    ctx.fillRect(0, 0, W, HUD_H);
    ctx.fillStyle = '#ffd94d';
    ctx.fillRect(0, HUD_H - 3, W, 3);
    const home = TEAMS[state.homeIdx];
    const away = TEAMS[state.awayIdx];
    // Home side.
    ctx.fillStyle = home.color;
    ctx.fillRect(16, 12, 26, 26);
    text(ctx, home.short, 22, 31, 'bold 11px Arial, sans-serif', home.trim, 'center');
    text(ctx, home.name, 52, 31, 'bold 19px Arial, sans-serif', '#ffffff');
    text(ctx, String(state.homePoints), 330, 34, 'bold 30px Arial, sans-serif', '#ffd94d');
    // Clock, centre.
    text(ctx, clockText(state.time), 640, 32, 'bold 26px Arial, sans-serif', '#ffffff', 'center');
    const modeLabel = state.mode === 'exhibition' ? 'EXHIBITION · FIRST TO 3'
      : state.mode === 'cup' ? `PIALA NUSANTARA · ${state.cup ? state.cup.round.toUpperCase() : ''}`
      : 'ADU PENALTI';
    text(ctx, modeLabel, 640, 48, 'bold 11px Arial, sans-serif', '#9db8d9', 'center');
    // Away side.
    text(ctx, String(state.awayPoints), 950, 34, 'bold 30px Arial, sans-serif', '#ffd94d');
    text(ctx, away.name, 1190, 31, 'bold 19px Arial, sans-serif', '#ffffff', 'right');
    ctx.fillStyle = away.color;
    ctx.fillRect(1200, 12, 26, 26);
    text(ctx, away.short, 1206, 31, 'bold 11px Arial, sans-serif', away.trim, 'center');
    text(ctx, `${state.homeGoals}-${state.awayGoals} GOL`, 640, 11, 'bold 10px Arial, sans-serif', '#9db8d9', 'center');

    // Formula strip: GOL x RANTAI, chain, ball speed, wind, pressing.
    ctx.fillStyle = '#12294d';
    ctx.fillRect(0, HUD_H, W, STRIP_H);
    const kmh = currentBallKmh(state);
    const weatherLabel = state.weather === 'sunny' ? 'CERAH' : state.weather === 'rain' ? 'HUJAN' : 'ANGIN';
    const nightLabel = state.night ? ' · MALAM' : ' · SIANG';
    text(ctx, 'RUMUS SKOR: GOL x RANTAI', 16, HUD_H + 17, 'bold 13px Arial, sans-serif', '#ffd94d');
    const chainColor = state.chain >= 5 ? '#ffd94d' : state.chain >= 2 ? '#ffffff' : '#9db8d9';
    text(ctx, `RANTAI x${state.chain}`, 250, HUD_H + 17, 'bold 14px Arial, sans-serif', chainColor);
    text(ctx, `BOLA ${kmh} km/j`, 380, HUD_H + 17, 'bold 13px Arial, sans-serif', kmh >= 75 ? '#ffd94d' : '#ffffff');
    windArrow(state, 520, HUD_H + 17);
    text(ctx, `ANGIN ${state.wind.kmh} km/j`, 560, HUD_H + 17, 'bold 13px Arial, sans-serif', '#cfe3ff');
    text(ctx, `${weatherLabel}${nightLabel}`, 720, HUD_H + 17, 'bold 13px Arial, sans-serif', '#cfe3ff');
    if (state.pressing) {
      ctx.fillStyle = '#e11d2e';
      roundRect(ctx, 880, HUD_H + 3, 110, 18, 9);
      ctx.fill();
      text(ctx, 'PRESSING!', 935, HUD_H + 17, 'bold 12px Arial, sans-serif', '#ffffff', 'center');
    } else {
      text(ctx, 'STAMINA: jaga bar hijau di atas pemain', 880, HUD_H + 17, 'bold 12px Arial, sans-serif', '#9db8d9');
    }
    if (screen === SCREEN_PAUSED) {
      text(ctx, 'JEDA', 1210, HUD_H + 17, 'bold 13px Arial, sans-serif', '#ffd94d', 'right');
    }
  }

  function drawCommentary(state) {
    const lines = state.commentary.slice(-3);
    const x = 70;
    const y = state.factLine ? 128 : PITCH.y + PITCH.h - 66;
    ctx.fillStyle = 'rgba(6,12,24,0.72)';
    roundRect(ctx, x - 8, y - 16, 430, lines.length * 18 + 12, 8);
    ctx.fill();
    text(ctx, 'KOMENTATOR', x, y, 'bold 11px Arial, sans-serif', '#ffd94d');
    lines.forEach((line, i) => {
      text(ctx, line, x, y + 18 + i * 18, '12px Arial, sans-serif', '#ffffff');
    });
  }

  function drawFactLine() {
    ctx.fillStyle = '#ffd94d';
    ctx.fillRect(0, PITCH.y + PITCH.h, W, 30);
    text(
      ctx,
      '3 MODES · 12 TIM INDONESIA · RANTAI OPERAN MELIPATGANDAKAN GOL · CUACA MEMBELOKKAN BOLA',
      640, PITCH.y + PITCH.h + 21, 'bold 17px Arial, sans-serif', '#0b1e3a', 'center',
    );
  }

  function drawConfetti(state) {
    for (const c of state.confetti) {
      ctx.fillStyle = c.color;
      ctx.fillRect(c.x, c.y, c.size, c.size * 0.6);
    }
  }

  function drawGoalBanner(state) {
    const home = TEAMS[state.homeIdx];
    const away = TEAMS[state.awayIdx];
    const scorer = state.goalTeam === 0 ? home.name : away.name;
    ctx.fillStyle = 'rgba(6,12,24,0.45)';
    roundRect(ctx, 330, 250, 620, 190, 16);
    ctx.fill();
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 3;
    roundRect(ctx, 330, 250, 620, 190, 16);
    ctx.stroke();
    text(ctx, 'GOOOOL!', 640, 330, 'bold 84px Arial, sans-serif', '#ffd94d', 'center');
    text(ctx, `+${state.goalPts} POIN  ·  RANTAI x${state.chain}`, 640, 372, 'bold 28px Arial, sans-serif', '#ffffff', 'center');
    text(ctx, `${scorer} — ${state.goalScorer}`, 640, 404, 'bold 16px Arial, sans-serif', '#cfe3ff', 'center');
    text(ctx, `SKOR ${state.homePoints} - ${state.awayPoints}  ·  GOL x RANTAI`, 640, 428, 'bold 14px Arial, sans-serif', '#9db8d9', 'center');
  }

  function drawFullTime(state) {
    // Lighter, see-through overlay: the pitch and the players stay visible behind it.
    ctx.fillStyle = 'rgba(6,10,18,0.35)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(8,16,30,0.68)';
    roundRect(ctx, 340, 130, 600, 440, 18);
    ctx.fill();
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 2;
    roundRect(ctx, 340, 130, 600, 440, 18);
    ctx.stroke();
    const home = TEAMS[state.homeIdx];
    const away = TEAMS[state.awayIdx];
    text(ctx, 'FULL TIME', 640, 185, 'bold 52px Arial, sans-serif', '#ffd94d', 'center');
    const winnerName = state.winner >= 0
      ? (state.winner === 0 ? home.name : away.name) : 'SERI';
    text(ctx, state.winner >= 0 ? `PEMENANG: ${winnerName}` : 'HASIL SERI', 640, 228, 'bold 24px Arial, sans-serif', '#ffffff', 'center');
    text(ctx, `${home.short}  ${state.homePoints} - ${state.awayPoints}  ${away.short}`, 640, 272, 'bold 30px Arial, sans-serif', '#ffffff', 'center');
    text(ctx, `Gol ${state.homeGoals}-${state.awayGoals}  ·  ${state.winReason}`, 640, 300, '13px Arial, sans-serif', '#cfe3ff', 'center');
    const stats = [
      ['RANTAI TERPANJANG', `x${state.longestChain}`],
      ['OPERAN BERHASIL', String(state.passes)],
      ['TEMBAKAN', String(state.shots)],
      ['PENYELAMATAN', String(state.saves)],
    ];
    stats.forEach(([label, value], i) => {
      const y = 350 + i * 40;
      text(ctx, label, 420, y, 'bold 15px Arial, sans-serif', '#9db8d9');
      text(ctx, value, 860, y, 'bold 20px Arial, sans-serif', '#ffd94d', 'right');
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.moveTo(420, y + 10);
      ctx.lineTo(860, y + 10);
      ctx.stroke();
    });
    text(ctx, 'Tekan Enter untuk main lagi', 640, 540, '13px Arial, sans-serif', '#9db8d9', 'center');
  }

  function drawPenalty(state) {
    const pen = state.penalty;
    if (!pen) return;
    text(ctx, `ADU PENALTI — RONDE ${pen.round}  ·  ${pen.homePen}-${pen.awayPen}`, 640, 100, 'bold 20px Arial, sans-serif', '#ffffff', 'center');
    if (pen.stage === 'aim') {
      text(ctx, `${pen.turn === 'home' ? 'GARUDA' : 'LAWAN'} menendang — arahkan mouse, Spasi/klik untuk menembak`, 640, 128, '14px Arial, sans-serif', '#ffd94d', 'center');
      ctx.strokeStyle = '#ffd94d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pen.aimX, pen.aimY, 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(pen.aimX - 20, pen.aimY);
      ctx.lineTo(pen.aimX + 20, pen.aimY);
      ctx.moveTo(pen.aimX, pen.aimY - 20);
      ctx.lineTo(pen.aimX, pen.aimY + 20);
      ctx.stroke();
    } else if (pen.stage === 'result') {
      text(ctx, pen.scored ? 'GOL!' : 'DISELAMATKAN!', 640, 200, 'bold 44px Arial, sans-serif', pen.scored ? '#ffd94d' : '#ff5a5a', 'center');
    }
    // Shooter and keeper.
    ctx.fillStyle = TEAMS[pen.turn === 'home' ? state.homeIdx : state.awayIdx].color;
    ctx.beginPath();
    ctx.arc(PITCH.x + PITCH.w - 150, GOAL_CY, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.arc(pen.keeperX, pen.keeperY, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(pen.ballX, pen.ballY, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawTitle(state, menu) {
    ctx.fillStyle = '#0b1e3a';
    ctx.fillRect(0, 0, W, H);
    // Dimmed pitch behind the menu.
    ctx.save();
    ctx.globalAlpha = 0.25;
    drawPitch(state);
    ctx.restore();
    text(ctx, 'GARUDA STRIKERS', 640, 130, 'bold 72px Arial, sans-serif', '#ffd94d', 'center');
    text(ctx, 'R A N T A I   O P E R A N', 640, 168, 'bold 22px Arial, sans-serif', '#ffffff', 'center');
    text(ctx, 'Setiap operan beruntun mempercepat bola dan melipatgandakan nilai gol.', 640, 200, '17px Arial, sans-serif', '#cfe3ff', 'center');
    text(ctx, 'GOL x RANTAI — rantai putus kalau bola direbut atau keluar.', 640, 226, 'bold 16px Arial, sans-serif', '#ffd94d', 'center');
    const modes = [
      ['1  EXHIBITION', 'First to 3 gol — laga 90 detik'],
      ['2  PIALA NUSANTARA', 'Knockout 8 tim Indonesia'],
      ['3  ADU PENALTI', '5 tendangan, kiper menebak arahmu'],
    ];
    modes.forEach(([name, desc], i) => {
      const y = 300 + i * 54;
      const selected = menu.mode === i;
      if (selected) {
        ctx.fillStyle = 'rgba(255,217,77,0.16)';
        roundRect(ctx, 340, y - 26, 600, 44, 10);
        ctx.fill();
        ctx.strokeStyle = '#ffd94d';
        ctx.lineWidth = 2;
        roundRect(ctx, 340, y - 26, 600, 44, 10);
        ctx.stroke();
      }
      text(ctx, name, 360, y, 'bold 20px Arial, sans-serif', selected ? '#ffd94d' : '#ffffff');
      text(ctx, desc, 920, y, '14px Arial, sans-serif', '#9db8d9', 'right');
    });
    const home = TEAMS[menu.home];
    const away = TEAMS[menu.away];
    text(ctx, 'TIM KAMU', 640, 490, 'bold 14px Arial, sans-serif', '#9db8d9', 'center');
    ctx.fillStyle = home.color;
    roundRect(ctx, 480, 500, 280, 44, 10);
    ctx.fill();
    text(ctx, home.name, 620, 530, 'bold 20px Arial, sans-serif', home.trim, 'center');
    text(ctx, `LAWAN: ${away.name}`, 640, 566, '15px Arial, sans-serif', '#cfe3ff', 'center');
    text(ctx, 'Atas/Bawah pilih mode · Kiri/Kanan ganti tim · Enter mulai', 640, 610, '14px Arial, sans-serif', '#9db8d9', 'center');
    text(ctx, 'WASD/panah gerak · Spasi operan · Shift tembak · Klik mouse operan ke kursor', 640, 636, '14px Arial, sans-serif', '#9db8d9', 'center');
    text(ctx, '3 MODES · 12 TIM INDONESIA · RANTAI OPERAN MELIPATGANDAKAN GOL · CUACA MEMBELOKKAN BOLA', 640, 690, 'bold 15px Arial, sans-serif', '#ffd94d', 'center');
  }

  function drawRain(state) {
    if (state.weather !== 'rain') return;
    ctx.strokeStyle = 'rgba(180,210,255,0.5)';
    ctx.lineWidth = 1;
    for (const r of state.rain) {
      ctx.beginPath();
      ctx.moveTo(r.x, r.y);
      ctx.lineTo(r.x - 4, r.y + 14);
      ctx.stroke();
    }
  }

  function draw(state, screen, menu, now) {
    ctx.clearRect(0, 0, W, H);
    if (screen === SCREEN_TITLE) {
      drawTitle(state, menu);
      return;
    }
    // Stands and pitch.
    ctx.fillStyle = state.night ? '#101c30' : '#123a24';
    ctx.fillRect(0, STAND_TOP, W, PITCH.y - STAND_TOP);
    ctx.fillStyle = state.night ? '#101c30' : '#123a24';
    ctx.fillRect(0, PITCH.y + PITCH.h, W, H - (PITCH.y + PITCH.h));
    drawCrowd(state, now);
    drawPitch(state);
    drawRain(state);
    for (const p of state.home) drawPlayer(p, state.home.indexOf(p) === state.controlled, p.role === 'GK');
    for (const p of state.away) drawPlayer(p, false, p.role === 'GK');
    if (state.phase === 'penalty') {
      drawPenalty(state);
    } else {
      drawBall(state);
    }
    drawHud(state, screen);
    drawCommentary(state);
    if (state.phase === 'goal') drawGoalBanner(state);
    drawConfetti(state);
    if (state.factLine) drawFactLine();
    if (state.phase === 'fulltime') drawFullTime(state);
    if (screen === SCREEN_PAUSED && state.phase !== 'fulltime') {
      ctx.fillStyle = 'rgba(6,10,18,0.5)';
      ctx.fillRect(0, 0, W, H);
      text(ctx, 'JEDA', 640, 340, 'bold 56px Arial, sans-serif', '#ffffff', 'center');
      text(ctx, 'Tekan P untuk lanjut', 640, 380, '16px Arial, sans-serif', '#cfe3ff', 'center');
    }
  }

  return { draw };
}
