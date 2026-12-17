// Words on screen: the header, the side panel, the buy list and the event log. Pure
// formatting over the simulation state.

import { sameHex } from '../core/hex.js';
import { TERRAIN_NAMES } from '../map/mapgen.js';
import { snapshot, protectionAt, isUndead, MANA_TO_SUMMON } from '../sim/rules.js';
import { FACTIONS, REBELS, ZOMBIES, NATURE } from '../sim/constants.js';
import { unitNameOf, attackOf, defenseOf } from '../sim/tier.js';
import { regard } from '../sim/relations.js';
import * as territory from '../sim/territory.js';
import * as treasury from '../sim/treasury.js';
import { basesPerFaction, inGame, winner } from '../sim/world.js';
import { humans } from '../sim/players.js';
import { RANKS, perkName, perkText } from '../sim/perks.js';
import { weakestTaker } from './targets.js';
import { provinceUpkeep, provinceIncome } from '../sim/economy.js';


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
    case 'NotPlanning':
      return 'the orders are playing out';
    case 'Ready':
      return 'you have ended your turn';
    case 'Acted':
      return 'that unit has already acted this turn';
    case 'NoMove':
      return "it's already there";
    case 'Terrain':
      return "that unit can't move onto that terrain";
    case 'NotInProvince':
      return "that unit isn't inside a province";
    case 'OtherProvince':
      return 'units can only move inside their own province';
    case 'TooFar':
      return "that tile doesn't touch your province";
    case 'Protected':
      return 'a stronger unit protects that tile';
    case 'Resists':
      return 'the unit on that tile resists that attack';
    case 'Blocked':
      return 'one of your units stands there';
    case 'NoBase':
      return 'no mothership there';
    case 'NoProvince':
      return 'that mothership has no province';
    case 'NotOwned':
      return "that tile isn't yours";
    case 'Cannot':
      return `needs ${e.need} minerals, has ${e.have}`;
    case 'Occupied':
      return 'that spot is taken or outside the province';
    case 'CantMove':
      return "that unit can't move";
    case 'NotUpgradable':
      return "that unit can't buy that";
    case 'NoFreePoint':
      return 'that unit has no free point to place: buy one, or take one off another stat';
    case 'NoMoveLeft':
      return 'changing a stat takes a move: that unit has moved, or has no move left this round';
    case 'Least':
      return 'that stat is already at its least';
    case 'Maxed':
      return 'that stat is already at its most';
    case 'Stranded':
      return 'that unit has lost communication: it is cut off from your land (a Relay is not)';
    case 'NoBuying':
      return 'units are not bought: deploy one of your pool';
    case 'NoRecruit':
      return 'that recruit is not in your pool';
    case 'NoOffer':
      return "that unit's rank offers no such perk";
    default:
      return e.code;
  }
}

/** A tile's terrain: below land, land or above land. */
function terrainName(world, h) {
  return TERRAIN_NAMES[territory.terrainAt(world, h)] ?? 'unknown';
}

/**
 * The label under a base: the coins its province holds now (all its units' coins), then what the
 * province adds each turn (income less upkeep), e.g. "10+3" or "4-2". A base on no province of
 * its side shows its own coins alone.
 */
export function baseLabel(world, id) {
  const province = territory.provinceOf(world, world.get(id, 'HexPos').hex);
  if (!province || province.owner !== world.get(id, 'Side').side) return String(treasury.coinsOf(world, id));
  const coins = treasury.treasuryOf(world, province);
  const net = provinceIncome(world, province) - provinceUpkeep(world, province);
  return `${coins}${net >= 0 ? '+' : ''}${net}`;
}

