// Robots and pilots on the map. Every unit that can fight carries a Robot component: a robot of
// combat/percentile.js, its pilot in it, with all that befalls it (parts, hull, wounds, stun, leaks).
// Its damage stays from round to round until it is repaired at a mothership (repair). `energy` is what its core holds (energy.js), null for what uses none. What it does on the
// map (its moves, what it finds, how far it forages) follows from its pilot's skills and the state of its parts:
// sync writes it into the unit's other components, which the rest of the rules read.

import { WEAPONS, PART_IDS, ITEMS, MOUNTS, DESTROYED, armored, weaponOf, hasWorking } from '../combat/robots.js';
import { percentile, reachOf, isHeavy, isOff, build, statBonus } from '../combat/percentile.js';
import { rollRobot, seat, injure, heal, fit, learnFrom, WORTH } from '../combat/hangar.js';
import { Mulberry32 } from '../core/rng.js';
import { TERRAIN } from '../map/mapgen.js';
import { TIERS, UnitType } from './tier.js';
import { FACTIONS, ENERGY_REACH } from './constants.js';
import { SPRINT } from '../combat/skills.js';

/** A robot on the map. Its spec (pilot, frame, parts) never changes in place, so copies of the world share it. */
export class Robot {
  clone() {
    return Object.assign(new Robot(), this, { parts: { ...this.parts }, injuries: this.injuries.map((i) => ({ ...i })) });
  }
}

/** A sound robot of `spec`. `id` is its unit's, by which the fight knows it. */
export function newRobot(id, spec) {
  const r = Object.assign(new Robot(), { id, spec, parts: Object.fromEntries(PART_IDS.map((p) => [p, 0])), out: null, fought: 0, energy: null, wreck: false, hidden: false, seenBy: [] });
  percentile.create(r);
  return r;
}

const nothing = Object.freeze(Object.fromEntries(Object.keys(ITEMS).map((s) => [s, 0])));
const NOBODY = Object.freeze({ name: '', level: 0, trained: [], stats: Object.freeze({ ag: 50, co: 50, me: 50, re: 50, sd: 50, em: 50, in: 50, pr: 50, qu: 50, st: 50 }) });
/** What a unit with no pilot fights as: parts that bring it to the hull, defence and attack of its row (tier.js body). */
function bodySpec(tier) {
  const { unitName: name, body: { armor, hull, db, weapon = null, ob = 0, carries = {} } } = TIERS[tier];
  const main = weapon ?? 'ram';
  const mounted = (bonus) => [...(weapon ? [{ kind: weapon, bonus, on: 'onBack' }] : []), ...Object.entries(carries).map(([on, kind]) => ({ kind, bonus: 0, on }))];
  const plain = { name, core: null, main, off: null, attachments: mounted(0), items: nothing, makes: {}, armor: armored(armor), pilot: NOBODY, stats: NOBODY.stats, crew: false, armed: Boolean(weapon) };
  const own = build(plain);
  return Object.freeze({ ...plain, items: { ...nothing, chest: hull - own.hull }, attachments: mounted(ob - own.main) });
}
const bodies = new Map();
const bodyOf = (tier) => bodies.get(tier) ?? bodies.set(tier, bodySpec(tier)).get(tier);

/** The robot a unit of `tier` comes with when no recruit is in it, its pilot of `level`: rolled from the game's seed, its side, its hex and the round, so a plan and the game agree. */
function tierSpec(world, tier, side, h, level) {
  const t = TIERS[tier];
  if (t.body) return bodyOf(tier);
  let seed = (world.resource('Seed') ?? 1) + 77;
  for (const n of [side, h.q, h.r, world.resource('Turn')?.round ?? 0, level]) seed = Math.imul(seed ^ (n + 1000), 2654435761) >>> 0;
  return named(rollRobot(new Mulberry32(seed), level));
}

/**
 * The alien parasite takes over the robot of the unit `id` and its pilot (sim/zombies.js). The pilot resists:
 * d100 + 3 × the bonuses of Constitution and Self discipline − 3 a wound. At 50 or more it lives, and fights on as
 * it did, for the parasites; under, it dies in the assimilation, and the robot fights on with nothing of it: no stats,
 * no skills, no bond, as a tower does. Returns whether the pilot lived.
 */
export function assimilate(world, id) {
  const r = world.get(id, 'Robot');
  if (!r || r.spec.crew === false) return false;
  const spec = r.spec;
  const roll = world.resource('Rng').range(1, 101) + 3 * statBonus(spec, 'co') + 3 * statBonus(spec, 'sd') - 3 * (r.wounds ?? spec.wounds ?? 0);
  const lives = roll >= ASSIMILATION;
  const name = spec.called ?? spec.name;
  r.spec = lives
    ? { ...spec, host: true, called: `${name}, assimilated` }
    : { ...spec, host: true, crew: false, pilot: NOBODY, stats: NOBODY.stats, wounds: 0, called: `${spec.name}, a parasite's husk` };
  r.build = build(r.spec);
  if (!lives) r.wounds = 0;
  sync(world, id);
  return lives;
}
/** What a pilot's roll must reach to live through the assimilation. */
export const ASSIMILATION = 50;

