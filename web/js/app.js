// The page: screens, input, and the frame loop. The rules live in sim/, the picture in
// ascii/ (the emoji hex map), and the words in game/text.js. This file only connects them to the DOM.

import { BUILD } from './build.js';
import { STARTER_SEED } from './map/starter.js';
import { ISLANDS, islandMap } from './map/islands.js';
import { onPlanet } from './map/ground.js';
import { FORMULAS, formulaMap } from './map/formulas.js';
import { skirmishMap } from './sim/scenario.js';
import { COLS, ROWS } from './sim/constants.js';
import { continent, islandButton } from './game/world-map.js';
import { worldView } from './game/world-view.js';
import { load as loadCampaign, save as saveCampaign, battleOf, afterBattle, battleSeed } from './lab/campaign.js';
import { finance, header, panel, hexDetails, logHtml, outcomeText } from './game/text.js';
import { poolHtml, listed } from './game/pool.js';
import { withFriends } from './game/friends.js';
import { startWorld, anyDeal } from './sim/scenario.js';
import { emojiHexes } from './ascii/view.js';
import { drawMap, drawWay, hexAt, pointOn, setGlideMs, spotOf, centre, moveBy, turn, fitScale, zoomable, in3d, renderLegend, drawPreview } from './view3d/map.js';
import { sampleSession } from './game/sample.js';
import { unitAt, moveSampleUnit } from './sim/sample.js';
import { canMoveAtAll, unitSnapshot } from './sim/rules.js';
import { BASE_VIEW_SCALE, MIN_VIEW_SCALE, MAX_VIEW_SCALE } from './game/geometry.js';
import {
  newSession,
  hexPixels,
  playerTurn,
  preyNow,
  deploying,
  aiStep,
  checkOutcome,
  callRecruit,
  click,
  draggable,
  grab,
  clearSelection,
  startReplay,
  restart,
  endTurn,
  watchers,
  stepTime,
  glideTime,
  roundOrder,
  acting,
  unseenBy,
  seatName,
  canSkip,
  skip,
  skipDone,
  held,
  heldTargets,
  preyAt,
  drop,
  shownUnit,
  wayOfHeld,
} from './game/session.js';
import { cardOfUnit, cardOfRecruit, cardHtml, esc } from './game/unit-card.js';
import { css, sideColour } from './game/colours.js';
import { initiativeOf, recruitKey } from './sim/initiative.js';
import { reserveRecruit } from './sim/roster.js';
import { watchUi, uiMode, setUiMode, currentUi, UI_MODES } from './game/ui-mode.js';
import { sameHex, key, distance } from './core/hex.js';

const el = (id) => document.getElementById(id);
const stage = el('emoji-map');
renderLegend(el('legend'));
renderLegend(el('ascii-legend'));
/** The world map of the islands: moved with a drag, zoomed with the wheel. */
const world = worldView(el('world'), el('islands'));
el('world-in').addEventListener('click', () => world.zoomBy(1.25));
el('world-out').addEventListener('click', () => world.zoomBy(0.8));
el('world-fit').addEventListener('click', () => world.fit());

/** The seed of the random island. */
let seed = 1 + Math.floor(Math.random() * 1e6);
/** 'menu', 'friends', 'battle', 'over' or 'sample'. */
let screen = 'menu';
/** The island picked on the menu: an index into menuChoices(). */
let picked = 0;
/** How many people play the next game at this screen (P on the menu). */
let players = 1;
/** The most people a game seats: one for each faction a map can have. */
const MAX_PLAYERS = 6;
/** The live game, while on the battle screen. */
let s = newSession(STARTER_SEED, ISLANDS[0]);
let last = performance.now();

function setScreen(next) {
  screen = next;
  document.body.dataset.screen = next;
  if (next === 'menu') showMenu();
  if (next === 'over') showOver();
  if (s) s.dirty = true;
}

/** The sections of the menu, in order: a heading for each and where its maps come from, over its cards. */
const SECTIONS = [
  { id: 'islands', title: 'Islands', from: 'Drawn by hand (map/islands.js).' },
  { id: 'random', title: 'Random', from: 'Grown from a seed by the map generator (map/mapgen.js), with equal starts.' },
  { id: 'formula', title: 'Formulas', from: 'Drawn by famous formulas, the same from each of the three starts (map/formulas.js).' },
];

