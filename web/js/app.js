// The page: screens, input, and the frame loop. The rules live in sim/, the picture in
// ascii/ (the emoji hex map), and the words in game/text.js. This file only connects them to the DOM.

import { BUILD } from './build.js';
import { ALL_TIERS } from './sim/tier.js';
import { STARTER_SEED } from './map/starter.js';
import { ISLANDS, islandMap } from './map/islands.js';
import { KONKR_SECTIONS } from './map/konkr-islands.js';
import { generate } from './map/mapgen.js';
import { COLS, ROWS } from './sim/constants.js';
import { drawPreview } from './game/preview.js';
import { LESSONS, lessonIsland, checkLesson } from './game/tutorial.js';
import { loadCustomMap, saveCustomMap } from './game/custom-map.js';
import { konkrTextToIsland } from './game/konkr-map.js';
import { islandProblems } from './map/islands.js';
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
  click,
  hoverAt,
  clearSelection,
  undoLast,
  startReplay,
  restart,
  endTurn,
  upgradeStat,
  AI_STEP_MS,
} from './game/session.js';
import { renderUpgrade } from './game/upgrade.js';
import { sameHex } from './core/hex.js';

const el = (id) => document.getElementById(id);
const stage = el('emoji-map');
renderEmojiLegend(el('legend'));
renderEmojiLegend(el('ascii-legend'));

/** The seed of the random island. */
let seed = 1 + Math.floor(Math.random() * 1e6);
/** 'menu', 'battle', 'over' or 'sample'. */
let screen = 'menu';
/** The island picked on the menu: an index into menuChoices(). */
let picked = 0;
/** The live game, while on the battle screen. */
let s = newSession(STARTER_SEED, ISLANDS[0]);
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
    'Take every rival base. You lose if you lose all of yours.\n' +
    'Each turn every province earns a coin per tile and pays its units; units that cannot be paid rebel.\n' +
    'Each unit has an attack and a defence, and two equal units merge into the next step up.'
  );
}

/** The sections of the menu, in order: a heading for each and where its maps come from, over its cards. */
const SECTIONS = [
  { id: 'tutorial', title: 'Tutorial', from: 'Lessons written for this game (game/tutorial.js).' },
  { id: 'islands', title: 'Our islands', from: 'Drawn for this game (map/islands.js and map/starter.js).' },
  { id: 'custom', title: 'Your map', from: "The map you imported from Konkr's map editor, kept in this browser." },
  { id: 'random', title: 'Random', from: 'Grown from a seed by the map generator (map/mapgen.js).' },
  // Konkr's expeditions and test maps (map/konkr-islands.js, converted by tools/konkr-islands.mjs).
  ...KONKR_SECTIONS,
];

/**
 * What the menu offers, in the order of SECTIONS: the tutorial, this game's islands, the map
 * imported from Konkr if there is one, a random island, then Konkr's expeditions and test maps. Each is
 * { name, blurb, section, island } or { name, blurb, section, seed }.
 */
function menuChoices() {
  const tutorial = {
    name: 'Tutorial',
    blurb: `Learn the rules by playing: ${LESSONS.length} short lessons, from moving a unit to taking a rival's base.`,
    section: 'tutorial',
    tutorial: true,
  };
  const card = (island) => ({ name: island.name, blurb: island.blurb, section: island.section ?? 'islands', island });
  const choices = [tutorial, ...ISLANDS.filter((i) => i.source !== 'konkr').map(card)];
  const custom = loadCustomMap();
  if (custom) choices.push({ name: custom.name || 'Your map', blurb: custom.blurb || 'The map you imported from Konkr.', section: 'custom', island: custom, custom: true });
  choices.push({ name: 'Random island', blurb: `A new island grown from seed ${seed}. Press R for another.`, section: 'random', seed });
  // Konkr's maps, section by section in the order of SECTIONS.
  for (const sec of KONKR_SECTIONS) choices.push(...ISLANDS.filter((i) => i.section === sec.id).map(card));
  return choices;
}

/** The map a choice plays on, for its picture. */
function choiceMap(choice) {
  if (choice.tutorial) return islandMap({ id: 'tutorial', rows: LESSONS[LESSONS.length - 1].land });
  if (choice.island) return islandMap(choice.island);
  const map = generate(choice.seed, COLS, ROWS);
  return { tiles: map.tiles.map((t) => ({ ...t, region: 0 })), extras: [] };
}

