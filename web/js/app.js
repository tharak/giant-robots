// The page: screens, input, and the frame loop. The rules live in sim/, the picture in
// ascii/ (the emoji hex map), and the words in game/text.js. This file only connects them to the DOM.

import { BUILD } from './build.js';
import { ALL_TIERS } from './sim/tier.js';
import { STARTER_SEED } from './map/starter.js';
import { ISLANDS, islandMap } from './map/islands.js';
import { KONKR_SECTIONS } from './map/konkr-islands.js';
import { FORMULAS, formulaMap } from './map/formulas.js';
import { skirmishMap } from './sim/scenario.js';
import { COLS, ROWS } from './sim/constants.js';
import { drawPreview } from './game/preview.js';
import { continent, islandButton } from './game/world-map.js';
import { worldView } from './game/world-view.js';
import { LESSONS, lessonIsland, checkLesson } from './game/tutorial.js';
import { loadCustomMap, saveCustomMap } from './game/custom-map.js';
import { konkrTextToIsland } from './game/konkr-map.js';
import { islandProblems } from './map/islands.js';
import { load as loadCampaign, save as saveCampaign, battleOf, afterBattle, battleSeed } from './lab/campaign.js';
import { finance, header, panel, hexDetails, log, logHtml, outcomeText } from './game/text.js';
import { renderBuy } from './game/buy.js';
import { emojiHexes } from './ascii/view.js';
import { drawEmojiMap, renderEmojiLegend, setGlideMs, GLIDE_MS_PER_HEX } from './ascii/render.js';
import { sampleSession } from './game/sample.js';
import { zoomable } from './ascii/zoom.js';
import { unitAt, moveSampleUnit } from './sim/sample.js';
import { canMoveAtAll, unitSnapshot } from './sim/rules.js';
import { BASE_VIEW_SCALE, MIN_VIEW_SCALE, MAX_VIEW_SCALE } from './game/geometry.js';
import {
  newSession,
  fitScale,
  mapSize,
  hexPixels,
  playerTurn,
  aiStep,
  checkOutcome,
  callRecruit,
  buyTier,
  click,
  draggable,
  grab,
  hoverAt,
  clearSelection,
  undoLast,
  undoAt,
  startReplay,
  restart,
  endTurn,
  takeOver,
  seatName,
  sight,
  watchers,
  AI_STEP_MS,
  STRIKE_MS,
  skip,
  skipDone,
  held,
} from './game/session.js';
import { cardOfUnit, cardOfRecruit, cardHtml } from './game/unit-card.js';
import { isRostered, reserves, rosterOf, reserveRecruit } from './sim/roster.js';
import { watchUi, uiMode, setUiMode, currentUi, UI_MODES } from './game/ui-mode.js';
import { sameHex } from './core/hex.js';

const el = (id) => document.getElementById(id);
const stage = el('emoji-map');
renderEmojiLegend(el('legend'));
renderEmojiLegend(el('ascii-legend'));
/** The world map of the islands: moved with a drag, zoomed with the wheel. */
const world = worldView(el('world'), el('islands'));
el('world-in').addEventListener('click', () => world.zoomBy(1.25));
el('world-out').addEventListener('click', () => world.zoomBy(0.8));
el('world-fit').addEventListener('click', () => world.fit());

/** The seed of the random island. */
let seed = 1 + Math.floor(Math.random() * 1e6);
/** 'menu', 'battle', 'over' or 'sample'. */
let screen = 'menu';
/** The island picked on the menu: an index into menuChoices(). */
let picked = 0;
/** How many people play the next game at this screen, taking turns (P on the menu). */
let players = 1;
/** The most people a game seats: one for each faction a map can have. */
const MAX_PLAYERS = 6;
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

