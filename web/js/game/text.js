// Words on screen: the header, the side panel and the event log. Pure
// formatting over the simulation state.

import { sameHex } from '../core/hex.js';
import { TERRAIN, TERRAIN_NAMES } from '../map/mapgen.js';
import { GROUNDS } from '../map/ground.js';
import { snapshot, unitSnapshot } from '../sim/rules.js';
import { turnNow, turnDone } from '../sim/round.js';
import { oddsOf } from '../sim/combat.js';
import { FACTIONS, ZOMBIES, SCAVENGERS } from '../sim/constants.js';
import { percentile } from '../combat/percentile.js';
import { weaponOf } from '../combat/robots.js';
import { partName } from '../combat/hangar.js';
import { finds } from '../sim/loot.js';
import { regard } from '../sim/relations.js';
import * as territory from '../sim/territory.js';
import * as treasury from '../sim/treasury.js';
import { basesPerFaction, inGame, winner } from '../sim/world.js';
import { humans, personAt } from '../sim/players.js';
import { playerTurn, deploying, waitsForFriend, acting, held, heldTargets, heldPrey, preyAt, knownTo, seatName } from './session.js';
import { provinceIncome } from '../sim/economy.js';
import { provinceUse, sources, reaches, lasts } from '../sim/energy.js';
import { sideColour as colourOf, css } from './colours.js';

export function outcomeLabel(outcome) {
  switch (outcome) {
    case 'won':
      return 'Victory';
    case 'lost':
      return 'Defeat';
    case 'draw':
      return 'Draw';
    default:
      return 'Ongoing';
  }
}

export function explain(e) {
  switch (e.code) {
    case 'NoSuchUnit':
      return 'that unit is gone';
    case 'NotYours':
      return 'that unit is not yours';
    case 'NotYourTurn':
      return 'it is not the turn of a unit of yours';
    case 'NotItsTurn':
      return "it is another unit's turn";
    case 'NoTarget':
      return 'it cannot reach that';
    case 'MustDefend':
      return 'it must defend itself this turn';
    case 'Acted':
      return 'that unit has already moved this turn';
    case 'NoMove':
      return "it's already there";
    case 'Terrain':
      return "that unit can't move onto that terrain";
    case 'TooFar':
      return 'that hex is out of its reach';
    case 'Blocked':
      return 'a unit stands there';
    case 'NoMothership':
      return 'robots come out of a mothership of yours';
    case 'Occupied':
      return 'that hex is taken';
    case 'Off':
      return 'that robot is off: its core is dry, until energy reaches it';
    case 'CantMove':
      return "that unit can't move";
    case 'NoRecruit':
      return 'that robot is not in your pool';
    case 'Minerals':
      return 'you have too few minerals for a new robot';
    case 'Power':
      return 'you have too few minerals to power one robot more';
    case 'Unfit':
      return 'its pilot is too badly hurt to fight';
    default:
      return e.code;
  }
}

/** What lies on a tile (map/ground.js), and its level when it is not land: "forest", "water, below land". */
function terrainName(world, h) {
  const ground = territory.groundAt(world, h);
  if (!ground) return 'unknown';
  return ground.terrain === TERRAIN.LAND ? ground.name : `${ground.name}, ${TERRAIN_NAMES[ground.terrain]}`;
}

/** What each ground does, for the panel. */
const GROUND_DOES = {
  open: '',
  forest: 'Two moves to enter, one for a pilot good at Stalking, who can hide in it. It blocks the sight of what lies behind it',
  nebula: 'Makes no minerals; no heavy robot enters it unless its pilot is good at Swimming; no fence covers it. One who is good at it can hide in it',
  space: 'Entered on a roll of Flying/Gliding or Jumping',
  water: 'Entered on a roll of Swimming or Flying/Gliding. A pilot good at Swimming can hide in it',
  asteroids: 'Entered on a roll of Climbing or Scaling. A pilot good at one can hide in them. They block the sight of what lies behind them',
  mountains: 'Entered on a roll of Climbing or Scaling. A pilot good at one can hide in them. They block the sight of what lies behind them',
};
const doesOf = (ground) => GROUND_DOES[Object.keys(GROUNDS).find((k) => GROUNDS[k] === ground)];

