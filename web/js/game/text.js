// Words on screen: the header, the side panel, the buy list and the event log. Pure
// formatting over the simulation state.

import { sameHex } from '../core/hex.js';
import { snapshot, protectionAt } from '../sim/rules.js';
import { FACTIONS, REBELS, ZOMBIES } from '../sim/constants.js';
import { unitNameOf, attackOf, defenseOf, ALL_TIERS } from '../sim/tier.js';
import { regard } from '../sim/relations.js';
import * as territory from '../sim/territory.js';
import { reachTargets } from './targets.js';
import { provinceUpkeep, provinceIncome } from '../sim/economy.js';

const TIER_ORDER = ALL_TIERS;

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
      return "that tile is held by a unit that can't merge with yours";
    case 'NoBase':
      return 'no base there';
    case 'NoProvince':
      return 'that base has no province';
    case 'NotOwned':
      return "that tile isn't yours";
    case 'Cannot':
      return `needs ${e.need} coins, has ${e.have}`;
    case 'Occupied':
      return 'that spot is taken or outside the province';
    case 'CantMove':
      return "that unit can't move";
    default:
      return e.code;
  }
}

/** A tile's terrain: water, land or forest. */
function terrainName(world, h) {
  return territory.terrainAt(world, h) ?? 'unknown';
}

/**
 * The label under a base: its coins now, then what the province adds each turn (income less
 * upkeep), e.g. "10+3" or "4-2". A base cut off from a province shows its coins alone.
 */
export function baseLabel(world, id) {
  const coins = world.get(id, 'Base').coins;
  const province = territory.provinceOf(world, world.get(id, 'HexPos').hex);
  if (!province) return String(coins);
  const net = provinceIncome(world, province) - provinceUpkeep(world, province);
  return `${coins}${net >= 0 ? '+' : ''}${net}`;
}

/** Everything about the hex `h`: its terrain, owner, base, rebel base, the units on it and its protection. */
export function hexDetails(world, h) {
  const tile = territory.tileEntity(world, h);
  const lines = [`Hex ${h.q},${h.r}`];
  if (tile === undefined) return [...lines, 'Off the map'].join('\n');

  lines.push(`Terrain: ${terrainName(world, h)}`);
  const owner = territory.ownerAt(world, h);
  lines.push(`Owner: ${owner === null ? 'neutral' : owner === 0 ? 'yours' : `faction ${owner}`}`);
  const holder = territory.baseOf(world, h);
  if (holder !== null) {
    const at = world.get(holder, 'HexPos').hex;
    const cut = territory.isCutOff(world, h) ? ' (cut off: earns nothing)' : '';
    lines.push(`Held by the base at ${at.q},${at.r}${cut}`);
  } else if (owner !== null) lines.push('Held by no base (cut off: earns nothing)');
  const base = territory.baseAt(world, h);
  if (base !== undefined) {
    lines.push(`Base with ${world.get(base, 'Base').coins} coins`);
    const province = territory.provinceOf(world, h);
    if (province) {
      const income = provinceIncome(world, province);
      const upkeep = provinceUpkeep(world, province);
      const net = income - upkeep;
      lines.push(`  income ${income} a turn, upkeep ${upkeep}, net ${net >= 0 ? '+' : ''}${net}`);
    }
  }
  const rebelBase = world.query('HexPos', 'RebelBase').find((id) => sameHex(world.get(id, 'HexPos').hex, h));
  if (rebelBase !== undefined) lines.push(`Rebel base with ${world.get(rebelBase, 'RebelBase').coins} coins`);

  const units = snapshot(world).filter((u) => sameHex(u.hex, h));
  if (units.length === 0) lines.push('Units: none');
  for (const u of units) {
    const side = u.side === REBELS ? 'rebel' : u.side === ZOMBIES ? 'zombie' : u.side === 0 ? 'yours' : `faction ${u.side}`;
    lines.push(
      `Unit: ${u.unitName} (${side}${u.acted ? ', acted' : ''})`,
      `  attack ${u.attack} ${u.attackType}, range ${u.attackRange}`,
      `  defence ${u.defense} ${u.armor}, range ${u.defenseRange}`,
      `  upkeep ${u.upkeep}${u.canMove.length > 0 ? '' : ", can't move"}`,
    );
  }

  lines.push(`Protection: ${protectionAt(world, h)}`);
  const p = territory.provinceOf(world, h);
  lines.push(!p ? 'Not in a province' : `In a province of ${p.tiles.length} tiles${territory.hasBase(p) ? '' : ', with no base: cut off'}`);
  return lines.join('\n');
}