function showMenu() {
  el('menu-text').textContent = menuText();
  const choices = menuChoices();
  picked = Math.min(picked, choices.length - 1);
  const cards = choices.map((choice, i) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `island${i === picked ? ' picked' : ''}`;
    card.setAttribute('role', 'option');
    card.setAttribute('aria-selected', String(i === picked));
    const canvas = document.createElement('canvas');
    const title = document.createElement('h2');
    title.textContent = choice.name;
    const blurb = document.createElement('p');
    blurb.textContent = choice.blurb;
    card.append(canvas, title, blurb);
    card.addEventListener('click', () => {
      picked = i;
      startBattle();
    });
    return card;
  });
  // Each section: its heading, then a grid of its cards.
  el('islands').replaceChildren(
    ...SECTIONS.filter((sec) => choices.some((c) => c.section === sec.id)).map((sec) => {
      const section = document.createElement('section');
      section.className = 'island-section';
      section.setAttribute('role', 'group');
      section.setAttribute('aria-label', sec.title);
      const heading = document.createElement('h2');
      heading.textContent = sec.title;
      const from = document.createElement('p');
      from.className = 'island-source';
      from.textContent = sec.from;
      const grid = document.createElement('div');
      grid.className = 'island-grid';
      grid.append(...cards.filter((_, i) => choices[i].section === sec.id));
      section.append(heading, from, grid);
      return section;
    }),
  );
  // The pictures are drawn once the cards have their size.
  requestAnimationFrame(() => {
    cards.forEach((card, i) => drawPreview(card.querySelector('canvas'), choiceMap(choices[i])));
  });
  cards[picked]?.scrollIntoView({ block: 'nearest' });
}

/** Moves the pick along the cards, without redrawing them: there are a few hundred. */
function movePick(step) {
  const cards = [...el('islands').querySelectorAll('.island')];
  const n = cards.length;
  cards[picked]?.classList.remove('picked');
  cards[picked]?.setAttribute('aria-selected', 'false');
  picked = (picked + step + n) % n;
  cards[picked].classList.add('picked');
  cards[picked].setAttribute('aria-selected', 'true');
  cards[picked].scrollIntoView({ block: 'nearest' });
}

function overText() {
  const headline = {
    won: 'Victory: every rival base is yours.',
    lost: 'Defeat: you have lost every base.',
    draw: 'Draw: neither side finished the job.',
  }[s.outcome] ?? 'Draw: neither side finished the job.';
  return `${headline}\n\nPress Enter to pick an island.`;
}

function showOver() {
  el('over-text').textContent = overText();
  el('over-title').textContent = outcomeLabel(s.outcome);
}

function startBattle() {
  const choice = menuChoices()[picked];
  if (choice.tutorial) {
    startLesson(0);
    return;
  }
  s = choice.island ? newSession(STARTER_SEED, choice.island) : newSession(choice.seed);
  setScreen('battle');
}

/** Starts lesson `index` of the tutorial; past the last one, back to the menu. */
function startLesson(index) {
  if (index >= LESSONS.length) {
    setScreen('menu');
    return;
  }
  s = newSession(STARTER_SEED, lessonIsland(index));
  s.tutorial = { index, done: false, failed: false };
  s.message = 'Read the lesson on the right, then play.';
  setScreen('battle');
}

/** The lesson box in the side panel: the lesson's text and goal, shown only in the tutorial. */
function renderLesson() {
  const box = el('lesson');
  box.hidden = !s.tutorial;
  if (!s.tutorial) return;
  const lesson = LESSONS[s.tutorial.index];
  el('lesson-step').textContent = `Lesson ${s.tutorial.index + 1} of ${LESSONS.length}`;
  el('lesson-title').textContent = lesson.title;
  el('lesson-text').replaceChildren(
    ...lesson.text.map((t) => {
      const p = document.createElement('p');
      p.textContent = t;
      return p;
    }),
  );
  el('lesson-goal').textContent = `${s.tutorial.done ? '✓' : 'Goal:'} ${lesson.goal}`;
  el('lesson-goal').classList.toggle('done', s.tutorial.done);
  const last = s.tutorial.index + 1 >= LESSONS.length;
  el('lesson-next').textContent = s.tutorial.done ? (last ? 'Finish (N)' : 'Next lesson (N)') : 'Skip lesson';
  el('lesson-next').classList.toggle('ready', s.tutorial.done);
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

/**
 * Keeps a zoom between the closest view (1.67x, or closer when a small map, such as a tutorial
 * lesson's, fits the screen closer) and the furthest out (0.75x).
 */
function clampZoom(scale) {
  const closest = Math.min(MIN_VIEW_SCALE, s.fit ?? MIN_VIEW_SCALE);
  return Math.min(MAX_VIEW_SCALE, Math.max(closest, scale));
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
  renderUpgrade(el('upgrade'), s);
  el('panel-text').textContent = panel(s);
  renderLesson();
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
    if (screen === 'battle') checkLesson(s);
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
    hoverAt(s, null);
    return;
  }
  if (!s.hover || !sameHex(s.hover, h)) {
    s.hover = h;
    s.heldAt = h;
    s.dirty = true;
    hoverAt(s, h);
  }
}

