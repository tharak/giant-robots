// What a unit may do. A unit acts once per turn: it moves anywhere inside its
// province, merges with an equal unit it lands on, or conquers a tile next to its
// province. Conquest needs a unit stronger than everything protecting the tile.

import { compareHex, distance, sameHex, within, key, neighbors, toPixel } from '../core/hex.js';
import { CommandError } from './errors.js';
import { FACTIONS, REBELS, ZOMBIES, NATURE } from './constants.js';
import { priceOf, unitComponents, UnitType, TIERS, ALL_TIERS, ATTACK_TYPES, isHeavy } from './tier.js';
import { costOf, statsOf, unitCost, canRaise, upgradeCost, STATS } from './cost.js';
import * as territory from './territory.js';
import * as treasury from './treasury.js';
import { markFence, clearFence } from './fence.js';
import * as relations from './relations.js';

/** The components every unit has; snapshot reads them. */
const UNIT_PARTS = ['HexPos', 'Side', 'Unit', 'Acted', 'Attack', 'Defense', 'Upkeep'];

/** Every unit on the map, in entity order. */
export function snapshot(world) {
  return world.query(...UNIT_PARTS).map((id) => unitView(world, id));
}

/** The unit `id` as snapshot gives it, or null when `id` is not a unit. */
export function unitSnapshot(world, id) {
  return UNIT_PARTS.every((name) => world.has(id, name)) ? unitView(world, id) : null;
}

/** The unit `id` read into one plain object. */
function unitView(world, id) {
  const attack = world.get(id, 'Attack');
  const defense = world.get(id, 'Defense');
  return {
    entity: id,
    hex: world.get(id, 'HexPos').hex,
    side: world.get(id, 'Side').side,
    tier: world.get(id, 'Unit').tier,
    acted: world.get(id, 'Acted').acted,
    moved: world.get(id, 'Acted').moved ?? false,
    attack: attack.value,
    attackRange: attack.range,
    attackType: attack.type,
    defense: defense.value,
    defenseRange: defense.range,
    armor: defense.armor,
    upkeep: world.get(id, 'Upkeep').coins,
    coins: treasury.coinsOf(world, id),
    unitName: world.get(id, 'Unit').unitName,
    mergeInto: world.get(id, 'Unit').mergeInto,
    fenced: world.get(id, 'Unit').fenced,
    canMove: world.get(id, 'Unit').canMove,
    rebelsAs: world.get(id, 'Unit').rebelsAs,
    resistances: world.get(id, 'Unit').resistances,
  };
}

/**
 * Defence of the strongest unit defending `h`: a unit of the tile's owner defends the tiles within
 * its defence range of its own hex. The base is a unit, so it defends the tiles beside it. The
 * rebels own no tiles, so a rebel unit defends whatever the ground: a rebel base (a 0/1 at range
 * 0) defends its own hex, so only an attack of 2 or more takes it. Neutral tiles have no other
 * defence.
 */
export function protectionAt(world, h) {
  const owner = territory.ownerAt(world, h);
  // In a nebula the motherships, towers and rebel bases (the units that fence) protect nothing.
  const nebula = territory.featureAt(world, h) === 'nebula';
  let best = 0;
  // Every unit defends, the base included: its Defense component says how much and how far.
  for (const u of snapshot(world)) {
    if (nebula && u.fenced) continue;
    // Rebels and zombies own no tiles, so they defend whatever the ground.
    const defends = u.side >= FACTIONS || (owner !== null && u.side === owner);
    if (defends && distance(u.hex, h) <= u.defenseRange) best = Math.max(best, u.defense);
  }
  return best;
}

/** The units whose defence is the protection of `h` (protectionAt): the strongest that cover it. */
export function defendersOf(world, h) {
  const owner = territory.ownerAt(world, h);
  const nebula = territory.featureAt(world, h) === 'nebula';
  const best = protectionAt(world, h);
  if (best === 0) return [];
  return snapshot(world).filter((u) => {
    if (nebula && u.fenced) return false;
    const defends = u.side >= FACTIONS || (owner !== null && u.side === owner);
    return defends && distance(u.hex, h) <= u.defenseRange && u.defense === best;
  });
}

/**
 * The defence each empty tile shows: a unit defends the neighbouring tiles its owner holds within
 * its defence range, and a tile shows the strongest such defence. Tiles with a unit (or the base) on
 * them are skipped, as their own stack already shows it. Only the units on hexes `shows` accepts
 * count (the ones in sight). Returns { hex, count } for each tile.
 */