/** Playing with friends, each in their own browser (game/friends.js). */
const friends = withFriends({
  choices: () => menuChoices().map((c) => ({ name: c.name, blurb: c.blurb, make: () => (c.island ? startWorld(STARTER_SEED, c.island, anyDeal()) : startWorld(c.seed, null, anyDeal())) })),
  picked: () => picked,
  show: (next) => setScreen(next),
  play: (session) => {
    s = session;
    showRollInBattle();
    setScreen('battle');
  },
});
el('to-friends').addEventListener('click', () => {
  friends.render();
  setScreen('friends');
});
el('invite').addEventListener('click', () => friends.copy());

/** What the menu offers, in the order of SECTIONS: each { name, blurb, section, island } or { name, blurb, section, seed }. */
function menuChoices() {
  return [
    ...ISLANDS.map((island) => ({ name: island.name, blurb: island.blurb, section: 'islands', island })),
    { name: `Seed ${seed}`, blurb: `A random ${onPlanet(seed) ? 'planet' : 'field in space'} grown from seed ${seed}, every start the same size. Roll a new seed (or press R) for another.`, section: 'random', seed },
    ...FORMULAS.map((f) => ({ name: f.name, blurb: `${f.blurb} Three players, each start the same.`, section: 'formula', island: { formula: f.id, seed: 1, name: f.name, blurb: f.blurb } })),
  ];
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

/** Moves the pick along the cards, without redrawing them. */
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
  const head = { 0: 'Victory: the enemy squad is beaten.', 1: 'Defeat: your squad is beaten.', draw: 'Draw: both lost as many robots.' }[report.winner];
  const pilots = report.grown.map((g) => (g.dead ? (g.how === 'blast' ? `${g.name} died in the blast.` : `${g.name} was taken by the parasite, robot and all.`) : `${g.name}: ${g.xp} experience${g.to > g.from ? `, level ${g.from} → ${g.to}` : ''}${g.pilot.injuries?.length ? `, hurt` : ''}.`));
  const loot = report.loot.length ? `Taken off the enemy: ${report.loot.length} part(s).` : '';
  return [head, `${report.rounds} rounds. ${report.scrap} scrap from the minerals.`, ...pilots, loot, 'Press Enter to go back to the hangar.'].filter(Boolean).join('\n');
}

function overText() {
  if (campaign) return campaignOver();
  if (s.online) return `${outcomeText(s.world, s.outcome)}.\n\n${friends.hosting() ? 'Play again takes everyone back to the start.' : 'Stay here: the host can start another game.'}`;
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
  el('over-again').hidden = campaign !== null || (Boolean(s.online) && !friends.hosting());
  el('over-menu').textContent = campaign ? 'Hangar' : s.online ? 'Leave the game' : 'Islands';
}

function startBattle() {
  const choice = menuChoices()[picked];
  s = choice.island ? newSession(STARTER_SEED, choice.island, players, anyDeal()) : newSession(choice.seed, null, players, anyDeal());
  // A map with fewer factions seats fewer people.
  if (s.local.length < players) s.message = `This map has ${s.local.length} faction(s): ${s.local.length} player(s) play it.`;
  showRollInBattle();
  setScreen('battle');
}

/** The battle's buttons that not every game has: "New seed" is for a random island, and no one starts a game with friends over by themselves. */
function showRollInBattle() {
  el('new-seed').hidden = !s || s.island !== null;
  el('restart').hidden = Boolean(s?.online);
  el('invite').hidden = !s?.online;
  el('to-menu').textContent = s?.online ? 'Leave' : 'Islands';
}

/** Leaves the game with friends, if one is on and the player means it. Returns whether they are out of it. */
function leaveFriends() {
  if (!friends.on()) return true;
  if (s.outcome === 'ongoing' && !window.confirm(friends.hosting() ? 'You host this game: it ends for everyone. Leave?' : 'Leave the game? The computer plays on for you.')) return false;
  friends.leave();
  return true;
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
  const fit = fitScale(s.world, W, H);
  // The whole map, new or of a new size, goes to the middle of the room there is round it.
  if (fit !== s.fit && battleZoom.zoom() === 1) centred = false;
  s.fit = fit;
  s.scale = s.fit / battleZoom.zoom();
}

