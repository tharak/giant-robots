// What a unit may do. A unit moves once a round: it runs as far as its robot and
// pilot can (sim/robots.js), round whoever stands in its way: a hex holds one unit. Nothing else guards a hex: the
// fighting comes after the moves (sim/combat.js).

import { compareHex, sameHex, key, neighbors } from '../core/hex.js';
import { CommandError } from './errors.js';
import { FACTIONS, ZOMBIES } from './constants.js';
import { unitComponents, UnitType, TIERS } from './tier.js';
import { mount, sync, mapFigures, isArmed, figuresOf, mightOf, robotWorth } from './robots.js';
import * as territory from './territory.js';
import * as treasury from './treasury.js';
import { markFence, clearFence } from './fence.js';
import * as relations from './relations.js';
import { reserveRecruit, hasRoom, REBUILD_ENERGY } from './roster.js';
import { PER_MINERAL } from './energy.js';
import { fit } from '../combat/hangar.js';
import { isOff } from '../combat/percentile.js';

/** The components every unit has; snapshot reads them. */
const UNIT_PARTS = ['HexPos', 'Side', 'Unit', 'Move', 'Acted', 'Zone', 'Energy'];

/** Every unit on the map, in entity order. */
export function snapshot(world) {
  return world.query(...UNIT_PARTS).map((id) => unitView(world, id));
}

/** The units that take up their hex, as snapshot gives them: all but wrecks, which lie on the ground, any number to a hex, for others to walk over. */
export const standing = (world) => snapshot(world).filter((u) => !u.wreck);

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
    // No parasite takes a wreck: there is no one in it.
    immune: unit.immune || robot.wreck,
    zone: world.get(id, 'Zone').range,
    // Energy (sim/energy.js): what it uses each round, what its core holds and can store, how far it sends the mothership's on, the share of a hull it repairs a round (economy.js), whether it is a wreck (robots.js), and whether it is off: a wreck, or its core dry.
    ...world.get(id, 'Energy'),
    energy: robot.energy,
    off: isOff(robot),
    wreck: robot.wreck,
    coins: treasury.coinsOf(world, id),
    canMove: move.terrains,
    moveAmount: move.amount,
    costs: move.costs,
    heavy: move.heavy,
    sprint: move.sprint ?? 0,
    odds: move.odds,
    maneuvers: move.maneuvers,
    swims: move.swims ?? false,
    // Hiding (sim/vision.js): whether it is hidden, the sides that noticed it all the same, and how far it finds others.
    hidden: robot.hidden,
    seenBy: robot.seenBy,
    ...fighting(robot),
  };
}