export function defenceMap(world, shows = () => true) {
  const units = snapshot(world).filter((u) => shows(u.hex));
  const busy = new Set(units.map((u) => key(u.hex)));
  const power = new Map();
  for (const u of units) {
    if (u.side >= FACTIONS) continue;
    for (const n of within(u.hex, u.defenseRange)) {
      if (busy.has(key(n)) || territory.ownerAt(world, n) !== u.side) continue;
      if (u.fenced && territory.featureAt(world, n) === 'nebula') continue;
      const k = key(n);
      const seen = power.get(k);
      power.set(k, { hex: n, count: Math.max(seen?.count ?? 0, u.defense) });
    }
  }
  return [...power.values()];
}

function info(world, unit) {
  const u = snapshot(world).find((x) => x.entity === unit);
  if (!u) throw new CommandError('NoSuchUnit');
  return u;
}

/**
 * The unit must exist and not have acted yet. Every faction plays at once (sim/world.js), so any
 * faction's unit may act; a command names its side, and applyCommand checks the unit is that side's.
 */
function ensureActive(world, unit) {
  const u = info(world, unit);
  if (u.acted) throw new CommandError('Acted');
  return u;
}

/**
 * Throws unless `unit` may conquer `to`: the tile must be a terrain the unit can move onto, next to the unit's
 * province, and not protected by anything the unit can't beat. There are no exceptions.
 */
export function canConquer(world, unit, to) {
  const u = info(world, unit);
  conquestCheck(world, u, territory.provinceOf(world, u.hex), to);
}

/**
 * Throws unless a unit with the stats of `u` (side, attack, attackRange, attackType, canMove),
 * acting from `province`, may conquer `to`. A move and a buy placed outside the province both ask it.
 */
function conquestCheck(world, u, province, to) {
  if (!territory.canEnter(world, to, u.canMove)) throw new CommandError('Terrain');
  if (isHeavy(u.tier) && territory.featureAt(world, to) === 'nebula') throw new CommandError('Terrain');
  if (!treasury.isAlive(world, province)) throw new CommandError('NotInProvince');
  // Your own tiles can be taken back only when they are cut off: in a province with none of your units.
  if (territory.ownerAt(world, to) === u.side && !treasury.isCutOff(world, to)) throw new CommandError('NoMove');
  if (province.tiles.some((t) => sameHex(t, to))) throw new CommandError('NoMove');
  if (!province.tiles.some((t) => distance(t, to) <= u.attackRange)) throw new CommandError('TooFar');
  // Your own cut-off tiles have no protection against you.
  if (territory.ownerAt(world, to) === u.side) return;
  // A unit that resists the attack's type keeps its hex, whatever the attack.
  if (snapshot(world).some((o) => sameHex(o.hex, to) && o.resistances.includes(u.attackType))) throw new CommandError('Resists');
  if (u.attack <= protectionAt(world, to)) throw new CommandError('Protected');
}

/**
 * Throws unless `unit` may move onto `to` now, and changes nothing. Returns what the move would be:
 * `{kind: 'move'}`, `{kind: 'merge', other, tier}`, `{kind: 'eradicate', other}` or `{kind: 'conquer'}`.
 * `moveUnit` and the player's reach both ask this, so the rules live in one place.
 */
export function checkMove(world, unit, to) {
  const u = ensureActive(world, unit);
  if (u.canMove.length === 0) throw new CommandError('CantMove');
  if (sameHex(to, u.hex)) throw new CommandError('NoMove');
  // A unit moves only onto the terrains in its canMove, and a heavy one never into a nebula.
  if (!territory.canEnter(world, to, u.canMove)) throw new CommandError('Terrain');
  const nebula = territory.featureAt(world, to) === 'nebula';
  if (isHeavy(u.tier) && nebula) throw new CommandError('Terrain');
  const province = territory.provinceOf(world, u.hex);
  if (!treasury.isAlive(world, province)) throw new CommandError('NotInProvince');
  // A tile outside the unit's province is conquered, even one of its own side's that was cut off.
  if (!province.tiles.some((t) => sameHex(t, to))) {
    if (territory.ownerAt(world, to) === u.side && !treasury.isCutOff(world, to)) throw new CommandError('OtherProvince');
    canConquer(world, unit, to);
    return { u, kind: 'conquer' };
  }
  const there = snapshot(world).filter((o) => sameHex(o.hex, to) && o.entity !== unit);
  if (there.length === 0) return { u, kind: 'move' };
  // Another faction's unit on a hex of the province (it came in and neither beat the other): the
  // unit joins the fight there (clash).
  const own = there.find((o) => o.side === u.side);
  const enemy = there.find((o) => o.side !== u.side && o.side < FACTIONS);
  if (enemy && !own) return { u, kind: 'contest' };
  if (enemy) throw new CommandError('Blocked');
  const other = there[0];
  // Two of your units of the same tier merge into their mergeInto, unless it is NONE.
  if (other.side === u.side && other.tier === u.tier && u.mergeInto !== UnitType.NONE && other.mergeInto === u.mergeInto) {
    if (isHeavy(u.mergeInto) && nebula) throw new CommandError('Terrain');
    return { u, kind: 'merge', other, tier: u.mergeInto };
  }
  // A pest (a rebel or a zombie) inside the province is killed by a unit whose attack beats its defence.
  if (other.side >= FACTIONS) {
    if (u.attack <= other.defense) throw new CommandError('Protected');
    return { u, kind: 'eradicate', other };
  }
  throw new CommandError('Blocked');
}