/** The sections of the menu, in order: a heading for each and where its maps come from, over its cards. */
const SECTIONS = [
  { id: 'custom', title: 'Your map', from: "The map you imported from Konkr's map editor, kept in this browser." },
  { id: 'random', title: 'Random', from: 'Grown from a seed by the map generator (map/mapgen.js), with equal starts.' },
  { id: 'formula', title: 'Formulas', from: 'Drawn by famous formulas, the same from each of the three starts (map/formulas.js).' },
  // Konkr's expeditions and test maps (map/konkr-islands.js, converted by tools/konkr-islands.mjs).
  ...KONKR_SECTIONS,
];

/**
 * What the menu offers, in the order of SECTIONS: the map imported from Konkr if there is one, a
 * random island, then Konkr's expeditions and test maps. Each is { name, blurb, section, island }
 * or { name, blurb, section, seed }.
 */
function menuChoices() {
  const card = (island) => ({ name: island.name, blurb: island.blurb, section: island.section, island });
  const choices = [];
  const custom = loadCustomMap();
  if (custom) choices.push({ name: custom.name || 'Your map', blurb: custom.blurb || 'The map you imported from Konkr.', section: 'custom', island: custom, custom: true });
  choices.push({ name: `Seed ${seed}`, blurb: `A random island grown from seed ${seed}, every start the same size. Roll a new seed (or press R) for another.`, section: 'random', seed });
  for (const f of FORMULAS) choices.push({ name: f.name, blurb: `${f.blurb} Three players, each start the same.`, section: 'formula', island: { formula: f.id, seed: 1, name: f.name, blurb: f.blurb } });
  // Konkr's maps, section by section in the order of SECTIONS.
  for (const sec of KONKR_SECTIONS) choices.push(...ISLANDS.filter((i) => i.section === sec.id).map(card));
  return choices;
}

/** The map a choice plays on, for its picture. */
function choiceMap(choice) {
  if (choice.island?.formula) return { ...formulaMap(choice.island.formula, choice.island.seed), extras: [] };
  if (choice.island) return islandMap(choice.island);
  // The starts in their factions' colours (map/even-starts.js gives them regions 1 to 3).
  return { ...skirmishMap(choice.seed, COLS, ROWS), extras: [] };
}

function showMenu() {
  const choices = menuChoices();
  picked = Math.min(picked, choices.length - 1);
  const islands = choices.map((choice, i) => {
    const island = islandButton(choice.name, choice.blurb);
    island.classList.toggle('picked', i === picked);
    island.setAttribute('aria-selected', String(i === picked));
    island.addEventListener('click', () => {
      picked = i;
      startBattle();
    });
    island.addEventListener('mouseenter', () => showIslandInfo(choice));
    island.addEventListener('focus', () => showIslandInfo(choice));
    return island;
  });
  // The world: one continent per section that has maps, its islands on it.
  el('islands').replaceChildren(
    ...SECTIONS.filter((sec) => choices.some((c) => c.section === sec.id)).map((sec, index) => {
      const extras = sec.id === 'random' ? [rollButton()] : [];
      return continent(sec, islands.filter((_, i) => choices[i].section === sec.id), index, extras);
    }),
  );
  showIslandInfo(choices[picked]);
  // The menu is on screen now (setScreen showed it first), so the continents have their size.
  world.layout();
  // The pictures are drawn once the islands have their size, sharp enough to zoom in on.
  requestAnimationFrame(() => {
    islands.forEach((island, i) => drawPreview(island.querySelector('canvas'), choiceMap(choices[i]), 2));
  });
}

/** The bar under the world map: the name and blurb of the island pointed at or picked. */
function showIslandInfo(choice) {
  if (!choice) return;
  el('island-info').textContent = `${choice.name} — ${choice.blurb}`;
}

/** Sets how many people play the next game, and shows it on the menu's button. */
function setPlayers(n) {
  players = n;
  el('players').textContent = `Players: ${n}`;
}
el('players').addEventListener('click', () => setPlayers(players % MAX_PLAYERS + 1));

/** A new seed for the random island. */
function rollSeed() {
  seed = 1 + Math.floor(Math.random() * 1e6);
}