/**
 * The label under a base: the coins its province holds now (all its units' coins), then what the
 * province adds each turn (income less what becomes energy), e.g. "10+3" or "4-2". A base on no province of
 * its side shows its own coins alone.
 */
export function baseLabel(world, id) {
  const province = territory.provinceOf(world, world.get(id, 'HexPos').hex);
  if (!province || province.owner !== world.get(id, 'Side').side) return String(treasury.coinsOf(world, id));
  const coins = treasury.treasuryOf(world, province);
  const net = provinceIncome(world, province) - provinceUse(world, province);
  return `${coins}${net >= 0 ? '+' : ''}${net}`;
}

/**
 * Everything about the hex `h`: its terrain, owner, base and the units on it,
 * as seen by the side `me` (what is its is "yours").
 */
export function hexDetails(world, h, me = 0) {
  const tile = territory.tileEntity(world, h);
  const lines = [`Hex ${h.q},${h.r}`];
  if (tile === undefined) return [...lines, 'Off the map'].join('\n');

  lines.push(`Terrain: ${terrainName(world, h)}`);
  const does = doesOf(territory.groundAt(world, h));
  if (does) lines.push(does);
  const owner = territory.ownerAt(world, h);
  lines.push(`Owner: ${owner === null ? 'neutral' : owner === me ? 'yours' : `faction ${owner}`}`);
  const holder = treasury.holderOf(world, h);
  if (holder !== null) {
    const at = world.get(holder, 'HexPos').hex;
    lines.push(`Its mineral is collected by the unit at ${at.q},${at.r}`);
  } else if (owner !== null && treasury.isCutOff(world, h)) lines.push('No unit of its side in its province (cut off: no one collects its mineral)');
  else if (owner !== null) lines.push('No unit of its side is near enough, or another side stands on it: no one collects its mineral');
  if (owner === me) lines.push(energyReaches(world, h) ? 'Energy reaches it' : 'No energy reaches it');
  const base = treasury.baseAt(world, h);
  if (base !== undefined) {
    lines.push(`Mothership with ${treasury.coinsOf(world, base)} minerals`);
    const province = territory.provinceOf(world, h);
    if (province) {
      const income = provinceIncome(world, province);
      const uses = provinceUse(world, province);
      const net = income - uses;
      lines.push(`  income ${income} a turn, ${uses} for energy, net ${net >= 0 ? '+' : ''}${net}`);
    }
  }

  const units = snapshot(world).filter((u) => sameHex(u.hex, h));
  if (units.length === 0) lines.push('Units: none');
  for (const u of units) {
    const side = u.side === ZOMBIES ? 'parasite' : u.side === SCAVENGERS ? 'scavengers' : u.side === me ? 'yours' : `faction ${u.side}`;
    lines.push(
      `Unit: ${u.name ?? u.unitName} (${side}${u.acted ? ', acted' : ''})${u.level ? `, level ${u.level}` : ''}`,
      ...fightLines(u).map((l) => `  ${l}`),
      `  ${energyLine(u)}${u.canMove.length > 0 ? `${u.moveAmount} moves` : "can't move"}, holds ${u.coins} minerals`,
    );
    if (u.wreck) lines.push('  a wreck: a repair arm or a mothership beside it repairs it, and any robot of another side takes it unless one of its own guards it');
    else if (u.off) lines.push('  off: any robot of another side beside it takes it, unless one of its own guards it');
    else if (u.immune) lines.push('  no parasite takes it');
  }

  const p = territory.provinceOf(world, h);
  lines.push(!p ? 'Not in a province' : `In a province of ${p.tiles.length} tiles${treasury.isAlive(world, p) ? '' : ', with no unit of its side: cut off'}`);
  return lines.join('\n');
}

/** Whether energy sent out in the province of the hex `h` reaches it. */
function energyReaches(world, h) {
  const province = territory.provinceOf(world, h);
  return Boolean(province) && reaches(sources(province, snapshot(world)), h);
}

/** The energy of the unit `u`, in words, or nothing for one that uses none. */
const energyLine = (u) => (u.uses > 0 ? `energy ${u.energy} of ${u.store}, uses ${u.uses} a round (lasts ${lasts(u.energy, u.uses)}); ` : '');