/** What the hex panel says of each feature (territory.featureAt), given the coins it holds. */
const FEATURE_TEXT = {
  nebula: () => 'Nebula: makes no minerals; knights can\'t enter; motherships and towers don\'t protect it',
  mine: () => `Mineral mine: makes ${territory.MINE_INCOME} minerals a turn for its owner; bandits beside it go for it, and stay`,
  derelict: (coins, captured) => `Derelict mothership${coins ? ` holding ${coins} minerals` : ''}: ${captured ? 'captured; restored as its owner\'s mothership at the start of their turn, if nothing stands on it' : 'conquer it to restore it as your mothership'}`,
};

/**
 * Everything about the hex `h`: its terrain, owner, base, rebel base, the units on it and its
 * protection, as seen by the side `me` (what is its is "yours").
 */
export function hexDetails(world, h, me = 0) {
  const tile = territory.tileEntity(world, h);
  const lines = [`Hex ${h.q},${h.r}`];
  if (tile === undefined) return [...lines, 'Off the map'].join('\n');

  lines.push(`Terrain: ${terrainName(world, h)}`);
  const feature = territory.featureAt(world, h);
  if (feature) lines.push(FEATURE_TEXT[feature](territory.featureCoins(world, h), territory.isCaptured(world, h)));
  const loose = territory.lootAt(world, h);
  if (loose) lines.push(`${loose} minerals lie here: the first unit to stand here picks them up`);
  const owner = territory.ownerAt(world, h);
  lines.push(`Owner: ${owner === null ? 'neutral' : owner === me ? 'yours' : `faction ${owner}${isUndead(world, owner) ? ' (necromancers: no minerals, no upkeep)' : ''}`}`);
  const holder = treasury.holderOf(world, h);
  if (holder !== null) {
    const at = world.get(holder, 'HexPos').hex;
    lines.push(`Its mineral is collected by the unit at ${at.q},${at.r}`);
  } else if (owner !== null && treasury.isCutOff(world, h)) lines.push('No unit of its side in its province (cut off: no one collects its mineral)');
  else if (owner !== null) lines.push('No unit of its side defends it, or another side stands on it: no one collects its mineral');
  const base = treasury.baseAt(world, h);
  if (base !== undefined) {
    lines.push(`Mothership with ${treasury.coinsOf(world, base)} minerals`);
    const mana = world.get(base, 'Mana')?.count;
    if (mana !== undefined) {
      lines.push(mana > MANA_TO_SUMMON ? '  a necromancers\' lair: its dread knight is out' : `  a necromancers' lair: ${mana} of ${MANA_TO_SUMMON} mana for a dread knight (a zombie killed on its ground adds one)`);
    }
    const province = territory.provinceOf(world, h);
    if (province) {
      const income = provinceIncome(world, province);
      const upkeep = provinceUpkeep(world, province);
      const net = income - upkeep;
      lines.push(`  income ${income} a turn, upkeep ${upkeep}, net ${net >= 0 ? '+' : ''}${net}`);
    }
  }
  const rebelBase = world.query('HexPos', 'RebelBase').find((id) => sameHex(world.get(id, 'HexPos').hex, h));
  if (rebelBase !== undefined) lines.push(`Rebel base with ${treasury.coinsOf(world, rebelBase)} minerals`);

  const units = snapshot(world).filter((u) => sameHex(u.hex, h));
  if (units.length === 0) lines.push('Units: none');
  for (const u of units) {
    const side = u.side === REBELS ? 'rebel' : u.side === ZOMBIES ? 'zombie' : u.side === NATURE ? 'nature' : u.side === me ? 'yours' : `faction ${u.side}`;
    lines.push(
      `Unit: ${u.name ? `${u.name}, ` : ''}${u.unitName} (${side}${u.acted ? ', acted' : ''})${u.rank ? `, ${RANKS[u.rank].name}` : ''}`,
      `  attack ${u.attack} ${u.attackType}, range ${u.attackRange}`,
      `  defence ${u.defense} ${u.armor}, range ${u.defenseRange}`,
      `  upkeep ${u.upkeep}${u.canMove.length > 0 ? '' : ", can't move"}, holds ${u.coins} minerals`,
    );
    if (u.resistances.length > 0) lines.push(`  immune to ${u.resistances.join(', ')}`);
    for (const p of u.perks) lines.push(`  ${perkName(p)}: ${perkText(p)}`);
  }

  lines.push(`Protection: ${protectionAt(world, h)}`);
  const p = territory.provinceOf(world, h);
  lines.push(!p ? 'Not in a province' : `In a province of ${p.tiles.length} tiles${treasury.isAlive(world, p) ? '' : ', with no unit of its side: cut off'}`);
  return lines.join('\n');
}