/**
 * Moves, merges or conquers with `unit`. A move inside its own province is free, and marks it
 * `moved`; a merge, a kill or a conquest spends its action. Returns the events.
 */
export function moveUnit(world, unit, to) {
  const plan = checkMove(world, unit, to);
  const u = plan.u;
  if (plan.kind === 'move') {
    // A move inside the unit's own province is free: the unit can still act after it.
    placeUnit(world, unit, to);
    world.get(unit, 'Acted').moved = true;
    return [{ type: 'Moved', unit, to }];
  }
  if (plan.kind === 'contest') {
    setPosition(world, unit, to);
    return [{ type: 'Moved', unit, to }, ...clash(world, to)];
  }
  if (plan.kind === 'merge') {
    // The merged unit keeps the coins of both, and the stats either of them bought.
    world.get(plan.other.entity, 'Coins').coins += treasury.coinsOf(world, unit);
    // The merged unit faces the way the moving one came.
    faceAlong(world, plan.other.entity, u.hex, to);
    const bought = [statsOf(world, unit), statsOf(world, plan.other.entity)];
    removeUnit(world, unit);
    setTier(world, plan.other.entity, plan.tier);
    keepUpgrades(world, plan.other.entity, bought);
    return [{ type: 'Merged', hex: to, tier: plan.tier }];
  }
  if (plan.kind === 'eradicate') {
    // Killing a pest costs no regard: rebels and zombies hold none. Its coins are looted, or what
    // nature holds is taken (a chest's coins); a bunny flees if it can.
    const events = [];
    const away = fleeHex(world, plan.other);
    if (away) {
      placeUnit(world, plan.other.entity, away);
      events.push({ type: 'Fled', from: to, hex: away });
    } else {
      world.get(unit, 'Coins').coins += treasury.coinsOf(world, plan.other.entity);
      removeUnit(world, plan.other.entity);
      events.push({ type: plan.other.side === NATURE ? 'Claimed' : 'Defeated', hex: to, coins: plan.other.coins });
      if (isZombie(plan.other)) events.push(...zombieFell(world, to, territory.ownerAt(world, to)));
    }
    setPosition(world, unit, to);
    return events;
  }
  return takeHex(world, unit, to);
}

/**
 * `unit` conquers `to`: another faction's units there fight it (clash); the rest are destroyed or flee, their coins looted by the
 * conquering unit, and the hex becomes its side's. A move and a buy placed outside the province
 * both end here.
 */
function takeHex(world, unit, to) {
  const u = info(world, unit);
  const fromOwner = territory.ownerAt(world, to);
  const attacker = u.side;
  // Another faction's units there: they fight (clash), and the hex goes to the side left standing.
  if (snapshot(world).some((o) => sameHex(o.hex, to) && o.side < FACTIONS && o.side !== attacker)) {
    setPosition(world, unit, to);
    return clash(world, to);
  }
  return claimHex(world, unit, to, fromOwner);
}

/**
 * `unit` takes `to`, where no other faction's unit stands: the rebels, zombies and nature there
 * flee or are destroyed, their coins are looted, and the hex becomes its side's.
 */