/** How far, in px, a finger may be from the middle of the hex it means: a hex can be smaller than a finger. */
const FINGER = 22;

/**
 * What fingers do on the map in `root` (game/touch.js), for zoomable's `touch`: a tap is a click, on the hex it
 * most likely means, and a drag that starts on a unit of yours carries it. Dropped where it can't go, the unit
 * stays held, so a slip costs nothing. `game` says what can be done: `draggable(h)`, `pickable(h)`, `targets()` (where
 * the held unit can go, and whom it can strike), `from()` (its hex, or null), `press(h)`, `grab(h)`, `drop(h)`, `carrying(on)`, and `aim(h)`, the hex
 * a carried unit would go to, or null.
 */
function touchPlay(root, game) {
  let goes = new Set();
  const look = () => {
    goes = new Set(game.targets().map(key));
  };
  const target = (h) => goes.has(key(h));
  const near = (x, y, wanted) => hexAt(root, x, y, wanted, FINGER);
  // The held unit floats over its own hex when no finger has it.
  const rest = () => {
    const from = game.from();
    pointOn(root, from && { hex: from });
  };
  const over = () => {
    game.carrying(false);
    game.aim(null);
    rest();
  };
  const onto = (x, y) => near(x, y, (h) => target(h) || sameHex(h, game.from() ?? h));
  return {
    tap(x, y) {
      look();
      // Another unit of yours within a finger's reach comes before a hex beside it: looking at the wrong unit costs
      // nothing, sending the held one off does.
      const from = game.from();
      const other = (o) => game.pickable(o) && !(from && sameHex(o, from));
      const unit = near(x, y, other);
      const h = unit && other(unit) ? unit : near(x, y, (o) => target(o) || game.pickable(o));
      if (h) game.press(h);
      rest();
    },
    carries: (x, y) => {
      const h = near(x, y, game.draggable);
      return Boolean(h && game.draggable(h));
    },
    grab(x, y) {
      game.grab(near(x, y, game.draggable));
      look();
      game.carrying(true);
    },
    carry(x, y) {
      const near = onto(x, y);
      const h = near && target(near) ? near : null;
      pointOn(root, { x, y }, h);
      game.aim(h);
    },
    drop(x, y) {
      const r = root.getBoundingClientRect();
      const inside = x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
      const h = inside ? onto(x, y) : null;
      if (h && target(h)) game.drop(h);
      over();
    },
    letGo: over,
  };
}

/**
 * The battle map's zoom and drag, the same code as every hex map's: the wheel zooms about the
 * pointer, a drag moves round the map. It goes from the furthest out (0.75x) to the closest view
 * (5x, or closer when a small map fits the screen closer).
 */
const battleZoom = zoomable(stage, () => {
  s.dirty = true;
  render();
}, {
  buttons: false,
  touch: touchPlay(stage, {
    draggable: (h) => screen === 'battle' && draggable(s, h),
    pickable: (h) => playerTurn(s) && shownUnit(s, h) !== null,
    targets: () => [...heldTargets(s), ...emojiHexes(s).cells.filter((c) => preyAt(s, c.h)).map((c) => c.h)],
    from: () => held(s)?.from ?? null,
    press: (h) => {
      if (screen !== 'battle' || !playerTurn(s)) return;
      s.hover = null;
      click(s, h);
    },
    grab: () => {
      s.hover = null;
      grab(s);
    },
    drop: (h) => {
      if (screen === 'battle' && playerTurn(s)) drop(s, h);
    },
    aim: (h) => {
      aimed = h;
      showWay();
    },
    carrying: (on) => {
      s.carried = on;
      s.dirty = true;
      document.body.classList.toggle('m-carry', on);
    },
  }),
  // The whole map can always be seen, on a small screen too.
  min: () => Math.min(1, (s.fit ?? MAX_VIEW_SCALE) / MAX_VIEW_SCALE),
  max: () => (s.fit ?? MIN_VIEW_SCALE) / Math.min(MIN_VIEW_SCALE, s.fit ?? MIN_VIEW_SCALE),
});

/** Whether the map has been brought to the middle of the screen since it was last fitted. */
let centred = false;
function centreMap() {
  centred = true;
  centre(stage);
}

