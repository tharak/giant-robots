// What a unit may do. A unit moves once a round: it jumps anywhere inside its province and walks on
// from there, as far as its robot and pilot can (sim/robots.js). Nothing guards a hex but what stands on
// it: the fighting comes after the moves (sim/combat.js).

import { compareHex, distance, sameHex, within, key, neighbors } from '../core/hex.js';
import { CommandError } from './errors.js';
import { FACTIONS, REBELS, ZOMBIES, NATURE } from './constants.js';
import { priceOf, unitComponents, UnitType, TIERS } from './tier.js';
import { mount, sync, mapFigures, isArmed, figuresOf, mightOf, robotPrice, robotUpkeep, suppliesOf, unpaidOf, outOfSupply } from './robots.js';
import * as territory from './territory.js';
import * as treasury from './treasury.js';
import { markFence, clearFence } from './fence.js';
import * as relations from './relations.js';
import { isRostered, reserveRecruit } from './roster.js';
import { fit } from '../combat/hangar.js';
import { TERRAIN } from '../map/mapgen.js';

/** The components every unit has; snapshot reads them. */
const UNIT_PARTS = ['HexPos', 'Side', 'Unit', 'Move', 'Acted', 'Zone', 'Vision', 'Upkeep'];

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
  const unit = world.get(id, 'Unit');
  const move = world.get(id, 'Move');
  const vision = world.get(id, 'Vision');
  const acted = world.get(id, 'Acted');
  return {
    entity: id,
    hex: world.get(id, 'HexPos').hex,
    side: world.get(id, 'Side').side,
    tier: unit.tier,
    acted: acted.acted,
    moved: acted.moved ?? false,
    unitName: unit.unitName,
    fenced: unit.fenced,
    rebelsAs: unit.rebelsAs,
    resistances: unit.resistances,
    zone: world.get(id, 'Zone').range,
    upkeep: world.get(id, 'Upkeep').coins,
    coins: treasury.coinsOf(world, id),
    canMove: move.terrains,
    moveAmount: move.amount,
    costs: move.costs,
    heavy: move.heavy,
    relay: move.relay,
    sprint: move.sprint ?? 0,
    swims: move.swims ?? false,
    vision: vision.range,
    hidden: Boolean(world.get(id, 'Robot')?.hidden),
    finds: vision.finds,
    // Supply (sim/economy.js upkeepPhase): the rounds in a row it needed supply, and how many it fights on so.
    unpaid: unpaidOf(world, id),
    supplies: suppliesOf(world, id),
    ...fighting(world, id),
  };
}

/** What a unit is in a fight, null where nothing strikes it (a mineral cluster, a refuge). */
function fighting(world, id) {
  const r = world.get(id, 'Robot') ?? null;
  if (!r) return { robot: null, armed: false, name: null, level: 0, ob: 0, db: 0, hull: 0, maxHull: 0, reach: 0 };
  // Out of supply it moves, but cannot attack.
  return { robot: r, armed: isArmed(r) && !outOfSupply(world, id), name: r.spec.called ?? null, level: r.spec.crew === false ? 0 : r.spec.pilot.level, ...figuresOf(r) };
}

