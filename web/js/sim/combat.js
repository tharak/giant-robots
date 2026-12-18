// The fighting of a round, after every unit has moved (sim/orders.js):
//
// - Attack phase: every faction's unit with an attack strikes once, in the order the units moved
//   (Initiative: the order their moves and buys were carried out), after the units that did not
//   move, which strike first, in entity order: a unit holding its ground is ready to fire. A unit
//   sharing its hex with an enemy fights it in melee (its melee attack), if it has one; else it
//   shoots, with its ranged attack, the nearest enemy from 1 hex away to its attack range that it
//   has a line of sight to (vision.js: higher ground blocks the shot). Either way it prefers an
//   enemy already struck this phase, so fire gathers. An enemy is any unit of another faction, a
//   rebel or a zombie; nature is never struck. Nothing is hurt yet: the strikes are kept in the
//   Attacks resource.
// - Damage phase: each strike on a unit does its power less the unit's armor, none if the armor is as great
//   (rules.js hitDamage; a strike of a type it is immune to does nothing). Its armor is its own, or
//   its side's strongest shield over its hex, whichever is more (rules.js shieldOf). The damage
//   comes off its HP, and stays from round to round; at 0 it dies. The dead are removed together,
//   and then every hex where a faction stands is settled (rules.js settle): a faction alone on it
//   takes it, and sides still sharing it keep it contested.
//
// Perks (perks.js) break these rules: Run and gun shoots with the units that held their ground,
// Ambush adds 1 to the attack of a unit that did not move and Double shot fires twice, Marksman
// picks the strongest enemy it can kill, Artillery needs only an ally's sight of the target, and a
// Cloaked unit is shot only from beside it. In the damage phase Sneak attack's shots land first (a
// unit they kill fires nothing), Armored ignores the smallest shot, Last stand and Evasive cheat
// death once a game, Salvager takes the minerals of the units it helped kill and Discreet's kills
// cost no regard. Every unit that fought gains experience (perks.js noteBattle, noteKill). Last
// stand and Evasive leave the unit at 1 HP.

import { distance, neighbors, compareHex, sameHex } from '../core/hex.js';
import { lineOfSight } from './vision.js';
import { FACTIONS, NATURE } from './constants.js';
import { snapshot, unitSnapshot, shieldOf, removeUnit, settle, zombieFell, isZombie, killWorth, placeUnit, canMoveAtAll, isPacifist, hitDamage } from './rules.js';
import { unitCost } from './cost.js';
import { hasPerk, spent, spend, noteBattle, noteKill } from './perks.js';
import * as relations from './relations.js';
import * as territory from './territory.js';

/** Sets the HP the unit `id` has left. */
function setHp(world, id, hp) {
  if (world.has(id, 'Health')) world.get(id, 'Health').hp = hp;
  else world.insert(id, 'Health', { hp, max: Math.max(1, hp) });
}

/** The units that moved this round, as they moved. */
const movedUnits = (world) => (world.resource('Initiative') ?? []).filter((id) => world.has(id, 'Unit'));

/**
 * The order the units shoot in: the units that did not move (and those that Run and gun), by
 * entity, then the ones that did, as they moved.
 */
function firingOrder(world) {
  const moved = [...new Set(movedUnits(world))];
  const seen = new Set(moved);
  const still = world.query('Unit', 'Side', 'Attack').filter((id) => !seen.has(id) || hasPerk(world, id, 'runAndGun'));
  return [...still, ...moved.filter((id) => !hasPerk(world, id, 'runAndGun'))];
}

/** Whether `target` is an enemy `u` shoots at: another faction's unit, a rebel or a zombie. */
const enemyOf = (u, target) => target.side !== u.side && target.side !== NATURE;

/**
 * Whether `u` can shoot `t` (in range): it has a line of sight to it, or, with Artillery, a unit of
 * its side sees it. A Cloaked target is seen only from beside it.
 */
function canTarget(world, units, u, t) {
  if (hasPerk(world, t.entity, 'cloak') && !units.some((a) => a.side === u.side && distance(a.hex, t.hex) <= 1)) return false;
  if (lineOfSight(world, u.hex, t.hex)) return true;
  if (!hasPerk(world, u.entity, 'artillery')) return false;
  return units.some((a) => a.side === u.side && a.entity !== u.entity && distance(a.hex, t.hex) <= a.vision && (hasPerk(world, a.entity, 'sensorArray') || lineOfSight(world, a.hex, t.hex)));
}