/** On a desktop, moves the map up from under the pool, as far as there is room over it. */
function clearPool() {
  if (document.body.dataset.ui !== 'desktop' || !deploying(s)) return;
  const rows = s.world.query('HexPos', 'TileTerrain').map((id) => s.world.get(id, 'HexPos').hex);
  const at = (h) => spotOf(stage, h)?.y ?? 0;
  const [low, high] = [rows.reduce((a, b) => (b.r < a.r ? b : a)), rows.reduce((a, b) => (b.r > a.r ? b : a))];
  const hex = hexPixels(s.scale);
  const over = Math.min(at(low), at(high)) - hex * 0.6 - Math.max(el('header').getBoundingClientRect().bottom, el('turn-order').getBoundingClientRect().bottom) - 8;
  const under = Math.max(at(low), at(high)) + hex * 0.6 - el('pool').getBoundingClientRect().top;
  if (over > 0 && under > 0) moveBy(stage, 0, -Math.min(over, under));
}

/** Whether the player has something to let go of: a robot being deployed, or a unit they look at in the turn of another. */
const letsGo = (game) => playerTurn(game) && (game.recruit !== null || game.looks !== null);

/** What the screen last heeded (heedTurn): the unit whose turn it is, and how much has been done since. */
let heeded = '';
/** When a unit of the player's begins its turn, and after each thing it does, it is brought into sight, with those it can strike. On a phone the pool comes up for a mothership. */
function heedTurn() {
  const unit = playerTurn(s) ? s.game.resource('Turn').now.unit : null;
  const now = `${unit} ${unit === null ? '' : s.history.length}`;
  if (now === heeded) return;
  heeded = now;
  if (unit === null) return;
  // It comes up again after each robot sent out, while more can come.
  mobile.sheet = deploying(s) ? 'pool' : null;
  if (deploying(s) && battleZoom.zoom() === 1) clearPool();
  const h = s.world.get(unit, 'HexPos').hex;
  if (!bringIn([h])) centre(stage, h);
  const prey = preyNow(s).map((t) => t.hex).sort((a, b) => distance(a, h) - distance(b, h));
  if (prey.length && !bringIn([h, ...prey], 26)) bringIn([h, prey[0]], 26);
}
/** Whether `hexes` are in sight, well off the edge of the map's window. With `margin` it moves the map to have them all that many px off it, if there is room. */
function bringIn(hexes, margin = null) {
  const at = hexes.map((h) => spotOf(stage, h)).filter(Boolean);
  const r = stage.getBoundingClientRect();
  const off = margin ?? Math.min(r.width, r.height) * 0.12;
  const [xs, ys] = [at.map((p) => p.x), at.map((p) => p.y)];
  /** How far what lies from `lo` to `hi` has to move to be between `from` and `to`, or null when it is longer. */
  const by = (lo, hi, from, to) => (hi - lo > to - from ? null : lo < from ? from - lo : hi > to ? to - hi : 0);
  const dx = by(Math.min(...xs), Math.max(...xs), r.left + off, r.right - off);
  const dy = by(Math.min(...ys), Math.max(...ys), r.top + off, r.bottom - off);
  if (dx === 0 && dy === 0) return true;
  if (margin === null || dx === null || dy === null) return false;
  moveBy(stage, dx, dy);
  return true;
}

/** Paints the battle screen when anything has changed. */
function render() {
  fitView();
  s.dirty = false;
  renderBattleEmoji();
  renderOrder();
  el('header').textContent = header(s);
  const f = finance(s.world, s.me);
  el('coins').textContent = `Minerals ${f.coins}`;
  el('upkeep').textContent = `For energy −${f.uses}`;
  el('next').textContent = `Next round ${f.next}`;
  el('short').textContent = f.short > 0 ? `SHORT OF ENERGY: ${f.short} province(s) with too few minerals, their furthest units run on their cores` : '';
  setHtml(el('pool'), poolHtml(s));
  const mine = playerTurn(s);
  el('act-end').disabled = !mine;
  el('act-drop').disabled = !letsGo(s);
  el('act-skip').disabled = !canSkip(s);
  renderUnitCard();
  // The pool shows in your mothership's turn, and makes way for the hexes under it while you put a robot down.
  document.body.classList.toggle('holding', !deploying(s) || s.recruit !== null || s.looks !== null);
  // Now that what lies over the map has its size.
  if (!centred) centreMap();
  if (mobile.frame) frameHome();
  heedTurn();
  el('panel-text').textContent = panel(s);
  renderMobile(f);
  // The battle log fills the lower part of the side panel: its last 200 lines, scrolled to the newest when it changes. While the
  // game is on it leaves out the rivals' own business.
  const logText = logHtml(s.world, s.outcome === 'ongoing' ? watchers(s) : null);
  if (el('log').dataset.html !== logText) {
    setHtml(el('log'), logText);
    el('log').scrollTop = el('log').scrollHeight;
  }
  el('build').textContent = `build ${BUILD} | zoom ${(BASE_VIEW_SCALE / s.scale).toFixed(2)}x`;
}