/** The armour of the parts of `spec`, in words: of its chest, and of the others where they differ. */
export function armourOf(spec) {
  const others = [...new Set(Object.values(spec.armor))].filter((a) => a !== spec.armor.chest);
  return `${spec.armor.chest}${others.length ? ` and ${others.join(', ')}` : ''}`;
}

/** What the unit `u` (rules.js snapshot) fights with, and what ails it. */
function fightLines(u) {
  const w = weaponOf(u.robot);
  const arms = u.armed ? `${w.name}, OB ${u.ob}, reach ${u.reach}` : 'unarmed';
  const state = percentile.status(u.robot).join(', ');
  return [`${arms}; DB ${u.db}, ${armourOf(u.robot.spec)} armour`, `hull ${u.hull} of ${u.maxHull}${state ? `; ${state}` : ''}`];
}

/** One line about the hex under the cursor, as `me` sees it. */
function tileLine(world, h, me) {
  const owner = territory.ownerAt(world, h);
  const ownerText = owner === me ? 'yours' : owner === null ? 'neutral' : `faction ${owner}`;
  const baseText = treasury.isBase(world, h) ? ', mothership' : '';
  return `Hex ${h.q},${h.r}: ${terrainName(world, h)}${baseText}, ${ownerText}`;
}

/** The money of the side `me` across all its provinces. `next`: what it has next round, its units collecting from where they stand now. */
export function finance(world, me = 0) {
  const f = { coins: 0, uses: 0, next: 0, short: 0 };
  let income = 0;
  for (const p of territory.provinces(world, me).filter((p) => treasury.isAlive(world, p))) {
    const held = treasury.treasuryOf(world, p);
    const units = provinceUse(world, p);
    const earn = provinceIncome(world, p);
    f.coins += held;
    income += earn;
    f.uses += units;
    if (held + earn - units < 0) f.short += 1;
  }
  f.next = f.coins + income - f.uses;
  return f;
}

/** What the round is doing now, in words. */
function doing(s) {
  const game = s.game ?? s.world;
  const turn = s.world.resource('Turn');
  if (s.outcome !== 'ongoing') return outcomeText(game, s.outcome);
  if (s.replay) return 'Replaying the last round';
  if (turn.phase !== 'turns') return { end: 'The round ends', income: 'Income', upkeep: 'Upkeep' }[turn.phase];
  if (playerTurn(s)) {
    const { unit } = turnNow(game);
    const u = unitSnapshot(game, unit);
    const does = deploying(s) ? 'send robots out, then end its turn' : u.acted ? 'strike an enemy, or end its turn' : heldPrey(s).length ? 'move or strike' : 'move, or end its turn';
    return `${s.local.length > 1 ? `${seatName(s, s.me)}'s` : 'Your'} turn, ${u.name ?? u.unitName}: ${does}`;
  }
  if (waitsForFriend(s)) return `Waiting for ${seatName(s, turn.now.side)}`;
  const id = acting(s);
  if (id === null) return 'The others take their turns';
  const u = unitSnapshot(s.world, id);
  const side = u.side >= FACTIONS || u.side === s.me ? '' : ` (${seatName(s, u.side)})`;
  return `${u.name ?? u.unitName}${side} acts`;
}

export function header(s) {
  const controls = 'E end turn  Esc let go  S skip  scroll zoom  R turn the map';
  return `Round ${s.world.resource('Turn').round} | ${doing(s)}\n${controls}`;
}

/**
 * The game's result in words: with one person the plain label (outcomeLabel), with more who won
 * ("Player 2 wins") or that the AI did.
 */
export function outcomeText(world, outcome) {
  const seats = humans(world);
  if (seats.length === 1 || outcome === 'draw' || outcome === 'ongoing') return outcomeLabel(outcome);
  const w = winner(world);
  if (outcome === 'won' && seats.includes(w)) return `${personAt(world, w)} wins`;
  return 'Every player is out';
}

