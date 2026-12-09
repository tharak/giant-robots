// The page: screens, input, and the frame loop. The rules live in sim/, the picture in
// ascii/ (the emoji hex map), and the words in game/text.js. This file only connects them to the DOM.

import { BUILD } from './build.js';
import { ALL_TIERS } from './sim/tier.js';
import { STARTER_SEED } from './map/starter.js';
import { finance, header, panel, hexDetails, log, outcomeLabel } from './game/text.js';
import { renderBuy } from './game/buy.js';
import { emojiHexes } from './ascii/view.js';
import { drawEmojiMap, renderEmojiLegend } from './ascii/render.js';
import { sampleSession } from './game/sample.js';
import { SAMPLE_FACTION } from './sim/sample.js';
import { BASE_VIEW_SCALE, MIN_VIEW_SCALE, MAX_VIEW_SCALE } from './game/geometry.js';
import {
  newSession,
  fitScale,
  hexPixels,
  playerTurn,
  aiStep,
  checkOutcome,
  buyTier,
  placeAt,
  click,
  clearSelection,
  undoLast,
  startReplay,
  restart,
  endTurn,
  AI_STEP_MS,
} from './game/session.js';
import { sameHex } from './core/hex.js';

const el = (id) => document.getElementById(id);
const stage = el('emoji-map');
renderEmojiLegend(el('legend'));
renderEmojiLegend(el('ascii-legend'));

/** The seed of the next map to play. */
let seed = STARTER_SEED;
/** 'menu', 'battle' or 'over'. */
let screen = 'sample';
/** The live game, while on the battle screen. */
let s = newSession(seed);
let last = performance.now();

const DIGIT_TIERS = { Digit1: ALL_TIERS[0], Digit2: ALL_TIERS[1], Digit3: ALL_TIERS[2], Digit4: ALL_TIERS[3], Digit5: ALL_TIERS[4] };

function setScreen(next) {
  screen = next;
  document.body.dataset.screen = next;
  if (next === 'menu') showMenu();
  if (next === 'over') showOver();
  if (s) s.dirty = true;
}

function menuText() {
  return (
    'DOMINION ISLES\n\n' +
    'Take every rival base. You lose if you lose all of yours.\n\n' +
    'Each turn every province earns a coin per tile and pays its units.\n' +
    "Units that can't be paid rebel. Each unit has attack and defence, 1/1 up to 4/3.\n" +
    'Two equal units merge into the next step up.\n\n' +
    `Map seed ${seed}   R new map\n\nPress Enter to start.`
  );
}

function showMenu() {
  el('menu-text').textContent = menuText();
}

function overText() {
  const headline = {
    won: 'Victory: every rival base is yours.',
    lost: 'Defeat: you have lost every base.',
    draw: 'Draw: neither side finished the job.',
  }[s.outcome] ?? 'Draw: neither side finished the job.';
  return `${headline}\n\nPress Enter for a new map.`;
}

function showOver() {
  el('over-text').textContent = overText();
  el('over-title').textContent = outcomeLabel(s.outcome);
}

function startBattle() {
  s = newSession(seed);
  setScreen('battle');
}

/**
 * Fits the whole map to the screen. The first fit starts the map at that zoom; after that a
 * resize keeps the zoom.
 */
function fitView() {
  const W = stage.clientWidth;
  const H = stage.clientHeight;
  if (W === 0 || H === 0) return;
  const fit = fitScale(s.world, W, H);
  const first = s.fit === null;
  s.fit = fit;
  s.scale = first ? fit : clampZoom(s.scale);
}

/** Keeps a zoom between the closest view (1.67x) and the furthest out (0.75x). */
function clampZoom(scale) {
  return Math.min(MAX_VIEW_SCALE, Math.max(MIN_VIEW_SCALE, scale));
}

/** Paints the battle screen when anything has changed. */
function render() {
  fitView();
  s.dirty = false;
  renderBattleEmoji();
  el('header').textContent = header(s);
  const f = finance(s.world);
  el('coins').textContent = `Coins ${f.coins}`;
  el('upkeep').textContent = `Upkeep -${f.upkeep}`;
  el('next').textContent = `After upkeep ${f.next}`;
  el('short').textContent = f.short > 0 ? `REBELLION: ${f.short} province(s) can't pay` : '';
  renderBuy(el('buy'), s);
  el('panel-text').textContent = panel(s);
  el('log').textContent = log(s.world);
  el('build').textContent = `build ${BUILD} | zoom ${(BASE_VIEW_SCALE / s.scale).toFixed(2)}x`;
}

/**
 * The battle as the emoji map: every side's units, the owners' colours, the reach and the rings,
 * at the session's zoom. Redrawn only when what it shows changes.
 */