/** One line about the hex under the cursor. */
function tileLine(world, h) {
  const owner = territory.ownerAt(world, h);
  const ownerText = owner === 0 ? 'yours' : owner === null ? 'neutral' : `faction ${owner}`;
  const baseText = territory.isBase(world, h) ? ', base' : '';
  const rebelBase = world.query('HexPos', 'RebelBase').find((id) => sameHex(world.get(id, 'HexPos').hex, h));
  const base = rebelBase !== undefined ? `, rebel base with ${world.get(rebelBase, 'RebelBase').coins} coins` : '';
  return `Hex ${h.q},${h.r}: ${terrainName(world, h)}${baseText}${base}, ${ownerText}`;
}

/** Your money across all provinces. */
export function finance(world) {
  const f = { coins: 0, upkeep: 0, next: 0, short: 0 };
  let income = 0;
  for (const p of territory.provinces(world, 0).filter(territory.hasBase)) {
    const held = territory.coinsIn(world, p.bases);
    const units = provinceUpkeep(world, p);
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
    const key = [u.attack, TIER_ORDER.indexOf(u.tier)];
    if (!best || key[0] < best.key[0] || (key[0] === best.key[0] && key[1] < best.key[1])) best = { key, tier: u.tier };
  }
  return best ? `Weakest unit that can take it: ${unitText(best.tier)}` : "No unit of yours can take it this turn";
}

/** A unit's name and numbers, such as "Unit 2/2" or "Tower 0/2" (attack/defence). */
export function unitText(tier) {
  return `${unitNameOf(tier)} ${attackOf(tier)}/${defenseOf(tier)}`;
}

/** Side panel: the hovered tile, then the selected unit, the base, or the overview. */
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
      lines.push(`Attack ${u.attack}  Defense ${u.defense}  Upkeep ${u.upkeep}/turn`);
      if (world.has(u.entity, 'Base')) lines.push(`Holds ${world.get(u.entity, 'Base').coins} coins: ${baseLabel(world, u.entity)}`);
      if (u.canMove.length === 0) lines.push("It can't move: it defends the tiles in its defence range");
      else lines.push(u.acted ? 'Done for this turn' : 'Ready to act');
      const p = territory.provinceOf(world, u.hex);
      if (territory.hasBase(p)) {
        lines.push('');
        provinceLines(world, p, lines);
      } else {
        lines.push('Its province has no base: it cannot be paid and turns rebel at the start of your next turn.');
      }
    }
  } else {
    const mine = snapshot(world).filter((u) => u.side === 0 && u.upkeep > 0).length;
    const bases = territory.basesPerFaction(world)[0];
    lines.push('Your squad');
    lines.push(`${mine} units, ${bases} bases`);
    lines.push('Regard for you (starts at 100):');
    for (let f = 1; f < FACTIONS; f++) lines.push(`  Faction ${f}: ${regard(world, f, 0)}`);
    lines.push('');
    lines.push('Click one of your units or bases.');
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
  const coins = territory.coinsIn(world, p.bases);
  const units = snapshot(world).filter((u) => u.side === p.owner && u.upkeep > 0 && p.tiles.some((t) => sameHex(t, u.hex)));
  const upkeep = provinceUpkeep(world, p);
  lines.push(`Province: ${p.tiles.length} tiles, ${p.bases.length} bases, ${units.length} units`);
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
    case 'BaseDestroyed':
      return `A base is destroyed at ${e.hex.q},${e.hex.r}, and its ${e.coins} coins are looted`;
    case 'Zombified':
      return `A zombie from ${e.from.q},${e.from.r} turns the unit at ${e.hex.q},${e.hex.r} into a zombie`;
    case 'Haunted':
      return `Zombies take the base at ${e.hex.q},${e.hex.r}: it is a haunted base now, holding its ${e.coins} coins`;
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
    case 'Bought':
      return `A ${unitText(e.tier)} is bought at ${e.hex.q},${e.hex.r}`;
    case 'Minted':
      return `A rebel makes a coin at ${e.hex.q},${e.hex.r}`;
    case 'Rebelled': {
      const why = e.cause === 'CutOff' ? 'its province has no base, so it cannot be paid' : "its province can't pay its upkeep";
      return `A unit turns rebel at ${e.hex.q},${e.hex.r}: ${why}`;
    }
    case 'RebelBaseCreated':
      return `Rebels create a base at ${e.hex.q},${e.hex.r}`;
    case 'RebelUnowned':
      return `A rebel stays at ${e.hex.q},${e.hex.r} and the hex loses its owner`;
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