/** The panel's lines for the hovered hex in the player's turn: what a click there does. */
function clickLines(s, h) {
  const hold = held(s);
  if (!hold) return [];
  const prey = preyAt(s, h);
  if (prey) {
    const { hit, critical } = oddsOf(knownTo(s), hold.unit, prey.entity);
    return [`Click to strike ${prey.name ?? prey.unitName}: ${percent(hit)} to hit, ${percent(critical)} for a critical`];
  }
  if (!heldTargets(s).some((t) => sameHex(t, h))) return [];
  if (hold.unit === null) return ['Click to send it out here'];
  const near = heldPrey(s).map((t) => t.name ?? t.unitName);
  const parts = finds(knownTo(s), hold.unit, h).map(partName);
  return ['Click to go there', ...(parts.length ? [`It puts on what it finds there: ${parts.join(', ')}`] : []), near.length ? `From there it can strike ${near.join(', ')}` : 'No enemy in reach from there'];
}
const percent = (x) => `${Math.round(100 * x)}%`;

/** Side panel: the hovered tile, then the selected unit, the base, or the overview. */
export function panel(s) {
  const world = s.world;
  const me = s.me ?? 0;
  const lines = [];
  if (s.hover) {
    lines.push(tileLine(world, s.hover, me));
    lines.push(...clickLines(s, s.hover));
    lines.push('');
  }

  if (s.selected !== null) {
    const u = snapshot(world).find((x) => x.entity === s.selected);
    // The one whose turn it is has its card over these lines.
    if (u && u.entity !== acting(s)) {
      lines.push(`${u.name ?? u.unitName} (yours)${u.level ? `, level ${u.level}` : ''}`, ...fightLines(u));
      if (u.uses > 0) lines.push(`Energy ${u.energy} of ${u.store}, uses ${u.uses} a round`);
      lines.push(`Holds ${u.coins} minerals`);
      if (u.canMove.length === 0) lines.push("It can't move");
      else if (u.wreck) lines.push('A wreck: it needs repairs');
      else if (u.off) lines.push('Off: its core is dry');
      else lines.push(turnDone(world, u.entity) ? 'It has had its turn this round' : u.acted ? 'It has moved' : 'It has yet to move');
    }
    if (u) {
      // A unit out on land no one holds stands in no province.
      const p = territory.provinceOf(world, u.hex);
      if (p) {
        if (lines.length && lines.at(-1) !== '') lines.push('');
        provinceLines(world, p, lines);
      }
    }
  } else {
    const mine = snapshot(world).filter((u) => u.side === me && !world.has(u.entity, 'Base')).length;
    const bases = basesPerFaction(world)[me];
    lines.push('Your squad');
    lines.push(`${mine} units, ${bases} motherships`);
    lines.push('Regard for you (starts at 100):');
    // Only the factions still in the game.
    for (let f = 0; f < FACTIONS; f++) if (f !== me && inGame(world, f)) lines.push(`  ${personAt(world, f) ?? `Faction ${f}`}: ${regard(world, f, me)}`);
    lines.push('');
    lines.push('Click a unit of yours to see its card.');
  }

  const record = s.history
    .filter((r) => r.side === me && r.text)
    .slice(-8)
    .reverse()
    .map((r) => r.text);
  if (record.length > 0) {
    lines.push('');
    lines.push('Your actions (newest first):');
    for (const text of record) lines.push(` ${text}`);
  }

  if (s.message) {
    lines.push('');
    lines.push(s.message);
  }
  return lines.join('\n');
}

function provinceLines(world, p, lines) {
  const coins = treasury.treasuryOf(world, p);
  const units = snapshot(world).filter((u) => u.side === p.owner && !world.has(u.entity, 'Base') && p.tiles.some((t) => sameHex(t, u.hex)));
  const bases = p.tiles.filter((t) => treasury.isBase(world, t)).length;
  lines.push(`Province: ${p.tiles.length} tiles, ${bases} motherships, ${units.length} units`);
  lines.push(`Collects ${provinceIncome(world, p)} of the ${p.tiles.reduce((sum, t) => sum + territory.tileIncome(world, t), 0)} minerals its hexes make a round`, `Uses ${provinceUse(world, p)} a round for energy`);
  lines.push(`Treasury ${coins} minerals`);
}

/** The events of one command, as one line for the record. `name` says what a faction is called. */
export function describe(events, name = defaultName) {
  return events.map((e) => eventLine(e, name)).join('; ');
}

/** A faction's name in the record of a one-player game: you are faction 0. */
function defaultName(side) {
  return side === 0 ? 'you' : `side ${side}`;
}