/** Every unit with an attack shoots once (see the top of this file). Returns the events. */
export function attackPhase(world) {
  const units = snapshot(world);
  const moved = new Set(movedUnits(world));
  const shot = new Map(); // target entity -> the attack aimed at it so far
  const attacks = [];
  const events = [];
  for (const id of firingOrder(world)) {
    const u = unitSnapshot(world, id);
    if (!u || u.side >= FACTIONS || (u.attack <= 0 && u.melee <= 0)) continue;
    const still = !moved.has(id);
    // A pacifist holds its fire at the other factions (rules.js isPacifist).
    const peace = isPacifist(world, u.side);
    const foes = units.filter((t) => enemyOf(u, t) && !(peace && t.side < FACTIONS));
    // An enemy on its own hex it fights in melee; else it shoots one in range, 1 hex away or more.
    const close = u.melee > 0 ? foes.filter((t) => sameHex(t.hex, u.hex)) : [];
    const melee = close.length > 0;
    const targets = melee ? close : u.attack > 0 ? foes.filter((t) => { const d = distance(u.hex, t.hex); return d >= 1 && d <= u.attackRange && canTarget(world, units, u, t); }) : [];
    if (targets.length === 0) continue;
    const power = (melee ? u.melee : u.attack) + (still && hasPerk(world, id, 'ambush') ? 1 : 0);
    const shots = still && hasPerk(world, id, 'doubleShot') ? 2 : 1;
    for (let k = 0; k < shots; k++) {
      targets.sort((a, b) => (shot.has(b.entity) ? 1 : 0) - (shot.has(a.entity) ? 1 : 0) || distance(u.hex, a.hex) - distance(u.hex, b.hex) || a.entity - b.entity);
      let target = targets[0];
      if (hasPerk(world, id, 'marksman')) {
        // The strongest enemy in range it can kill, with what is already aimed at it.
        const killable = targets.filter((t) => !t.resistances.includes(u.attackType) && (shot.get(t.entity) ?? 0) + hitDamage(power, shieldOf(world, t, t.hex)) >= t.hp);
        killable.sort((a, b) => unitCost(world, b.entity).price - unitCost(world, a.entity).price || distance(u.hex, a.hex) - distance(u.hex, b.hex) || a.entity - b.entity);
        if (killable.length) target = killable[0];
      }
      shot.set(target.entity, (shot.get(target.entity) ?? 0) + hitDamage(power, shieldOf(world, target, target.hex)));
      attacks.push({ attacker: id, target: target.entity, power, attackType: u.attackType, melee });
      events.push({ type: 'Attacked', unit: id, target: target.entity, from: u.hex, hex: target.hex, melee });
    }
  }
  world.setResource('Attacks', attacks);
  return events;
}

/**
 * The damage `shots` do to the unit `t` through `armor`: each its power less the armor, or none
 * (hitDamage), less the attack types it is immune to and, when it is Armored, its smallest hit.
 */
function damageOf(world, t, shots, armor) {
  const hits = shots.filter((a) => !t.resistances.includes(a.attackType)).map((a) => hitDamage(a.power, armor));
  if (hits.length && hasPerk(world, t.entity, 'armored')) hits.splice(hits.indexOf(Math.min(...hits)), 1);
  return hits.reduce((sum, p) => sum + p, 0);
}

/**
 * The unit `t` would die: Last stand lets it live, once a game; else Evasive steps it to a free hex
 * beside it, once a game. Returns whether it escaped, and adds the events.
 */
function escapes(world, t, events) {
  if (hasPerk(world, t.entity, 'lastStand') && !spent(world, t.entity, 'lastStand')) {
    spend(world, t.entity, 'lastStand');
    setHp(world, t.entity, 1);
    events.push({ type: 'LastStand', unit: t.entity, hex: t.hex, side: t.side });
    return true;
  }
  if (hasPerk(world, t.entity, 'evasive') && !spent(world, t.entity, 'evasive') && canMoveAtAll(t)) {
    const busy = snapshot(world).map((o) => o.hex);
    const to = neighbors(t.hex)
      .filter((h) => territory.canEnter(world, h, t.canMove) && !busy.some((b) => sameHex(b, h)))
      .sort(compareHex)[0];
    if (to) {
      spend(world, t.entity, 'evasive');
      setHp(world, t.entity, 1);
      placeUnit(world, t.entity, to);
      events.push({ type: 'Evaded', unit: t.entity, from: t.hex, to, side: t.side });
      return true;
    }
  }
  return false;
}

