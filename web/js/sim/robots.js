// Robots and pilots on the map. Every unit that can fight carries a Robot component: a robot of
// combat/percentile.js, its pilot in it, with all that befalls it (parts, hull, wounds, stun, leaks).
// Its damage stays from round to round until it is repaired at a mothership (repair). What it does on the
// map (its moves, its sight, how far it forages) follows from its pilot's skills and the state of its parts:
// sync writes it into the unit's other components, which the rest of the rules read.

import { ROBOTS, PART_IDS, ITEMS, weaponOf } from '../combat/robots.js';
import { percentile, reachOf, build, openEnded, mapTotal, statBonus } from '../combat/percentile.js';
import { rollRobot, seat, injure, heal, learnFrom, WORTH } from '../combat/hangar.js';
import { Mulberry32 } from '../core/rng.js';
import { TERRAIN } from '../map/mapgen.js';
import { TIERS } from './tier.js';
import { FACTIONS } from './constants.js';

/** A robot on the map. Its spec (pilot, frame, parts) never changes in place, so copies of the world share it. */
export class Robot {
  clone() {
    return Object.assign(new Robot(), this, { parts: { ...this.parts }, injuries: this.injuries.map((i) => ({ ...i })) });
  }
}

/** A sound robot of `spec`. `id` is its unit's, by which the fight knows it. */
export function newRobot(id, spec) {
  const r = Object.assign(new Robot(), { id, spec, parts: Object.fromEntries(PART_IDS.map((p) => [p, 0])), out: null, alert: false, fought: 0 });
  percentile.create(r);
  return r;
}

const nothing = Object.freeze(Object.fromEntries(Object.keys(ITEMS).map((s) => [s, 0])));
const NOBODY = Object.freeze({ name: '', level: 1, stats: Object.freeze({ ag: 50, co: 50, me: 50, re: 50, sd: 50, em: 50, in: 50, pr: 50, qu: 50, st: 50 }), stun: [0, 0], body: 0, dodge: 0, learnt: { categories: {}, skills: {} } });
/** What a unit with no pilot fights as: parts that bring it to the hull, defence and attack of its row (tier.js body). */
function bodySpec(tier) {
  const { unitName: name, body: { armor, hull, db, weapon = null, ob = 0 } } = TIERS[tier];
  const main = weapon ?? 'ram';
  const mounted = (bonus) => (weapon ? [{ kind: weapon, bonus, on: 'onArmR' }] : []);
  const plain = { name, armor, main, off: null, attachments: mounted(0), items: nothing, makes: { chest: 'Aries', waist: 'Virgo' }, pilot: { ...NOBODY, weapons: { [weapon ?? 'knife']: [0, 0] } }, stats: NOBODY.stats, crew: false, armed: Boolean(weapon) };
  const own = build(plain);
  return Object.freeze({ ...plain, items: { ...nothing, chest: hull - own.hull, waist: db }, attachments: mounted(ob - own.main) });
}
const bodies = new Map();
const bodyOf = (tier) => bodies.get(tier) ?? bodies.set(tier, bodySpec(tier)).get(tier);

/** The robot a unit of `tier` comes with when no recruit is in it: rolled from the game's seed, its side, its hex and the round, so a plan and the game agree. */
function tierSpec(world, tier, side, h) {
  const t = TIERS[tier];
  if (t.body) return bodyOf(tier);
  if (!t.robot) return null;
  let seed = (world.resource('Seed') ?? 1) + 77;
  for (const n of [side, h.q, h.r, world.resource('Turn')?.round ?? 0, t.robot]) seed = Math.imul(seed ^ (n + 1000), 2654435761) >>> 0;
  return named(rollRobot(new Mulberry32(seed), t.robot));
}

/**
 * The alien parasite takes over the robot of the unit `id` and its pilot (sim/zombies.js). The pilot resists:
 * d100 + 3 × the bonuses of Constitution and Self discipline − 3 a wound. At 50 or more it lives, and fights on as
 * it did, for the parasites; under, it dies in the assimilation, and the robot fights on with nothing of it: no stats,
 * no ranks, no bond, as a tower does. Returns whether the pilot lived.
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
    : { ...spec, host: true, crew: false, pilot: { ...NOBODY, weapons: { [spec.main === 'ram' ? 'knife' : spec.main]: [0, 0] } }, stats: NOBODY.stats, wounds: 0, called: `${spec.name}, a parasite's husk` };
  r.build = build(r.spec);
  if (!lives) r.wounds = 0;
  sync(world, id);
  return lives;
}
/** What a pilot's roll must reach to live through the assimilation. */
export const ASSIMILATION = 50;

/** A robot is called after its pilot and its frame. */
export const named = (spec) => ({ ...spec, called: `${spec.pilot.name}'s ${spec.name}` });

/** Puts a robot in the unit `id`: `spec`, or what its tier comes with. */
export function mount(world, id, spec = null) {
  const made = spec ?? tierSpec(world, world.get(id, 'Unit').tier, world.get(id, 'Side').side, world.get(id, 'HexPos').hex);
  if (made) world.insert(id, 'Robot', newRobot(id, made));
  else world.remove(id, 'Robot');
  sync(world, id);
}

/** Everyone gathers from the hexes beside them; a forager's steps come on top. */
const USUAL_ZONE = 1;