/** Why a robot is out, and what became of its pilot (combat/percentile.js). */
const OUT = { hull: 'its hull is gone', pilot: 'its pilot is knocked out', breach: 'its reactor blew up' };
const FATES = { lost: 'the pilot died in it', safe: 'the pilot got out', hurt: 'the pilot got out, hurt' };

/** Why a unit stopped short (sim/round.js walk). */
const STOPS = { blocked: 'its way is blocked', sprint: 'its sprint does not come off', above: 'it fails to climb', below: 'its leap comes to nothing', water: 'it does not get into the water' };

/** A side's name, the scavengers' too, to begin a line with. */
const nameOfSide = (side, name) => { const n = side === SCAVENGERS ? 'the scavengers' : name(side); return n[0].toUpperCase() + n.slice(1); };

function eventLine(e, name = defaultName) {
  switch (e.type) {
    case 'Moved':
      return `${e.name ?? 'A unit'} moves to ${e.to.q},${e.to.r}`;
    case 'Conquered':
      return `A tile falls at ${e.hex.q},${e.hex.r} (${e.from === null ? 'neutral' : `faction ${e.from}`})`;
    case 'BaseDestroyed':
      return `A mothership is destroyed at ${e.hex.q},${e.hex.r}, and its ${e.coins} minerals are looted`;
    case 'Zombified':
      return `The alien parasite from ${e.from.q},${e.from.r} takes over the robot at ${e.hex.q},${e.hex.r}: ${e.pilot === 'dead' ? 'its pilot dies in the assimilation' : 'its pilot fights for the parasite now'}`;
    case 'Haunted':
      return `Parasites take the mothership at ${e.hex.q},${e.hex.r}: it is infested now, holding its ${e.coins} minerals`;
    case 'Overrun':
      return `Parasites overrun ${e.hex.q},${e.hex.r}`;
    case 'ZombieMoved':
      return `A parasite moves to ${e.hex.q},${e.hex.r}`;
    case 'ZombieSpawned':
      return `An infested mothership spawns a parasite at ${e.hex.q},${e.hex.r}`;
    case 'Ladder':
      return `A parasite at ${e.hex.q},${e.hex.r} starts to climb`;
    case 'Defeated':
      return `${e.name ?? 'A unit'} is out at ${e.hex.q},${e.hex.r}${OUT[e.why] ? `: ${OUT[e.why]}` : ''}${FATES[e.fate] ? `; ${FATES[e.fate]}` : ''}${e.wreck ? '. A wreck is left' : ''}`;
    case 'Deployed':
      return `${e.name} is ${e.rebuilt ? 'built anew and ' : ''}deployed at ${e.hex.q},${e.hex.r}`;
    case 'Energy':
      if (e.back) return `${e.name} is on again at ${e.hex.q},${e.hex.r}: energy reaches it`;
      return e.left > 0
        ? `${e.name} is low on energy at ${e.hex.q},${e.hex.r}: its core lasts this round`
        : `${e.name} is off at ${e.hex.q},${e.hex.r}: its core is dry`;
    case 'Unpowered':
      return `No robot can be deployed: it takes ${e.needs} minerals to power one more with those on the map`;
    case 'Income':
      return `Faction ${e.faction} collects ${e.coins} minerals`;
    case 'Turn':
      return `The turn of ${e.name}`;
    case 'Phase':
      return `-- the ${e.phase} of the round --`;
    case 'Stopped':
      return `${e.name ?? 'A unit'} stops at ${e.to.q},${e.to.r}: ${STOPS[e.why]}`;
    case 'Fought':
      return e.text;
    case 'LevelUp':
      return `${e.name}: the pilot reaches level ${e.level}`;
    case 'Repaired':
      return `${e.name} is ${e.whole ? 'repaired' : 'being repaired'} at ${e.hex.q},${e.hex.r}`;
    case 'Woke':
      return `${e.name} works again at ${e.hex.q},${e.hex.r}: its pilot is back in it`;
    case 'PickedUp':
      return `${e.name} puts on parts of ${e.from.join(' and ')}: ${e.parts.join(', ')}`;
    case 'Stolen':
      return `${nameOfSide(e.by, name)} ${e.by === 0 && name(0) === 'you' ? 'take' : 'take' + (e.by === SCAVENGERS ? '' : 's')} ${e.name}, ${e.wreck ? 'a wreck' : 'off'}, at ${e.hex.q},${e.hex.r}: it is ${e.called} now`;
    case 'FellApart':
      return `The wreck of ${e.name} at ${e.hex.q},${e.hex.r} falls apart: no one repaired it`;
    case 'Stripped':
      return `The scavengers carry off ${e.name} at ${e.hex.q},${e.hex.r}, in parts`;
    case 'ScavengerCame':
      return `A scavenger comes, at ${e.hex.q},${e.hex.r}`;
    case 'ScavengerLeft':
      return 'A scavenger goes away';
    case 'Noticed':
      return `${e.name} sees ${e.what}, which was hiding at ${e.hex.q},${e.hex.r}`;
    case 'Sensed':
      return `${e.name} senses something hiding near ${e.hex.q},${e.hex.r}`;
    case 'RoundEnded':
      return `-- round ${e.round} ends --`;
    default:
      return e.type;
  }
}