/** The random continent's button: rolls a new seed and picks its island. */
function rollButton() {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'roll-seed';
  button.textContent = '🎲 Roll new seed';
  button.addEventListener('click', () => {
    rollSeed();
    picked = menuChoices().findIndex((c) => c.seed !== undefined);
    showMenu();
  });
  return button;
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
  world.show(cards[picked]);
  showIslandInfo(menuChoices()[picked]);
}

/** The hangar's campaign whose battle is being played (game.html?campaign), and its result once it is over. */
let campaign = null;

/** The battle's end, for the campaign: the hangar takes what came of it (lab/campaign.js afterBattle), once. */
function campaignOver() {
  if (!campaign.result) {
    campaign.result = afterBattle(campaign.state, s.game);
    saveCampaign(campaign.result.state);
  }
  const { report } = campaign.result;
  const head = { 0: 'Victory: the enemy squad is out.', 1: 'Defeat: your squad is out.', draw: 'Draw: neither squad finished the job.' }[report.winner];
  const pilots = report.grown.map((g) => (g.dead ? (g.how === 'blast' ? `${g.name} died in the blast.` : `${g.name} was taken by the parasite, robot and all.`) : `${g.name}: ${g.xp} experience${g.to > g.from ? `, level ${g.from} → ${g.to}` : ''}${g.pilot.injuries?.length ? `, hurt` : ''}.`));
  const loot = report.loot.length ? `Taken off the enemy: ${report.loot.length} part(s).` : '';
  return [head, `${report.rounds} rounds. ${report.scrap} scrap from the minerals.`, ...pilots, loot, 'Press Enter to go back to the hangar.'].filter(Boolean).join('\n');
}

function overText() {
  if (campaign) return campaignOver();
  if (s.local.length > 1) return `${outcomeText(s.world, s.outcome)}.\n\nPress Enter to pick an island.`;
  const headline = {
    won: 'Victory: every rival mothership is yours.',
    lost: 'Defeat: you have lost every mothership.',
    draw: 'Draw: neither side finished the job.',
  }[s.outcome] ?? 'Draw: neither side finished the job.';
  return `${headline}\n\nPress Enter to pick an island.`;
}

function showOver() {
  el('over-text').textContent = overText();
  el('over-title').textContent = outcomeText(s.world, s.outcome);
}

function startBattle() {
  const choice = menuChoices()[picked];
  s = choice.island ? newSession(STARTER_SEED, choice.island, players) : newSession(choice.seed, null, players);
  // A map with fewer factions seats fewer people.
  if (s.local.length < players) s.message = `This map has ${s.local.length} faction(s): ${s.local.length} player(s) play it.`;
  showRollInBattle();
  setScreen('battle');
}