/** One line about the hex under the cursor, as `me` sees it: under the fog, only its terrain. */
function tileLine(world, h, me, fog = false) {
  if (fog) return `Hex ${h.q},${h.r}: ${terrainName(world, h)}, in shadow: hidden from you`;
  const owner = territory.ownerAt(world, h);
  const ownerText = owner === me ? 'yours' : owner === null ? 'neutral' : `faction ${owner}`;
  const baseText = treasury.isBase(world, h) ? ', mothership' : '';
  const rebelBase = world.query('HexPos', 'RebelBase').find((id) => sameHex(world.get(id, 'HexPos').hex, h));
  const base = rebelBase !== undefined ? `, rebel base with ${treasury.coinsOf(world, rebelBase)} minerals` : '';
  return `Hex ${h.q},${h.r}: ${terrainName(world, h)}${baseText}${base}, ${ownerText}`;
}

/** The money of the side `me` across all its provinces. */
export function finance(world, me = 0) {
  const f = { coins: 0, upkeep: 0, next: 0, short: 0 };
  let income = 0;
  for (const p of territory.provinces(world, me).filter((p) => treasury.isAlive(world, p))) {
    const held = treasury.treasuryOf(world, p);
    const units = provinceUpkeep(world, p);
    const earn = p.tiles.reduce((sum, t) => sum + territory.tileIncome(world, t), 0);
    f.coins += held;
    income += earn;
    f.upkeep += units;
    if (held + earn - units < 0) f.short += 1;
  }
  f.next = f.coins + income - f.upkeep;
  return f;
}

export function header(s) {
  const game = s.game ?? s.world;
  const turn = game.resource('Turn');
  const seats = humans(game);
  const name = (side) => (seats.length > 1 && seats.includes(side) ? `Player ${seats.indexOf(side) + 1}` : `Faction ${side}`);
  let whose;
  if (s.outcome !== 'ongoing') whose = outcomeText(game, s.outcome);
  else if (s.replay) whose = 'Replaying the last round';
  else if (turn.phase === 'move') whose = `Move phase: step ${turn.step}`;
  else if (turn.phase === 'attack') whose = 'Attack phase: every unit takes aim';
  else if (turn.phase === 'damage') whose = 'Damage phase: the shots land';
  else if (turn.phase === 'income') whose = 'Income phase';
  else if (turn.phase === 'upkeep') whose = 'Upkeep phase';
  else if (s.handover !== null && s.handover !== undefined) whose = `${name(s.handover)} to plan`;
  else if ((turn.ready ?? []).includes(s.me)) whose = 'Waiting for the others';
  else whose = seats.length > 1 ? `${name(s.me)}: give your orders` : 'Give your orders';
  const controls = 'E end turn (everyone moves at once)  Esc clear  right click: let go, or undo an order  Replay  scroll/+/- zoom  B shields 3D/flat';
  return `Round ${turn.round} | ${whose}\n${controls}`;
}

/**
 * The game's result in words: with one person the plain label (outcomeLabel), with more who won
 * ("Player 2 wins") or that the AI did.
 */
export function outcomeText(world, outcome) {
  const seats = humans(world);
  if (seats.length === 1 || outcome === 'draw' || outcome === 'ongoing') return outcomeLabel(outcome);
  const w = winner(world);
  if (outcome === 'won' && seats.includes(w)) return `Player ${seats.indexOf(w) + 1} wins`;
  return 'Every player is out';
}