/** What a robot can do on the map, as the components read it. */
function mapOf(r) {
  const reach = reachOf(r);
  const costs = { [TERRAIN.LAND]: 1, [TERRAIN.ABOVE_LAND]: reach.above, [TERRAIN.BELOW_LAND]: reach.below };
  return {
    move: { terrains: Object.keys(costs).map(Number).filter((t) => costs[t] !== null).sort((a, b) => a - b), amount: Math.max(0, reach.moves), costs, heavy: r.spec.armor === 'heavy', relay: reach.relay, sprint: reach.sprint, swims: reach.swims },
    vision: { range: Math.max(1, r.alert ? reach.detects : reach.vision), finds: reach.finds },
    zone: { range: USUAL_ZONE + reach.collects },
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
  const { move, vision, zone } = mapOf(r);
  // A rebel keeps to the land.
  if (world.get(id, 'Side').side >= FACTIONS) move.terrains = [TERRAIN.LAND];
  world.insert(id, 'Move', move);
  world.insert(id, 'Vision', vision);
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

/** Whether `r` can attack at all. */
export const isArmed = (r) => r.spec.armed !== false;

/** The rounds the unit `id` fights on while it needs supply (combat/skills.js explore: Survival); a robot with no pilot, 1. */
export const suppliesOf = (world, id) => {
  const r = world.get(id, 'Robot');
  return r && r.spec.crew !== false ? reachOf(r).supplies : 1;
};
/** The rounds in a row the unit `id` has needed supply. */
export const unpaidOf = (world, id) => world.get(id, 'Supply')?.unpaid ?? 0;
/** Whether the unit `id` is out of supply: it has needed supply longer than its supplies last. It moves, but cannot attack. */
export const outOfSupply = (world, id) => unpaidOf(world, id) > suppliesOf(world, id);

/** What `r` strikes and stands, against a middling robot: `power`, the hull it takes off in a round; `stand`, the rounds it lasts. For the AI. */
export function mightOf(r) {
  const [[, ob], [, db]] = percentile.figures(null, r);
  const strike = (o) => o.damage + 5 * o.critical;
  return {
    power: isArmed(r) ? strike(percentile.oddsOf(ob - MIDDLING.db, MIDDLING.armor, weaponOf(r))) / MIDDLING.strike : 0,
    stand: percentile.health(r).left / Math.max(0.5, strike(percentile.oddsOf(MIDDLING.ob - db, r.spec.armor, MIDDLING.weapon))),
  };
}
/** About the average robot with a pilot of level 1 (combat/hangar.js rollRobot). */
const MIDDLING = { ob: 55, db: 17, armor: 'medium', weapon: weaponOf({ spec: ROBOTS[5], parts: {} }) };
MIDDLING.strike = (() => { const o = percentile.oddsOf(MIDDLING.ob - MIDDLING.db, MIDDLING.armor, MIDDLING.weapon); return o.damage + 5 * o.critical; })();

/** What a robot costs to deploy, by its pilot's level and its parts, and what it costs each round. */
export const robotPrice = (spec) => 8 + 4 * (spec.pilot.level - 1) + Math.round(Object.values(spec.equipped).reduce((sum, p) => sum + (p ? WORTH[p.bonus] : 0), 0) / 5);
export const robotUpkeep = (spec) => 1 + spec.pilot.level;

/** The pilot of `r` with what befell it in the robot. */
export const pilotOf = (rng, r) => injure(rng, r.spec.pilot, r.injuries);

/** A round at the mothership for the unit `id`: its robot is whole again, and its pilot heals a turn. */
export function repair(world, id) {
  const r = world.get(id, 'Robot');
  const spec = r.spec.crew === false ? r.spec : seat(r.spec, heal(pilotOf(world.resource('Dice'), r)));
  world.insert(id, 'Robot', Object.assign(newRobot(id, spec), { alert: r.alert, fought: r.fought }));
  sync(world, id);
}
/** Whether there is anything to repair or heal. */
export const isHurt = (r) => r.taken > 0 || r.wounds > 0 || r.penalty > 0 || r.breach !== null || PART_IDS.some((p) => r.parts[p] > 0);

/** The pilot of the unit `id` learns `xp`. Returns the levels it went up, each of which costs a mineral more a round. */
export function learn(world, id, xp) {
  const r = world.get(id, 'Robot');
  if (!r.spec.pilot.potential) return 0;
  const pilot = learnFrom(r.spec.pilot, xp);
  const up = pilot.level - r.spec.pilot.level;
  r.spec = { ...r.spec, pilot, stats: pilot.stats };
  if (up) {
    r.build = build(r.spec);
    world.get(id, 'Upkeep').coins += up;
    sync(world, id);
  }
  return up;
}

/** Once a round, each pilot listens for the sensor's warnings: an open-ended d100 + Alertness past 50. Who hears them sees as far as the sensor. */
export function listen(world) {
  const dice = world.resource('Dice');
  if (!dice) return;
  for (const id of world.query('Robot', 'Unit', 'Side')) {
    const r = world.get(id, 'Robot');
    if (r.spec.crew === false) continue;
    r.alert = openEnded(dice) + mapTotal(r, 'Alertness') > 50;
    sync(world, id);
  }
}
