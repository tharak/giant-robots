// What a unit may do. A unit moves once a round: it jumps anywhere inside its province and walks on
// from there, as far as its robot and pilot can (sim/robots.js). Nothing guards a hex but what stands on
// it: the fighting comes after the moves (sim/combat.js).

import { compareHex, sameHex, key, neighbors } from '../core/hex.js';
import { CommandError } from './errors.js';
import { FACTIONS, REBELS, ZOMBIES } from './constants.js';
import { unitComponents, UnitType, TIERS } from './tier.js';
import { mount, sync, mapFigures, isArmed, figuresOf, mightOf, robotPrice, suppliesOf, unpaidOf, outOfSupply } from './robots.js';
import * as territory from './territory.js';
import * as treasury from './treasury.js';
import { markFence, clearFence } from './fence.js';
import * as relations from './relations.js';
import { reserveRecruit } from './roster.js';
import { fit } from '../combat/hangar.js';
import { TERRAIN } from '../map/mapgen.js';

/** The components every unit has; snapshot reads them. */
const UNIT_PARTS = ['HexPos', 'Side', 'Unit', 'Move', 'Acted', 'Zone', 'Finds', 'Upkeep'];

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
  const robot = world.get(id, 'Robot');
  return {
    entity: id,
    hex: world.get(id, 'HexPos').hex,
    side: world.get(id, 'Side').side,
    tier: unit.tier,
    acted: world.get(id, 'Acted').acted,
    unitName: unit.unitName,
    fenced: unit.fenced,
    immune: unit.immune,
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
    // Hiding (sim/vision.js): whether it is hidden, the sides that noticed it all the same, and how far it finds others.
    hidden: robot.hidden,
    seenBy: robot.seenBy,
    finds: world.get(id, 'Finds').range,
    // Supply (sim/economy.js upkeepPhase): the rounds in a row it needed supply, and how many it fights on so.
    unpaid: unpaidOf(world, id),
    supplies: suppliesOf(world, id),
    ...fighting(world, id, robot),
  };
}

/** What a unit is in a fight. Out of supply it moves, but cannot attack. */
function fighting(world, id, r) {
  return { robot: r, armed: isArmed(r) && !outOfSupply(world, id), name: r.spec.called ?? null, level: r.spec.crew === false ? 0 : r.spec.pilot.level, ...figuresOf(r) };
}

/** What a unit strikes and stands (sim/robots.js mightOf), for the AI. */
export const unitMight = (world, id) => mightOf(world.get(id, 'Robot'));

function info(world, unit) {
  const u = snapshot(world).find((x) => x.entity === unit);
  if (!u) throw new CommandError('NoSuchUnit');
  return u;
}

