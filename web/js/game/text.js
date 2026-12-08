// Words on screen: the header, the side panel, the buy list and the event log. Pure
// formatting over the simulation state.

import { sameHex } from '../core/hex.js';
import { snapshot, protectionAt } from '../sim/rules.js';
import { FACTIONS, REBELS } from '../sim/constants.js';
import { tierName, priceOf, upkeepOf, attackOf, defenseOf, attackRangeOf, defenseRangeOf, attackTypeOf, defenseTypeOf, isFixed } from '../sim/tier.js';
import { regard } from '../sim/relations.js';
import * as territory from '../sim/territory.js';
import { reachTargets, baseUpkeep } from './targets.js';

const TIER_ORDER = ['villager', 'pikeman', 'knight', 'hero', 'tower'];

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
    case 'NotYourTurn':
      return 'not your turn';
    case 'Acted':
      return 'that unit has already acted this turn';
    case 'NoMove':
      return "it's already there";
    case 'Water':
      return 'units can only enter flat land (level 0)';
    case 'NotInProvince':
      return "that unit isn't inside a province";
    case 'OtherProvince':
      return 'units can only move inside their own province';
    case 'TooFar':
      return "that tile doesn't touch your province";
    case 'Protected':
      return 'a stronger unit or town protects that tile';
    case 'Blocked':
      return "that tile is held by a unit that can't merge with yours";
    case 'NoTown':
      return 'no town there';
    case 'NoProvince':
      return 'that town has no province';
    case 'NotOwned':
      return "that tile isn't yours";
    case 'Cannot':
      return `needs ${e.need} coins, has ${e.have}`;
    case 'Occupied':
      return 'that spot is taken or outside the province';
    case 'Fixed':
      return 'towers stay where they are';
    default:
      return e.code;
  }
}

/** A tile's level, from -1 (a depression) to 1 (elevation). */
function levelName(world, h) {
  const tile = territory.tileEntity(world, h);
  return tile === undefined ? 'unknown' : `level ${world.get(tile, 'TileTerrain').level}`;
}

/** Everything about the hex `h`: its terrain, owner, town, rebel base, the units on it and its protection. */
export function hexDetails(world, h) {
  const tile = territory.tileEntity(world, h);
  const lines = [`Hex ${h.q},${h.r}`];
  if (tile === undefined) return [...lines, 'Off the map'].join('\n');

  lines.push(`Terrain: ${levelName(world, h)}, ${territory.isLand(world, h) ? 'open land' : 'not open'}`);
  const owner = territory.ownerAt(world, h);
  lines.push(`Owner: ${owner === null ? 'neutral' : owner === 0 ? 'yours' : `faction ${owner}`}`);
  if (territory.isTown(world, h)) lines.push(`Town with ${world.get(tile, 'Town').coins} coins`);
  if (world.has(tile, 'RebelBase')) lines.push(`Rebel base with ${world.get(tile, 'RebelBase').coins} coins`);

  const units = snapshot(world).filter((u) => sameHex(u.hex, h));
  if (units.length === 0) lines.push('Units: none');
  for (const u of units) {
    const side = u.side === REBELS ? 'rebel' : u.side === 0 ? 'yours' : `faction ${u.side}`;
    lines.push(
      `Unit: ${tierName(u.tier)} (${side}${u.acted ? ', acted' : ''})`,
      `  attack ${attackOf(u.tier)} ${attackTypeOf(u.tier)}, range ${attackRangeOf(u.tier)}`,
      `  defence ${defenseOf(u.tier)} ${defenseTypeOf(u.tier)}, range ${defenseRangeOf(u.tier)}`,
      `  upkeep ${upkeepOf(u.tier)}${isFixed(u.tier) ? ', fixed' : ''}`,
    );
  }

  lines.push(`Protection: ${protectionAt(world, h)}`);
  const p = territory.provinceOf(world, h);
  lines.push(p ? `In a province of ${p.tiles.length} tiles` : 'Not in a province');
  return lines.join('\n');
}

/** One line about the hex under the cursor. */
function tileLine(world, h) {
  const owner = territory.ownerAt(world, h);
  const ownerText = owner === 0 ? 'yours' : owner === null ? 'neutral' : `faction ${owner}`;
  const town = territory.isTown(world, h) ? ', town' : '';
  const tile = territory.tileEntity(world, h);
  const base = tile !== undefined && world.has(tile, 'RebelBase') ? `, rebel base with ${world.get(tile, 'RebelBase').coins} coins` : '';
  return `Hex ${h.q},${h.r}: ${levelName(world, h)}${town}${base}, ${ownerText}`;
}

/** Your money across all provinces. */
export function finance(world) {
  const f = { coins: 0, upkeep: 0, next: 0, short: 0 };
  let income = 0;
  for (const p of territory.provinces(world, 0)) {
    const held = territory.coinsIn(world, p.towns);
    const units = snapshot(world)
      .filter((u) => u.side === 0 && p.tiles.some((t) => sameHex(t, u.hex)))
      .reduce((sum, u) => sum + upkeepOf(u.tier), 0);
    const earn = p.tiles.length;
    f.coins += held;
    income += earn;
    f.upkeep += units;
    if (held + earn - units < 0) f.short += 1;
  }
  f.next = f.coins + income - f.upkeep;
  return f;
}

export function header(s) {
  const turn = s.world.resource('Turn');
  let whose;
  if (s.outcome !== 'ongoing') whose = outcomeLabel(s.outcome);
  else if (turn.side === 0) whose = 'Your turn';
  else whose = `Faction ${turn.side} is playing`;
  const controls = 'E end turn  Esc clear  right click: undo or cancel a buy  Replay  scroll/+/- zoom';
  return `Round ${turn.round} | ${whose}\n${controls}`;
}

