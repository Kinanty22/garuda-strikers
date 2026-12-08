// Boot and the one loop: the menu, the match, the pause and the full-time
// screen. Input is read every frame, the engine advances in fixed 1/60 s
// steps, and the renderer paints what is there.
//
// ?seed=N fixes the weather, the crowd and every bounce.
// ?shot=1|2|3|4 (with &seed=N) stages that scene instead of running the loop,
// paints it twice and sets window.__shotReady for a screenshot.
import { STEP, createMatch, stepMatch, startPenaltyShootout } from './engine.js';
import { TEAMS, makeCupBracket } from './teams.js';
import { createRng } from './rng.js';
import { createAudio } from './audio.js';
import {
  ACTION_CONFIRM, ACTION_PAUSE, ACTION_PASS, ACTION_SHOOT, createInput,
} from './input.js';
import { createRenderer, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_OVER } from './render.js';
import { stageShot } from './shots.js';
import {
  EVENT_GOAL, EVENT_PASS, EVENT_SHOT, EVENT_SAVE, EVENT_FULLTIME,
} from './engine.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);
const audio = createAudio();

function announce(message) {
  status.textContent = message;
}

function runShot(name) {
  const rng = createRng(seed);
  const state = createMatch(rng, { seed, home: 0, away: 1, mode: 'exhibition' });
  const scene = stageShot(name, state);
  let painted = 0;
  function paint() {
    renderer.draw(state, scene.screen, { mode: 0, home: 0, away: 1 }, performance.now() / 1000);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const menu = { mode: 0, home: 0, away: 1 };
  let screen = SCREEN_TITLE;
  let state = null;
  let accumulator = 0;
  let last = performance.now();
  let pendingActions = 0;
  let titleState = null;
  let titleKey = '';

  window.addEventListener('keydown', (e) => {
    if (screen !== SCREEN_TITLE) return;
    if (e.key === 'ArrowUp') {
      menu.mode = (menu.mode + 2) % 3;
      audio.click();
    } else if (e.key === 'ArrowDown') {
      menu.mode = (menu.mode + 1) % 3;
      audio.click();
    } else if (e.key === 'ArrowLeft') {
      menu.home = (menu.home + TEAMS.length - 1) % TEAMS.length;
      menu.away = (menu.home + 1) % TEAMS.length;
      audio.click();
    } else if (e.key === 'ArrowRight') {
      menu.home = (menu.home + 1) % TEAMS.length;
      menu.away = (menu.home + 1) % TEAMS.length;
      audio.click();
    } else if (e.key === '1' || e.key === '2' || e.key === '3') {
      menu.mode = Number(e.key) - 1;
      audio.click();
    }
  });
  canvas.addEventListener('mousedown', () => audio.unlock());

  function startMatch() {
    const rng = createRng(seed);
    const mode = menu.mode === 0 ? 'exhibition' : menu.mode === 1 ? 'cup' : 'penalty';
    let cup = null;
    let awayIdx = menu.away;
    if (mode === 'cup') {
      cup = makeCupBracket(rng);
      cup.pairs[0][0] = menu.home;
      if (cup.pairs[0][1] === menu.home) cup.pairs[0][1] = (menu.home + 3) % TEAMS.length;
      awayIdx = cup.pairs[0][1];
    }
    state = createMatch(rng, {
      seed, home: menu.home, away: awayIdx, mode,
      weather: undefined, night: false,
    });
    state.cup = cup;
    if (mode === 'penalty') startPenaltyShootout(state);
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.whistle(false);
    announce(`Bermain. ${TEAMS[menu.home].name} melawan ${TEAMS[awayIdx].name}. Operan beruntun melipatgandakan gol.`);
  }

  // One take of the edge-triggered actions per frame: confirm/pause are
  // handled here, pass/shoot are kept for the next engine step.
  function handleActions(actions) {
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      audio.click();
      startMatch();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Jeda.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Lanjut.');
    }
    pendingActions = actions & (ACTION_PASS | ACTION_SHOOT);
  }

  function step() {
    if (!state) return;
    const dir = input.direction();
    const actions = pendingActions;
    pendingActions = 0;
    const mouse = input.mouse();
    const stepInput = {
      mx: dir.x,
      my: dir.y,
      sprint: input.sprinting(),
      pass: (actions & ACTION_PASS) !== 0,
      shoot: (actions & ACTION_SHOOT) !== 0,
      mousePass: input.takeMousePass(),
      mouseX: mouse.x,
      mouseY: mouse.y,
    };
    const events = stepMatch(state, stepInput, STEP);
    if (events & EVENT_GOAL) {
      audio.goal();
      announce(`GOOOL! ${state.goalPts} poin, rantai x${state.chain}.`);
    } else if (events & EVENT_SHOT) audio.kick();
    else if (events & EVENT_PASS) audio.pass();
    if (events & EVENT_SAVE) audio.save();
    if (events & EVENT_FULLTIME) {
      audio.whistle(true);
      screen = SCREEN_OVER;
      announce(`Full time. ${state.winner >= 0 ? TEAMS[state.winner === 0 ? state.homeIdx : state.awayIdx].name : 'Seri'}.`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions(input.takeActions());
    if (screen === SCREEN_PLAY && state) {
      while (accumulator >= STEP) {
        step();
        accumulator -= STEP;
        if (screen !== SCREEN_PLAY) break;
      }
    } else {
      accumulator = 0;
    }
    if (state) renderer.draw(state, screen, menu, now / 1000);
    else {
      // Title screen before the first match: a cached dummy state paints behind it.
      const key = `${menu.home}-${menu.away}`;
      if (key !== titleKey) {
        titleKey = key;
        titleState = createMatch(createRng(seed), { seed, home: menu.home, away: menu.away, mode: 'exhibition' });
      }
      renderer.draw(titleState, SCREEN_TITLE, menu, now / 1000);
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Jeda.');
    }
  });

  announce('GARUDA STRIKERS. Pilih mode dan tim, tekan Enter untuk mulai.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