function claimHex(world, unit, to, fromOwner = territory.ownerAt(world, to)) {
  const u = info(world, unit);
  const attacker = u.side;
  const events = [];
  // Every other unit on the hex flees if it can (a bunny) or is destroyed, and its coins are looted.
  let loot = 0;
  for (const other of snapshot(world).filter((o) => sameHex(o.hex, to) && o.entity !== unit && o.side !== attacker)) {
    const away = fleeHex(world, other);
    if (away) {
      placeUnit(world, other.entity, away);
      events.push({ type: 'Fled', from: to, hex: away });
      continue;
    }
    // Killing a faction's unit costs its coin price in regard. Rebels and zombies hold no regard.
    if (other.side < FACTIONS) relations.penalise(world, other.side, attacker, unitCost(world, other.entity).price);
    loot += other.coins;
    if (world.has(other.entity, 'Base') || world.has(other.entity, 'HauntedBase')) {
      events.push({ type: 'BaseDestroyed', hex: to, coins: other.coins });
    } else {
      events.push({ type: 'Defeated', hex: to });
    }
    removeUnit(world, other.entity);
    if (isZombie(other)) events.push(...zombieFell(world, to, fromOwner));
  }
  // A derelict is captured: it can be restored as the conqueror's mothership.
  if (territory.featureAt(world, to) === 'derelict') territory.markCaptured(world, to);
  // Taking a faction's tile costs its regard for the attacker: one coin, plus the coins looted.
  if (fromOwner !== null) relations.penalise(world, fromOwner, attacker, 1 + loot);
  territory.setOwner(world, to, u.side);
  setPosition(world, unit, to);
  world.get(unit, 'Coins').coins += loot;
  events.push({ type: 'Conquered', hex: to, from: fromOwner });
  return events;
}

/**
 * The fight on `h` between the units of different factions standing there. Every unit attacks at
 * once: a unit dies when another side's unit there has an attack above its defence (shieldOf), unless
 * it resists that attack's type. The dead are removed together, their coins going to a unit that
 * killed them. When one faction alone is left, it takes the hex (claimHex). When two or more are
 * left, the hex is contested: it keeps its owner and earns nothing (isContested), and their shields
 * both cover it, until one leaves or a later fight settles it. Returns the events.
 */
export function clash(world, h) {
  const here = snapshot(world).filter((u) => sameHex(u.hex, h) && u.side < FACTIONS);
  if (new Set(here.map((u) => u.side)).size < 2) return [];
  const events = [];
  const deaths = [];
  for (const x of here) {
    const defence = shieldOf(world, x, h);
    const killer = here.find((y) => y.side !== x.side && y.attack > defence && !x.resistances.includes(y.attackType));
    if (killer) deaths.push({ x, killer });
  }
  for (const { x, killer } of deaths) {
    relations.penalise(world, x.side, killer.side, unitCost(world, x.entity).price);
    if (world.has(killer.entity, 'Coins') && !deaths.some((d) => d.x.entity === killer.entity)) world.get(killer.entity, 'Coins').coins += x.coins;
    events.push({ type: world.has(x.entity, 'Base') ? 'BaseDestroyed' : 'Defeated', hex: h, coins: x.coins, side: x.side });
    removeUnit(world, x.entity);
  }
  const left = snapshot(world).filter((u) => sameHex(u.hex, h) && u.side < FACTIONS);
  const sides = [...new Set(left.map((u) => u.side))];
  if (sides.length === 1 && territory.ownerAt(world, h) !== sides[0] && territory.isLand(world, h)) {
    events.push(...claimHex(world, left[0].entity, h));
  } else if (sides.length > 1) {
    events.push({ type: 'Contested', hex: h, sides });
  }
  return events;
}

/**
 * A unit's defence on `h` in a fight: its own, or the strongest of its side's shields that reach
 * `h` (a mothership's and a tower's stop at a nebula), whichever is more.
 */
export function shieldOf(world, x, h) {
  const nebula = territory.featureAt(world, h) === 'nebula';
  let best = x.defense;
  for (const o of snapshot(world)) {
    if (o.side !== x.side || (nebula && o.fenced)) continue;
    if (distance(o.hex, h) <= o.defenseRange) best = Math.max(best, o.defense);
  }
  return best;
}

/** Whether units of two or more factions stand on `h`: a contested hex, which earns nothing. */
export function isContested(world, h) {
  const sides = new Set();
  for (const id of world.query('HexPos', 'Unit', 'Side')) {
    const side = world.get(id, 'Side').side;
    if (side < FACTIONS && sameHex(world.get(id, 'HexPos').hex, h)) sides.add(side);
  }
  return sides.size > 1;
}

/**
 * Settles `h` after units have arrived: where factions meet they fight (clash); a faction alone on
 * land it does not hold takes it (claimHex). Returns the events.
 */