/** The weakest of your ready units that can take `h` this turn. */
function weakestTaker(world, h) {
  let best = null;
  for (const u of snapshot(world).filter((x) => x.side === 0 && !x.acted)) {
    if (!reachTargets(world, u.entity).some((t) => sameHex(t, h))) continue;
    const key = [attackOf(u.tier), TIER_ORDER.indexOf(u.tier)];
    if (!best || key[0] < best.key[0] || (key[0] === best.key[0] && key[1] < best.key[1])) best = { key, tier: u.tier };
  }
  return best ? `Weakest unit that can take it: ${unitText(best.tier)}` : "No unit of yours can take it this turn";
}

/** A unit's name and numbers, such as "Unit 2/2" or "Tower 0/2" (attack/defence). */
export function unitText(tier) {
  return `${tierName(tier)} ${attackOf(tier)}/${defenseOf(tier)}`;
}

/** Side panel: the hovered tile, then the selected unit, the town, or the overview. */
export function panel(s) {
  const world = s.world;
  const lines = [];
  if (s.hover) {
    lines.push(tileLine(world, s.hover));
    lines.push(weakestTaker(world, s.hover));
    lines.push('');
  }

  if (s.selected !== null) {
    const u = snapshot(world).find((x) => x.entity === s.selected);
    if (u) {
      lines.push(`${unitText(u.tier)} (yours)`);
      lines.push(`Attack ${attackOf(u.tier)}  Defense ${defenseOf(u.tier)}  Upkeep ${upkeepOf(u.tier)}/turn`);
      if (isFixed(u.tier)) lines.push('Fixed: it defends the tiles beside it');
      else lines.push(u.acted ? 'Done for this turn' : 'Ready to act');
      const p = territory.provinceOf(world, u.hex);
      if (p) {
        lines.push('');
        provinceLines(world, p, lines);
      } else {
        lines.push('Cut off from its base: it turns rebel at the start of your next turn.');
      }
    }
  } else if (s.town) {
    lines.push('Town');
    const p = territory.provinceOf(world, s.town);
    if (p) provinceLines(world, p, lines);
  } else {
    const mine = snapshot(world).filter((u) => u.side === 0).length;
    const towns = territory.townsPerFaction(world)[0];
    lines.push('Your squad');
    lines.push(`${mine} units, ${towns} towns`);
    lines.push('Regard for you (starts at 100):');
    for (let f = 1; f < FACTIONS; f++) lines.push(`  Faction ${f}: ${regard(world, f, 0)}`);
    lines.push('');
    lines.push('Click one of your units or towns.');
  }

  const record = s.history
    .filter((r) => r.side === 0)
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
  const coins = territory.coinsIn(world, p.towns);
  const units = snapshot(world).filter((u) => u.side === p.owner && p.tiles.some((t) => sameHex(t, u.hex)));
  const upkeep = units.reduce((sum, u) => sum + upkeepOf(u.tier), 0);
  lines.push(`Province: ${p.tiles.length} tiles, ${p.towns.length} towns, ${units.length} units`);
  lines.push(`Income ${p.tiles.length} / upkeep ${upkeep} per turn`);
  lines.push(`Treasury ${coins} coins`);
}

/** The events of one command, as one line for the record. */
export function describe(events) {
  return events.map(eventLine).join('; ');
}

function eventLine(e) {
  switch (e.type) {
    case 'Moved':
      return `A unit moves to ${e.to.q},${e.to.r}`;
    case 'Merged':
      return `Units merge into a ${unitText(e.tier)} at ${e.hex.q},${e.hex.r}`;
    case 'Conquered':
      return `A tile falls at ${e.hex.q},${e.hex.r} (${e.from === null ? 'neutral' : `faction ${e.from}`})`;
    case 'TownCaptured':
      return `A town falls at ${e.hex.q},${e.hex.r}`;
    case 'Defeated':
      return `A unit is defeated at ${e.hex.q},${e.hex.r}`;
    case 'Bought':
      return `A ${unitText(e.tier)} is bought at ${e.hex.q},${e.hex.r}`;
    case 'Minted':
      return `A rebel makes a coin at ${e.hex.q},${e.hex.r}`;
    case 'Rebelled': {
      const why = e.cause === 'CutOff' ? 'it is cut off from its town' : "its province can't pay its upkeep";
      return `A unit turns rebel at ${e.hex.q},${e.hex.r}: ${why}`;
    }
    case 'RebelBaseCreated':
      return `Rebels create a base at ${e.hex.q},${e.hex.r}`;
    case 'RebelSpawned':
      return `A rebel base spawns a rebel at ${e.hex.q},${e.hex.r}`;
    case 'Income':
      return `Faction ${e.faction} earns ${e.coins} coins`;
    case 'TurnEnded':
      return `-- side ${e.side === 0 ? 'you' : e.side} ends turn ${e.round} --`;
    default:
      return e.type;
  }
}

/** The most recent events, newest last. */
export function log(world) {
  const events = world.resource('EventLog');
  const lines = events.slice(-8).map(eventLine);
  return lines.length > 0 ? lines.join('\n') : 'The game begins.';
}

/** The upkeep-based town level, from 1 to 5, that sets how big a town is drawn. */
export function townLevel(world, h) {
  return Math.min(5, Math.max(1, Math.floor(baseUpkeep(world, h) / 10)));
}