/** What a unit strikes and stands (sim/robots.js mightOf), for the AI. */
export function unitMight(world, id) {
  const r = world.get(id, 'Robot');
  return r ? mightOf(r) : { power: 0, stand: 0 };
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

/** The moves a jump inside the province costs, wherever in it the unit jumps to (a hyperjump). */
export const JUMP_COST = 1;

/**
 * Where the unit `u` (a snapshot, or side, hex, canMove, costs, heavy and moveAmount) can go this round, as a
 * Map from hex key to { hex, path, jump, cost }. It has `moveAmount` moves: a jump to any hex of its
 * own province (a hyperjump) costs JUMP_COST, and each hex walked from where it stands or lands
 * costs 1 on land, and above or below it what its pilot's Climbing and Flying/Gliding say (a heavy robot never goes
 * into a nebula). `path` is every hex it enters, in order, the last the hex it goes to; `jump` says its
 * first hex is a jump, the rest walked. Walking is preferred to jumping at the same cost. Any hex can be
 * entered, whoever stands on it or holds it: a unit that runs into another side's stops there (walk).
 * A unit standing outside its province only walks.
 */
export function moveReach(world, u) {
  if (!canMoveAtAll(u) || isStranded(world, u)) return new Map();
  const start = [{ hex: u.hex, path: [], jump: false, cost: 0 }];
  const reach = reachFrom(world, u, start, homeTiles(world, u));
  // Sprinting: more moves on a walk only on land. What it reaches so and not otherwise is added.
  if (u.sprint > 0 && u.canMove.includes(TERRAIN.LAND)) {
    for (const [k, e] of reachFrom(world, { ...u, canMove: [TERRAIN.LAND], moveAmount: u.moveAmount + u.sprint }, start, homeTiles(world, u))) if (!reach.has(k)) reach.set(k, e);
  }
  // A faction's units pass through one another, but two never end on one hex.
  for (const k of alliesEndOn(world, u)) reach.delete(k);
  return reach;
}

/** Whether `u` may step onto `h`: a terrain it moves on, and no nebula for a heavy robot. */
function canStep(world, u, h) {
  return territory.canEnter(world, h, u.canMove) && !(u.heavy && !u.swims && territory.featureAt(world, h) === 'nebula') && !(isPacifist(world, u.side) && rivalLand(world, u.side, h));
}

/** Whether `h` is another faction's land: a pacifist's unit never steps there (isPacifist). */
function rivalLand(world, side, h) {
  const owner = territory.ownerAt(world, h);
  return owner !== null && owner !== side && owner < FACTIONS;
}

/**
 * Where the unit of the move `order` ({from, path, crosses}) is at tick `t` of the round: where it
 * stands at 0, then one hex of its path a tick (a jump is one tick, like a hex walked), then where
 * it ends. A unit held back (`crosses`) stays where it is.
 */
export function tickAt(order, t) {
  const path = order.crosses ? [] : order.path ?? [];
  return t === 0 || path.length === 0 ? order.from : path[Math.min(t, path.length) - 1];
}

/**
 * On a faction's plan, the hexes, as keys, where the moves it has already ordered for its other
 * units end (the PlanAround resource, `{side, orders}`, set where the next order is chosen): `u`
 * may pass through them but not end there.
 */
function alliesEndOn(world, u) {
  const around = world.resource('PlanAround');
  if (!around || around.side !== u.side) return [];
  return around.orders.filter((o) => o.type === 'Move' && o.from && o.unit !== u.entity && o.path?.length).map((o) => key(o.path.at(-1)));
}

/** The tiles `u` may jump to: its own live province's, when it stands in it. */
function homeTiles(world, u) {
  const province = territory.provinceOf(world, u.hex);
  return province && territory.ownerAt(world, u.hex) === u.side && treasury.isAlive(world, province) ? [...province.tiles].sort(compareHex) : [];
}

/**
 * The reach of `u` from the `starts` ({hex, path, jump, cost}), able to jump to `home` (the tiles
 * of its province) for JUMP_COST, then walking: a search by cost, walking before jumping at a cost.
 */
function reachFrom(world, u, starts, home) {
  const best = new Map();
  const at = [];
  const reachAt = (entry) => {
    if (entry.cost > u.moveAmount || (best.get(key(entry.hex))?.cost ?? Infinity) <= entry.cost) return;
    best.set(key(entry.hex), entry);
    (at[entry.cost] ??= []).push(entry);
  };
  for (const st of starts) reachAt(st);
  for (let cost = 0; cost <= u.moveAmount; cost++) {
    if (cost === JUMP_COST) for (const t of home) if (canStep(world, u, t)) reachAt({ hex: t, path: [t], jump: true, cost });
    for (const from of at[cost] ?? []) {
      if (best.get(key(from.hex)) !== from) continue;
      // The tick a hex is entered at is its place on the path (a jump is one tick, as a hex walked).
      for (const n of neighbors(from.hex).sort(compareHex)) {
        if (canStep(world, u, n)) reachAt({ hex: n, path: [...from.path, n], jump: from.jump, cost: cost + (u.costs?.[territory.terrainAt(world, n)] ?? 1) });
      }
    }
  }
  // Where it stands is no move.
  for (const st of starts) if (st.path.length === 0) best.delete(key(st.hex));
  return best;
}

/** The units of other sides than `side` on `h` (nature too): what a unit walking in runs into. */
function othersOn(world, h, side) {
  return snapshot(world).filter((o) => sameHex(o.hex, h) && o.side !== side);
}

/**
 * Whether the unit `u` (a snapshot) can move at all: it has terrains to move on and a move amount.
 * A unit with move 0 (a tower, a mothership, a rebel base) never moves, nor is dragged or held to move.
 */
export function canMoveAtAll(u) {
  return u.canMove.length > 0 && (u.moveAmount ?? 1) > 0;
}

/**
 * Whether the unit `u` (a snapshot) has lost communication: it stands on land its side does not
 * hold, cut off from its side's land, and not on a contested hex (there it is fighting for the hex).
 * It cannot be moved until its side takes the hex or joins land to it, unless its pilot is good at Signaling.
 * A unit standing off the land holds no tile to lose.
 */
export function isStranded(world, u) {
  if (!territory.isLand(world, u.hex) || territory.ownerAt(world, u.hex) === u.side) return false;
  if (u.canMove.length === 0 || u.relay) return false;
  return !isContested(world, u.hex);
}

/**
 * Throws unless `unit` may move onto `to` now, and changes nothing. A unit moves once a round, along
 * a path in its reach (moveReach), never onto a hex where one of its side's units stands. Returns
 * what the move would be, with the unit `u`: `{kind: 'advance', path,
 * jump}`. Nothing guards a hex: the fighting is done in the attack phase
 * (sim/combat.js). `moveUnit` and the player's reach both ask this, so the rules live in one place.
 */
export function checkMove(world, unit, to) {
  const u = ensureActive(world, unit);
  if (!canMoveAtAll(u)) throw new CommandError('CantMove');
  if (isStranded(world, u)) throw new CommandError('Stranded');
  if (sameHex(to, u.hex)) throw new CommandError('NoMove');
  // A unit moves only onto the terrains in its canMove, and a heavy one never into a nebula.
  if (!territory.canEnter(world, to, u.canMove)) throw new CommandError('Terrain');
  const nebula = territory.featureAt(world, to) === 'nebula';
  if (u.heavy && !u.swims && nebula) throw new CommandError('Terrain');
  const reach = moveReach(world, u).get(key(to));
  if (!reach) throw new CommandError('TooFar');
  // Your own units never share a hex.
  if (snapshot(world).some((o) => sameHex(o.hex, to) && o.entity !== unit && o.side === u.side)) throw new CommandError('Blocked');
  return { u, kind: 'advance', path: reach.path, jump: reach.jump };
}

/**
 * Moves `unit` along `path` (moveReach: the hexes it enters; with `jump`, the first is a jump inside
 * its province): it stops on the first hex where another side's unit stands, or, with `own` false,
 * before a hex where one of its own stands. It has acted. Returns the hex it stopped on.
 */
export function walk(world, unit, path, jump = false) {
  const at = stepAlong(world, unit, path, () => true);
  setPosition(world, unit, at);
  return at;
}

/**
 * Where `unit` gets to along `path`, each hex `may` allows (else it stops before it): through the hexes where its own
 * stand (on the last, it stops before), and no further than the first where another side's unit stands.
 */
function stepAlong(world, unit, path, may) {
  const side = world.get(unit, 'Side').side;
  const from = world.get(unit, 'HexPos').hex;
  const ownOn = (h) => snapshot(world).some((o) => sameHex(o.hex, h) && o.side === side && o.entity !== unit);
  let at = from;
  for (let i = 0; i < path.length; i++) {
    if (!may(path[i], i)) break;
    at = path[i];
    if (othersOn(world, at, side).length > 0) break;
  }
  // It never stops on one of its own.
  if (!sameHex(at, from) && ownOn(at) && !sameHex(at, path[path.length - 1])) {
    const k = path.findIndex((h) => sameHex(h, at));
    for (let i = k - 1; i >= -1; i--) {
      const h = i < 0 ? from : path[i];
      if (i < 0 || !ownOn(h)) return h;
    }
  }
  return at;
}

/**
 * A move the rules now refuse, made as far as it goes: `unit` follows `path` (as it was ordered,
 * `jump` saying its first hex is a jump), and stops on the first hex where another side's unit
 * stands, or before the first it can no longer enter or one of its own stands on. A jump needs the
 * hex still in its province. Only a unit of `side` that has not acted sets out. Returns the hex it
 * stopped on, or null when it got nowhere; it has acted if it moved.
 */
export function walkAsFar(world, unit, side, path, jump = false) {
  const u = unitSnapshot(world, unit);
  if (!u || u.side !== side || u.acted || !canMoveAtAll(u) || !path?.length) return null;
  const home = jump ? homeTiles(world, u) : [];
  const ownOn = (h) => snapshot(world).some((o) => sameHex(o.hex, h) && o.side === side && o.entity !== unit);
  // Refused, it stops before one of its own, even on its last hex.
  const may = (h, i) => !(i === 0 && jump && !home.some((t) => sameHex(t, h))) && canStep(world, u, h) && !(ownOn(h) && i === path.length - 1);
  const at = stepAlong(world, unit, path, may);
  if (sameHex(at, u.hex)) return null;
  setPosition(world, unit, at);
  return at;
}

/**
 * Moves `unit` to `to` along its path (a jump inside its province, then a walk, or only one of the
 * two); it has acted for the round. Returns the
 * events: `Jumped` for the hyperjump, `Moved` for the whole move.
 */
export function moveUnit(world, unit, to) {
  const plan = checkMove(world, unit, to);
  const u = plan.u;
  const jumped = plan.jump ? [{ type: 'Jumped', unit, from: u.hex, to: plan.path[0] }] : [];
  // It goes along its path, and stops on the first unit of another side it meets. Played on its
  // own (a rule example), a hex it ends on alone is taken at once; in a round, after the step
  // (sim/orders.js takeArrivals).
  const at = walk(world, unit, plan.path, plan.jump);
  const events = [...jumped, { type: 'Moved', unit, from: u.hex, to: at, path: plan.path, jump: plan.jump }, ...takePassed(world, u.side, plan.path, at)];
  if (othersOn(world, at, u.side).every((o) => o.side === NATURE)) events.push(...settle(world, at));
  return events;
}

/**
 * The hexes `side`'s unit walked through on `path` before it stopped on `at` become its side's: a
 * moving unit takes every land hex it passes, as it takes the one it ends on. A hex where another
 * side's unit stands is left as it is (the unit stops there anyway, see walk). A jump's hex is in
 * its province already. Returns the events.
 */
export function takePassed(world, side, path, at) {
  if (!path?.length || side >= FACTIONS) return [];
  const end = path.findIndex((h) => sameHex(h, at));
  const events = [];
  for (const h of end < 0 ? [] : path.slice(0, end)) {
    if (!territory.isLand(world, h) || territory.ownerAt(world, h) === side) continue;
    if (snapshot(world).some((o) => sameHex(o.hex, h) && o.side !== side && fights(o.side))) continue;
    const from = territory.ownerAt(world, h);
    if (territory.featureAt(world, h) === 'derelict') territory.markCaptured(world, h);
    if (from !== null) relations.penalise(world, from, side, 1);
    territory.setOwner(world, h, side);
    events.push({ type: 'Conquered', hex: h, from });
  }
  return events;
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
    if (other.side < FACTIONS) relations.penalise(world, other.side, attacker, killWorth(world, other.entity));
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

/** The regard that putting the unit `id` out costs: what its robot is worth. */
export function killWorth(world, id) {
  const spec = world.get(id, 'Robot')?.spec;
  return spec?.equipped ? robotPrice(spec) : priceOf(world.get(id, 'Unit').tier);
}

/** The sides that fight for a hex: the factions, the rebels and the zombies (not nature). */
const fights = (side) => side < NATURE;

/** Whether units of two or more sides (factions, rebels, zombies) stand on `h`: a contested hex, which earns nothing. */
export function isContested(world, h) {
  const sides = new Set();
  for (const id of world.query('HexPos', 'Unit', 'Side')) {
    const side = world.get(id, 'Side').side;
    if (fights(side) && sameHex(world.get(id, 'HexPos').hex, h)) sides.add(side);
  }
  return sides.size > 1;
}

/**
 * Settles `h` after the fighting: where two sides still stand it stays contested; a faction alone on
 * land it does not hold takes it (claimHex). Returns the events.
 */
export function settle(world, h) {
  const here = snapshot(world).filter((u) => sameHex(u.hex, h) && fights(u.side));
  const sides = [...new Set(here.map((u) => u.side))];
  if (sides.length > 1) {
    return [{ type: 'Contested', hex: h, sides }];
  }
  if (sides.length === 1 && sides[0] < FACTIONS && territory.isLand(world, h) && territory.ownerAt(world, h) !== sides[0]) return claimHex(world, here[0].entity, h);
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

/** Moves unit `id` to `h`. */
export function placeUnit(world, id, h) {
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
  sync(world, id);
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
  mount(world, id);
  markFence(world, id);
  return id;
}

/** Turns the unit `id` into a unit of `tier`. Its coins stay; so does its robot, as it is, if both have a pilot (a robot that rebels is the same robot). */
export function setTier(world, id, tier) {
  const kept = TIERS[tier].robot && world.get(id, 'Robot')?.spec.crew !== false ? world.get(id, 'Robot') : null;
  for (const [name, value] of Object.entries(unitComponents(tier))) world.insert(id, name, value);
  if (kept) sync(world, id);
  else mount(world, id);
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

/**
 * Whether `side` is a pacifist (the `Pacifists` resource, a list of sides; tools/fairness.mjs's
 * peaceful race): its units never shoot another faction's (combat.js), and its AI never moves or
 * buys onto another faction's land or unit (ai.js). Rebels and zombies it still fights.
 */
export function isPacifist(world, side) {
  return world.resource('Pacifists')?.includes(side) ?? false;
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
export function zombieFell(world, h, owner) {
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

export const isZombie = (u) => u.tier === UnitType.ZOMBIE || u.tier === UnitType.LADDER_ZOMBIE || u.tier === UnitType.HOST;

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
 * place it on `at`, and changes nothing. `buy` and the player's placement spots both ask this.
 */
export function checkBuy(world, side, from, tier, at, recruit = null) {
  // A faction with a pool (roster.js) may deploy a recruit of it, at the price of its robot.
  let price = priceOf(tier);
  let called = null;
  // It buys nothing else.
  if (recruit === null && isRostered(world, side)) throw new CommandError('NoBuying');
  if (recruit !== null && isRostered(world, side)) {
    called = reserveRecruit(world, side, recruit);
    if (!called) throw new CommandError('NoRecruit');
    // A pilot too badly hurt stays at the base until it is well enough.
    if (!fit(called.spec.pilot)) throw new CommandError('Unfit');
    tier = called.tier;
    price = robotPrice(called.spec);
  }
  if (territory.ownerAt(world, from) !== side) throw new CommandError('NotOwned');
  const province = territory.provinceOf(world, from);
  if (!treasury.isAlive(world, province)) throw new CommandError('NoProvince');
  const have = treasury.treasuryOf(world, province);
  if (have < price) throw new CommandError('Cannot', { need: price, have });
  const inProvince = province.tiles.some((t) => sameHex(t, at));
  if (!inProvince) {
    // A unit that can move may be placed on any hex it could walk to from the province (moveReach),
    // whoever holds it or stands on it: it arrives there as a walking unit would, having acted.
    if (!TIERS[tier].robot) throw new CommandError('Occupied');
    // It arrives as if it had jumped into the province, walking the rest of its moves from there.
    const { move } = arrival(tier, called);
    const u = { side, canMove: move.terrains, costs: move.costs, heavy: move.heavy, swims: move.swims, sprint: move.sprint, moveAmount: move.amount };
    const starts = province.tiles.map((t) => ({ hex: t, path: [t], jump: true, cost: JUMP_COST }));
    const reach = reachFrom(world, u, starts, []);
    if (!reach.has(key(at))) throw new CommandError('TooFar');
    if (snapshot(world).some((u) => sameHex(u.hex, at) && u.side === side)) throw new CommandError('Occupied');
    return { province, conquer: true, tier, price, recruit: called };
  }
  if (!territory.isLand(world, at)) throw new CommandError('Occupied');
  // Nothing is built on a nebula, a gold mine or a derelict, and no heavy unit goes into a nebula.
  const feature = territory.featureAt(world, at);
  if (feature !== null && TIERS[tier].move.terrains.length === 0) throw new CommandError('Terrain');
  if (feature === 'nebula' && called?.spec.armor === 'heavy') throw new CommandError('Terrain');
  const occupant = snapshot(world).find((u) => sameHex(u.hex, at));
  if (!occupant) return { province, tier, price, recruit: called };
  throw new CommandError('Occupied');
}

/** What a unit bought as `tier`, or the recruit `recruit`, can do on the map: every robot bought plain counts as usual until it is there. */
export const arrival = (tier, recruit) => (recruit ? mapFigures(recruit.spec) : { move: unitComponents(tier).Move, zone: { range: TIERS[tier].zone } });

/**
 * Buys a unit of `tier` with the coins of the province holding `from`, spent from its units
 * nearest `at`, placed on a free tile of the province, or on any hex in its reach outside it,
 * which it conquers (or, `arriving`, only stands on until the hex is settled).
 */
export function buy(world, from, tier, at, side = world.resource('Turn').side, arriving = false, recruit = null) {
  const plan = checkBuy(world, side, from, tier, at, recruit);
  tier = plan.tier;
  treasury.spend(world, plan.province, plan.price, at);
  const bought = { type: 'Bought', hex: at, tier, ...(plan.recruit ? { name: plan.recruit.spec.called } : {}) };
  if (plan.conquer && arriving) {
    // Placed with every faction's orders playing out together: it only arrives, and the hex is
    // settled with the others (sim/orders.js).
    enlistIf(world, addUnit(world, side, at, tier, true), plan.recruit);
    return [bought];
  }
  if (plan.conquer) {
    // The unit lands among the hex's occupants, if any, having acted; alone there, it takes the hex
    // at once, as a walking unit would (moveUnit).
    enlistIf(world, addUnit(world, side, at, tier, true), plan.recruit);
    const alone = othersOn(world, at, side).every((o) => o.side === NATURE);
    return [bought, ...(alone ? settle(world, at) : [])];
  }
  const id = spawnUnit(world, side, at, tier, false);
  enlistIf(world, id, plan.recruit);
  pickUpLoot(world, id, at);
  return [bought];
}

function enlistIf(world, id, recruit) {
  if (recruit) enlist(world, id, recruit);
}

/** The unit `id` is the recruit `recruit` of its side's pool (roster.js): its robot, at its upkeep. The recruit is out of the pool. */
export function enlist(world, id, recruit) {
  mount(world, id, recruit.spec);
  world.get(id, 'Upkeep').coins = robotUpkeep(recruit.spec);
  world.insert(id, 'Recruit', { id: recruit.id });
  markFence(world, id);
  recruit.out = true;
}