/** The panel's line for the hovered hex: the weakest of `me`'s ready units that can go there this turn. */
function takerLine(world, h, me) {
  const id = weakestTaker(world, h, me);
  if (id === null) return 'No unit of yours can go there this turn';
  const u = snapshot(world).find((x) => x.entity === id);
  return `Weakest unit that can go there: ${unitText(u.tier)}`;
}

/** A unit's name and numbers, such as "Unit 2/2" or "Tower 0/2" (attack/defence). */
export function unitText(tier) {
  return `${unitNameOf(tier)} ${attackOf(tier)}/${defenseOf(tier)}`;
}

/**
 * Side panel: the hovered tile, then the selected unit, the base, or the overview. `seen`: the
 * hexes in sight (session.js sight), or null for all; a hex out of sight shows only its terrain.
 */
export function panel(s, seen = null) {
  const world = s.world;
  const me = s.me ?? 0;
  const lines = [];
  if (s.hover) {
    lines.push(tileLine(world, s.hover, me, seen !== null && !seen.has(`${s.hover.q},${s.hover.r}`)));
    lines.push(takerLine(world, s.hover, me));
    lines.push('');
  }

  if (s.selected !== null) {
    const u = snapshot(world).find((x) => x.entity === s.selected);
    if (u) {
      lines.push(`${u.name ? `${u.name}, ` : ''}${unitText(u.tier)} (yours)${u.rank ? `, ${RANKS[u.rank].name}` : ''}`);
      if (u.perks.length) lines.push(`Perks: ${u.perks.map(perkName).join(', ')}`);
      lines.push(`HP ${u.hp}/${u.maxHp}  Melee ${u.melee}  Ranged ${u.attack} (range ${u.attackRange})  Armor ${u.defense}  Upkeep ${u.upkeep}/turn`);
      lines.push(`Holds ${u.coins} minerals`);
      if (u.canMove.length === 0) lines.push("It can't move: it defends the tiles in its defence range");
      else lines.push(u.acted ? 'Done for this turn' : 'Ready to act');
      const p = territory.provinceOf(world, u.hex);
      lines.push('');
      provinceLines(world, p, lines);
    }
  } else {
    const mine = snapshot(world).filter((u) => u.side === me && u.upkeep > 0).length;
    const bases = basesPerFaction(world)[me];
    lines.push('Your squad');
    lines.push(`${mine} units, ${bases} motherships`);
    lines.push('Regard for you (starts at 100):');
    // Only the factions still in the game.
    for (let f = 0; f < FACTIONS; f++) if (f !== me && inGame(world, f)) lines.push(`  Faction ${f}: ${regard(world, f, me)}`);
    lines.push('');
    lines.push('Click one of your units or motherships.');
  }

  const record = s.history
    .filter((r) => r.side === me)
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
  const units = snapshot(world).filter((u) => u.side === p.owner && u.upkeep > 0 && p.tiles.some((t) => sameHex(t, u.hex)));
  const upkeep = provinceUpkeep(world, p);
  const bases = p.tiles.filter((t) => treasury.isBase(world, t)).length;
  lines.push(`Province: ${p.tiles.length} tiles, ${bases} motherships, ${units.length} units`);
  lines.push(`Income ${p.tiles.reduce((sum, t) => sum + territory.tileIncome(world, t), 0)} / upkeep ${upkeep} per turn`);
  lines.push(`Treasury ${coins} minerals`);
}

/** How an Upgraded event names each stat. */

/** The events of one command, as one line for the record. `name` says what a faction is called. */
export function describe(events, name = defaultName) {
  return events.map((e) => eventLine(e, name)).join('; ');
}

/** A faction's name in the record of a one-player game: you are faction 0. */
function defaultName(side) {
  return side === 0 ? 'you' : `side ${side}`;
}