/** The shots of the attack phase land: the units they kill are removed, then hexes are settled. Returns the events. */
export function damagePhase(world) {
  const attacks = (world.resource('Attacks') ?? []).map((a) => ({ ...a, power: a.power ?? unitSnapshot(world, a.attacker)?.attack ?? 0, attackType: a.attackType ?? unitSnapshot(world, a.attacker)?.attackType }));
  const events = [];
  const deaths = [];
  const dying = new Set();
  const saved = new Set();
  const byTarget = (list) => {
    const out = new Map();
    for (const a of list) {
      if (!out.has(a.target)) out.set(a.target, []);
      out.get(a.target).push(a);
    }
    return out;
  };
  // The `list` of strikes lands: each target loses the damage, and one left with no HP dies, unless it escapes.
  const land = (list) => {
    for (const [target, shots] of byTarget(list)) {
      if (dying.has(target) || saved.has(target)) continue;
      const t = unitSnapshot(world, target);
      if (!t) continue;
      const defence = shieldOf(world, t, t.hex);
      const damage = damageOf(world, t, shots, defence);
      const hp = Math.max(0, t.hp - damage);
      setHp(world, target, hp);
      events.push({ type: 'Damaged', unit: target, hex: t.hex, damage, defence, hp, side: t.side });
      if (hp > 0) continue;
      if (escapes(world, t, events)) {
        saved.add(target);
        continue;
      }
      dying.add(target);
      deaths.push({ t, shooters: shots.map((a) => a.attacker) });
    }
  };
  // Sneak attacks land first: a unit they kill strikes no blow.
  const sneaky = (a) => hasPerk(world, a.attacker, 'sneakAttack');
  land(attacks.filter(sneaky));
  const fired = attacks.filter((a) => !dying.has(a.attacker));
  land(fired.filter((a) => !sneaky(a)));

  // Who fought: every unit that fired, and every one fired at, gains experience after the dead fall.
  const fought = new Set([...fired.map((a) => a.attacker), ...attacks.map((a) => a.target)]);
  const shotAt = new Set(attacks.map((a) => a.target));
  const kills = [];
  for (const { t, shooters } of deaths) {
    const first = unitSnapshot(world, shooters[0]);
    if (first && t.side < FACTIONS && first.side < FACTIONS && !hasPerk(world, first.entity, 'discreet')) relations.penalise(world, t.side, first.side, killWorth(world, t.entity));
    // The dead unit's minerals go to the first Salvager that shot it, else the first unit that shot it, if it lives.
    const living = (id) => !dying.has(id) && world.has(id, 'Coins');
    const taker = shooters.find((id) => living(id) && hasPerk(world, id, 'salvager')) ?? (living(shooters[0]) ? shooters[0] : null);
    if (taker !== null) world.get(taker, 'Coins').coins += t.coins;
    kills.push({ shooters: [...new Set(shooters)], tier: t.tier, might: Math.max(t.attack, t.defense), half: t.side >= FACTIONS });
    events.push({ type: world.has(t.entity, 'Base') ? 'BaseDestroyed' : 'Defeated', hex: t.hex, coins: t.coins, side: t.side });
    removeUnit(world, t.entity);
    if (isZombie(t)) events.push(...zombieFell(world, t.hex, territory.ownerAt(world, t.hex)));
  }
  for (const id of fought) if (veteran(world, id)) events.push(...noteBattle(world, id, shotAt.has(id)));
  for (const k of kills) for (const id of k.shooters) if (veteran(world, id)) events.push(...noteKill(world, id, k.tier, k.might, k.half));
  world.setResource('Attacks', []);
  for (const h of unsettled(world)) events.push(...settle(world, h));
  return events;
}

/** Whether unit `id` keeps a service record: a living faction unit that moves. */
function veteran(world, id) {
  const u = unitSnapshot(world, id);
  return Boolean(u && u.side < FACTIONS && canMoveAtAll(u));
}

/** The hexes to settle: where two sides stand, or a faction's unit stands on land it does not hold. */
export function unsettled(world) {
  const found = new Map();
  for (const id of world.query('HexPos', 'Unit', 'Side')) {
    const side = world.get(id, 'Side').side;
    if (side >= NATURE) continue;
    const h = world.get(id, 'HexPos').hex;
    const k = `${h.q},${h.r}`;
    const seen = found.get(k);
    if (seen) seen.sides.add(side);
    else found.set(k, { h, sides: new Set([side]) });
  }
  return [...found.values()]
    .filter(({ h, sides }) => sides.size > 1 || ([...sides][0] < FACTIONS && territory.isLand(world, h) && territory.ownerAt(world, h) !== [...sides][0]))
    .map(({ h }) => h)
    .sort((a, b) => a.r - b.r || a.q - b.q);
}