/** The strip of who acts when this round, the first first: your robots' names in your colour, the one acting now lit, those that have had their turn dimmed. A click on one of yours shows its card. */
function renderOrder() {
  const now = acting(s);
  const chips = roundOrder(s).map(({ entity, name, side, roll, place, done }) =>
    `<li data-unit="${entity}" class="${side === s.me ? 'mine' : ''}${done && entity !== now ? ' done' : ''}"${entity === now ? ' data-now' : ''} style="--side:${css(sideColour(side))}" title="${esc(name)}: initiative ${roll}"><b>${place}</b> ${esc(name)}</li>`);
  setHtml(el('turn-order'), chips.join(''));
  // The one acting now stays in sight: on a phone the strip is one line, scrolled to it (scrollIntoView would move the page too).
  const strip = el('turn-order');
  const chip = strip.querySelector('[data-now]');
  if (!chip) return;
  const [box, at] = [strip.getBoundingClientRect(), chip.getBoundingClientRect()];
  strip.scrollLeft += at.left + at.width / 2 - box.left - box.width / 2;
  strip.scrollTop += at.top + at.height / 2 - box.top - box.height / 2;
}

/**
 * The mobile UI's parts (mobile.css): the top bar's round and minerals, the news line, the bottom
 * bar's buttons, and which sheet is up. The unit's panel comes up by itself for a unit you tapped; the pool, the log and help come up from their buttons, one sheet at a time.
 */