/** A robot is called after its pilot and the set of its chest. */
export const named = (spec) => ({ ...spec, called: `${spec.pilot.name}'s ${spec.name}` });

/** Puts a robot in the unit `id`: `spec`, or what its tier comes with, its pilot of `level`. Its core is full. */
export function mount(world, id, spec = null, level = 1) {
  const { tier } = world.get(id, 'Unit');
  const made = spec ?? tierSpec(world, tier, world.get(id, 'Side').side, world.get(id, 'HexPos').hex, level);
  world.insert(id, 'Robot', newRobot(id, made));
  sync(world, id);
  const { uses, store } = world.get(id, 'Energy');
  if (uses > 0) setEnergy(world, id, store);
}

/** Puts `energy` in the core of the unit `id`, between none and all it stores. At none its robot is off, and does nothing until it has some. */
export function setEnergy(world, id, energy) {
  const r = world.get(id, 'Robot');
  const was = isOff(r);
  r.energy = Math.max(0, Math.min(world.get(id, 'Energy').store, energy));
  if (isOff(r) !== was) sync(world, id);
}

/** Everyone gathers from the hexes beside them; a forager's steps come on top. */
const USUAL_ZONE = 1;

/** What a robot can do on the map, as the components read it. */
function mapOf(r) {
  const reach = reachOf(r);
  return {
    // It tries any terrain: hard ground takes a roll (`odds`, its chance; `maneuvers`, what it rolls with), and so does a sprint.
    move: { terrains: Object.values(TERRAIN).sort((a, b) => a - b), amount: Math.max(0, reach.moves), costs: reach.costs, heavy: isHeavy(r.spec), sprint: reach.moves > 0 ? SPRINT : 0, odds: reach.odds, maneuvers: reach.maneuvers, swims: reach.swims },
    zone: { range: USUAL_ZONE + reach.collects },
    energy: { uses: reach.uses, store: reach.store, sendsOn: hasWorking(r, 'relay') ? ENERGY_REACH + reach.signals : 0, mends: hasWorking(r, 'repair') ? reach.mends : 0 },
  };
}

/** What a sound robot of `spec` can do on the map: for a recruit still in its pool. */
export function mapFigures(spec) {
  if (!figured.has(spec)) figured.set(spec, mapOf(newRobot(0, spec)));
  return figured.get(spec);
}
const figured = new WeakMap();

/** Writes what the robot of the unit `id` can do now into its components. Call it after anything changes the robot. */
export function sync(world, id) {
  const r = world.get(id, 'Robot');
  if (!r || r.spec.crew === false) return;
  const { move, zone, energy } = mapOf(r);
  if (world.get(id, 'Side').side >= FACTIONS) {
    // What is no faction's keeps to the land, and needs no energy: the parasite in it feeds it, or the scavengers do.
    move.terrains = [TERRAIN.LAND];
    move.sprint = 0;
    energy.uses = 0;
    r.energy = null;
  }
  if (isOff(r)) move.amount = 0;
  if (r.wreck) energy.uses = 0;
  world.insert(id, 'Energy', energy);
  world.insert(id, 'Move', move);
  world.insert(id, 'Zone', zone);
}

/** What `r` fights with now: its OB and DB, its hull, and how far it reaches. */
export function figuresOf(r) {
  const [[, ob], [, db]] = percentile.figures(null, r);
  const { left, most } = percentile.health(r);
  const w = weaponOf(r);
  const armed = isArmed(r);
  return { ob: armed ? ob : 0, db, hull: left, maxHull: most, reach: !armed ? 0 : w.ranged ? w.range : 1 };
}

/** Whether `r` can attack: one that is off cannot. */
export const isArmed = (r) => r.spec.armed !== false && !isOff(r);

/** What `r` strikes and stands, against a middling robot: `power`, the hull it takes off in a round; `stand`, the rounds it lasts. For the AI. */
export function mightOf(r) {
  const [[, ob], [, db]] = percentile.figures(null, r);
  const strike = (o) => o.damage + 5 * o.critical;
  return {
    power: isArmed(r) ? strike(percentile.oddsOn(ob - MIDDLING.db, MIDDLING, weaponOf(r))) / MIDDLING.strike : 0,
    stand: percentile.health(r).left / Math.max(0.5, strike(percentile.oddsOn(MIDDLING.ob - db, r, MIDDLING.weapon))),
  };
}
/** About the average robot with a pilot of level 1 (combat/hangar.js rollRobot). */
const MIDDLING = { ob: 55, db: 17, spec: { armor: armored('medium') }, weapon: WEAPONS.rifle };
MIDDLING.strike = (() => { const o = percentile.oddsOn(MIDDLING.ob - MIDDLING.db, MIDDLING, MIDDLING.weapon); return o.damage + 5 * o.critical; })();