/** The faction an event is the private business of: whose income it is, who noticed one that hides, or whose hidden robot moves. */
const privateTo = (e) => (e.type === 'Income' ? e.faction : e.hidden || ['Noticed', 'Sensed', 'Unpowered'].includes(e.type) ? e.side : null);
/** That a turn begins is not news, nor that the turns are over: the log leaves it out. */
const QUIET = new Set(['Turn', 'Phase']);

const sideColour = (side) => css(colourOf(side));
const escHtml = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** What the log puts in bold: hits, criticals, misses and what befalls a robot or its pilot. */
const STRONG = /(out of supply|needs supply|\d+ hits?(?: a round)?|leaks \d+ a round|an? [A-E] (?:slash|crush|puncture) critical|no critical|misses|parries|is stunned and loses its turn|stunned \d+ turns?|reactor breach(?: in \d+ rounds)?|reactor blows|hull gives out|pilot is knocked out|ejects, hurt|ejects|dies in the blast|is destroyed|destroyed|takes over the robot|dies in the assimilation|fights for the parasite now|works again|carry off|puts on parts|reaches level \d+)/g;

/**
 * The log as HTML: the `last` most recent events, newest last, less what is another faction's private business when
 * `ours`, the factions watching, is given. Each robot's name is in its side's colour, hits and what befalls a robot in
 * bold, and each line coloured by its kind (a miss dim, a critical red, the end of a round grey).
 */
export function logHtml(world, ours = null, last = 200) {
  const mine = (e) => ours === null || privateTo(e) === null || ours.includes(privateTo(e));
  const events = world.resource('EventLog').filter((e) => !QUIET.has(e.type) && mine(e));
  const seats = humans(world);
  const name = seats.length > 1 ? (side) => personAt(world, side) ?? `side ${side}` : defaultName;
  const shown = events.slice(-last);
  if (!shown.length) return 'The game begins.';
  // The robots' names, and their sides: those on the map, and those the log saw put out.
  const sides = new Map();
  for (const u of snapshot(world)) if (u.name) sides.set(u.name, u.side);
  for (const e of events) {
    if (e.name && e.side !== undefined) sides.set(e.name, e.side);
    for (const [id, side] of [[e.unit, e.by], [e.target, e.side]]) {
      if (id === null || id === undefined || side === null || side === undefined || !world.has?.(id, 'Robot')) continue;
      const called = world.get(id, 'Robot').spec.called;
      if (called) sides.set(called, side);
    }
  }
  const names = [...sides.keys()].sort((a, b) => b.length - a.length).map((n) => escHtml(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const nameRe = names.length ? new RegExp(names.join('|'), 'g') : null;
  const kind = (e) => (e.type === 'Fought' ? `log-${e.tone}` : e.type === 'RoundEnded' ? 'log-phase' : ['Defeated', 'BaseDestroyed', 'Zombified', 'Haunted', 'Stolen', 'Stripped'].includes(e.type) ? 'log-out' : '');
  return shown.map((e) => {
    let html = escHtml(eventLine(e, name)).replace(STRONG, '<b>$1</b>');
    if (nameRe) html = html.replace(nameRe, (n) => `<span class="log-name" style="color:${sideColour(sides.get(n.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')))}">${n}</span>`);
    return `<span class="log-line ${kind(e)}">${html}</span>`;
  }).join('\n');
}