/** The battle's "New seed" button shows only on a random island. */
function showRollInBattle() {
  el('new-seed').hidden = !s || s.island !== null || Boolean(s.tutorial);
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
 * Fits the whole map to the screen, at the battle's zoom (ascii/zoom.js): a new battle starts with
 * the whole map; after that a resize keeps the zoom.
 */
function fitView() {
  const W = stage.clientWidth;
  const H = stage.clientHeight;
  if (W === 0 || H === 0) return;
  if (s.fit === null) {
    battleZoom.reset();
    mobile.frame = document.body.dataset.ui === 'mobile';
  }
  s.fit = fitScale(s.world, W, H);
  s.scale = s.fit / battleZoom.zoom();
}

/**
 * The battle map's zoom and drag, the same code as every hex map's: the wheel zooms about the
 * pointer, a drag moves round the map. It goes from the furthest out (0.75x) to the closest view
 * (5x, or closer when a small map, such as a tutorial lesson's, fits the screen closer).
 */
const battleZoom = zoomable(stage, () => {
  s.dirty = true;
  render();
}, {
  buttons: false,
  min: () => (s.fit ?? MAX_VIEW_SCALE) / MAX_VIEW_SCALE,
  max: () => (s.fit ?? MIN_VIEW_SCALE) / Math.min(MIN_VIEW_SCALE, s.fit ?? MIN_VIEW_SCALE),
});

/** Paints the battle screen when anything has changed. */
function render() {
  fitView();
  s.dirty = false;
  renderBattleEmoji();
  if (mobile.frame) frameHome();
  el('header').textContent = header(s);
  const f = finance(s.world, s.me);
  el('coins').textContent = `Minerals ${f.coins}`;
  el('upkeep').textContent = `Upkeep -${f.upkeep}`;
  el('next').textContent = `After upkeep ${f.next}`;
  el('short').textContent = f.short > 0 ? `NEEDS SUPPLY: ${f.short} province(s) short, their furthest units live on their supplies` : '';
  renderBuy(el('buy'), s);
  const mine = playerTurn(s);
  el('act-end').disabled = !mine;
  el('act-drop').disabled = !mine || (s.placing === null && (s.selected === null || s.autoSelected));
  el('act-undo').disabled = !mine || !s.history.some((r) => r.side === s.me);
  el('act-skip').disabled = mine || Boolean(s.fast) || s.handover !== null || (s.outcome !== 'ongoing' && !s.replay);
  renderUnitCard();
  el('panel-text').textContent = panel(s, sight(s));
  renderLesson();
  renderMobile(f);
  // The log tells only of what happened in sight.
  const seen = sight(s);
  // The battle log fills half the side panel: its last 200 lines, scrolled to the newest when it changes.
  const logText = logHtml(s.world, seen === null ? () => true : (h) => seen.has(`${h.q},${h.r}`), seen === null ? null : watchers(s), 200);
  if (el('log').dataset.html !== logText) {
    setHtml(el('log'), logText);
    el('log').scrollTop = el('log').scrollHeight;
  }
  renderHandover();
  el('build').textContent = `build ${BUILD} | zoom ${(BASE_VIEW_SCALE / s.scale).toFixed(2)}x`;
}

/**
 * With several people at one screen, the card that hides the map between their plans: it names the
 * player whose turn it is to plan, and a click (or Enter) shows them the map.
 */
function renderHandover() {
  const card = el('handover');
  card.hidden = screen !== 'battle' || s.handover === null;
  if (card.hidden) return;
  el('handover-title').textContent = `${seatName(s, s.handover)}'s orders`;
  el('handover-text').textContent = `Pass the screen to ${seatName(s, s.handover)}. The others look away: the map shows what ${seatName(s, s.handover)} can see.`;
}
/**
 * The mobile UI's parts (mobile.css): the top bar's round and minerals, the news line, the bottom
 * bar's buttons, and which sheet is up. The unit's panel comes up by itself for a unit you tapped
 * (or a lesson); Buy, the log and help come up from their buttons, one sheet at a time.
 */
function renderMobile(f) {
  if (document.body.dataset.ui !== 'mobile') return;
  el('m-status').textContent = header(s).split('\n')[0];
  el('m-money').innerHTML = `◆ ${f.coins}<small class="${f.short > 0 ? 'short' : ''}">${f.short > 0 ? 'needs supply!' : `next ${f.next}`}</small>`;
  el('m-toast').textContent = touchWords(s.message ?? '');
  const mine = playerTurn(s);
  const held = s.placing !== null || (s.selected !== null && !s.autoSelected);
  el('m-buy').disabled = !mine;
  el('m-undo').disabled = !mine || !s.history.some((r) => r.side === s.me);
  el('m-drop').disabled = !mine || !held;
  const skipping = !mine && s.handover === null && !s.fast && (s.outcome === 'ongoing' || s.replay);
  el('m-end').textContent = skipping ? 'Skip' : 'End turn';
  el('m-end').disabled = !mine && !skipping;
  if (!mine) mobile.sheet = mobile.sheet === 'buy' ? null : mobile.sheet;
  const unitUp = !el('lesson').hidden || (s.selected !== null && !s.autoSelected && s.placing === null);
  const sheet = mobile.sheet ?? (unitUp ? 'panel' : null);
  for (const name of ['panel', 'buy', 'log', 'help']) document.body.classList.toggle(`m-${name}`, sheet === name || (name === 'panel' && sheet === 'help'));
  document.body.classList.toggle('m-sheet', sheet !== null);
  el('m-buy').classList.toggle('on', sheet === 'buy');
}

/** The session's messages are written for the mouse and keys: on a phone, in words for touch. */
function touchWords(text) {
  return text
    .replace(/\bEsc cancels\b/g, 'Let go cancels')
    .replace(/\bright click\b/gi, 'Let go')
    .replace(/\bClick\b/g, 'Tap')
    .replace(/\bclick\b/g, 'tap');
}

/**
 * The mobile UI's state: the sheet opened by a button ('buy', 'log' or 'help'), or null; and
 * whether a new battle is still to be framed (frameHome).
 */
const mobile = { sheet: null, frame: false };

/**
 * On a phone held upright the whole map is a thin strip: a new battle starts zoomed in so the map
 * fills the screen's height, your mothership in the middle. Pinch out to see it all.
 */
function frameHome() {
  mobile.frame = false;
  const size = mapSize(s.world);
  const W = stage.clientWidth;
  const H = stage.clientHeight;
  const f = Math.min(s.fit / (size.h / H), s.fit / (size.w / W) * 3) * 0.9;
  const base = s.world.query('Base', 'Side', 'HexPos').find((id) => s.world.get(id, 'Side').side === s.me);
  const h = base !== undefined ? s.world.get(base, 'HexPos').hex : null;
  const spot = h && stage.querySelector(`[data-hex="${h.q},${h.r}"]`)?.getBoundingClientRect();
  const r = stage.getBoundingClientRect();
  const at = spot ? { x: spot.left + spot.width / 2, y: spot.top + spot.height / 2 } : { x: r.left + W / 2, y: r.top + H / 2 };
  if (f > 1.05) battleZoom.zoomBy(f, at);
  // The mothership to the middle of the screen.
  const now = h && stage.querySelector(`[data-hex="${h.q},${h.r}"]`)?.getBoundingClientRect();
  if (now) {
    stage.scrollLeft += now.left + now.width / 2 - (r.left + W / 2);
    stage.scrollTop += now.top + now.height / 2 - (r.top + H / 2);
  }
}
/** Sets body[data-ui] again (watchUi, at the end of this file). */
let applyUi = null;

/** Opens the sheet `name`, or closes it when it is up. */
function toggleSheet(name) {
  mobile.sheet = mobile.sheet === name ? null : name;
  closeMobileMenu();
  s.dirty = true;
}

function closeMobileMenu() {
  document.body.classList.remove('m-menu');
  el('m-menu').setAttribute('aria-expanded', 'false');
}

el('m-menu').addEventListener('click', () => {
  const open = document.body.classList.toggle('m-menu');
  el('m-menu').setAttribute('aria-expanded', String(open));
});
el('buttons').addEventListener('click', (event) => {
  if (event.target.closest('button') && !event.target.closest('#m-log, #m-help')) closeMobileMenu();
});
el('m-log').addEventListener('click', () => toggleSheet('log'));
el('m-help').addEventListener('click', () => toggleSheet('help'));
el('m-buy').addEventListener('click', () => toggleSheet('buy'));
el('m-undo').addEventListener('click', () => {
  if (screen === 'battle' && playerTurn(s)) undoLast(s);
});
el('m-drop').addEventListener('click', () => {
  if (screen === 'battle' && playerTurn(s)) clearSelection(s);
  mobile.sheet = null;
});
el('m-end').addEventListener('click', () => {
  if (screen !== 'battle') return;
  mobile.sheet = null;
  if (playerTurn(s)) endTurn(s);
  else skip(s);
});
el('m-toast').addEventListener('click', () => {
  s.message = '';
  s.dirty = true;
});
// A tap on the map closes the menu, and a sheet opened by a button (the unit's panel stays).
stage.addEventListener('pointerdown', () => {
  closeMobileMenu();
  if (mobile.sheet === 'log' || mobile.sheet === 'help') {
    mobile.sheet = null;
    s.dirty = true;
  }
});

/** The menu's UI button: the mode chosen, and the UI it gives here. */
function showUiMode() {
  const mode = uiMode();
  el('ui-mode').textContent = `UI: ${mode === 'auto' ? `Auto (${currentUi()})` : mode[0].toUpperCase() + mode.slice(1)}`;
}
el('ui-mode').addEventListener('click', () => {
  setUiMode(UI_MODES[(UI_MODES.indexOf(uiMode()) + 1) % UI_MODES.length]);
  applyUi?.();
  showUiMode();
});

/** Sets `root`'s HTML only when it changes, so a click is not lost to a redraw between press and release. */
function setHtml(root, html) {
  if (root.dataset.html === html) return;
  root.innerHTML = html;
  root.dataset.html = html;
}

/**
 * The unit the pointer is over, any side's, if the map shows it (one hidden is not):
 * its entity and the world it is drawn from, or null.
 */
function hoveredUnit() {
  if (!s.hover) return null;
  const cell = emojiHexes(s).cells.find((c) => sameHex(c.h, s.hover));
  const id = cell?.entity;
  if (id === undefined || id === null) return null;
  const world = s.world.has(id, 'Unit') ? s.world : s.game?.has(id, 'Unit') ? s.game : null;
  return world ? { id, world } : null;
}

/**
 * The card along the bottom of the map (desktop) and in the sheet (mobile): the unit the pointer is over, yours or an
 * enemy's; else the unit you selected or hold, or the recruit you are deploying.
 */
function renderUnitCard() {
  const shown = screen === 'battle' && s.handover === null;
  const id = shown ? (held(s)?.unit ?? s.selected) : null;
  const recruit = shown && s.placing !== null && s.recruit ? reserveRecruit(s.world, s.me, s.recruit) : null;
  const over = shown ? hoveredUnit() : null;
  const card = over ? cardOfUnit(over.world, over.id) : recruit ? cardOfRecruit(recruit) : id !== null && !s.autoSelected ? cardOfUnit(s.world, id) : null;
  const html = card ? cardHtml(card) : '';
  for (const root of [el('unit-bar'), el('unit-sheet')]) {
    root.hidden = !card;
    setHtml(root, html);
  }
}

el('handover-go').addEventListener('click', () => {
  takeOver(s);
  render();
});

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
    canDrag: (h) => screen === 'battle' && draggable(s, h),
    onGrab: (h) => {
      s.hover = h;
      grab(s, h);
    },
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

/**
 * The sample's map: every side's units. Click a unit to pick it up (or drag it), then a free land
 * hex to put it there: a faction's unit takes the hex for its side, The map zooms
 * and drags as every hex map does (ascii/zoom.js), to look at them closely.
 */
let asciiShape = '';
/** How far the sample's map is zoomed in, from the map fitted to its pane (ascii/zoom.js). */
let sampleZoom = 1;
zoomable(el('sample-side'), (zoom) => {
  sampleZoom = zoom;
  asciiShape = '';
  renderAscii();
});
function renderAscii() {
  // The picked unit is held as in a battle (session.js): it floats under the pointer, and the
  // hexes it can go to are ringed.
  const map = emojiHexes(sample, null);
  const W = hexPixels(sample.scale) * sampleZoom;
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
    onPress: (h, button) => {
      if (button !== 0) sample.selected = null;
      else samplePress(h);
      samplePanelText = null;
    },
    canDrag: (h) => unitAt(sample.world, h) !== undefined && canMoveAtAll(unitSnapshot(sample.world, unitAt(sample.world, h))),
    onGrab: (h) => {
      sample.selected = unitAt(sample.world, h) ?? null;
    },
  });
}