function eventLine(e, name = defaultName) {
  switch (e.type) {
    case 'Moved':
      return `A unit moves to ${e.to.q},${e.to.r}`;
    case 'Promoted':
      return `The unit at ${e.hex.q},${e.hex.r} is upgraded to a ${unitText(e.tier)} for ${e.price} minerals`;
    case 'Conquered':
      return `A tile falls at ${e.hex.q},${e.hex.r} (${e.from === null ? 'neutral' : `faction ${e.from}`})`;
    case 'BaseDestroyed':
      return `A mothership is destroyed at ${e.hex.q},${e.hex.r}, and its ${e.coins} minerals are looted`;
    case 'Zombified':
      return `A zombie from ${e.from.q},${e.from.r} turns the unit at ${e.hex.q},${e.hex.r} into a zombie`;
    case 'Haunted':
      return `Zombies take the mothership at ${e.hex.q},${e.hex.r}: it is a haunted base now, holding its ${e.coins} minerals`;
    case 'Overrun':
      return `Zombies overrun ${e.hex.q},${e.hex.r}`;
    case 'ZombieMoved':
      return `A zombie moves to ${e.hex.q},${e.hex.r}`;
    case 'ZombieSpawned':
      return `A haunted base raises a zombie at ${e.hex.q},${e.hex.r}`;
    case 'Ladder':
      return `A zombie at ${e.hex.q},${e.hex.r} picks up a ladder`;
    case 'Retreated':
      return `A unit retreats from ${e.from.q},${e.from.r} to ${e.hex.q},${e.hex.r} inside its fence`;
    case 'Defeated':
      return `A unit is defeated at ${e.hex.q},${e.hex.r}`;
    case 'Fled':
      return `A bunny flees from ${e.from.q},${e.from.r} to ${e.hex.q},${e.hex.r}`;
    case 'Claimed':
      return `Minerals taken at ${e.hex.q},${e.hex.r}${e.coins ? `: ${e.coins} minerals` : ''}`;
    case 'PresentDelivered':
      return `A spawner grows a small mineral cluster at ${e.hex.q},${e.hex.r}`;
    case 'Looted':
      return `A bandit carries off the minerals at ${e.hex.q},${e.hex.r}`;
    case 'ManaGathered':
      return `A necromancers' mothership at ${e.hex.q},${e.hex.r} gathers mana from a fallen zombie (${e.mana})`;
    case 'Summoned':
      return `The necromancers summon a dread knight at ${e.hex.q},${e.hex.r}`;
    case 'KnightFreed':
      return `A dread knight at ${e.hex.q},${e.hex.r} has lost its mothership and turns into a zombie`;
    case 'Restored':
      return `A derelict mothership is restored at ${e.hex.q},${e.hex.r}${e.coins ? `, holding ${e.coins} minerals` : ''}`;
    case 'Bought':
      return e.name ? `${e.name} (${unitText(e.tier)}) is called in at ${e.hex.q},${e.hex.r}` : `A ${unitText(e.tier)} is bought at ${e.hex.q},${e.hex.r}`;
    case 'RankedUp':
      return `The unit at ${e.hex.q},${e.hex.r} is promoted to ${RANKS[e.rank]?.name ?? `rank ${e.rank}`}: it may choose a perk`;
    case 'PerkChosen':
      return `The unit at ${e.hex.q},${e.hex.r} takes the perk ${perkName(e.perk)}`;
    case 'LastStand':
      return `The unit at ${e.hex.q},${e.hex.r} makes a last stand and lives`;
    case 'Evaded':
      return `The unit at ${e.from.q},${e.from.r} evades the killing blow, to ${e.to.q},${e.to.r}`;
    case 'Swapped':
      return `A guard trades places with the unit at ${e.from.q},${e.from.r}`;
    case 'Upgraded': {
      const what = e.stat === 'resist' ? `immunity to ${e.resist}` : 'a free point';
      return `The unit at ${e.hex.q},${e.hex.r} buys ${what} for ${e.price} minerals`;
    }
    case 'Stole':
      return `A rebel steals ${e.coins} mineral${e.coins === 1 ? '' : 's'} at ${e.hex.q},${e.hex.r}`;
    case 'Rebelled': {
      const why = e.cause === 'CutOff' ? 'its province has no mothership, so it cannot be paid' : "its province can't pay its upkeep";
      return `A unit turns rebel at ${e.hex.q},${e.hex.r}: ${why}`;
    }
    case 'RebelBaseCreated':
      return `Rebels create a base at ${e.hex.q},${e.hex.r}`;
    case 'RebelUnowned':
      return `A rebel stays at ${e.hex.q},${e.hex.r} and the hex loses its owner`;
    case 'RebelSpawned':
      return `A rebel base spawns a rebel at ${e.hex.q},${e.hex.r}`;
    case 'Income':
      return `Faction ${e.faction} collects ${e.coins} minerals`;
    case 'Ordered':
      return `${name(e.side)} gives an order`;
    case 'Ready':
      return `${name(e.side)} is ready`;
    case 'Resolving':
      return `-- round ${e.round}: the orders play out --`;
    case 'Step':
      return `step ${e.step + 1}`;
    case 'Phase':
      return `-- ${e.phase} phase --`;
    case 'HeldBack':
      return `A unit at ${e.hex.q},${e.hex.r} holds back: it would collide with an ally`;
    case 'Stopped':
      return `A unit is stopped at ${e.to.q},${e.to.r}: its way was blocked`;
    case 'Jumped':
      return `A unit jumps to ${e.to.q},${e.to.r}`;
    case 'Attacked':
      return e.melee ? `A unit fights in melee at ${e.hex.q},${e.hex.r}` : `A unit shoots at ${e.hex.q},${e.hex.r}`;
    case 'Damaged':
      return `${e.hex.q},${e.hex.r} takes ${e.damage} damage through armor ${e.defence}: ${e.hp > 0 ? `${e.hp} HP left` : 'destroyed'}`;
    case 'Retuned':
      return `The unit at ${e.hex.q},${e.hex.r} ${e.by > 0 ? 'places a point on' : 'takes a point off'} ${e.stat}`;
    case 'OrderSkipped':
      return `${name(e.side)}: an order can no longer be carried out`;
    case 'Contested':
      return `Contested at ${e.hex.q},${e.hex.r}: two sides hold on there`;
    case 'RoundEnded':
      return `-- round ${e.round} ends --`;
    case 'TurnEnded':
      return `-- ${name(e.side)} ends turn ${e.round} --`;
    default:
      return e.type;
  }
}

