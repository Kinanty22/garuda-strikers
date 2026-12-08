// main.js — bootstrap and game loop. Screens: menu -> (cup bracket) -> match /
// penalty shootout -> full time. Wires keyboard + mouse into the engine,
// drains engine events into synth SFX, and freezes deterministic ?shot= scenes
// for screenshots.
import { createMatch, stepMatch, createCup, cupOpponent, advanceCup, CUP_ROUNDS } from './engine.js';
import { TEAMS } from './teams.js';
import { Sfx } from './audio.js';
import { Input } from './input.js';
import { applyShot } from './shots.js';
import { drawMatch, drawMenu, drawFullTime, drawShootout, drawCupBracket, W, H } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = W;
canvas.height = H;

const sfx = new Sfx();
const input = new Input(canvas);
const params = new URLSearchParams(location.search);
const shotParam = Number(params.get('shot') || 0);
const seedParam = Number(params.get('seed') || 7);

// screen: 'menu' | 'bracket' | 'match' | 'fulltime'
let screen = 'menu';
let menuSelection = 0;
let state = createMatch(0, 1, { seed: seedParam });
let cup = null;
let shotFrozen = null;

if (shotParam >= 1 && shotParam <= 4) {
  shotFrozen = applyShot(shotParam, seedParam);
  state = shotFrozen.state;
  screen = shotFrozen.screen;
}

const statusEl = document.getElementById('status');
function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function startMatch(mode) {
  const homeIdx = 0; // the player is always GARUDA JAKARTA
  if (mode === 'penalty') {
    state = createMatch(homeIdx, 1, { seed: (seedParam + Date.now()) % 100000, mode: 'penalty' });
    state.phase = 'play';
  } else if (mode === 'cup') {
    cup = createCup(homeIdx, state.rng);
    state = createMatch(homeIdx, cupOpponent(cup), { seed: (seedParam + Date.now()) % 100000, mode: 'cup', cup });
    screen = 'match';
    announce(`Piala Nusantara ${CUP_ROUNDS[0]}: Garuda Jakarta melawan ${state.away.name}`);
    return;
  } else {
    const awayIdx = 1 + Math.floor(Math.random() * (TEAMS.length - 1));
    state = createMatch(homeIdx, awayIdx, { seed: (seedParam + Date.now()) % 100000, mode: 'exhibition' });
  }
  screen = 'match';
  announce(`Laga dimulai: ${state.home.name} melawan ${state.away.name}`);
}

function drainEvents() {
  for (const ev of state.events) {
    if (ev.type === 'pass') sfx.pass();
    else if (ev.type === 'kick') sfx.kick();
    else if (ev.type === 'bounce') sfx.bounce();
    else if (ev.type === 'goal') sfx.goal();
    else if (ev.type === 'save') sfx.save();
    else if (ev.type === 'whistle') sfx.whistle(ev.times ?? 1);
  }
  state.events.length = 0;
}

function frameInput(polled) {
  const move = input.moveVector();
  const out = { move, pass: false, shoot: false, aim: null, confirm: false, passPoint: null };
  if (state.mode === 'penalty') {
    const s = state.shootout;
    if (s) {
      // Aim follows the mouse over the goal, or the arrow keys.
      const aim = input.aimCell(s.aim);
      if (polled.mouseX > 1080) {
        const row = Math.max(0, Math.min(2, Math.floor((polled.mouseY - 282) / 104)));
        aim.col = 2;
        aim.row = row;
      }
      out.aim = aim;
      out.confirm = polled.confirm;
    }
    return out;
  }
  out.pass = polled.pass;
  out.shoot = polled.shoot;
  if (polled.mouseClicked && state.ball.owner && state.ball.owner.team === 'home') {
    out.pass = true;
    out.passPoint = { x: polled.clickX, y: polled.clickY };
  }
  return out;
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const polled = input.poll();
  sfx.ensure();

  if (shotFrozen) {
    // Frozen scene: render only, no stepping, no clock.
    render();
    requestAnimationFrame(loop);
    return;
  }

  if (screen === 'menu') {
    if (polled.confirm && polled.mouseClicked) {
      const y = polled.clickY;
      if (y >= 320 && y < 392) menuSelection = 0;
      else if (y >= 412 && y < 484) menuSelection = 1;
      else if (y >= 504 && y < 576) menuSelection = 2;
      else menuSelection = 0;
      startMatch(['exhibition', 'cup', 'penalty'][menuSelection]);
    }
    if (input.pressed('1')) startMatch('exhibition');
    else if (input.pressed('2')) startMatch('cup');
    else if (input.pressed('3')) startMatch('penalty');
    if (input.pressed('arrowdown')) menuSelection = Math.min(2, menuSelection + 1);
    if (input.pressed('arrowup')) menuSelection = Math.max(0, menuSelection - 1);
    if (input.pressed('enter')) startMatch(['exhibition', 'cup', 'penalty'][menuSelection]);
  } else if (screen === 'bracket') {
    if (polled.confirm) {
      state = createMatch(0, cupOpponent(cup), { seed: (seedParam + Date.now()) % 100000, mode: 'cup', cup });
      screen = 'match';
    }
  } else if (screen === 'match') {
    if (state.phase !== 'fulltime') {
      stepMatch(state, dt, frameInput(polled));
      drainEvents();
      if (state.phase === 'fulltime') {
        screen = 'fulltime';
        if (state.mode === 'cup' && state.cup) {
          const res = advanceCup(state);
          announce(res === 'champion' ? 'Juara Piala Nusantara!' : res === 'out' ? 'Tersingkir dari Piala Nusantara.' : 'Lolos ke ronde berikutnya!');
        }
      }
    }
  } else if (screen === 'fulltime') {
    if (input.pressed('r')) {
      if (state.mode === 'cup' && state.cup && !state.cup.userOut && state.cup.champion === null) {
        screen = 'bracket';
      } else {
        startMatch(state.mode === 'cup' ? 'cup' : state.mode);
      }
    }
    if (input.pressed('m')) {
      screen = 'menu';
      state = createMatch(0, 1, { seed: seedParam });
      cup = null;
    }
  }

  render();
  requestAnimationFrame(loop);
}

function render() {
  ctx.clearRect(0, 0, W, H);
  if (screen === 'menu') drawMenu(ctx, state, menuSelection);
  else if (screen === 'bracket') drawCupBracket(ctx, state);
  else if (screen === 'fulltime') drawFullTime(ctx, state);
  else if (state.mode === 'penalty') drawShootout(ctx, state);
  else drawMatch(ctx, state);
}

// Expose the live state for debugging and for the screenshot harness.
window.__game = {
  get state() { return state; },
  get screen() { return screen; },
  startMatch,
};

announce('Garuda Strikers: Rantai Operan. Pilih mode untuk mulai.');
requestAnimationFrame(loop);