/** A click on `h` in the sample: picks up the unit there, or puts the picked one down on it. */
function samplePress(h) {
  const there = unitAt(sample.world, h);
  if (there !== undefined) sample.selected = there === sample.selected ? null : there;
  else if (sample.selected !== null && moveSampleUnit(sample.world, sample.selected, h)) sample.selected = null;
}

/** What the sample's mouse and keys do. */
const SAMPLE_HELP = 'Click a unit to pick it up (or drag it), then a free land hex to put it there; right click lets go. Zoom with the mouse wheel (or + and − in the map\'s corner) and drag the map to look round. B: the fences as 3D belts or flat.';

/** The side panel of the sample: everything about the hovered hex, or the overview. Redrawn only when it changes. */
let samplePanelText = '';
function renderSamplePanel() {
  const text = [SAMPLE_HELP, sample.hover ? hexDetails(sample.world, sample.hover) : ''].filter(Boolean).join('\n\n');
  if (text === samplePanelText) return;
  samplePanelText = text;
  el('sample-panel').textContent = text;
}

function frame(now) {
  const dt = now - last;
  last = now;
  if (screen === 'battle' || screen === 'over') {
    s.aiClock += dt;
    // After a Skip the steps come faster, several in a frame if need be, to end within a second.
    if (skipDone(s)) s.fast = null;
    // A strike stays on screen longer than a step of the moves, so its floating text can be read.
    const struck = (s.lastEvents ?? []).some((e) => e.type === 'Fought' && e.target !== null);
    const stepMs = s.fast?.stepMs ?? (struck ? STRIKE_MS : AI_STEP_MS);
    setGlideMs(s.fast ? Math.min(GLIDE_MS_PER_HEX, stepMs * 0.45) : GLIDE_MS_PER_HEX);
    for (let n = 0; s.aiClock >= stepMs && n < 60; n++) {
      s.aiClock -= stepMs;
      aiStep(s);
      if (skipDone(s)) {
        s.fast = null;
        s.aiClock = 0;
        break;
      }
    }
    if (!s.fast && s.aiClock > stepMs) s.aiClock = stepMs;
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
      // On a hex with one of your planned orders, that order is taken back; elsewhere the last.
      undoAt(s, h);
    }
    return;
  }
  if (button !== 0) return;
  s.hover = h;
  s.heldAt = h;
  click(s, h);
}