/** A mouse button on `h`: left picks up a unit or puts the held one down; right lets go or undoes. */
function pressHex(h, button) {
  if (screen !== 'battle' || !playerTurn(s)) return;
  if (button === 2) {
    // The right button lets go of a unit you hold (picked up or bought); otherwise it undoes the last action.
    if (s.placing !== null || (s.selected !== null && !s.autoSelected)) {
      clearSelection(s);
      s.message = '';
    } else {
      undoLast(s);
    }
    return;
  }
  if (button !== 0) return;
  s.hover = h;
  s.heldAt = h;
  click(s, h);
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
  // Typing in a text box (the Konkr import) is not a game key.
  if (event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement) return;
  // V shows the sample map, and goes back to the battle.
  if (event.code === 'KeyV' && (screen === 'battle' || screen === 'sample')) {
    setScreen(screen === 'battle' ? 'sample' : 'battle');
    return;
  }
  if (screen === 'menu') {
    if (event.code === 'KeyR') {
      seed = 1 + Math.floor(Math.random() * 1e6);
      picked = menuChoices().findIndex((c) => c.seed !== undefined);
      showMenu();
    } else if (event.code === 'ArrowRight' || event.code === 'ArrowDown') {
      event.preventDefault();
      movePick(1);
    } else if (event.code === 'ArrowLeft' || event.code === 'ArrowUp') {
      event.preventDefault();
      movePick(-1);
    } else if (event.code === 'Enter') {
      event.preventDefault();
      startBattle();
    }
    return;
  }
  if (screen === 'over') {
    if (event.code === 'Enter') setScreen('menu');
    return;
  }
  // Zoom works at any time.
  if (event.code === 'Equal') s.scale = clampZoom(s.scale * 0.9);
  if (event.code === 'Minus') s.scale = clampZoom(s.scale / 0.9);
  if (event.code === 'Equal' || event.code === 'Minus') s.dirty = true;
  // N goes on to the next lesson once this one is done.
  if (event.code === 'KeyN' && s.tutorial?.done) {
    startLesson(s.tutorial.index + 1);
    return;
  }
  if (!playerTurn(s)) return;
  if (event.code === 'KeyE') endTurn(s);
  else if (event.code === 'Escape') clearSelection(s);
  else if (DIGIT_TIERS[event.code]) buyTier(s, DIGIT_TIERS[event.code]);
});

// A button in the upgrade panel buys that stat for the unit you clicked.
el('upgrade').addEventListener('click', (event) => {
  const b = event.target.closest('button[data-stat]');
  if (screen === 'battle' && b) upgradeStat(s, b.dataset.stat, b.dataset.resist ?? null);
});

el('replay').addEventListener('click', () => {
  if (screen === 'battle' && playerTurn(s)) startReplay(s);
});

el('restart').addEventListener('click', () => {
  if (screen === 'battle') restart(s);
});

el('to-menu').addEventListener('click', () => setScreen('menu'));
el('lesson-next').addEventListener('click', () => {
  if (s.tutorial) startLesson(s.tutorial.index + 1);
});

window.addEventListener('resize', () => {
  if (s) s.dirty = true;
});

// Importing a map made in Konkr's map editor: it becomes the player's map on the menu.
const konkrStatus = (text) => {
  el('konkr-status').textContent = text;
};
function openKonkrImport(open) {
  el('konkr-import').hidden = !open;
  konkrStatus('');
  if (open) el('konkr-text').focus();
}
async function importKonkr(text) {
  let island;
  try {
    island = await konkrTextToIsland(text);
  } catch (e) {
    konkrStatus(`Can't import it: ${e.message}.`);
    return;
  }
  const problems = islandProblems(island);
  if (problems.length) {
    konkrStatus(`It can't be played here: ${problems.join('; ')}.`);
    return;
  }
  saveCustomMap(island);
  picked = menuChoices().findIndex((c) => c.custom);
  showMenu();
  el('konkr-text').value = '';
  konkrStatus(`Imported ${island.name}: it is picked on the menu.${island.notes.length ? `\n${island.notes.join('.\n')}.` : ''}`);
}
el('konkr-open').addEventListener('click', () => openKonkrImport(el('konkr-import').hidden));
el('konkr-close').addEventListener('click', () => openKonkrImport(false));
el('konkr-import-go').addEventListener('click', () => importKonkr(el('konkr-text').value));
el('konkr-file-open').addEventListener('click', () => el('konkr-file').click());
el('konkr-file').addEventListener('change', async (event) => {
  const file = event.target.files[0];
  if (file) await importKonkr(await file.text());
  event.target.value = '';
});

setScreen('menu');
requestAnimationFrame(frame);