/**
 * The unit must exist and not have acted yet. Every faction plays at once, so any
 * faction's unit may act; an order names its side, and orders.js checks the unit is that side's.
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
  return territory.canEnter(world, h, u.canMove) && !(u.heavy && !u.swims && territory.isNebula(world, h)) && !(isPacifist(world, u.side) && rivalLand(world, u.side, h));
}

/** Whether `h` is another faction's land: a pacifist's unit never steps there (isPacifist). */
function rivalLand(world, side, h) {
  const owner = territory.ownerAt(world, h);
  return owner !== null && owner !== side && owner < FACTIONS;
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

/** Whether a unit of another side than `side` stands on `h`: what a unit walking in runs into. */
function othersOn(world, h, side) {
  return snapshot(world).some((o) => sameHex(o.hex, h) && o.side !== side);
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
 * what the move would be: `{ u, path, jump }`, `u` the unit. Nothing guards a hex: the fighting is done in the attack
 * phase (sim/combat.js). The orders and the player's reach both ask this, so the rules live in one place.
 */
export function checkMove(world, unit, to) {
  const u = ensureActive(world, unit);
  if (!canMoveAtAll(u)) throw new CommandError('CantMove');
  if (isStranded(world, u)) throw new CommandError('Stranded');
  if (sameHex(to, u.hex)) throw new CommandError('NoMove');
  // A unit moves only onto the terrains in its canMove, and a heavy one never into a nebula.
  if (!territory.canEnter(world, to, u.canMove)) throw new CommandError('Terrain');
  if (u.heavy && !u.swims && territory.isNebula(world, to)) throw new CommandError('Terrain');
  const reach = moveReach(world, u).get(key(to));
  if (!reach) throw new CommandError('TooFar');
  // Your own units never share a hex.
  if (snapshot(world).some((o) => sameHex(o.hex, to) && o.entity !== unit && o.side === u.side)) throw new CommandError('Blocked');
  return { u, path: reach.path, jump: reach.jump };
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
    if (othersOn(world, at, side)) break;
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
    if (othersOn(world, h, side)) continue;
    events.push(takeHex(world, side, h));
  }
  return events;
}

/** `side` takes `h`. Taking a faction's tile costs its regard. Returns the event. */
function takeHex(world, side, h) {
  const from = territory.ownerAt(world, h);
  if (from !== null) relations.penalise(world, from, side, 1);
  territory.setOwner(world, h, side);
  return { type: 'Conquered', hex: h, from };
}

/** The regard that putting the unit `id` out costs: what its robot is worth. */
export function killWorth(world, id) {
  const { spec } = world.get(id, 'Robot');
  return spec.equipped ? robotPrice(spec) : TIERS[world.get(id, 'Unit').tier].price;
}

/** Whether units of two or more sides (factions, rebels, zombies) stand on `h`: a contested hex, which earns nothing. */
export function isContested(world, h) {
  const sides = new Set();
  for (const id of world.query('HexPos', 'Unit', 'Side')) {
    if (sameHex(world.get(id, 'HexPos').hex, h)) sides.add(world.get(id, 'Side').side);
  }
  return sides.size > 1;
}

/**
 * Settles `h` after the fighting: where two sides still stand it stays contested; a faction alone on
 * land it does not hold takes it. Returns the events.
 */
export function settle(world, h) {
  const here = snapshot(world).filter((u) => sameHex(u.hex, h));
  const sides = [...new Set(here.map((u) => u.side))];
  if (sides.length > 1) {
    return [{ type: 'Contested', hex: h, sides }];
  }
  if (sides.length === 1 && sides[0] < FACTIONS && territory.isLand(world, h) && territory.ownerAt(world, h) !== sides[0]) return [takeHex(world, sides[0], h)];
  return [];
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

/**
 * Spawns a unit of `tier` for `side` on `h`, holding `coins`. `acted` says whether it starts already done for the turn;
 * a robot is `spec`, or one rolled with a pilot of `level`.
 */
export function spawnUnit(world, side, h, tier, acted = false, coins = 0, { spec = null, level = 1 } = {}) {
  // A hex holds one unit, the base included.
  if (world.query('HexPos', 'Unit').some((id) => sameHex(world.get(id, 'HexPos').hex, h))) {
    throw new Error(`spawnUnit: the hex ${h.q},${h.r} already holds a unit`);
  }
  return addUnit(world, side, h, tier, acted, coins, spec, level);
}

/** Spawns a unit with no check for the hex: a deployed robot landing among the units it conquers. */
function addUnit(world, side, h, tier, acted, coins = 0, spec = null, level = 1) {
  const id = world.spawn({ Side: { side }, HexPos: { hex: h }, Acted: { acted }, Coins: { coins }, ...unitComponents(tier) });
  mount(world, id, spec, level);
  markFence(world, id);
  return id;
}

/** Turns the unit `id` into a unit of `tier`. Its coins stay; so does its robot, as it is, if both have a pilot. */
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
 * Throws unless `side` may deploy the robot `recruit` of its pool (roster.js), paid with the minerals of the province
 * holding `from`, and place it on `at`; changes nothing. `buy` and the player's placement spots both ask this.
 */
export function checkBuy(world, side, from, at, recruit) {
  const called = reserveRecruit(world, side, recruit);
  if (!called) throw new CommandError('NoRecruit');
  // A pilot too badly hurt stays at the base until it is well enough.
  if (!fit(called.spec.pilot)) throw new CommandError('Unfit');
  const price = robotPrice(called.spec);
  if (territory.ownerAt(world, from) !== side) throw new CommandError('NotOwned');
  const province = territory.provinceOf(world, from);
  if (!treasury.isAlive(world, province)) throw new CommandError('NoProvince');
  const have = treasury.treasuryOf(world, province);
  if (have < price) throw new CommandError('Cannot', { need: price, have });
  const { move } = mapFigures(called.spec);
  if (!province.tiles.some((t) => sameHex(t, at))) {
    // It may be placed on any hex it could walk to from the province (moveReach), whoever holds it or stands on
    // it: it arrives as if it had jumped into the province and walked the rest of its moves, having acted.
    const u = { side, canMove: move.terrains, costs: move.costs, heavy: move.heavy, swims: move.swims, sprint: move.sprint, moveAmount: move.amount };
    const starts = province.tiles.map((t) => ({ hex: t, path: [t], jump: true, cost: JUMP_COST }));
    const reach = reachFrom(world, u, starts, []);
    if (!reach.has(key(at))) throw new CommandError('TooFar');
    if (snapshot(world).some((o) => sameHex(o.hex, at) && o.side === side)) throw new CommandError('Occupied');
    return { province, conquer: true, price, recruit: called };
  }
  if (!territory.isLand(world, at)) throw new CommandError('Occupied');
  // No heavy robot goes into a nebula, unless it swims.
  if (territory.isNebula(world, at) && move.heavy && !move.swims) throw new CommandError('Terrain');
  if (snapshot(world).some((u) => sameHex(u.hex, at))) throw new CommandError('Occupied');
  return { province, price, recruit: called };
}

/**
 * Deploys the robot `recruit` of `side`'s pool, paid with the minerals of the province holding `from`, spent from its
 * units nearest `at`: on a free tile of the province, or on any hex in its reach outside it, among whoever stands there.
 * Such a hex is settled with the others the step's units arrived on (sim/orders.js takeArrivals).
 */
export function buy(world, side, from, at, recruit) {
  const plan = checkBuy(world, side, from, at, recruit);
  treasury.spend(world, plan.province, plan.price, at);
  const { spec } = plan.recruit;
  const id = addUnit(world, side, at, UnitType.ROBOT, Boolean(plan.conquer), 0, spec);
  world.insert(id, 'Recruit', { id: recruit });
  plan.recruit.out = true;
  return [{ type: 'Bought', hex: at, name: spec.called }];
}