stage.addEventListener('contextmenu', (event) => event.preventDefault());

window.addEventListener('keydown', (event) => {
  // Typing in a text box (the Konkr import) is not a game key.
  if (event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement) return;
  // V shows the sample map from the islands, and goes back to them.
  if (event.code === 'KeyV' && (screen === 'menu' || screen === 'sample')) {
    setScreen(screen === 'menu' ? 'sample' : 'menu');
    return;
  }
  if (screen === 'sample' && sample.selected !== null) {
    if (event.code === 'Escape') sample.selected = null;
    samplePanelText = null;
    return;
  }
  if (screen === 'menu') {
    if (event.code === 'KeyP') {
      setPlayers(players % MAX_PLAYERS + 1);
    } else if (event.code === 'KeyR') {
      rollSeed();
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
    } else if (event.code === 'Equal' || event.code === 'NumpadAdd') {
      world.zoomBy(1.25);
    } else if (event.code === 'Minus' || event.code === 'NumpadSubtract') {
      world.zoomBy(0.8);
    } else if (event.code === 'Digit0' || event.code === 'Numpad0') {
      world.fit();
    }
    return;
  }
  if (screen === 'over') {
    if (event.code === 'Enter') leaveOver();
    return;
  }
  // Zoom works at any time.
  if (event.code === 'Equal') battleZoom.zoomBy(1 / 0.9);
  if (event.code === 'Minus') battleZoom.zoomBy(0.9);
  if (event.code === 'Equal' || event.code === 'Minus') s.dirty = true;
  // N goes on to the next lesson once this one is done.
  if (event.code === 'KeyN' && s.tutorial?.done) {
    startLesson(s.tutorial.index + 1);
    return;
  }
  if (s.handover !== null && event.code === 'Enter') {
    takeOver(s);
    return;
  }
  if (event.code === 'KeyS' && !playerTurn(s)) {
    skip(s);
    return;
  }
  if (!playerTurn(s)) return;
  if (event.code === 'KeyE') endTurn(s);
  else if (event.code === 'Escape') clearSelection(s);
  else if (/^Digit[1-9]$/.test(event.code) && isRostered(s.world, s.me)) {
    // In a battle the number keys deploy the recruits of your pool, as the Key lists them.
    const r = reserves(s.world, s.me)[Number(event.code.slice(5)) - 1];
    if (r) callRecruit(s, r.id);
  } else if (DIGIT_TIERS[event.code]) buyTier(s, DIGIT_TIERS[event.code]);
});