export function settle(world, h) {
  const here = snapshot(world).filter((u) => sameHex(u.hex, h) && u.side < FACTIONS);
  const sides = new Set(here.map((u) => u.side));
  if (sides.size > 1) return clash(world, h);
  if (sides.size === 1 && territory.isLand(world, h) && territory.ownerAt(world, h) !== here[0].side) return claimHex(world, here[0].entity, h);
  return [];
}

/**
 * Puts `unit` on `to` without a fight, having acted: how a unit arrives when every faction's
 * orders play out together (sim/orders.js), the fights coming after every unit has arrived.
 */
export function arrive(world, unit, to) {
  setPosition(world, unit, to);
}

/**
 * Where a bunny on `u.hex` runs to when a unit comes for it: a free land hex beside it, picked at
 * random; null when it is cornered (then it is caught) or `u` is no bunny.
 */
function fleeHex(world, u) {
  if (u.tier !== UnitType.BUNNY) return null;
  const busy = new Set(snapshot(world).map((o) => key(o.hex)));
  const options = neighbors(u.hex).filter((h) => territory.isLand(world, h) && !busy.has(key(h))).sort(compareHex);
  return options.length ? options[world.resource('Rng').range(0, options.length)] : null;
}

/** The coins a present holds: what a unit gets for taking it. */
export const PRESENT_COINS = 10;

/**
 * Each spawner (Konkr's) delivers a present, once a round, to a free land hex beside it picked at
 * random. Returns the events.
 */
export function spawnersAct(world) {
  const events = [];
  for (const s of snapshot(world).filter((u) => u.tier === UnitType.SPAWNER).sort((a, b) => compareHex(a.hex, b.hex))) {
    const busy = new Set(snapshot(world).map((o) => key(o.hex)));
    const free = neighbors(s.hex).filter((h) => territory.isLand(world, h) && !busy.has(key(h))).sort(compareHex);
    if (!free.length) continue;
    const h = free[world.resource('Rng').range(0, free.length)];
    spawnUnit(world, NATURE, h, UnitType.PRESENT, false, PRESENT_COINS);
    events.push({ type: 'PresentDelivered', hex: h, from: s.hex });
  }
  return events;
}

function setPosition(world, unit, to) {
  placeUnit(world, unit, to);
  world.get(unit, 'Acted').acted = true;
}

// The only ways to change a unit's place, tier, side or existence: each lets the unit mark its
// fence again (fence.js).

/**
 * The direction from hex `from` to hex `to`, as a vector on the board between their centres: in
 * degrees from east towards north. Null when they are the same hex.
 */
export function headingBetween(from, to) {
  const a = toPixel(from, 1);
  const b = toPixel(to, 1);
  if (a.x === b.x && a.y === b.y) return null;
  // Screen y grows down the board; north is up.
  return (Math.atan2(a.y - b.y, b.x - a.x) * 180) / Math.PI;
}

/** Turns unit `id` to face from `from` to `to` (its Heading; only the view uses it). */
function faceAlong(world, id, from, to) {
  const degrees = headingBetween(from, to);
  if (degrees !== null) world.insert(id, 'Heading', { degrees });
}

/** Moves unit `id` to `h`, facing the way it went: from the hex it started on to `h`. */
export function placeUnit(world, id, h) {
  faceAlong(world, id, world.get(id, 'HexPos').hex, h);
  world.get(id, 'HexPos').hex = h;
  markFence(world, id);
  pickUpLoot(world, id, h);
}

/** A faction's unit standing on `h` picks up the coins lying loose there. */
function pickUpLoot(world, id, h) {
  const coins = territory.lootAt(world, h);
  if (coins === 0 || world.get(id, 'Side').side >= FACTIONS) return;
  world.get(id, 'Coins').coins += coins;
  territory.setLoot(world, h, 0);
}

/** Puts unit `id` on `side`. */
export function setSide(world, id, side) {
  world.get(id, 'Side').side = side;
  markFence(world, id);
}

/** Removes unit `id`, and its fence. */
export function removeUnit(world, id) {
  clearFence(world, id);
  world.despawn(id);
}

/** Spawns a unit of `tier` for `side` on `h`, holding `coins`. `acted` says whether it starts already done for the turn. */
export function spawnUnit(world, side, h, tier, acted, coins = 0) {
  // A hex holds one unit, the base included.
  if (world.query('HexPos', 'Unit').some((id) => sameHex(world.get(id, 'HexPos').hex, h))) {
    throw new Error(`spawnUnit: the hex ${h.q},${h.r} already holds a unit`);
  }
  return addUnit(world, side, h, tier, acted, coins);
}