/** The hex an event happened on, if it names one. */
const eventHex = (e) => e.hex ?? e.to ?? null;

/** The faction an event is the private business of: whose income it is, or whose order failed. */
const privateTo = (e) => (e.type === 'Income' ? e.faction : e.type === 'OrderSkipped' || e.type === 'PerkChosen' ? e.side : null);

/**
 * The most recent events, newest last: those `shows` accepts the hex of (the ones in sight), and
 * those on no hex. With `ours` (the factions watching), a rival's income and failed orders are
 * left out: they are its own business, and would tell what the fog hides.
 */
export function log(world, shows = () => true, ours = null) {
  // Who gave an order and who is ready is bookkeeping, not news: the log leaves it out.
  const quiet = new Set(['Ordered', 'Ready']);
  const mine = (e) => ours === null || privateTo(e) === null || ours.includes(privateTo(e));
  const events = world.resource('EventLog').filter((e) => !quiet.has(e.type) && mine(e) && (!eventHex(e) || shows(eventHex(e))));
  const seats = humans(world);
  const name = seats.length > 1 ? (side) => (seats.includes(side) ? `Player ${seats.indexOf(side) + 1}` : `side ${side}`) : defaultName;
  const lines = events.slice(-8).map((e) => eventLine(e, name));
  return lines.length > 0 ? lines.join('\n') : 'The game begins.';
}