// The mouse can do all the keys do: the action bar, a click on a row of the Key to buy that unit.
el('act-end').addEventListener('click', () => {
  if (screen === 'battle' && playerTurn(s)) endTurn(s);
});
el('act-drop').addEventListener('click', () => {
  if (screen === 'battle' && playerTurn(s)) clearSelection(s);
});
el('act-skip').addEventListener('click', () => {
  if (screen === 'battle') skip(s);
});
el('act-undo').addEventListener('click', () => {
  if (screen === 'battle' && playerTurn(s)) undoLast(s);
});
el('act-zoom-in').addEventListener('click', () => battleZoom.zoomBy(1 / 0.9));
el('act-zoom-out').addEventListener('click', () => battleZoom.zoomBy(0.9));
el('buy').addEventListener('click', (event) => {
  const row = event.target.closest('tr[data-tier], tr[data-recruit]');
  if (screen !== 'battle' || !row || !playerTurn(s)) return;
  if (row.dataset.recruit) callRecruit(s, row.dataset.recruit);
  else buyTier(s, row.dataset.tier);
  // On mobile the Key's sheet goes down, to show where the unit can go.
  if (mobile.sheet === 'buy') mobile.sheet = null;
});
el('to-sample').addEventListener('click', () => setScreen('sample'));
el('sample-back').addEventListener('click', () => setScreen('menu'));
/** From the end of a game: to the islands, or, after the hangar's battle, back to the hangar. */
function leaveOver() {
  if (campaign) location.href = 'hangar.html';
  else setScreen('menu');
}
el('over-menu').addEventListener('click', leaveOver);
el('over-again').addEventListener('click', () => {
  // The hangar's battle is played once: its result is already kept.
  if (campaign) return leaveOver();
  restart(s);
  setScreen('battle');
});