/** Spawns a unit with no check for the hex: a bought unit landing among the units it conquers. */
function addUnit(world, side, h, tier, acted, coins = 0) {
  const id = world.spawn({ Side: { side }, HexPos: { hex: h }, Acted: { acted }, Coins: { coins }, ...unitComponents(tier) });
  markFence(world, id);
  return id;
}

/** Turns the unit `id` into a unit of `tier`: its tier and every stat component change with it. Its coins stay. */
export function setTier(world, id, tier) {
  const parts = unitComponents(tier);
  for (const [name, value] of Object.entries(parts)) world.insert(id, name, value);
  markFence(world, id);
}

/** Spawns the base of `side` on `h`, holding `coins`: a unit of tier 'base', marked with a Base component. */
export function spawnBase(world, side, h, coins) {
  const id = spawnUnit(world, side, h, UnitType.BASE, false, coins);
  world.insert(id, 'Base', {});
  // An undead faction's mothership is a necromancer's lair: it gathers mana (necromancy).
  if (isUndead(world, side)) world.insert(id, 'Mana', { count: 0 });
  return id;
}

/** Whether `side` is an undead faction (Konkr's necromancers). */
export function isUndead(world, side) {
  return world.resource('Undead')?.has(side) ?? false;
}

/** The mana a lair needs to summon a dread knight; a lair whose knight is out holds one more. */
export const MANA_TO_SUMMON = 6;

/**
 * A zombie fell on `h`, a hex `owner` held: on an undead faction's ground, the nearest of its
 * lairs short of MANA_TO_SUMMON gathers one mana. Returns the events.
 */
function zombieFell(world, h, owner) {
  if (owner === null || !isUndead(world, owner)) return [];
  const lairs = world
    .query('HexPos', 'Mana', 'Side')
    .filter((id) => world.get(id, 'Side').side === owner && world.get(id, 'Mana').count < MANA_TO_SUMMON)
    .sort((a, b) => distance(world.get(a, 'HexPos').hex, h) - distance(world.get(b, 'HexPos').hex, h) || compareHex(world.get(a, 'HexPos').hex, world.get(b, 'HexPos').hex));
  if (!lairs.length) return [];
  const mana = world.get(lairs[0], 'Mana');
  mana.count += 1;
  return [{ type: 'ManaGathered', hex: world.get(lairs[0], 'HexPos').hex, mana: mana.count }];
}

const isZombie = (u) => u.tier === UnitType.ZOMBIE || u.tier === UnitType.LADDER_ZOMBIE;

/**
 * The start of `faction`'s turn for the necromancers. First every dread knight is checked against
 * its lair: a knight whose lair is gone (taken, or no longer its side's) turns into a zombie, and a
 * lair whose knight is gone starts again from no mana. Then each of `faction`'s lairs with
 * MANA_TO_SUMMON mana summons a dread knight bound to it, on the free hex of its province nearest
 * it (not in a nebula, where no knight goes). Returns the events.
 */
export function necromancy(world, faction) {
  const events = [];
  for (const id of world.query('HexPos', 'Lair')) {
    const lair = world.get(id, 'Lair').base;
    const side = world.get(id, 'Side').side;
    if (world.has(lair, 'Mana') && world.get(lair, 'Side').side === side) continue;
    world.remove(id, 'Lair');
    if (world.get(id, 'Unit').tier !== UnitType.DREAD_KNIGHT) continue;
    world.get(id, 'Coins').coins = 0;
    setSide(world, id, ZOMBIES);
    setTier(world, id, UnitType.ZOMBIE);
    events.push({ type: 'KnightFreed', hex: world.get(id, 'HexPos').hex });
  }
  const bound = new Set(world.query('Lair').map((id) => world.get(id, 'Lair').base));
  for (const id of world.query('Mana')) {
    const mana = world.get(id, 'Mana');
    if (mana.count > MANA_TO_SUMMON && !bound.has(id)) mana.count = 0;
  }
  if (!isUndead(world, faction)) return events;
  for (const id of world.query('HexPos', 'Mana', 'Side')) {
    if (world.get(id, 'Side').side !== faction || world.get(id, 'Mana').count !== MANA_TO_SUMMON) continue;
    const at = world.get(id, 'HexPos').hex;
    const province = territory.provinceOf(world, at);
    if (!province) continue;
    const busy = new Set(snapshot(world).map((u) => key(u.hex)));
    const spot = province.tiles
      .filter((t) => !busy.has(key(t)) && territory.isLand(world, t) && territory.featureAt(world, t) !== 'nebula')
      .sort((a, b) => distance(a, at) - distance(b, at) || compareHex(a, b))[0];
    if (!spot) continue;
    const knight = spawnUnit(world, faction, spot, UnitType.DREAD_KNIGHT, false);
    world.insert(knight, 'Lair', { base: id });
    world.get(id, 'Mana').count = MANA_TO_SUMMON + 1;
    events.push({ type: 'Summoned', hex: spot, lair: at });
  }
  return events;
}