function renderMobile(f) {
  if (document.body.dataset.ui !== 'mobile') return;
  el('m-status').textContent = header(s).split('\n')[0];
  el('m-money').innerHTML = `◆ ${f.coins}<small class="${f.short > 0 ? 'short' : ''}">${f.short > 0 ? 'short of energy!' : `next ${f.next}`}</small>`;
  el('m-toast').textContent = touchWords(s.message ?? '');
  const mine = playerTurn(s);
  el('m-pool').disabled = !deploying(s);
  el('m-drop').disabled = !letsGo(s);
  el('m-end').textContent = canSkip(s) ? 'Skip' : 'End turn';
  el('m-end').disabled = !mine && !canSkip(s);
  if (!deploying(s)) mobile.sheet = mobile.sheet === 'pool' ? null : mobile.sheet;
  const sheet = mobile.sheet ?? (el('unit-sheet').hidden ? null : 'panel');
  for (const name of ['panel', 'pool', 'log', 'help']) document.body.classList.toggle(`m-${name}`, sheet === name || (name === 'panel' && sheet === 'help'));
  document.body.classList.toggle('m-sheet', sheet !== null);
  // A unit's card is a low strip under the map: a tap on it shows it all, until another unit has its place.
  const unit = `${s.recruit} ${s.looks ?? current}`;
  if (mobile.unit !== unit) {
    mobile.unit = unit;
    mobile.tall = false;
  }
  document.body.classList.toggle('m-tall', mobile.tall);
  el('m-pool').classList.toggle('on', sheet === 'pool');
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
 * The mobile UI's state: the sheet opened by a button ('pool', 'log' or 'help'), or null; and
 * whether a new battle is still to be framed (frameHome); and the unit whose panel is up, and whether it shows in full.
 */
const mobile = { sheet: null, frame: false, unit: null, tall: false };

/**
 * On a phone held upright the whole map is a thin strip: a new battle starts zoomed in so the map
 * fills the screen's height, your mothership in the middle. Pinch out to see it all.
 */
function frameHome() {
  mobile.frame = false;
  const W = stage.clientWidth;
  const H = stage.clientHeight;
  // Up to three times as wide as the screen.
  const f = (s.fit / fitScale(s.world, 3 * W, H)) * 0.95;
  const base = s.world.query('Base', 'Side', 'HexPos').find((id) => s.world.get(id, 'Side').side === s.me);
  const h = base !== undefined ? s.world.get(base, 'HexPos').hex : null;
  const r = stage.getBoundingClientRect();
  const at = (h && spotOf(stage, h)) ?? { x: r.left + W / 2, y: r.top + H / 2 };
  if (f > 1.05) battleZoom.zoomBy(f, at);
  // The mothership to the middle of the screen.
  if (h) centre(stage, h);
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
el('m-pool').addEventListener('click', () => toggleSheet('pool'));
el('unit-sheet').addEventListener('click', () => {
  mobile.tall = !mobile.tall;
  s.dirty = true;
});
el('m-zoom-in').addEventListener('click', () => battleZoom.zoomBy(1.4));
el('m-zoom-out').addEventListener('click', () => battleZoom.zoomBy(1 / 1.4));
el('m-zoom-fit').addEventListener('click', () => {
  battleZoom.zoomBy(1 / battleZoom.zoom());
  if (in3d) centre(stage);
});
// A flat map does not turn.
for (const id of ['m-turn', 'act-turn']) {
  el(id).hidden = !in3d;
  el(id).addEventListener('click', () => turn(stage, 1));
}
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
 * The unit the pointer is over, any side's, if the map shows it (one hidden is not): its entity, or null.
 */
function hoveredUnit() {
  const cell = s.hover && emojiHexes(s).cells.find((c) => sameHex(c.h, s.hover));
  const id = cell?.entity ?? cell?.wrecks?.[0].entity;
  return id !== null && id !== undefined && s.world.has(id, 'Unit') ? id : null;
}

/** The unit whose turn it is, or was last while no one the player sees has one, if they see it still: its entity, or null. */
let current = null;
function currentUnit() {
  const there = (id) => id !== null && s.world.has(id, 'Unit') && !unseenBy(s)(unitSnapshot(s.world, id));
  current = acting(s) ?? (there(current) ? current : null);
  return current;
}

/**
 * The units' cards. The one whose turn it is, any side's, has its own on top of the side panel (desktop), or in the strip under the map (mobile).
 * The unit the pointer is over, yours or an enemy's, the robot you are deploying, or the unit you clicked has one along the bottom of the map; on
 * a phone it takes the place of the other.
 */
function renderUnitCard() {
  const shown = screen === 'battle';
  const recruit = shown && s.recruit ? reserveRecruit(s.world, s.me, s.recruit) : null;
  const over = shown ? hoveredUnit() : null;
  const card = over !== null ? cardOfUnit(s.world, over) : recruit ? cardOfRecruit(recruit, initiativeOf(s.world, recruitKey(s.me, recruit.id)), s.me) : shown && s.looks !== null ? cardOfUnit(s.world, s.looks) : null;
  const now = shown ? currentUnit() : null;
  const turn = now === null ? null : cardOfUnit(s.world, now);
  const whose = (c) => (c.side === s.me && s.local.length === 1 ? 'yours' : seatName(s, c.side));
  for (const [root, c] of [[el('unit-bar'), card], [el('unit-sheet'), document.body.dataset.ui === 'mobile' ? card ?? turn : turn]]) {
    root.hidden = !c;
    setHtml(root, c ? cardHtml(c, whose(c)) : '');
  }
}

el('turn-order').addEventListener('click', (e) => {
  const id = Number(e.target.closest('li.mine')?.dataset.unit);
  if (!id || !playerTurn(s)) return;
  clearSelection(s);
  s.selected = s.looks = id;
  render();
});

/**
 * The battle as the emoji map: every side's units, the owners' colours, the reach and the rings,
 * at the session's zoom. Redrawn only when what it shows changes.
 */
let battleEmojiShape = '';
/** The hex a finger carries the held unit over, or null: with the mouse it is the hovered one. */
let aimed = null;
/** The path the held unit would take to the hex it is over. */
const showWay = () => drawWay(stage, wayOfHeld(s, aimed ?? s.hover));
function renderBattleEmoji() {
  const map = emojiHexes(s);
  const W = hexPixels(s.scale);
  const shape = JSON.stringify([map, W]);
  if (shape === battleEmojiShape) return showWay();
  battleEmojiShape = shape;
  drawMap(stage, map, W, {
    onEnter: (h) => hoverHex(h),
    onLeave: () => hoverHex(null),
    onPress: (h, button) => pressHex(h, button),
    onDrop: (h) => {
      if (screen !== 'battle' || !playerTurn(s)) return;
      s.hover = h;
      drop(s, h);
    },
    canDrag: (h) => screen === 'battle' && draggable(s, h),
    onGrab: () => grab(s),
  });
  showWay();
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
}, {
  root: el('ascii'),
  touch: touchPlay(el('ascii'), {
    draggable: sampleCanDrag,
    pickable: (h) => unitAt(sample.world, h) !== undefined,
    targets: () => heldTargets(sample),
    from: () => held(sample)?.from ?? null,
    press: (h) => {
      samplePress(h);
      sample.hover = h;
      samplePanelText = null;
    },
    grab: (h) => {
      sample.selected = unitAt(sample.world, h) ?? null;
    },
    drop: samplePress,
    carrying: () => {},
    aim: () => {},
  }),
});
/** Whether the sample's unit on `h` can be dragged. */
function sampleCanDrag(h) {
  return unitAt(sample.world, h) !== undefined && canMoveAtAll(unitSnapshot(sample.world, unitAt(sample.world, h)));
}
function renderAscii() {
  // The picked unit is held as in a battle (session.js): it floats under the pointer, and the
  // hexes it can go to are lit.
  const map = emojiHexes(sample, null);
  const W = hexPixels(sample.scale) * sampleZoom;
  const shape = JSON.stringify([map, W]);
  if (shape === asciiShape) return;
  asciiShape = shape;
  drawMap(el('ascii'), map, W, {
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
    canDrag: sampleCanDrag,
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
const SAMPLE_HELP = 'Click a unit to pick it up (or drag it), then a free land hex to put it there; right click lets go. Zoom with the mouse wheel (or + and − in the map\'s corner), drag the map to look round, and turn it with ↻ or a drag of the right button.';

/** The side panel of the sample: everything about the hovered hex, or the overview. Redrawn only when it changes. */
let samplePanelText = '';
function renderSamplePanel() {
  const text = [SAMPLE_HELP, sample.hover ? hexDetails(sample.world, sample.hover) : ''].filter(Boolean).join('\n\n');
  if (text === samplePanelText) return;
  samplePanelText = text;
  el('sample-panel').textContent = text;
}

/** The most time the game's steps take of a frame, in ms. */
const FRAME_MS = 12;
function frame(now) {
  const dt = now - last;
  last = now;
  if (screen === 'battle' || screen === 'over') {
    s.aiClock += dt;
    // After a Skip the steps come faster, several in a frame if need be.
    if (skipDone(s)) s.fast = false;
    // Each step stays on screen as long as what it shows takes.
    let stepMs = stepTime(s);
    setGlideMs(s.fast ? Math.min(glideTime(s), stepMs * 0.45) : glideTime(s));
    const until = performance.now() + FRAME_MS;
    for (let n = 0; s.aiClock >= stepMs && n < 60 && performance.now() < until; n++, stepMs = stepTime(s)) {
      s.aiClock -= stepMs;
      aiStep(s);
      if (skipDone(s)) {
        s.fast = false;
        s.aiClock = 0;
        break;
      }
    }
    if (!s.fast && s.aiClock > stepMs) s.aiClock = stepMs;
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
  if (screen !== 'battle' || (h && s.hover ? sameHex(s.hover, h) : h === s.hover)) return;
  s.hover = h;
  s.dirty = true;
}

/** A mouse button on `h`: left does what a click does there (session.js click); right lets go. */
function pressHex(h, button) {
  if (screen !== 'battle' || !playerTurn(s)) return;
  if (button === 2) {
    clearSelection(s);
    s.message = '';
    return;
  }
  if (button !== 0) return;
  s.hover = h;
  click(s, h);
}

stage.addEventListener('contextmenu', (event) => event.preventDefault());

window.addEventListener('keydown', (event) => {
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
  // Its keys are for its fields.
  if (screen === 'friends') return;
  if (screen === 'over') {
    if (event.code === 'Enter' && !s.online) leaveOver();
    return;
  }
  // Zoom works at any time.
  if (event.code === 'Equal') battleZoom.zoomBy(1 / 0.9);
  if (event.code === 'Minus') battleZoom.zoomBy(0.9);
  if (event.code === 'Equal' || event.code === 'Minus') s.dirty = true;
  if (event.code === 'KeyR') turn(stage, event.shiftKey ? -1 : 1);
  if (event.code === 'KeyS' && !playerTurn(s)) {
    skip(s);
    return;
  }
  if (!playerTurn(s)) return;
  if (event.code === 'KeyE') endTurn(s);
  else if (event.code === 'Escape') clearSelection(s);
  else if (/^Digit[1-9]$/.test(event.code)) {
    // The number keys deploy the recruits of your pool, as its grid shows them.
    const r = listed(s.world, s.me)[Number(event.code.slice(5)) - 1];
    if (r) callRecruit(s, r.id);
  }
});

// The mouse can do all the keys do: the action bar, a click on a robot of the pool to deploy it.
el('act-end').addEventListener('click', () => {
  if (screen === 'battle' && playerTurn(s)) endTurn(s);
});
el('act-drop').addEventListener('click', () => {
  if (screen === 'battle' && playerTurn(s)) clearSelection(s);
});
el('act-skip').addEventListener('click', () => {
  if (screen === 'battle') skip(s);
});
el('act-zoom-in').addEventListener('click', () => battleZoom.zoomBy(1 / 0.9));
el('act-zoom-out').addEventListener('click', () => battleZoom.zoomBy(0.9));
el('pool').addEventListener('click', (event) => {
  const robot = event.target.closest('[data-recruit]');
  if (screen !== 'battle' || !robot || !playerTurn(s)) return;
  callRecruit(s, robot.dataset.recruit);
  pointOn(stage, null);
  // On mobile the pool's sheet goes down, to show where the unit can go.
  if (mobile.sheet === 'pool') mobile.sheet = null;
});
el('to-sample').addEventListener('click', () => setScreen('sample'));
el('sample-back').addEventListener('click', () => setScreen('menu'));
/** From the end of a game: to the islands, or, after the hangar's battle, back to the hangar. */
function leaveOver() {
  if (friends.on()) friends.leave();
  if (campaign) location.href = 'hangar.html';
  else setScreen('menu');
}
el('over-menu').addEventListener('click', leaveOver);
el('over-again').addEventListener('click', () => {
  // The hangar's battle is played once: its result is already kept.
  if (campaign) return leaveOver();
  if (s.online) return friends.again();
  restart(s, anyDeal());
  setScreen('battle');
});

el('replay').addEventListener('click', () => {
  if (screen === 'battle' && s.replay === null) startReplay(s);
});

el('restart').addEventListener('click', () => {
  if (screen !== 'battle' || s.online) return;
  restart(s, anyDeal());
});

el('to-menu').addEventListener('click', () => {
  if (leaveFriends()) setScreen('menu');
});
// On a random island: a new island from a new seed, without going back to the menu.
el('new-seed').addEventListener('click', () => {
  if (screen !== 'battle' || s.island !== null) return;
  rollSeed();
  picked = menuChoices().findIndex((c) => c.seed !== undefined);
  s = newSession(seed, null, players, anyDeal());
  setScreen('battle');
});
window.addEventListener('resize', () => {
  if (s) s.dirty = true;
});

// game.html?campaign: the battle of the hangar's campaign (lab/campaign.js), a game on its small map.
const kept = new URLSearchParams(location.search).has('campaign') ? loadCampaign() : null;
if (kept?.loadout.some((o) => o.pilot !== null)) {
  campaign = { state: kept, result: null };
  s = newSession(battleSeed(kept), { name: 'Hangar battle', build: () => battleOf(kept) });
  s.message = 'Your squad waits at the mothership: send it out in the mothership\'s turn. After 30 rounds, whoever lost fewer robots wins.';
  setScreen('battle');
} else setScreen(friends.invited ? 'friends' : 'menu');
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