/** What a unit is in a fight. */
function fighting(r) {
  return { robot: r, armed: isArmed(r), name: r.spec.called ?? null, level: r.spec.crew === false ? 0 : r.spec.pilot.level, ...figuresOf(r) };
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

/**
 * Where the unit `u` (a snapshot, or entity, side, canMove, costs, odds, heavy, swims, sprint and moveAmount) can go this
 * round, on foot, as a Map from hex key to { hex, path, cost, sure, chance }: `path` is every hex it enters, in order, the
 * last the hex it goes to; `sure` how many of them it gets to without a roll, and `chance` the odds that it gets there.
 *
 * It runs `moveAmount` moves: a hex costs 1, one of forest or above or below land what its pilot's skill says (combat/skills.js
 * explore), and those above and below a roll to step onto it (map/ground.js). It may sprint `sprint` moves further, with one roll for it as it sets out. A heavy
 * robot never goes into a nebula, unless it swims. A hex holds one unit: whoever stands on it, it is walked round.
 *
 * `starts` are the hexes it sets out from, by default where it stands: { hex, path, cost }. Among paths, the one likeliest to
 * come off is taken, then the shortest.
 */
export function moveReach(world, u, starts = [{ hex: u.hex, path: [], cost: 0 }]) {
  if (!canMoveAtAll(u)) return new Map();
  const taken = new Set(standing(world).filter((o) => o.entity !== u.entity).map((o) => key(o.hex)));
  const most = u.moveAmount + (u.sprint ?? 0);
  const found = new Map();
  // The best way to each hex at each cost: a dearer one may be likelier to come off.
  const better = (a, b) => !b || a.chance > b.chance + 1e-9;
  const at = Array.from({ length: most + 1 }, () => new Map());
  const reach = (e) => {
    if (e.cost > most) return;
    const k = key(e.hex);
    for (let c = 0; c <= e.cost; c++) if (!better(e, at[c].get(k))) return;
    at[e.cost].set(k, e);
  };
  for (const s of starts) reach({ ...s, sure: s.path.length, chance: 1 });
  for (let cost = 0; cost <= most; cost++) {
    for (const from of at[cost].values()) {
      if (from.path.length) {
        const k = key(from.hex);
        if (better(from, found.get(k))) found.set(k, from);
      }
      for (const n of neighbors(from.hex).sort(compareHex)) {
        if (taken.has(key(n)) || !canStep(world, u, n)) continue;
        const { way, rolls } = territory.groundAt(world, n);
        const now = cost + (u.costs?.[way] ?? 1);
        const sprints = now > u.moveAmount && cost <= u.moveAmount;
        const chance = from.chance * (sprints ? u.odds?.sprint ?? 1 : 1) * (rolls ? u.odds?.[way] ?? 1 : 1);
        const path = [...from.path, n];
        reach({ hex: n, path, cost: now, sure: chance === 1 ? path.length : from.sure, chance });
      }
    }
  }
  found.delete(key(u.hex ?? { q: NaN, r: NaN }));
  // In a plan, where slower robots of its side are to go (orders.js planAs).
  for (const h of world.resource('Reserved') ?? []) found.delete(key(h));
  return found;
}

/** Whether the ground of `h` lets `u` in: a terrain it moves on, and no nebula for a heavy robot that does not swim. */
const letsIn = (world, u, h) => territory.canEnter(world, h, u.canMove) && !(u.heavy && !u.swims && territory.groundAt(world, h).barren);

/** Whether `u` may step onto `h`. */
export function canStep(world, u, h) {
  return letsIn(world, u, h) && !(isPacifist(world, u.side) && rivalLand(world, u.side, h));
}

/** Whether `h` is another faction's land: a pacifist's unit never steps there (isPacifist). */
function rivalLand(world, side, h) {
  const owner = territory.ownerAt(world, h);
  return owner !== null && owner !== side && owner < FACTIONS;
}

/**
 * Whether the unit `u` (a snapshot) can move at all: it has terrains to move on and a move amount.
 * A unit with move 0 (a tower, a mothership) never moves, nor is dragged or held to move.
 */
export function canMoveAtAll(u) {
  return u.canMove.length > 0 && (u.moveAmount ?? 1) > 0;
}

/**
 * Throws unless `unit` may set out for `to` now, and changes nothing. A unit moves once a round, along
 * a path in its reach (moveReach), to a hex no one stands on. Returns what the move would be: `{ u, path, sure, chance }`,
 * `u` the unit. The orders and the player's reach both ask this, so the rules live in one place.
 */
export function checkMove(world, unit, to) {
  const u = canSetOut(world, unit);
  if (sameHex(to, u.hex)) throw new CommandError('NoMove');
  if (!letsIn(world, u, to)) throw new CommandError('Terrain');
  if (standing(world).some((o) => sameHex(o.hex, to))) throw new CommandError('Blocked');
  const reach = moveReach(world, u).get(key(to));
  if (!reach) throw new CommandError('TooFar');
  return { u, path: reach.path, sure: reach.sure, chance: reach.chance };
}

/** The unit `unit`, if it can still move this round; else it throws why not. */
export function canSetOut(world, unit) {
  const u = ensureActive(world, unit);
  if (u.off) throw new CommandError('Off');
  if (!canMoveAtAll(u)) throw new CommandError('CantMove');
  return u;
}

/** The unit `unit` has walked onto `h`: it stands there, and has acted. */
export function arrive(world, unit, h) {
  placeUnit(world, unit, h);
  world.get(unit, 'Acted').acted = true;
}

/** `side`'s unit walks onto `h`, or through it: a land hex it does not hold becomes its. Returns the events. */
export function takeStep(world, side, h) {
  if (side >= FACTIONS || !territory.isLand(world, h) || territory.ownerAt(world, h) === side) return [];
  return [takeHex(world, side, h)];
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
  return spec.equipped ? robotWorth(spec) : TIERS[world.get(id, 'Unit').tier].worth;
}

/** `h` after the fighting: a faction's unit on land it does not hold takes it. Returns the events. */
export function settle(world, h) {
  const u = standing(world).find((o) => sameHex(o.hex, h));
  return u ? takeStep(world, u.side, h) : [];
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
  // A hex holds one unit, the base included, and any wrecks.
  if (world.query('HexPos', 'Unit').some((id) => !world.get(id, 'Robot')?.wreck && sameHex(world.get(id, 'HexPos').hex, h))) {
    throw new Error(`spawnUnit: the hex ${h.q},${h.r} already holds a unit`);
  }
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
 * deploys onto another faction's land or unit (ai.js). Zombies it still fights.
 */
export function isPacifist(world, side) {
  return world.resource('Pacifists')?.includes(side) ?? false;
}

/** Spawns a haunted base on `h` for the zombies, holding the `coins` of the base it was, `of` a faction, or null for one that was always theirs. */
export function spawnHauntedBase(world, h, coins, of = null) {
  const id = spawnUnit(world, ZOMBIES, h, UnitType.HAUNTED_BASE, false, coins);
  world.insert(id, 'HauntedBase', { of });
  return id;
}

/**
 * Throws unless `side` may deploy the robot `recruit` of its pool (roster.js) from its mothership on `from` onto `at`; changes
 * nothing. It comes out onto a free hex beside the mothership, and may walk on from there as far as its moves go. It costs
 * nothing, but a side has no more robots than the map allows (roster.js robotCap), and the energy they use. The pilot of one that is `afoot` gets
 * a new robot first, for REBUILD_ENERGY, made of the minerals of the mothership's province. Returns { recruit, path, sure, chance }, the
 * first hex of the path the one it comes out on. `deploy` and the player's placement spots both ask this.
 */
export function checkDeploy(world, side, from, at, recruit) {
  const called = mayComeOut(world, side, from, recruit);
  if (standing(world).some((o) => sameHex(o.hex, at))) throw new CommandError('Occupied');
  const way = deployReach(world, side, from, called).get(key(at));
  if (!way) throw new CommandError('TooFar');
  return { recruit: called, path: way.path, sure: way.sure, chance: way.chance };
}

/** The robot `recruit` of `side`'s pool, if it may come out of the mothership on `from`; else it throws why not. */
export function mayComeOut(world, side, from, recruit) {
  const called = reserveRecruit(world, side, recruit);
  if (!called) throw new CommandError('NoRecruit');
  // A pilot too badly hurt stays at the base until it is well enough.
  if (!fit(called.spec.pilot)) throw new CommandError('Unfit');
  if (!basesOf(world, side).some((h) => sameHex(h, from))) throw new CommandError('NoMothership');
  if (!hasRoom(world, side)) throw new CommandError('Full');
  if (treasury.treasuryOf(world, territory.provinceOf(world, from)) < rebuildPrice(called)) throw new CommandError('Minerals');
  return called;
}

/** The minerals the recruit `called` takes to deploy: none, or a new robot's for one that is afoot. */
export const rebuildPrice = (called) => (called.afoot ? REBUILD_ENERGY / PER_MINERAL : 0);

/** The hexes of `side`'s motherships. */
export const basesOf = (world, side) => world.query('Base', 'HexPos', 'Side').filter((id) => world.get(id, 'Side').side === side).map((id) => world.get(id, 'HexPos').hex).sort(compareHex);

/** Where `side`'s recruit `called` can get to this round from the mothership on `from`, as moveReach has it: the hexes beside it, and on from there. */
export function deployReach(world, side, from, called) {
  const { move } = mapFigures(called.spec);
  const u = { side, canMove: move.terrains, costs: move.costs, odds: move.odds, heavy: move.heavy, swims: move.swims, sprint: move.sprint, moveAmount: move.amount };
  const taken = new Set(standing(world).map((o) => key(o.hex)));
  const starts = neighbors(from).filter((h) => territory.isLand(world, h) && canStep(world, u, h) && !taken.has(key(h))).map((h) => ({ hex: h, path: [h], cost: 0 }));
  return moveReach(world, u, starts);
}

/** The robot `called` of `side`'s pool, a new one if its pilot is afoot, comes out of the mothership on `from` onto `h`, its core full, to act this round. Returns its unit. */
export function comeOut(world, side, called, from, h) {
  const price = rebuildPrice(called);
  if (price) treasury.spend(world, territory.provinceOf(world, from), price, from);
  const id = spawnUnit(world, side, h, UnitType.ROBOT, false, 0, { spec: called.spec });
  world.insert(id, 'Recruit', { id: called.id });
  Object.assign(called, { out: true, afoot: false });
  return id;
}