/** Spawns a haunted base on `h` for the zombies, holding the `coins` of the base it was. */
export function spawnHauntedBase(world, h, coins) {
  const id = spawnUnit(world, ZOMBIES, h, UnitType.HAUNTED_BASE, false, coins);
  world.insert(id, 'HauntedBase', {});
  return id;
}

/** Spawns a rebel base on `h`, holding `coins`: a rebel unit of tier 'rebelBase', marked with a RebelBase component. */
export function spawnRebelBase(world, h, coins) {
  const id = spawnUnit(world, REBELS, h, UnitType.REBEL_BASE, false, coins);
  world.insert(id, 'RebelBase', {});
  return id;
}

/**
 * Throws unless `side` may buy a unit of `tier` with the coins of the province holding `from` and
 * place it on `at`, and changes nothing. Returns the province and, when the unit lands on its twin, the unit it merges
 * into. `buy` and the player's placement spots both ask this.
 */
export function checkBuy(world, side, from, tier, at) {
  if (territory.ownerAt(world, from) !== side) throw new CommandError('NotOwned');
  const province = territory.provinceOf(world, from);
  if (!treasury.isAlive(world, province)) throw new CommandError('NoProvince');
  const have = treasury.treasuryOf(world, province);
  if (have < priceOf(tier)) throw new CommandError('Cannot', { need: priceOf(tier), have });
  const inProvince = province.tiles.some((t) => sameHex(t, at));
  if (!inProvince) {
    // A unit that can move may be placed on any hex within its reach of the province, neutral or a
    // rival's: it conquers the hex as a move would, and has used its action.
    const stats = TIERS[tier];
    if (stats.canMove.length === 0 || stats.attack === 0) throw new CommandError('Occupied');
    conquestCheck(world, { ...stats, side, tier }, province, at);
    return { province, mergeInto: null, conquer: true };
  }
  if (!territory.isLand(world, at)) throw new CommandError('Occupied');
  // Nothing is built on a nebula, a gold mine or a derelict, and no heavy unit goes into a nebula.
  const feature = territory.featureAt(world, at);
  if (feature !== null && TIERS[tier].canMove.length === 0) throw new CommandError('Terrain');
  if (feature === 'nebula' && isHeavy(tier)) throw new CommandError('Terrain');
  const occupant = snapshot(world).find((u) => sameHex(u.hex, at));
  if (!occupant) return { province, mergeInto: null };
  // Placed on your own unit of the same tier: the two merge into the next tier.
  if (occupant.side === side && occupant.tier === tier && occupant.mergeInto !== UnitType.NONE) {
    if (feature === 'nebula' && isHeavy(occupant.mergeInto)) throw new CommandError('Terrain');
    return { province, mergeInto: occupant, tier: occupant.mergeInto };
  }
  throw new CommandError('Occupied');
}

/**
 * Buys a unit of `tier` with the coins of the province holding `from`, spent from its units
 * nearest `at`, placed on a free tile of the province, or on any hex in its reach outside it,
 * which it conquers (or, `arriving`, only stands on until the hex is settled).
 */
export function buy(world, from, tier, at, side = world.resource('Turn').side, arriving = false) {
  const plan = checkBuy(world, side, from, tier, at);
  treasury.spend(world, plan.province, priceOf(tier), at);
  if (plan.conquer && arriving) {
    // Placed with every faction's orders playing out together: it only arrives, and the hex is
    // settled with the others (sim/orders.js).
    addUnit(world, side, at, tier, true);
    return [{ type: 'Bought', hex: at, tier }];
  }
  if (plan.conquer) {
    // The unit lands among the hex's occupants, if any, and takes the hex as a conquering move
    // does; like a unit that conquered, it has used its action.
    const id = addUnit(world, side, at, tier, true);
    return [{ type: 'Bought', hex: at, tier }, ...takeHex(world, id, at)];
  }
  if (!plan.mergeInto) {
    const id = spawnUnit(world, side, at, tier, false);
    pickUpLoot(world, id, at);
    return [{ type: 'Bought', hex: at, tier }];
  }
  const bought = [statsOf(world, plan.mergeInto.entity)];
  setTier(world, plan.mergeInto.entity, plan.tier);
  keepUpgrades(world, plan.mergeInto.entity, bought);
  return [{ type: 'Merged', hex: at, tier: plan.tier }];
}