/** What a robot is worth, by its pilot's level and its parts: what putting it out costs in regard, and what the AI counts. */
export const robotWorth = (spec) => 8 + 4 * (spec.pilot.level - 1) + Math.round(Object.values(spec.equipped).reduce((sum, p) => sum + (p ? WORTH[p.bonus] : 0), 0) / 5);

/** The pilot of `r` with what befell it in the robot. */
export const pilotOf = (rng, r) => injure(rng, r.spec.pilot, r.injuries);

/** The unit `id` is whole again, its robot and its pilot, who heals a turn: at a mothership, once nothing is left to mend. */
export function repair(world, id) {
  const r = world.get(id, 'Robot');
  const spec = r.spec.crew === false ? r.spec : seat(r.spec, heal(pilotOf(world.resource('Dice'), r)));
  world.insert(id, 'Robot', Object.assign(newRobot(id, spec), { fought: r.fought, energy: r.energy, hidden: r.hidden, seenBy: r.seenBy, struck: r.struck }));
  sync(world, id);
}
/** Whether the robot `r` has anything to mend. */
export const isDamaged = (r) => r.taken > 0 || r.leak > 0 || r.breach !== null || PART_IDS.some((p) => r.parts[p] > 0);
/** Whether there is anything to repair or heal. */
export const isHurt = (r) => isDamaged(r) || r.wounds > 0 || r.penalty > 0;

/** A step of repair for the robot of the unit `id`: `share` of its hull back, every damaged part a step better, and no leak or breach. */
export function mend(world, id, share) {
  const r = world.get(id, 'Robot');
  r.taken = Math.max(0, r.taken - Math.ceil(share * r.build.hull));
  for (const p of PART_IDS) r.parts[p] = Math.max(0, r.parts[p] - 1);
  r.leak = 0;
  r.breach = null;
  r.tended = world.resource('Turn')?.round ?? 0;
  sync(world, id);
}

/** Whether the wreck `r` is mended enough to work again: HALF its hull. */
export const mendedEnough = (r) => r.build.hull - r.taken >= HALF * r.build.hull;

/** How many rounds a wreck lasts with no one mending it, before it falls apart. */
export const WRECK_LASTS = 5;

/** Whether the wreck `r` falls apart as `round` ends, WRECK_LASTS rounds after it fell or someone last mended or took it (`tended`). One mended enough only waits for its pilot, or for room. */
export const fallsApart = (r, round) => r.wreck && !mendedEnough(r) && round - Math.max(r.fell, r.tended ?? 0) >= WRECK_LASTS;

/**
 * The robot of the unit `id`, put out, stays where it is, a wreck: it does nothing, holds nothing and no one shoots at it. Its pilot went
 * back to the mothership, as hurt as it is, and heals there. Mended to HALF its hull, with its pilot fit, it works again (wake).
 */
export function wreck(world, id) {
  const r = world.get(id, 'Robot');
  board(world, id, pilotOf(world.resource('Dice'), r));
  Object.assign(r, { wreck: true, out: null, fate: null, fell: world.resource('Turn')?.round ?? 0, taken: Math.min(r.taken, r.build.hull), stun: 0, defend: 0, penalty: 0, leak: 0, down: false, breach: null, parry: 0, parrying: null, pierced: {}, hidden: false, seenBy: [] });
  sync(world, id);
}
/** How much of its hull a wreck needs back to work. */
export const HALF = 0.5;

/** A round for the pilot of the wreck `id`, at the mothership: it heals a turn, and gets back in if the robot is mended enough and it is fit. Returns whether the robot works again. */
export function wake(world, id, clear = true) {
  const r = world.get(id, 'Robot');
  board(world, id, heal(r.spec.pilot));
  if (!mendedEnough(r) || !fit(r.spec.pilot) || !clear) return false;
  r.wreck = false;
  sync(world, id);
  return true;
}

/** `pilot` gets into the robot of the unit `id`. */
export function board(world, id, pilot) {
  const r = world.get(id, 'Robot');
  r.spec = named(seat(r.spec, pilot));
  Object.assign(r, { build: build(r.spec), wounds: r.spec.wounds, injuries: [] });
  sync(world, id);
}

/** The pilot of the unit `id` learns `xp`. Returns the levels it went up. */
export function learn(world, id, xp) {
  const r = world.get(id, 'Robot');
  if (!r.spec.pilot.potential) return 0;
  const pilot = learnFrom(r.spec.pilot, xp);
  const up = pilot.level - r.spec.pilot.level;
  r.spec = { ...r.spec, pilot, stats: pilot.stats };
  if (up) {
    r.build = build(r.spec);
    sync(world, id);
  }
  return up;
}