let battleEmojiShape = '';
function renderBattleEmoji() {
  const map = emojiHexes(s);
  const W = hexPixels(s.scale);
  const shape = JSON.stringify([map, W]);
  if (shape === battleEmojiShape) return;
  battleEmojiShape = shape;
  drawEmojiMap(stage, map, W, {
    onEnter: (h) => hoverHex(h),
    onLeave: () => hoverHex(null),
    onPress: (h, button) => pressHex(h, button),
  });
}

/** The emoji view of the sample world: a hex map with an emoji in each hex. Redrawn only when it changes. */
const sample = sampleSession();

/** Fits the sample's map to its pane: the hexes are sized so all of the map shows. */
function fitSample() {
  const pane = el('sample-side');
  if (pane.clientWidth === 0 || pane.clientHeight === 0) return;
  sample.scale = fitScale(sample.world, pane.clientWidth, pane.clientHeight);
}

let asciiShape = '';
function renderAscii() {
  const map = emojiHexes(sample, SAMPLE_FACTION);
  const W = hexPixels(sample.scale);
  const shape = JSON.stringify([map, W]);
  if (shape === asciiShape) return;
  asciiShape = shape;
  drawEmojiMap(el('ascii'), map, W, {
    onEnter: (h) => {
      if (screen === 'sample') sample.hover = h;
    },
    onLeave: () => {
      sample.hover = null;
    },
  });
}

/** The side panel of the sample: everything about the hovered hex, or the overview. Redrawn only when it changes. */
let samplePanelText = '';
function renderSamplePanel() {
  const text = sample.hover ? hexDetails(sample.world, sample.hover) : '';
  if (text === samplePanelText) return;
  samplePanelText = text;
  el('sample-panel').textContent = text;
}

function frame(now) {
  const dt = now - last;
  last = now;
  if (screen === 'battle' || screen === 'over') {
    s.aiClock += dt;
    if (s.aiClock >= AI_STEP_MS) {
      s.aiClock -= AI_STEP_MS;
      aiStep(s);
    }
    if (screen === 'battle' && checkOutcome(s)) setScreen('over');
    if (s.dirty) render();
  }
  if (screen === 'sample') {
    fitSample();
    renderAscii();
    renderSamplePanel();
  }
  requestAnimationFrame(frame);
}

/** The pointer is over `h` (or off the map, when null). */
function hoverHex(h) {
  if (screen !== 'battle') return;
  if (h === null) {
    if (s.hover) {
      s.hover = null;
      s.dirty = true;
    }
    return;
  }
  if (!s.hover || !sameHex(s.hover, h)) {
    s.hover = h;
    s.heldAt = h;
    s.dirty = true;
  }
}

/** A mouse button on `h`: left selects, moves or places; right cancels or undoes. */
function pressHex(h, button) {
  if (screen !== 'battle' || !playerTurn(s)) return;
  if (button === 2) {
    // The right button cancels a unit waiting to be placed; otherwise it undoes the last action.
    if (s.placing !== null) {
      s.placing = null;
      s.message = '';
      s.dirty = true;
    } else {
      undoLast(s);
    }
    return;
  }
  if (button !== 0) return;
  s.hover = h;
  s.heldAt = h;
  if (s.placing !== null) placeAt(s, h);
  else click(s, h);
}

stage.addEventListener('contextmenu', (event) => event.preventDefault());
stage.addEventListener(
  'wheel',
  (event) => {
    event.preventDefault();
    s.scale = clampZoom(s.scale * Math.exp(event.deltaY * 0.001));
    s.dirty = true;
  },
  { passive: false },
);

window.addEventListener('keydown', (event) => {
  // V shows the sample map, and goes back to the battle.
  if (event.code === 'KeyV' && (screen === 'battle' || screen === 'sample')) {
    setScreen(screen === 'battle' ? 'sample' : 'battle');
    return;
  }
  if (screen === 'menu') {
    if (event.code === 'KeyR') {
      seed += 1;
      showMenu();
    } else if (event.code === 'Enter') {
      startBattle();
    }
    return;
  }
  if (screen === 'over') {
    if (event.code === 'Enter') {
      seed += 1;
      setScreen('menu');
    }
    return;
  }
  // Zoom works at any time.
  if (event.code === 'Equal') s.scale = clampZoom(s.scale * 0.9);
  if (event.code === 'Minus') s.scale = clampZoom(s.scale / 0.9);
  if (event.code === 'Equal' || event.code === 'Minus') s.dirty = true;
  if (!playerTurn(s)) return;
  if (event.code === 'KeyE') endTurn(s);
  else if (event.code === 'Escape') clearSelection(s);
  else if (DIGIT_TIERS[event.code]) buyTier(s, DIGIT_TIERS[event.code]);
});

el('replay').addEventListener('click', () => {
  if (screen === 'battle' && playerTurn(s)) startReplay(s);
});

el('restart').addEventListener('click', () => {
  if (screen === 'battle') restart(s);
});

window.addEventListener('resize', () => {
  if (s) s.dirty = true;
});

setScreen('sample');
requestAnimationFrame(frame);