/**
 * After a merge has set unit `id` to its new tier: each stat is the larger of the new tier's and
 * those in `before` (the merged units' stats), and the immunities are all of theirs. The upkeep
 * is the new tier's plus what the kept stats add.
 */
function keepUpgrades(world, id, before) {
  const plain = statsOf(world, id);
  const attack = world.get(id, 'Attack');
  const defense = world.get(id, 'Defense');
  const unit = world.get(id, 'Unit');
  for (const b of before) {
    attack.value = Math.max(attack.value, b.attack);
    attack.range = Math.max(attack.range, b.attackRange);
    defense.value = Math.max(defense.value, b.defense);
    defense.range = Math.max(defense.range, b.defenseRange);
    for (const r of b.resistances) if (!unit.resistances.includes(r)) unit.resistances.push(r);
  }
  const added = costOf(statsOf(world, id)).upkeep - costOf(plain).upkeep;
  world.get(id, 'Upkeep').coins += Math.max(0, added);
  markFence(world, id);
}

/**
 * Throws unless `side` may buy one point of `stat` for its unit `unit` (one of cost.js STATS, or
 * 'resist' with the attack type `resist`), paid by the province it stands in, and changes nothing.
 * Returns the province and the cost. Only units for sale can be upgraded, not bases; a unit that
 * cannot move has no use for attack, so it cannot buy attack or attack range. A unit that has
 * acted may still be upgraded.
 */
export function checkUpgrade(world, side, unit, stat, resist = null) {
  if (!world.has(unit, 'Unit')) throw new CommandError('NoSuchUnit');
  if (world.get(unit, 'Side').side !== side) throw new CommandError('NotUpgradable');
  if (world.has(unit, 'Base') || !ALL_TIERS.includes(world.get(unit, 'Unit').tier)) throw new CommandError('NotUpgradable');
  if (stat !== 'resist' && !STATS.includes(stat)) throw new CommandError('NotUpgradable');
  if (stat === 'resist' && !ATTACK_TYPES.includes(resist)) throw new CommandError('NotUpgradable');
  const stats = statsOf(world, unit);
  if ((stat === 'attack' || stat === 'attackRange') && stats.canMove.length === 0) throw new CommandError('NotUpgradable');
  if (!canRaise(stats, stat, resist)) throw new CommandError('Maxed');
  const at = world.get(unit, 'HexPos').hex;
  if (territory.ownerAt(world, at) !== side) throw new CommandError('NotOwned');
  const province = territory.provinceOf(world, at);
  if (!treasury.isAlive(world, province)) throw new CommandError('NoProvince');
  const cost = upgradeCost(world, unit, stat, resist);
  const have = treasury.treasuryOf(world, province);
  if (have < cost.price) throw new CommandError('Cannot', { need: cost.price, have });
  return { province, at, cost };
}

/**
 * Buys one point of `stat` (or the immunity `resist`) for the unit `unit`, paid from the coins
 * of its province nearest it. Its upkeep grows by what the stat adds (see cost.js upgradeCost).
 */
export function upgrade(world, unit, stat, resist = null, side = world.resource('Turn').side) {
  const plan = checkUpgrade(world, side, unit, stat, resist);
  treasury.spend(world, plan.province, plan.cost.price, plan.at);
  if (stat === 'attack') world.get(unit, 'Attack').value += 1;
  else if (stat === 'attackRange') world.get(unit, 'Attack').range += 1;
  else if (stat === 'defense') world.get(unit, 'Defense').value += 1;
  else if (stat === 'defenseRange') world.get(unit, 'Defense').range += 1;
  else world.get(unit, 'Unit').resistances.push(resist);
  world.get(unit, 'Upkeep').coins += plan.cost.upkeep;
  if (stat === 'defenseRange') markFence(world, unit);
  return [{ type: 'Upgraded', unit, hex: plan.at, stat, resist, price: plan.cost.price }];
}