el('replay').addEventListener('click', () => {
  if (screen === 'battle' && s.handover === null && s.replay === null) startReplay(s);
});

el('restart').addEventListener('click', () => {
  if (screen !== 'battle') return;
  restart(s);
});

el('to-menu').addEventListener('click', () => {
  setScreen('menu');
});
// On a random island: a new island from a new seed, without going back to the menu.
el('new-seed').addEventListener('click', () => {
  if (screen !== 'battle' || s.island !== null) return;
  rollSeed();
  picked = menuChoices().findIndex((c) => c.seed !== undefined);
  s = newSession(seed, null, 1);
  setScreen('battle');
});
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

// game.html?campaign: the battle of the hangar's campaign (lab/campaign.js), a game on its small map.
const kept = new URLSearchParams(location.search).has('campaign') ? loadCampaign() : null;
if (kept?.loadout.some((o) => o.pilot !== null)) {
  campaign = { state: kept, result: null };
  s = newSession(battleSeed(kept), { name: 'Hangar battle', build: () => battleOf(kept) }, 1, { pools: false });
  s.message = 'Your squad waits at the mothership: deploy it, then end the turn.';
  el('over-menu').textContent = 'Hangar';
  el('over-again').hidden = true;
  setScreen('battle');
} else setScreen('menu');
requestAnimationFrame(frame);

/** Sets the UI now and when the window changes: a new UI lays the maps out again (game/ui-mode.js). */
applyUi = watchUi(() => {
  mobile.sheet = null;
  battleEmojiShape = '';
  s.fit = null;
  s.dirty = true;
  if (screen === 'menu') requestAnimationFrame(() => world.layout());
});
showUiMode();
