// What a unit may do. A unit acts once per turn: it moves anywhere inside its
// province, merges with an equal unit it lands on, or conquers a tile next to its
// province. Conquest needs a unit stronger than everything protecting the tile.

import { compareHex, distance, sameHex, within, key, neighbors, toPixel } from '../core/hex.js';
import { CommandError } from './errors.js';
import { FACTIONS, REBELS, ZOMBIES, NATURE } from './constants.js';
import { priceOf, unitComponents, UnitType, TIERS, ALL_TIERS, ATTACK_TYPES, isHeavy } from './tier.js';
import { costOf, statsOf, unitCost, canRaise, upgradeCost, STATS, POINTS, STAT_MIN, STAT_MAX } from './cost.js';
import * as territory from './territory.js';
import * as treasury from './treasury.js';
import { markFence, clearFence } from './fence.js';
import * as relations from './relations.js';
import { hasPerk, perksOf, perkImmunities, rankOf, RANK_UPKEEP, RANK_REGARD, offerOf, choosePerk, isPerk, grantPerk, freshService } from './perks.js';
import { isRostered, reserveRecruit, recruitPrice } from './roster.js';
import { TERRAIN } from '../map/mapgen.js';

/** The components every unit has; snapshot reads them. */
const UNIT_PARTS = ['HexPos', 'Side', 'Unit', 'Move', 'Acted', 'Attack', 'Defense', 'Upkeep'];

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
  const unit = world.get(id, 'Unit');
  const move = world.get(id, 'Move');
  // What its perks change (perks.js): the snapshot is what the rules read, so they see the unit as
  // its perks make it. Its components keep what it is without them (what it costs: cost.js).
  const perks = perksOf(world, id);
  const has = (p) => perks.includes(p);
  const rank = rankOf(world, id);
  const upkeep = world.get(id, 'Upkeep').coins + rank * RANK_UPKEEP;
  const immune = perkImmunities(world, id);
  return {
    entity: id,
    hex: world.get(id, 'HexPos').hex,
    side: world.get(id, 'Side').side,
    tier: world.get(id, 'Unit').tier,
    acted: world.get(id, 'Acted').acted,
    moved: world.get(id, 'Acted').moved ?? false,
    // attack: its ranged attack, from 1 hex away to attackRange; melee: on its own hex.
    attack: attack.value,
    melee: attack.melee ?? 0,
    attackRange: attack.range,
    attackType: attack.type,
    // defense: its armor, taken off each hit; hp: what it has left of its most, maxHp.
    defense: defense.value,
    hp: world.get(id, 'Health')?.hp ?? 1,
    maxHp: world.get(id, 'Health')?.max ?? 1,
    free: world.get(id, 'Points')?.free ?? 0,
    defenseRange: defense.range,
    armor: defense.armor,
    upkeep: has('frugal') ? Math.ceil(upkeep / 2) : upkeep,
    coins: treasury.coinsOf(world, id),
    unitName: unit.unitName,
    mergeInto: unit.mergeInto,
    fenced: unit.fenced || has('warden'),
    canMove: has('jetpack') && move.terrains.length > 0 ? [...new Set([...move.terrains, TERRAIN.BELOW_LAND, TERRAIN.ABOVE_LAND])] : move.terrains,
    // Less the moves it spent this round changing its stats (upgrade 'raise').
    moveAmount: Math.max(0, move.amount + (has('swift') && move.amount > 0 ? 1 : 0) - (world.get(id, 'Acted').tuned ?? 0)),
    vision: (world.get(id, 'Vision')?.range ?? world.get(id, 'Defense').range + 2) + (has('eagleEye') ? 1 : 0),
    rebelsAs: unit.rebelsAs,
    resistances: immune.length ? [...new Set([...unit.resistances, ...immune])] : unit.resistances,
    perks,
    rank,
    name: world.get(id, 'Recruit')?.name ?? null,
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

/** The move a jump inside the province costs, wherever in it the unit jumps to (a hyperjump). */
export const JUMP_COST = 1;

/**
 * Where a unit with the stats of `u` (side, hex, tier, canMove, moveAmount) can go this round, as a
 * Map from hex key to { hex, path, jump, cost }. It has `moveAmount` moves: a jump to any hex of its
 * own province (a hyperjump) costs JUMP_COST, and each hex walked from where it stands or lands
 * costs 1, over terrains it can enter (a heavy unit never into a nebula). `path` is every hex it
 * enters, in order, the last the hex it goes to; `jump` says its first hex is a jump, the rest
 * walked. Walking is preferred to jumping at the same cost. Any hex can be entered, whoever stands
 * on it or holds it: a unit that runs into another side's stops there (walk). A unit standing
 * outside its province only walks.
 */
export function moveReach(world, u) {
  const reach = new Map();
  if (!canMoveAtAll(u) || isStranded(world, u)) return reach;
  const origin = { hex: u.hex, path: [], jump: false, cost: 0 };
  let out;
  if (!hasPerk(world, u.entity, 'blink')) out = reachFrom(world, u, [origin], homeTiles(world, u));
  else {
    // Blink: its jump costs no move, so it walks its whole amount from where it lands.
    const jumps = homeTiles(world, u)
      .filter((t) => !sameHex(t, u.hex) && canStep(world, u, t))
      .map((t) => ({ hex: t, path: [t], jump: true, cost: 0 }));
    out = reachFrom(world, u, [origin, ...jumps], []);
  }
  // A faction's units pass through one another, but two never end on one hex.
  for (const k of alliesEndOn(world, u)) out.delete(k);
  return out;
}

/** Whether `u` may step onto `h`: a terrain it moves on, and no nebula for a heavy unit. */
function canStep(world, u, h) {
  return territory.canEnter(world, h, u.canMove) && !(isHeavy(u.tier) && territory.featureAt(world, h) === 'nebula') && !(isPacifist(world, u.side) && rivalLand(world, u.side, h));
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
  const enterable = (h) => canStep(world, u, h);
  const best = new Map(starts.map((st) => [key(st.hex), st]));
  let level = starts;
  for (let cost = Math.min(...starts.map((st) => st.cost)) + 1; cost <= u.moveAmount; cost++) {
    const next = [];
    const reachAt = (entry) => {
      if (best.has(key(entry.hex))) return;
      best.set(key(entry.hex), entry);
      next.push(entry);
    };
    for (const from of level) {
      // The tick a hex is entered at is its place on the path (a jump is one tick, as a hex walked).
      for (const n of neighbors(from.hex).sort(compareHex)) if (enterable(n)) reachAt({ hex: n, path: [...from.path, n], jump: from.jump, cost });
    }
    if (cost === JUMP_COST) for (const t of home) if (enterable(t)) reachAt({ hex: t, path: [t], jump: true, cost });
    level = next;
  }
  // Where it stands is no move; a start it jumps to (Blink) is.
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
 * It cannot be moved until its side takes the hex or joins land to it, unless it is a Relay (perks.js).
 * A unit hovering off the land (a Jetpack) holds no tile to lose.
 */
export function isStranded(world, u) {
  if (!territory.isLand(world, u.hex) || territory.ownerAt(world, u.hex) === u.side) return false;
  if (u.canMove.length === 0 || hasPerk(world, u.entity, 'relay')) return false;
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
  if (isHeavy(u.tier) && nebula) throw new CommandError('Terrain');
  const reach = moveReach(world, u).get(key(to));
  if (!reach) throw new CommandError('TooFar');
  // Your own units never share a hex: a unit is made stronger by an upgrade (checkUpgrade 'tier').
  // A Guard trades places with the one standing there, if it can stand where the Guard stood.
  const ally = snapshot(world).find((o) => sameHex(o.hex, to) && o.entity !== unit && o.side === u.side);
  if (ally && !(hasPerk(world, unit, 'guard') && canMoveAtAll(ally) && canStep(world, ally, u.hex))) throw new CommandError('Blocked');
  return { u, kind: 'advance', path: reach.path, jump: reach.jump, swap: ally?.entity ?? null };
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
 * Where `unit` gets to along `path`, each hex `may` allows (else it stops before it): it stops
 * through the hexes where its own stand (on the last, a Guard trades places, else it stops before), and on the first where another side's unit stands, unless it Charges through a
 * unit it would kill. Stopped short so, a unit that can Retreat steps back one hex.
 */
function stepAlong(world, unit, path, may) {
  const side = world.get(unit, 'Side').side;
  const from = world.get(unit, 'HexPos').hex;
  // A unit passes through its own (it never stops on one but its last hex).
  const nimble = true;
  const ownOn = (h) => snapshot(world).some((o) => sameHex(o.hex, h) && o.side === side && o.entity !== unit);
  let at = from;
  for (let i = 0; i < path.length; i++) {
    const h = path[i];
    const last = i === path.length - 1;
    if (!may(h, i) || (ownOn(h) && !last && !nimble)) break;
    const others = othersOn(world, h, side);
    if (others.length === 0 || (!last && chargesThrough(world, unit, others))) {
      at = h;
      continue;
    }
    // Stopped short by a unit it meets: Retreat steps back to the hex it came from.
    at = !last && hasPerk(world, unit, 'retreat') ? at : h;
    break;
  }
  // It never stops on one of its own.
  if (nimble && !sameHex(at, from) && ownOn(at) && !sameHex(at, path[path.length - 1])) {
    const k = path.findIndex((h) => sameHex(h, at));
    for (let i = k - 1; i >= -1; i--) {
      const h = i < 0 ? from : path[i];
      if (i < 0 || !ownOn(h)) return h;
    }
  }
  return at;
}

/** Whether `unit` Charges on through the units `others` on a hex: it has the perk and its melee would kill them all. */
function chargesThrough(world, unit, others) {
  if (!hasPerk(world, unit, 'charge')) return false;
  const { melee = 0, type } = world.get(unit, 'Attack');
  return melee > 0 && others.every((o) => !o.resistances.includes(type) && hitDamage(melee, shieldOf(world, o, o.hex)) >= o.hp);
}

/** The damage one hit of `power` does through `armor`: the difference, at least 1 (none without power). */
export function hitDamage(power, armor) {
  return power > 0 ? Math.max(1, power - armor) : 0;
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
  // Refused, it never trades places: it stops before one of its own, even on its last hex.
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
  const events = [...jumped, { type: 'Moved', unit, from: u.hex, to: at, path: plan.path, jump: plan.jump }, ...guardSwap(world, unit, u.hex), ...takePassed(world, u.side, plan.path, at)];
  if (othersOn(world, at, u.side).every((o) => o.side === NATURE)) events.push(...settle(world, at));
  return events;
}

/**
 * A Guard that ended its move on one of its side's units trades places with it: that unit goes to
 * `from`, where the Guard stood, keeping its round. Returns the events.
 */
export function guardSwap(world, unit, from) {
  const side = world.get(unit, 'Side').side;
  const at = world.get(unit, 'HexPos').hex;
  const ally = world.query('HexPos', 'Unit', 'Side').find((id) => id !== unit && world.get(id, 'Side').side === side && sameHex(world.get(id, 'HexPos').hex, at));
  if (ally === undefined || sameHex(at, from)) return [];
  placeUnit(world, ally, from);
  return [{ type: 'Swapped', unit: ally, guard: unit, from: at, to: from }];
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
    if (other.side < FACTIONS && !hasPerk(world, unit, 'discreet')) relations.penalise(world, other.side, attacker, killWorth(world, other.entity));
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

/** The regard killing the unit `id` costs: its worth from its stats, and more for each rank. */
export function killWorth(world, id) {
  return unitCost(world, id).price + rankOf(world, id) * RANK_REGARD;
}

/**
 * A unit's defence on `h` in the damage phase: its own, or the strongest of its side's shields that
 * reach `h` (a mothership's and a tower's stop at a nebula), whichever is more.
 */
export function shieldOf(world, x, h) {
  const nebula = territory.featureAt(world, h) === 'nebula';
  let shield = 0;
  for (const o of snapshot(world)) {
    if (o.side !== x.side || o.entity === x.entity || (nebula && o.fenced)) continue;
    // A Guardian's shield reaches one hex further.
    const range = o.defenseRange + (hasPerk(world, o.entity, 'guardian') ? 1 : 0);
    if (distance(o.hex, h) <= range) shield = Math.max(shield, o.defense);
  }
  // Bulwark: the shields over it add to its own defence.
  return hasPerk(world, x.entity, 'bulwark') ? x.defense + shield : Math.max(x.defense, shield);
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
    // A Banner takes the contested hex for its side (when only one side's banner flies there).
    const banners = [...new Set(here.filter((u) => u.side < FACTIONS && hasPerk(world, u.entity, 'banner')).map((u) => u.side))];
    const owner = territory.ownerAt(world, h);
    if (banners.length === 1 && territory.isLand(world, h) && owner !== banners[0]) {
      if (owner !== null) relations.penalise(world, owner, banners[0], 1);
      territory.setOwner(world, h, banners[0]);
      return [{ type: 'Contested', hex: h, sides, banner: banners[0] }];
    }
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

export const isZombie = (u) => u.tier === UnitType.ZOMBIE || u.tier === UnitType.LADDER_ZOMBIE;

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
export function checkBuy(world, side, from, tier, at, recruit = null) {
  // A faction with a roster (roster.js) may call in a recruit of its reserve, at the price of the
  // recruit's stats; a unit it buys new joins its roster as a new recruit (buy).
  let price = priceOf(tier);
  let called = null;
  // A faction with a roster deploys its recruits: it buys nothing else.
  if (recruit === null && isRostered(world, side)) throw new CommandError('NoBuying');
  if (recruit !== null && isRostered(world, side)) {
    called = reserveRecruit(world, side, recruit);
    if (!called) throw new CommandError('NoRecruit');
    tier = called.tier;
    price = recruitPrice(called);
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
    const stats = TIERS[tier];
    if (stats.move.terrains.length === 0 || stats.attack === 0) throw new CommandError('Occupied');
    // It arrives as if it had jumped into the province, walking the rest of its moves from there.
    const u = { side, tier, canMove: stats.move.terrains, moveAmount: stats.move.amount };
    const starts = province.tiles.map((t) => ({ hex: t, path: [t], jump: true, cost: JUMP_COST }));
    const reach = u.moveAmount < JUMP_COST ? new Map() : reachFrom(world, u, starts, []);
    if (!reach.has(key(at))) throw new CommandError('TooFar');
    if (snapshot(world).some((u) => sameHex(u.hex, at) && u.side === side)) throw new CommandError('Occupied');
    return { province, mergeInto: null, conquer: true, tier, price, recruit: called };
  }
  if (!territory.isLand(world, at)) throw new CommandError('Occupied');
  // Nothing is built on a nebula, a gold mine or a derelict, and no heavy unit goes into a nebula.
  const feature = territory.featureAt(world, at);
  if (feature !== null && TIERS[tier].move.terrains.length === 0) throw new CommandError('Terrain');
  if (feature === 'nebula' && isHeavy(tier)) throw new CommandError('Terrain');
  const occupant = snapshot(world).find((u) => sameHex(u.hex, at));
  if (!occupant) return { province, mergeInto: null, tier, price, recruit: called };
  throw new CommandError('Occupied');
}

/**
 * Buys a unit of `tier` with the coins of the province holding `from`, spent from its units
 * nearest `at`, placed on a free tile of the province, or on any hex in its reach outside it,
 * which it conquers (or, `arriving`, only stands on until the hex is settled).
 */
export function buy(world, from, tier, at, side = world.resource('Turn').side, arriving = false, recruit = null) {
  const plan = checkBuy(world, side, from, tier, at, recruit);
  tier = plan.tier;
  treasury.spend(world, plan.province, plan.price, at);
  const bought = { type: 'Bought', hex: at, tier, ...(plan.recruit ? { name: plan.recruit.name } : {}) };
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

/**
 * The unit `id` becomes the recruit `recruit` of its side's roster (roster.js): its tier, the stats
 * it bought, its perks and its record, and its name. The recruit is out of the reserve.
 */
export function enlist(world, id, recruit) {
  const acted = world.get(id, 'Acted').acted;
  if (world.get(id, 'Unit').tier !== recruit.tier) setTier(world, id, recruit.tier);
  if (recruit.stats) setStats(world, id, recruit.stats);
  world.get(id, 'Acted').acted = acted;
  for (const p of recruit.perks ?? []) grantPerk(world, id, p);
  world.insert(id, 'Service', structuredClone(recruit.service ?? freshService()));
  world.insert(id, 'Recruit', { id: recruit.id, name: recruit.name });
  markFence(world, id);
  recruit.out = true;
}

/**
 * The unit `id` takes the stats `stats` (cost.js statsOf, a recruit's kept stats): each of its seven,
 * its free points and its immunities, at full HP. Its upkeep is what those stats cost.
 */
export function setStats(world, id, stats) {
  for (const p of POINTS) if (stats[p] !== undefined) setStat(world, id, p, stats[p]);
  if (world.has(id, 'Health')) world.get(id, 'Health').hp = world.get(id, 'Health').max;
  if (stats.free) giveFreePoints(world, id, stats.free - freePoints(world, id));
  const unit = world.get(id, 'Unit');
  for (const r of stats.resistances ?? []) if (!unit.resistances.includes(r)) unit.resistances.push(r);
  world.get(id, 'Upkeep').coins = costOf(statsOf(world, id)).upkeep;
  markFence(world, id);
}

/** Where each of a robot's seven stats (cost.js POINTS) lives: its component and field. */
const STAT_FIELDS = Object.freeze({
  melee: ['Attack', 'melee'],
  ranged: ['Attack', 'value'],
  range: ['Attack', 'range'],
  armor: ['Defense', 'value'],
  hp: ['Health', 'max'],
  move: ['Move', 'amount'],
  vision: ['Vision', 'range'],
});

/** The value of the stat `stat` (one of cost.js POINTS) of the unit `id`, its perks left out. */
export function statOf(world, id, stat) {
  const [part, field] = STAT_FIELDS[stat];
  return world.get(id, part)?.[field] ?? 0;
}

/** Sets the stat `stat` of the unit `id` to `value`; its HP follows its most HP, never above it. */
function setStat(world, id, stat, value) {
  const [part, field] = STAT_FIELDS[stat];
  if (!world.has(id, part)) world.insert(id, part, part === 'Health' ? { hp: 0, max: 0 } : { [field]: 0 });
  const before = world.get(id, part)[field];
  world.get(id, part)[field] = value;
  if (stat === 'hp') {
    const health = world.get(id, 'Health');
    health.hp = Math.max(1, Math.min(value, health.hp + Math.max(0, value - before)));
  }
}

/** The free points of the unit `id`: points it has bought or earned and not yet placed. */
export const freePoints = (world, id) => world.get(id, 'Points')?.free ?? 0;

/** Gives the unit `id` `n` more free points. */
export function giveFreePoints(world, id, n = 1) {
  if (!world.has(id, 'Points')) world.insert(id, 'Points', { free: 0 });
  world.get(id, 'Points').free += n;
}

/**
 * Throws unless `side` may upgrade its unit `unit` this way, and changes nothing. `stat` is:
 *
 * - 'perk': it takes the perk `resist` its rank offers it (perks.js): free, wherever it stands;
 * - 'point': it buys a free point, paid by the province it stands in (cost.js upgradeCost);
 * - 'raise': it places a free point on the stat `resist` (one of cost.js POINTS), up to its most.
 *   Changing its stats takes one of its moves this round, so it must not have moved yet and must
 *   have a move left (its Acted `tuned` counts the moves so spent);
 * - 'lower': it takes a point off the stat `resist`, down to its least, and keeps it free;
 * - 'resist': it buys the immunity to the attack type `resist`, paid as a point is.
 *
 * Returns what upgrade needs: the hex, and for a purchase the province and the cost. Only the
 * robots (the units that move and are for sale) have points; a unit that has acted may still be upgraded.
 */
export function checkUpgrade(world, side, unit, stat, resist = null) {
  if (!world.has(unit, 'Unit')) throw new CommandError('NoSuchUnit');
  if (world.get(unit, 'Side').side !== side) throw new CommandError('NotUpgradable');
  const at = world.get(unit, 'HexPos').hex;
  if (stat === 'perk') {
    if (!isPerk(resist) || !offerOf(world, unit).includes(resist)) throw new CommandError('NoOffer');
    return { at, cost: { price: 0, upkeep: 0 } };
  }
  if (world.has(unit, 'Base') || world.get(unit, 'Move').terrains.length === 0) throw new CommandError('NotUpgradable');
  if (stat === 'raise' || stat === 'lower') {
    if (!POINTS.includes(resist)) throw new CommandError('NotUpgradable');
    const value = statOf(world, unit, resist);
    if (stat === 'lower') {
      if (value <= STAT_MIN[resist]) throw new CommandError('Least');
      return { at, cost: { price: 0, upkeep: 0 } };
    }
    if (freePoints(world, unit) < 1) throw new CommandError('NoFreePoint');
    if (value >= STAT_MAX[resist]) throw new CommandError('Maxed');
    const u = unitSnapshot(world, unit);
    if (u.acted || u.moved || u.moveAmount < 1) throw new CommandError('NoMoveLeft');
    return { at, cost: { price: 0, upkeep: 0 } };
  }
  if (stat !== 'resist' && !STATS.includes(stat)) throw new CommandError('NotUpgradable');
  if (stat === 'resist' && !ATTACK_TYPES.includes(resist)) throw new CommandError('NotUpgradable');
  if (!canRaise(statsOf(world, unit), stat, resist)) throw new CommandError('Maxed');
  if (territory.ownerAt(world, at) !== side) throw new CommandError('NotOwned');
  const province = territory.provinceOf(world, at);
  if (!treasury.isAlive(world, province)) throw new CommandError('NoProvince');
  const cost = upgradeCost(world, unit, stat, resist);
  const have = treasury.treasuryOf(world, province);
  if (have < cost.price) throw new CommandError('Cannot', { need: cost.price, have });
  return { province, at, cost };
}

/**
 * Upgrades the unit `unit` as checkUpgrade allows: a perk, a free point bought (its upkeep grows by
 * what the point adds, cost.js upgradeCost), a point placed (using a move) or taken off, or an immunity.
 */
export function upgrade(world, unit, stat, resist = null, side = world.resource('Turn').side) {
  const plan = checkUpgrade(world, side, unit, stat, resist);
  if (stat === 'perk') {
    choosePerk(world, unit, resist);
    // A Warden fences from now on.
    markFence(world, unit);
    return [{ type: 'PerkChosen', unit, hex: plan.at, perk: resist, side }];
  }
  if (stat === 'raise' || stat === 'lower') {
    const by = stat === 'raise' ? 1 : -1;
    setStat(world, unit, resist, statOf(world, unit, resist) + by);
    giveFreePoints(world, unit, -by);
    if (stat === 'raise') world.get(unit, 'Acted').tuned = (world.get(unit, 'Acted').tuned ?? 0) + 1;
    return [{ type: 'Retuned', unit, hex: plan.at, stat: resist, by, side }];
  }
  treasury.spend(world, plan.province, plan.cost.price, plan.at);
  if (stat === 'point') giveFreePoints(world, unit, 1);
  else world.get(unit, 'Unit').resistances.push(resist);
  world.get(unit, 'Upkeep').coins += plan.cost.upkeep;
  return [{ type: 'Upgraded', unit, hex: plan.at, stat, resist, price: plan.cost.price }];
}
