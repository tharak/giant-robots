// Sample maps: one small hand-built battlefield for each rule in RULES.md. Each example
// sets up a few hexes, runs the rule, and checks the result. rules.html draws each one,
// before and after, with the game's own map views.

import { fromOffset, toOffset, neighbors, sameHex } from '../core/hex.js';

/** A hex as the examples name it, [col, row]. */
const offsetOf = (h) => [toOffset(h).col, toOffset(h).row];
import { openWorld, outcome } from './world.js';
import { carryOut, planningTurn } from './orders.js';
import { snapshot, unitSnapshot, spawnUnit, spawnBase, spawnRebelBase, spawnHauntedBase, isContested } from './rules.js';
import { sync, named } from './robots.js';
import { ROBOTS, man } from '../combat/robots.js';
import { attackPhase, damagePhase } from './combat.js';
import { zombiesAct } from './zombies.js';
import { CommandError } from './errors.js';
import * as territory from './territory.js';
import * as treasury from './treasury.js';
import * as economy from './economy.js';
import { REBELS, ZOMBIES, FACTIONS } from './constants.js';
import { TERRAIN } from '../map/mapgen.js';

/** Sample maps are small so each one fits on screen. */
export const SAMPLE_COLS = 9;
export const SAMPLE_ROWS = 7;

/** A world of plain land, with no owners, bases or units. */
export function blankWorld(seed = 1) {
  const tiles = [];
  for (let r = 0; r < SAMPLE_ROWS; r++) {
    for (let c = 0; c < SAMPLE_COLS; c++) {
      tiles.push({ hex: fromOffset(c, r), biome: 'plains', terrain: TERRAIN.LAND, region: 0 });
    }
  }
  return openWorld(tiles, seed);
}

// Helpers. Hexes are written as [col, row] in odd-r offset layout, as the map is drawn.
const H = ([c, r]) => fromOffset(c, r);
const tileOf = (w, p) => territory.tileEntity(w, H(p));

function own(w, p, owner) {
  territory.setOwner(w, H(p), owner);
}
function water(w, p, terrain = TERRAIN.BELOW_LAND) {
  w.get(tileOf(w, p), 'TileTerrain').terrain = terrain;
}
function base(w, p, owner, coins) {
  own(w, p, owner);
  spawnBase(w, owner, H(p), coins);
}
function rebelBase(w, p, coins) {
  spawnRebelBase(w, H(p), coins);
}
function unit(w, side, p, tier) {
  return spawnUnit(w, side, H(p), tier);
}
/** A plain level 1 robot with no parts: 2 moves on land, 8 minerals to deploy, 2 upkeep. */
function plainRobot() {
  const spec = man(ROBOTS.findIndex((r) => r.name === 'Bastion'));
  return named({ ...spec, equipped: {}, pilot: { ...spec.pilot, name: 'Test', level: 1 } });
}
/** A robot of `side` on `p`: the plain one, or one rolled with a pilot of `level`. */
function robot(w, side, p, level = 1) {
  return spawnUnit(w, side, H(p), 'robot', false, 0, level === 1 ? { spec: plainRobot() } : { level });
}
/** Gives you a pool of one robot, the plain one, to deploy (deploy). */
function pool(w) {
  w.setResource('Roster', Array.from({ length: FACTIONS }, (_, side) => (side === 0 ? [{ id: 'one', spec: plainRobot(), out: false }] : [])));
}
/** Sets the coins the unit on `p` holds. */
function setCoins(w, p, coins) {
  w.get(unitIdAt(w, p), 'Coins').coins = coins;
}
const units = (w) => snapshot(w);
// The units on a hex, the base included: it is a unit like any other.
const unitsAt = (w, p) => units(w).filter((u) => sameHex(u.hex, H(p)));
/**
 * Fixes the rebels' random picks, in the order they act: each [from, to] makes the rebel on
 * `from` pick `to`, one of its own hex and the six beside it.
 */
function rebelPicks(w, ...picks) {
  const queue = picks.map(([from, to]) => [H(from), ...neighbors(H(from))].findIndex((h) => sameHex(h, H(to))));
  if (queue.includes(-1)) throw new Error('rebelPicks: a pick must be the rebel\'s hex or one beside it');
  w.setResource('Rng', { range: () => queue.shift() });
}
const unitIdAt = (w, p) => {
  const u = unitsAt(w, p)[0];
  if (!u) throw new Error(`no unit at ${p}`);
  return u.entity;
};
const ownerOf = (w, p) => territory.ownerAt(w, H(p));
// The coins of the province holding the hex: every unit of its side in it holds some.
const coinsOf = (w, p) => treasury.treasuryOf(w, territory.provinceOf(w, H(p)));
const rebelBaseAt = (w, p) => {
  const id = w.query('HexPos', 'RebelBase').find((e) => sameHex(w.get(e, 'HexPos').hex, H(p)));
  return id === undefined ? null : w.get(id, 'Coins');
};
// The rebels that move: the rebel base is a rebel unit too, but it never moves.
const rebelCount = (w) => units(w).filter((u) => u.side === REBELS && u.canMove.length > 0).length;

// Units are named by what they are: a level 1 robot, a tower.
const statsOf = (u) => (u.level ? `L${u.level} robot` : u.unitName.toLowerCase());
const at = ([c, r]) => `(${c},${r})`;
/** Moves the unit on `from` to `to`, logged by the numbers of the units on both. */
function move(w, from, to, note = '') {
  const label = (p) => (unitsAt(w, p)[0] ? `${statsOf(unitsAt(w, p)[0])} ${at(p)}` : at(p));
  return attempt(w, `${label(from)} -> ${label(to)}${note}`, { type: 'Move', side: unitsAt(w, from)[0].side, unit: unitIdAt(w, from), to: H(to) });
}
/** Deploys the robot of your pool, paid by the province of `from`, on `to`. */
function deploy(w, from, to) {
  return attempt(w, `Deploy a robot at ${at(to)}`, { type: 'Buy', side: 0, from: H(from), at: H(to), recruit: 'one' });
}

function must(ok, message) {
  if (!ok) throw new Error(message);
}

/** The attack and damage phases (combat.js): every armed robot takes aim, then they strike. Returns log lines. */
function fight(w) {
  const aims = attackPhase(w).map((e) => `${statsOf(unitSnapshot(w, e.unit))} ${at(offsetOf(e.from))} takes aim at ${at(offsetOf(e.hex))}`);
  const blows = damagePhase(w)
    .filter((e) => e.type === 'Fought' || e.type === 'Defeated')
    .map((e) => (e.type === 'Fought' ? e.text : `${at(offsetOf(e.hex))} is out`));
  return [...aims, ...blows];
}

/** Takes `hits` off the hull of the robot on `p`, and breaks `parts`. */
function damage(w, p, hits, parts = {}) {
  const id = unitIdAt(w, p);
  const r = w.get(id, 'Robot');
  r.taken = hits;
  Object.assign(r.parts, parts);
  sync(w, id);
}
const robotAt = (w, p) => unitsAt(w, p)[0]?.robot ?? null;
/** Gives the robot on `p` `n` moves a round, whatever its pilot and legs would give it. */
function moves(w, p, n) {
  w.get(unitIdAt(w, p), 'Move').amount = n;
}

/** Carries out an order, as the move phase does, and reports ok or the refusal code, without throwing on refusal. */
function attempt(w, label, order) {
  try {
    carryOut(w, order);
    return `${label}: ok`;
  } catch (e) {
    if (e instanceof CommandError) return `${label}: refused (${e.code})`;
    throw e;
  }
}

/**
 * Each example: `rule` names the RULES.md section, `setup` builds the map, `act` (optional)
 * runs the rule and returns log lines, and `check` throws when the result is not as `expect`
 * says.
 */
export const EXAMPLES = [
  // ---------------------------------------------------------------- Provinces
  {
    id: 'province-needs-base',
    rule: 'Provinces',
    title: 'Land with none of your units is a province that earns nothing',
    expect:
      'Your mothership on (2,4) holds (1,4)-(3,4): a province of 3 tiles, so it earns 3 and goes from 0 to 3 minerals. The three tiles on row 1 are a province with none of your units: cut off. They stay yours, but no unit there holds minerals, so they earn nothing.',
    setup(w) {
      base(w, [2, 4], 0, 0);
      for (const p of [[1, 4], [3, 4]]) own(w, p, 0);
      for (const p of [[1, 1], [2, 1], [3, 1]]) own(w, p, 0);
    },
    act(w) {
      economy.beginFaction(w, 0);
      return ['A new round begins.', `Mothership minerals now ${coinsOf(w, [2, 4])}`];
    },
    check(w) {
      for (const p of [[1, 1], [2, 1], [3, 1]]) must(ownerOf(w, p) === 0, `${p} should stay yours`);
      must(treasury.isCutOff(w, H([2, 1])), 'no unit: the province is cut off');
      must(territory.provinces(w, 0).length === 2, 'two provinces, one of them with no unit');
      must(coinsOf(w, [2, 4]) === 3, 'the mothership earns only for its own 3 tiles');
    },
  },
  {
    id: 'bridge-captured',
    rule: 'Provinces',
    title: 'Taking a bridge tile cuts off the tiles beyond it',
    expect:
      'A rival level 8 robot takes (2,3), the bridge between your mothership and (3,3)-(4,3). Those two tiles hold none of your units: they stay yours, as a province that earns nothing. Your mothership keeps (1,3).',
    setup(w) {
      base(w, [1, 3], 0, 10);
      for (const p of [[2, 3], [3, 3], [4, 3]]) own(w, p, 0);
      base(w, [2, 1], 1, 10);
      own(w, [2, 2], 1);
      robot(w, 1, [2, 2], 8);
    },
    act(w) {
      return [move(w, [2, 2], [2, 3])];
    },
    check(w) {
      must(ownerOf(w, [2, 3]) === 1, 'the rival holds the bridge');
      must(ownerOf(w, [3, 3]) === 0 && ownerOf(w, [4, 3]) === 0, 'the cut-off tiles stay yours');
      must(treasury.isCutOff(w, H([3, 3])), '(3,3) should be in a province with no unit');
      must(territory.provinceOf(w, H([1, 3])).tiles.length === 1, 'your province is only the mothership tile');
      must(ownerOf(w, [1, 3]) === 0, 'your mothership keeps its tile');
    },
  },

  // ---------------------------------------------------------------- Alien parasites
  {
    id: 'zombie-turns-unit',
    rule: 'Parasites',
    title: 'A parasite takes over the robot it reaches',
    expect:
      'The parasite on (2,3) steps to its best hex: your robot on (3,3), a fighting unit, outside any fence. It takes the robot over, which is a host now, and stays where it was. The tile stays yours, but a tile with a host or a parasite on it earns nothing.',
    setup(w) {
      base(w, [6, 3], 0, 10);
      for (const p of [[3, 3], [4, 3], [5, 3]]) own(w, p, 0);
      robot(w, 0, [3, 3]);
      unit(w, ZOMBIES, [2, 3], 'zombie');
    },
    act(w) {
      zombiesAct(w);
      return ['The parasites act.'];
    },
    check(w) {
      must(unitsAt(w, [3, 3])[0]?.side === ZOMBIES, 'the parasites should have the robot');
      must(unitsAt(w, [2, 3])[0]?.tier === 'zombie', 'the parasite should stay on (2,3)');
      must(ownerOf(w, [3, 3]) === 0, 'the tile stays yours');
    },
  },
  {
    id: 'zombie-ladder',
    rule: 'Parasites',
    title: 'A parasite stopped by a fence on its way to a mothership starts to climb',
    expect:
      'Your tower on (3,3) fences the hexes around it, and resists parasites. Every hex the parasite on (2,3) could step to without crossing the fence leads away from your mothership, so it stays, and starts to climb.',
    setup(w) {
      base(w, [5, 3], 0, 10);
      for (const p of [[3, 2], [3, 3], [3, 4], [4, 2], [4, 3], [4, 4]]) own(w, p, 0);
      unit(w, 0, [3, 3], 'tower');
      unit(w, ZOMBIES, [2, 3], 'zombie');
    },
    act(w) {
      zombiesAct(w);
      return ['The parasites act.'];
    },
    check(w) {
      must(unitsAt(w, [2, 3])[0]?.tier === 'ladderZombie', 'the parasite should be a climbing parasite on (2,3)');
      must(unitsAt(w, [3, 3])[0]?.tier === 'tower', 'the tower resists parasites');
    },
  },
  {
    id: 'ladder-zombie-base',
    rule: 'Parasites',
    title: 'A climbing parasite climbs the fence of a mothership and infests it',
    expect:
      'The mothership on (3,3) fences its own hex. The climbing parasite on (2,3) climbs over: the mothership turns into an infested mothership that keeps its 10 minerals, its hex loses its owner, and the climbing parasite is gone into it.',
    setup(w) {
      base(w, [3, 3], 1, 10);
      own(w, [4, 3], 1);
      unit(w, ZOMBIES, [2, 3], 'ladderZombie');
    },
    act(w) {
      zombiesAct(w);
      return ['The parasites act.'];
    },
    check(w) {
      const u = unitsAt(w, [3, 3])[0];
      must(u?.tier === 'hauntedBase', 'an infested mothership should stand on (3,3)');
      must(u.coins === 10, 'it keeps the 10 minerals');
      must(ownerOf(w, [3, 3]) === null, 'its hex has no owner');
    },
  },
  {
    id: 'haunted-base-spreads',
    rule: 'Parasites',
    title: 'An infested mothership turns a hex beside it each round',
    expect: 'The infested mothership on (3,3) reaches for your robot on (4,3), its best hex, and takes it over.',
    setup(w) {
      spawnHauntedBase(w, H([3, 3]), 0);
      base(w, [7, 3], 0, 10);
      for (const p of [[4, 3], [5, 3], [6, 3]]) own(w, p, 0);
      robot(w, 0, [4, 3]);
    },
    act(w) {
      zombiesAct(w);
      return ['The parasites act.'];
    },
    check(w) {
      must(unitsAt(w, [4, 3])[0]?.side === ZOMBIES, 'the parasites should have the robot');
    },
  },
  {
    id: 'zombie-no-income',
    rule: 'Parasites',
    title: 'A tile with a parasite on it earns nothing',
    expect: 'Your mothership holds 3 tiles, one with a parasite on it, so it earns 2.',
    setup(w) {
      base(w, [1, 3], 0, 0);
      for (const p of [[2, 3], [3, 3]]) own(w, p, 0);
      unit(w, ZOMBIES, [3, 3], 'zombie');
    },
    act(w) {
      economy.beginFaction(w, 0);
      return ['A new round begins.', `Mothership minerals now ${coinsOf(w, [1, 3])}`];
    },
    check(w) {
      must(coinsOf(w, [1, 3]) === 2, 'the mothership should earn 2');
    },
  },

  // ---------------------------------------------------------------- Income and upkeep
  {
    id: 'income',
    rule: 'Income, upkeep and supply',
    title: 'Income is one mineral per tile',
    expect: 'Your province has 4 tiles and no units, so the mothership goes from 10 minerals to 14.',
    setup(w) {
      base(w, [2, 3], 0, 10);
      for (const p of [[3, 3], [2, 2], [3, 2]]) own(w, p, 0);
    },
    act(w) {
      economy.beginFaction(w, 0);
      return [`Mothership minerals now ${coinsOf(w, [2, 3])}`];
    },
    check(w) {
      must(coinsOf(w, [2, 3]) === 14, `expected 14 minerals, got ${coinsOf(w, [2, 3])}`);
    },
  },
  {
    id: 'rebel-tile-no-income',
    rule: 'Income, upkeep and supply',
    title: 'A tile with a rebel on it earns nothing',
    expect:
      'Your mothership on (2,3) holds (3,3), (2,2) and (4,3). A rebel stands on (4,3), two hexes from the mothership: the mothership fences only the hexes beside it, so a rebel can stand there. The tile with the rebel earns nothing, so income is 3 and the mothership goes to 13.',
    setup(w) {
      base(w, [2, 3], 0, 10);
      for (const p of [[3, 3], [2, 2], [4, 3]]) own(w, p, 0);
      unit(w, REBELS, [4, 3], 'rebel');
    },
    act(w) {
      economy.beginFaction(w, 0);
      return [`Mothership minerals now ${coinsOf(w, [2, 3])}`];
    },
    check(w) {
      must(coinsOf(w, [2, 3]) === 13, `expected 13 minerals, got ${coinsOf(w, [2, 3])}`);
    },
  },
  {
    id: 'upkeep-paid',
    rule: 'Income, upkeep and supply',
    title: 'Upkeep is paid from the budget',
    expect: 'Budget is 10 + 4 = 14. The level 4 robot on (2,2) costs 5 upkeep, so the mothership keeps 9.',
    setup(w) {
      base(w, [2, 3], 0, 10);
      for (const p of [[3, 3], [2, 2], [3, 2]]) own(w, p, 0);
      robot(w, 0, [2, 2], 4);
    },
    act(w) {
      economy.beginFaction(w, 0);
      return [`Mothership minerals now ${coinsOf(w, [2, 3])}`];
    },
    check(w) {
      must(coinsOf(w, [2, 3]) === 9, `expected 9 minerals, got ${coinsOf(w, [2, 3])}`);
      must(unitsAt(w, [2, 2])[0].side === 0, 'the robot should still be yours');
    },
  },
  {
    id: 'needs-supply',
    rule: 'Income, upkeep and supply',
    title: 'A unit its province cannot supply lives on its own supplies, then cannot attack',
    expect:
      'Budget is 0 + 4 = 4 and the level 4 robot costs 5 upkeep, so the minerals run out before it. It needs supply: the province keeps its 4 minerals, and the level 4 robot goes a round on its own supplies (1 round, and 1 more a step of its pilot\'s Survival). It stays yours. Once it has needed supply longer than its supplies last it is out of supply: it moves, but cannot attack.',
    setup(w) {
      base(w, [2, 3], 0, 0);
      for (const p of [[3, 3], [2, 2], [3, 2]]) own(w, p, 0);
      robot(w, 0, [2, 2], 4);
    },
    act(w) {
      economy.beginFaction(w, 0);
      const u = unitsAt(w, [2, 2])[0];
      const lines = [`Mothership minerals now ${coinsOf(w, [2, 3])}; the level 4 robot needs supply, round ${u.unpaid} of its ${u.supplies}`];
      w.get(unitIdAt(w, [2, 2]), 'Supply').unpaid = u.supplies;
      economy.upkeepPhase(w, 0);
      lines.push(`After ${u.supplies + 1} rounds needing supply it can attack: ${unitsAt(w, [2, 2])[0].armed}`);
      return lines;
    },
    check(w) {
      const u = unitsAt(w, [2, 2])[0];
      must(u.side === 0, 'the robot should stay yours');
      must(u.unpaid === u.supplies + 1 && !u.armed, 'out of supply, it should not attack');
      must(coinsOf(w, [2, 3]) >= 4, `expected the 4 minerals kept, got ${coinsOf(w, [2, 3])}`);
    },
  },

  // ---------------------------------------------------------------- Coins on units
  {
    id: 'coin-to-nearest-unit',
    rule: 'Income, upkeep and supply',
    title: "Each hex makes a mineral, collected by the nearest unit that reaches it; a mineral no unit collects is gone",
    expect:
      'Your province is (1,3)-(5,3), with the mothership (reach 1) on (1,3) and a tower (reach 1) on (3,3). Each hex makes a mineral. The mothership collects (1,3). (2,3) is 1 from both, and goes to the one first in hex order, the mothership; the tower collects (3,3) and (4,3), and pays its 2 upkeep from those 2. (5,3) is out of every unit\'s reach, so its mineral is gone after the upkeep: no hex holds a mineral while units move. The mothership goes from 10 to 12, the tower stays at 0.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      for (const p of [[2, 3], [3, 3], [4, 3], [5, 3]]) own(w, p, 0);
      unit(w, 0, [3, 3], 'tower');
    },
    act(w) {
      economy.beginFaction(w, 0);
      return ['A new round begins.', `Mothership ${unitsAt(w, [1, 3])[0].coins}, tower ${unitsAt(w, [3, 3])[0].coins}, minerals left on (5,3): ${treasury.hexCoinsAt(w, H([5, 3]))}`];
    },
    check(w) {
      must(unitsAt(w, [1, 3])[0].coins === 12, `the mothership should hold 12, got ${unitsAt(w, [1, 3])[0].coins}`);
      must(unitsAt(w, [3, 3])[0].coins === 0, `the tower should hold 0, got ${unitsAt(w, [3, 3])[0].coins}`);
      must(treasury.hexCoinsAt(w, H([5, 3])) === 0, 'the mineral of (5,3) should be gone');
      must(treasury.hexCoinsAt(w, H([2, 3])) === 0, 'the collected hexes should be empty');
    },
  },
  {
    id: 'deploy-spends-nearest',
    rule: 'Deploying',
    title: 'Deploying is paid by the units nearest where it is placed',
    expect:
      'Your mothership on (1,3) holds 10 minerals and your robot on (5,3) holds 10. The province pools them: 20. A robot deployed onto (6,3) costs 8, taken from the robot beside it, which keeps 2; the mothership keeps its 10.',
    setup(w) {
      pool(w);
      base(w, [1, 3], 0, 10);
      for (const p of [[2, 3], [3, 3], [4, 3], [5, 3], [6, 3]]) own(w, p, 0);
      robot(w, 0, [5, 3]);
      setCoins(w, [5, 3], 10);
    },
    act(w) {
      return [deploy(w, [1, 3], [6, 3])];
    },
    check(w) {
      must(unitsAt(w, [6, 3])[0]?.side === 0, 'a robot should stand on (6,3)');
      must(unitsAt(w, [5, 3])[0].coins === 2, 'the robot on (5,3) paid');
      must(unitsAt(w, [1, 3])[0].coins === 10, 'the mothership keeps its 10');
    },
  },
  {
    id: 'cut-off-unit-rebels',
    rule: 'Rebels',
    title: 'A unit in a province with no mothership lives on its own tiles',
    expect: 'The robot on (5,3) is in a province of 3 tiles with no mothership. It holds the province\'s minerals: it earns 3, pays its 2 upkeep and keeps 1.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      for (const p of [[4, 3], [5, 3], [6, 3]]) own(w, p, 0);
      robot(w, 0, [5, 3]);
    },
    act(w) {
      economy.beginFaction(w, 0);
      return ['A new round begins.', `The robot holds ${unitsAt(w, [5, 3])[0].coins} minerals`];
    },
    check(w) {
      must(unitsAt(w, [5, 3])[0].side === 0, 'the robot should still be yours');
      must(unitsAt(w, [5, 3])[0].coins === 1, `it should hold 1 mineral, got ${unitsAt(w, [5, 3])[0].coins}`);
      must(!treasury.isCutOff(w, H([5, 3])), 'its province is not cut off');
    },
  },
  {
    id: 'cut-off-tower-needs-supply',
    rule: 'Income, upkeep and supply',
    title: 'A tower alone on a province too small to supply it stays yours, and needs supply',
    expect: 'The tower on (5,3) cannot move. Its province is its own hex: it earns 1 and costs 2 upkeep, so it cannot be supplied. It stays yours and needs supply a round; past its own supplies it will not attack.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      own(w, [5, 3], 0);
      unit(w, 0, [5, 3], 'tower');
    },
    act(w) {
      economy.beginFaction(w, 0);
      return ['A new round begins.'];
    },
    check(w) {
      const [u] = unitsAt(w, [5, 3]);
      must(u?.tier === 'tower' && u.side === 0, 'the tower should stay yours');
      must(u.unpaid === 1, 'a round unpaid');
    },
  },

  // ---------------------------------------------------------------- Rebels: stealing
  {
    id: 'mint-nearest-base',
    rule: 'Rebels, 1. Steal',
    title: 'A rebel steals the mineral on its hex for the nearest rebel base',
    expect: 'The rebel stands on (3,3), a hex of yours. A new round begins and (3,3) makes a mineral, which no unit of yours can collect under the rebel. After your upkeep the rebel steals it. It is 2 hexes from the rebel base on (1,3) and 3 from (6,3). The mineral goes to (1,3).',
    setup(w) {
      rebelBase(w, [1, 3], 0);
      rebelBase(w, [6, 3], 0);
      own(w, [3, 3], 0);
      unit(w, REBELS, [3, 3], 'rebel');
    },
    act(w) {
      economy.beginFaction(w, 0);
      return [`Rebel base (1,3) minerals ${rebelBaseAt(w, [1, 3]).coins}, rebel base (6,3) minerals ${rebelBaseAt(w, [6, 3]).coins}`];
    },
    check(w) {
      must(rebelBaseAt(w, [1, 3]).coins === 1, 'the near rebel base should get the mineral');
      must(rebelBaseAt(w, [6, 3]).coins === 0, 'the far rebel base should get nothing');
    },
  },
  {
    id: 'mint-tie',
    rule: 'Rebels, 1. Steal',
    title: 'A tie goes to the rebel base first in hex order',
    expect: 'The rebel on (4,3), a hex of yours, steals the mineral it makes when the round begins. It is 2 hexes from both (2,3) and (6,3). (2,3) comes first in hex order, so it gets the mineral.',
    setup(w) {
      rebelBase(w, [2, 3], 0);
      rebelBase(w, [6, 3], 0);
      own(w, [4, 3], 0);
      unit(w, REBELS, [4, 3], 'rebel');
    },
    act(w) {
      economy.beginFaction(w, 0);
      return [`Rebel base (2,3) minerals ${rebelBaseAt(w, [2, 3]).coins}, rebel base (6,3) minerals ${rebelBaseAt(w, [6, 3]).coins}`];
    },
    check(w) {
      must(rebelBaseAt(w, [2, 3]).coins === 1, 'the first rebel base in hex order should get the mineral');
      must(rebelBaseAt(w, [6, 3]).coins === 0, 'the other rebel base should get nothing');
    },
  },
  {
    id: 'mint-creates-base',
    rule: 'Rebels, 1. Steal',
    title: 'With no rebel base, the stolen mineral pays for one beside the rebel',
    expect:
      'There are no rebel bases. The rebel on (4,4), a hex of yours, steals the mineral it makes when the round begins, and pays for a rebel base with it. The rebel base is a unit and a hex holds one unit, so it goes on the first free land hex beside the rebel in hex order, (3,4). The new rebel base has 0 minerals. At the end of the round, the rebel picks (5,4) and moves there.',
    setup(w) {
      own(w, [4, 4], 0);
      unit(w, REBELS, [4, 4], 'rebel');
    },
    act(w) {
      economy.beginFaction(w, 0);
      rebelPicks(w, [[4, 4], [5, 4]]);
      economy.rebelsAct(w);
      return ['Round over.'];
    },
    check(w) {
      must(rebelBaseAt(w, [3, 4]) !== null && rebelBaseAt(w, [3, 4]).coins === 0, 'a rebel base with 0 minerals should stand on (3,4)');
      must(unitsAt(w, [5, 4])[0]?.side === REBELS, 'the rebel should move to (5,4)');
    },
  },
  {
    id: 'rebel-steals-nothing',
    rule: 'Rebels, 1. Steal',
    title: 'A rebel on a hex nobody owns takes nothing',
    expect: 'The rebel on (3,3) stands on a hex nobody owns. A new round begins: (3,3) makes no mineral, so the rebel base on (1,3) stays at 0, and no new rebel base is made.',
    setup(w) {
      rebelBase(w, [1, 3], 0);
      base(w, [5, 3], 0, 0);
      unit(w, REBELS, [3, 3], 'rebel');
    },
    act(w) {
      economy.beginFaction(w, 0);
      return [`Rebel base (1,3) minerals ${rebelBaseAt(w, [1, 3]).coins}`];
    },
    check(w) {
      must(rebelBaseAt(w, [1, 3]).coins === 0, 'the rebel base should still hold 0');
    },
  },
  {
    id: 'rebel-not-onto-base',
    rule: 'Rebels, 2. Move',
    title: 'A rebel never steps onto a mothership: the mothership is a unit',
    expect:
      'Every neighbour of the rebel on (4,3) is below land but (5,3), and your mothership stands there. The mothership is a unit, and a hex holds one unit, so the rebel has nowhere to go and stays on (4,3).',
    setup(w) {
      rebelBase(w, [0, 6], 0);
      unit(w, REBELS, [4, 3], 'rebel');
      for (const p of [[3, 3], [4, 2], [5, 2], [4, 4], [5, 4]]) water(w, p);
      base(w, [5, 3], 0, 0);
    },
    act(w) {
      economy.rebelsAct(w);
      return ['Round over.'];
    },
    check(w) {
      must(unitsAt(w, [4, 3])[0]?.side === REBELS, 'the rebel should stay on (4,3)');
      must(treasury.isBase(w, H([5, 3])), 'the mothership should still stand on (5,3)');
    },
  },
  {
    id: 'rebel-moves',
    rule: 'Rebels, 2. Move',
    title: 'A rebel picks a random hex: a free one beside it, so it moves',
    expect:
      'A rebel picks one hex at random from its own and the six beside it. Here the rebel on (4,3) picks (5,3), which is free land, so it moves there. The far rebel base on (0,6) takes the mineral.',
    setup(w) {
      rebelBase(w, [0, 6], 0);
      unit(w, REBELS, [4, 3], 'rebel');
    },
    act(w) {
      rebelPicks(w, [[4, 3], [5, 3]]);
      economy.rebelsAct(w);
      const r = units(w).find((u) => u.side === REBELS);
      return [`Rebel picks (5,3), now on (${r.hex.q},${r.hex.r})`];
    },
    check(w) {
      must(unitsAt(w, [5, 3])[0]?.side === REBELS, 'the rebel should move to (5,3)');
    },
  },
  {
    id: 'rebel-stays-unowns',
    rule: 'Rebels, 2. Move',
    title: 'A rebel that does not move takes its hex from its owner',
    expect:
      'Two rebels stand on your tiles (3,3) and (4,4). The first picks its own hex, the second picks (5,4), below land. Neither moves, so both hexes lose their owner. Your mothership on (1,3) keeps the rest.',
    setup(w) {
      rebelBase(w, [0, 6], 0);
      base(w, [1, 3], 0, 10);
      for (const p of [[2, 3], [3, 3], [4, 3], [4, 4]]) own(w, p, 0);
      water(w, [5, 4]);
      unit(w, REBELS, [3, 3], 'rebel');
      unit(w, REBELS, [4, 4], 'rebel');
    },
    act(w) {
      rebelPicks(w, [[3, 3], [3, 3]], [[4, 4], [5, 4]]);
      economy.rebelsAct(w);
      return [`(3,3) owner ${ownerOf(w, [3, 3])}, (4,4) owner ${ownerOf(w, [4, 4])}`];
    },
    check(w) {
      must(unitsAt(w, [3, 3])[0]?.side === REBELS && unitsAt(w, [4, 4])[0]?.side === REBELS, 'both rebels should stay');
      must(ownerOf(w, [3, 3]) === null && ownerOf(w, [4, 4]) === null, 'both hexes should lose their owner');
      must(ownerOf(w, [2, 3]) === 0, 'the other tiles stay yours');
    },
  },
  {
    id: 'fenced-by-tower',
    rule: 'Rebels, 2. Move (fenced)',
    title: 'A rebel cannot step onto a hex a unit fences',
    expect: 'The rebel on (4,3) picks (5,3). Your tower on (6,3) fences the hexes it defends, and its defence range 1 covers (5,3), which is yours, so (5,3) is fenced and the rebel stays put.',
    setup(w) {
      rebelBase(w, [0, 6], 0);
      unit(w, REBELS, [4, 3], 'rebel');
      own(w, [5, 3], 0);
      own(w, [6, 3], 0);
      unit(w, 0, [6, 3], 'tower');
    },
    act(w) {
      rebelPicks(w, [[4, 3], [5, 3]]);
      economy.rebelsAct(w);
      return ['Round over.'];
    },
    check(w) {
      must(unitsAt(w, [4, 3])[0]?.side === REBELS, 'the rebel should stay on (4,3)');
      must(unitsAt(w, [5, 3]).length === 0, '(5,3) should stay empty');
    },
  },
  {
    id: 'fenced-by-base',
    rule: 'Rebels, 2. Move (fenced)',
    title: 'A rebel cannot step onto a hex beside a mothership',
    expect: 'As the example above, but your mothership on (6,3) defends (5,3), which is yours, at range 1, so it fences it. The rebel stays put.',
    setup(w) {
      rebelBase(w, [0, 6], 0);
      unit(w, REBELS, [4, 3], 'rebel');
      own(w, [5, 3], 0);
      base(w, [6, 3], 0, 10);
    },
    act(w) {
      rebelPicks(w, [[4, 3], [5, 3]]);
      economy.rebelsAct(w);
      return ['Round over.'];
    },
    check(w) {
      must(unitsAt(w, [4, 3])[0]?.side === REBELS, 'the rebel should stay on (4,3)');
      must(unitsAt(w, [5, 3]).length === 0, '(5,3) should stay empty');
    },
  },
  {
    id: 'fence-only-owned',
    rule: 'Rebels, 2. Move (fenced)',
    title: 'A fence stands only on its owner\'s hexes',
    expect: 'As the tower example, but (5,3) is neutral. The tower defends it, but a fence stands only on hexes its owner holds, so (5,3) is not fenced and the rebel moves there.',
    setup(w) {
      rebelBase(w, [0, 6], 0);
      unit(w, REBELS, [4, 3], 'rebel');
      own(w, [6, 3], 0);
      unit(w, 0, [6, 3], 'tower');
    },
    act(w) {
      rebelPicks(w, [[4, 3], [5, 3]]);
      economy.rebelsAct(w);
      return ['Round over.'];
    },
    check(w) {
      must(unitsAt(w, [5, 3])[0]?.side === REBELS, 'the rebel should move to (5,3)');
    },
  },
  {
    id: 'fenced-by-rebel-base',
    rule: 'Rebels, 2. Move (fenced)',
    title: 'A rebel base is a unit: rebels can\'t step on it, but its fence never traps them',
    expect:
      'A rebel base on (5,3) is a rebel unit, so the rebel on (4,3) that picks (5,3) stays put: a hex holds one unit. Its fence covers only its own hex (range 0) and keeps out every side but the rebels, so the rebel on (2,3) picks (3,3) and moves there.',
    setup(w) {
      rebelBase(w, [0, 6], 0);
      rebelBase(w, [5, 3], 0);
      unit(w, REBELS, [4, 3], 'rebel');
      unit(w, REBELS, [2, 3], 'rebel');
    },
    act(w) {
      rebelPicks(w, [[4, 3], [5, 3]], [[2, 3], [3, 3]]);
      economy.rebelsAct(w);
      return [`Rebel base (5,3) minerals ${rebelBaseAt(w, [5, 3]).coins}`];
    },
    check(w) {
      must(unitsAt(w, [4, 3])[0]?.side === REBELS, 'the rebel should stay on (4,3)');
      must(unitsAt(w, [5, 3]).every((u) => u.tier === 'rebelBase'), 'only the rebel base should stand on (5,3)');
      must(unitsAt(w, [3, 3])[0]?.side === REBELS, 'the other rebel should move to (3,3)');
    },
  },
  {
    id: 'leave-a-fence',
    rule: 'Rebels, 2. Move (fenced)',
    title: 'A rebel already on a fenced hex may leave it',
    expect:
      'The rebel on (5,3) is beside a tower on (6,3) that fences, so it stands on a fenced hex. It picks (4,3), which is not fenced, so it moves there.',
    setup(w) {
      rebelBase(w, [0, 6], 0);
      unit(w, REBELS, [5, 3], 'rebel');
      unit(w, 0, [6, 3], 'tower');
    },
    act(w) {
      rebelPicks(w, [[5, 3], [4, 3]]);
      economy.rebelsAct(w);
      return ['Round over.'];
    },
    check(w) {
      must(unitsAt(w, [4, 3])[0]?.side === REBELS, 'the rebel should move to (4,3)');
    },
  },

  // ---------------------------------------------------------------- Rebels: spawning
  {
    id: 'base-spawns',
    rule: 'Rebels, 3. Spawn',
    title: 'A rebel base with more than 2 minerals spawns a rebel',
    expect: 'The rebel base on (4,3) has 3 minerals. It spends 3 and creates one rebel on a free land hex beside it.',
    setup(w) {
      rebelBase(w, [4, 3], 3);
    },
    act(w) {
      economy.rebelsAct(w);
      return [`Rebel base minerals now ${rebelBaseAt(w, [4, 3]).coins}, rebels ${rebelCount(w)}`];
    },
    check(w) {
      must(rebelBaseAt(w, [4, 3]).coins === 0, 'the rebel base should spend 3 minerals');
      must(rebelCount(w) === 1, 'one rebel should appear');
    },
  },
  {
    id: 'base-needs-coins',
    rule: 'Rebels, 3. Spawn',
    title: 'A rebel base with 2 minerals spawns nothing',
    expect: 'The rebel base on (4,3) has 2 minerals, which is not more than 2. It keeps its minerals and spawns nothing.',
    setup(w) {
      rebelBase(w, [4, 3], 2);
    },
    act(w) {
      economy.rebelsAct(w);
      return [`Rebel base minerals ${rebelBaseAt(w, [4, 3]).coins}, rebels ${rebelCount(w)}`];
    },
    check(w) {
      must(rebelBaseAt(w, [4, 3]).coins === 2, 'the rebel base should keep 2 minerals');
      must(rebelCount(w) === 0, 'no rebel should appear');
    },
  },
  {
    id: 'base-spawns-once',
    rule: 'Rebels, 3. Spawn',
    title: 'A rebel base spawns at most one rebel a round',
    expect: 'The rebel base on (4,3) has 9 minerals. It spawns one rebel, spending 3, and keeps 6.',
    setup(w) {
      rebelBase(w, [4, 3], 9);
    },
    act(w) {
      economy.rebelsAct(w);
      return [`Rebel base minerals ${rebelBaseAt(w, [4, 3]).coins}, rebels ${rebelCount(w)}`];
    },
    check(w) {
      must(rebelBaseAt(w, [4, 3]).coins === 6, `expected 6 minerals, got ${rebelBaseAt(w, [4, 3]).coins}`);
      must(rebelCount(w) === 1, 'only one rebel should appear');
    },
  },

  // ---------------------------------------------------------------- Conquest
  {
    id: 'water-and-mountain-block',
    rule: 'Map and setup',
    title: 'Below land and above land cannot be entered or taken',
    expect: 'The robot on (2,3) moves only onto land, so it is refused onto (3,3), below land, and onto (3,2), above land. Those tiles stay as they are.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      water(w, [3, 3], TERRAIN.BELOW_LAND);
      water(w, [3, 2], TERRAIN.ABOVE_LAND);
      robot(w, 0, [2, 3]);
    },
    act(w) {
      return [
        move(w, [2, 3], [3, 3], ' below land'),
        move(w, [2, 3], [3, 2], ' above land'),
      ];
    },
    check(w) {
      must(ownerOf(w, [3, 3]) === null, 'the hex below land should stay neutral');
      must(ownerOf(w, [3, 2]) === null, 'the hex above land should stay neutral');
      must(unitsAt(w, [2, 3])[0].side === 0, 'the robot should not have moved');
    },
  },
  {
    id: 'move-only-in-province',
    rule: 'Acting',
    title: 'A jump inside the province costs a move, and each hex walked one',
    expect: 'Both robots have 2 moves (how many a robot has comes from its pilot and its legs). The one on (2,3) can walk two hexes, to (4,3), but not three: (5,3) is refused as TooFar. Jumping in its province to (1,2) and walking one on reaches (1,1).',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      own(w, [1, 2], 0);
      robot(w, 0, [2, 3]);
      robot(w, 0, [1, 4]);
      own(w, [1, 4], 0);
      moves(w, [2, 3], 2);
      moves(w, [1, 4], 2);
    },
    act(w) {
      return [move(w, [2, 3], [5, 3]), move(w, [2, 3], [4, 3]), move(w, [1, 4], [1, 1])];
    },
    check(w) {
      must(unitsAt(w, [4, 3])[0]?.side === 0 && unitsAt(w, [5, 3]).length === 0, 'two hexes walked, not three');
      must(unitsAt(w, [1, 1])[0]?.side === 0, 'a jump and one hex walked');
    },
  },
  {
    id: 'acts-once',
    rule: 'Acting',
    title: 'A unit moves once a round',
    expect: 'The robot moves from (2,3) to (3,3). That was its move for the round: moving on to the neutral (4,3), or back to (2,3), is refused as Acted.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      own(w, [3, 3], 0);
      robot(w, 0, [2, 3]);
    },
    act(w) {
      return [move(w, [2, 3], [3, 3]), move(w, [3, 3], [4, 3]), move(w, [3, 3], [2, 3])];
    },
    check(w) {
      must(unitsAt(w, [3, 3]).length === 1, 'the first move should succeed');
      must(unitsAt(w, [4, 3]).length === 0 && unitsAt(w, [2, 3]).length === 0, 'the moves after it should be refused');
    },
  },

  // ---------------------------------------------------------------- One unit a hex, and towers
  {
    id: 'no-upgrade',
    rule: 'Units and Acting',
    title: 'Units never share a hex',
    expect: 'A robot moving onto another of yours is refused as Blocked, and so is one onto the mothership.',
    setup(w) {
      base(w, [1, 1], 0, 100);
      for (let r = 1; r <= 4; r++) for (let c = 1; c <= 4; c++) own(w, [c, r], 0);
      robot(w, 0, [2, 3], 18);
      robot(w, 0, [3, 3], 18);
      unit(w, 0, [2, 4], 'tower');
      robot(w, 0, [2, 1]);
    },
    act(w) {
      return [move(w, [2, 3], [3, 3]), move(w, [2, 1], [1, 1])];
    },
    check(w) {
      for (const p of [[2, 3], [3, 3], [2, 4], [1, 1], [2, 1]]) must(unitsAt(w, p).length === 1, `${p} should keep its unit`);
      must(unitsAt(w, [3, 3])[0].tier === 'robot' && unitsAt(w, [2, 4])[0].tier === 'tower', 'nothing should change tier');
      must(coinsOf(w, [1, 1]) === 100, 'nothing should be paid');
    },
  },
  {
    id: 'tower-fixed',
    rule: 'Units and Acting',
    title: 'A unit that cannot move never moves, and nothing moves onto it',
    expect: 'The tower on (2,3) cannot move, so its move to (3,3) is refused as CantMove. A robot moving onto it from (2,2) is refused as Blocked.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      own(w, [2, 2], 0);
      own(w, [3, 3], 0);
      unit(w, 0, [2, 3], 'tower');
      robot(w, 0, [2, 2]);
    },
    act(w) {
      return [
        move(w, [2, 3], [3, 3]),
        move(w, [2, 2], [2, 3]),
      ];
    },
    check(w) {
      must(unitsAt(w, [2, 3])[0].tier === 'tower', 'the tower should stay on (2,3)');
      must(unitsAt(w, [2, 2])[0].tier === 'robot', 'the robot should stay on (2,2)');
    },
  },

  // ---------------------------------------------------------------- Combat
  {
    id: 'walk-takes-hex',
    rule: 'Combat',
    title: 'A unit walks beyond its province and takes the free hex it stops on',
    expect: 'Your robot jumps to the edge of its province and walks one hex on, onto the neutral (3,3). No one stands there, so it is yours.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      robot(w, 0, [1, 2]);
      own(w, [1, 2], 0);
      moves(w, [1, 2], 2);
    },
    act(w) {
      return [move(w, [1, 2], [3, 3])];
    },
    check(w) {
      must(ownerOf(w, [3, 3]) === 0, '(3,3) should be yours');
      must(unitsAt(w, [3, 3])[0]?.side === 0, 'your unit should stand on (3,3)');
    },
  },
  {
    id: 'strike-in-reach',
    rule: 'Combat',
    title: 'Every armed robot strikes an enemy in its reach, and the damage stays',
    expect: 'Your level 8 robot on (3,3) and the rival level 1 robot on (4,3) stand side by side: each strikes the other, in the order of their initiative. What they take off each other\'s hull, and the parts they break, stay until they are repaired.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      for (const p of [[2, 3], [3, 3]]) own(w, p, 0);
      robot(w, 0, [3, 3], 8);
      base(w, [7, 3], 1, 10);
      for (const p of [[4, 3], [5, 3], [6, 3]]) own(w, p, 1);
      robot(w, 1, [4, 3]);
    },
    act: fight,
    check(w) {
      const r = robotAt(w, [4, 3]);
      must(!r || r.taken > 0 || Object.values(r.parts).some((n) => n > 0) || r.stun > 0 || r.wounds > 0, 'the rival robot should keep what it took');
    },
  },
  {
    id: 'out-of-the-fight',
    rule: 'Combat',
    title: 'A robot whose hull is gone is out: it leaves the map, and its minerals go to whoever put it out',
    expect: 'The rival robot on (4,3) has 1 point of hull left. Your level 8 robot puts it out (unless it misses): it leaves the map with its pilot, and its 5 minerals are your robot\'s.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      for (const p of [[2, 3], [3, 3]]) own(w, p, 0);
      robot(w, 0, [3, 3], 8);
      base(w, [7, 3], 1, 10);
      for (const p of [[4, 3], [5, 3], [6, 3]]) own(w, p, 1);
      robot(w, 1, [4, 3]);
      damage(w, [4, 3], robotAt(w, [4, 3]).build.hull - 1);
      setCoins(w, [4, 3], 5);
    },
    act: fight,
    check(w) {
      must(unitsAt(w, [4, 3]).length === 0, 'the rival robot should be out');
      must(unitsAt(w, [3, 3])[0].coins >= 5, 'its minerals should be yours');
    },
  },
  {
    id: 'repaired-at-base',
    rule: 'Combat',
    title: 'A robot beside its mothership that did not fight is repaired at the start of the round',
    expect: 'Your robot on (2,3), beside your mothership, has lost hull and has a broken arm. No one fights it, so at the start of your next round it is whole again.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      for (const p of [[2, 3], [3, 3]]) own(w, p, 0);
      robot(w, 0, [2, 3]);
      damage(w, [2, 3], 10, { armL: 3 });
    },
    act(w) {
      w.resource('Turn').round += 1;
      economy.beginFaction(w, 0);
      return ['A new round begins'];
    },
    check(w) {
      const r = robotAt(w, [2, 3]);
      must(r.taken === 0 && r.parts.armL === 0, 'the robot should be whole');
    },
  },
  {
    id: 'contested-hex',
    rule: 'Combat',
    title: 'Two sides that both stand on a hex share it, contested',
    expect: 'Your level 18 robot walks onto the neutral (4,3) and takes it; the rival level 18 robot walks in after it and stops there. They strike each other, but a round does not put either out: both stand, and the hex is contested, earning nothing.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      for (const p of [[2, 3], [3, 3]]) own(w, p, 0);
      robot(w, 0, [3, 3], 18);
      base(w, [7, 3], 1, 10);
      for (const p of [[5, 3], [6, 3]]) own(w, p, 1);
      robot(w, 1, [5, 3], 18);
    },
    act(w) {
      const log = [move(w, [3, 3], [4, 3])];
      log.push(move(w, [5, 3], [4, 3]));
      return [...log, ...fight(w)];
    },
    check(w) {
      must(unitsAt(w, [4, 3]).length === 2, 'both robots stand on (4,3)');
      must(isContested(w, H([4, 3])), 'the hex is contested');
    },
  },

  // ---------------------------------------------------------------- Deploying
  {
    id: 'deploy',
    rule: 'Deploying',
    title: 'Deploy a robot and place it in the province',
    expect: 'The mothership (1,3) has 10 minerals. The robot in your pool costs 8 and is placed on (2,3), which is in the province. 2 minerals are left.',
    setup(w) {
      pool(w);
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
    },
    act(w) {
      return [deploy(w, [1, 3], [2, 3])];
    },
    check(w) {
      must(unitsAt(w, [2, 3])[0]?.tier === 'robot', 'a robot should appear on (2,3)');
      must(coinsOf(w, [1, 3]) === 2, 'the mothership should pay 8');
    },
  },
  {
    id: 'deploy-too-expensive',
    rule: 'Deploying',
    title: 'A mothership cannot deploy what the province cannot pay for',
    expect: 'The mothership has 7 minerals and the robot costs 8, so the order is refused as Cannot.',
    setup(w) {
      pool(w);
      base(w, [1, 3], 0, 7);
      own(w, [2, 3], 0);
    },
    act(w) {
      return [deploy(w, [1, 3], [2, 3])];
    },
    check(w) {
      must(unitsAt(w, [2, 3]).length === 0, 'nothing should be deployed');
      must(coinsOf(w, [1, 3]) === 7, 'the minerals should be untouched');
    },
  },
  {
    id: 'deploy-onto-own',
    rule: 'Deploying',
    title: 'A unit cannot be deployed onto one of yours',
    expect: 'Your robot stands on (2,3). Deploying a robot there is refused as Occupied, and nothing is paid.',
    setup(w) {
      pool(w);
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      robot(w, 0, [2, 3]);
    },
    act(w) {
      return [deploy(w, [1, 3], [2, 3])];
    },
    check(w) {
      must(unitsAt(w, [2, 3]).length === 1 && unitsAt(w, [2, 3])[0].tier === 'robot', 'the robot should stand alone');
      must(coinsOf(w, [1, 3]) === 10, 'the mothership should keep its 10');
    },
  },
  {
    id: 'deploy-onto-neutral',
    rule: 'Deploying',
    title: 'A deployed unit can be placed on a neutral hex in its reach, and takes it',
    expect: 'The province is (1,3) and (2,3). The neutral hex (3,3) is next to it, so a robot deployed there conquers it: (3,3) becomes yours, and the robot has used its action.',
    setup(w) {
      pool(w);
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
    },
    act(w) {
      return [deploy(w, [1, 3], [3, 3])];
    },
    check(w) {
      const u = unitsAt(w, [3, 3])[0];
      must(u?.tier === 'robot', 'a robot should appear on (3,3)');
      must(u?.acted, 'it should have used its action');
      must(ownerOf(w, [3, 3]) === 0, '(3,3) should be yours');
      must(coinsOf(w, [1, 3]) === 2, 'the mothership should pay 8');
    },
  },
  {
    id: 'deploy-onto-rival',
    rule: 'Deploying',
    title: 'A deployed unit can be placed on a rival hex in its reach, and takes it',
    expect: 'Faction 1 holds (3,3), one hex beyond your province, with no unit on it. A robot deployed onto (3,3) lands there and takes it.',
    setup(w) {
      pool(w);
      base(w, [1, 3], 0, 20);
      own(w, [2, 3], 0);
      base(w, [5, 3], 1, 0);
      own(w, [3, 3], 1);
      own(w, [4, 3], 1);
    },
    act(w) {
      return [deploy(w, [1, 3], [3, 3])];
    },
    check(w) {
      must(unitsAt(w, [3, 3])[0]?.tier === 'robot', 'a robot should appear on (3,3)');
      must(ownerOf(w, [3, 3]) === 0, '(3,3) should be yours');
    },
  },
  {
    id: 'deploy-outside-province',
    rule: 'Deploying',
    title: 'A unit cannot be deployed out of its reach of the province',
    expect: 'The neutral hex (4,3) is two hexes from the province and a robot walks one, so the order is refused as TooFar.',
    setup(w) {
      pool(w);
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
    },
    act(w) {
      return [deploy(w, [1, 3], [4, 3])];
    },
    check(w) {
      must(unitsAt(w, [4, 3]).length === 0, 'nothing should be deployed');
    },
  },

  // ---------------------------------------------------------------- Winning
  {
    id: 'win',
    rule: 'Goal',
    title: 'You win when no rival has a unit left',
    expect: 'Your mothership is the only unit on the map. The rival still holds (5,3) and (6,3), but has no unit there, so the outcome is won.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      for (const p of [[5, 3], [6, 3]]) own(w, p, 1);
    },
    act(w) {
      return [`Outcome: ${outcome(w)}`];
    },
    check(w) {
      must(outcome(w) === 'won', `expected won, got ${outcome(w)}`);
    },
  },
  {
    id: 'lose',
    rule: 'Goal',
    title: 'You lose when you have no units',
    expect: 'The rival mothership on (5,3) stands. You still hold (1,3) and (2,3), but have no unit there, so the outcome is lost.',
    setup(w) {
      base(w, [5, 3], 1, 10);
      for (const p of [[1, 3], [2, 3]]) own(w, p, 0);
    },
    act(w) {
      return [`Outcome: ${outcome(w)}`];
    },
    check(w) {
      must(outcome(w) === 'lost', `expected lost, got ${outcome(w)}`);
    },
  },
  {
    id: 'no-base-still-playing',
    rule: 'Goal',
    title: 'A rival with no mothership but a unit is still in the game',
    expect: 'The rival has lost its mothership, but its robot on (5,3) stands on its own land, so the game goes on.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      for (const p of [[5, 3], [6, 3]]) own(w, p, 1);
      robot(w, 1, [5, 3]);
    },
    act(w) {
      return [`Outcome: ${outcome(w)}`];
    },
    check(w) {
      must(outcome(w) === 'ongoing', `expected ongoing, got ${outcome(w)}`);
    },
  },
  {
    id: 'draw',
    rule: 'Goal',
    title: 'Past round 100 with no winner is a draw',
    expect: 'Both sides still hold a mothership and the round is 101, so the outcome is a draw.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      base(w, [5, 3], 1, 10);
      w.setResource('Turn', planningTurn(101));
    },
    act(w) {
      return [`Outcome: ${outcome(w)}`];
    },
    check(w) {
      must(outcome(w) === 'draw', `expected draw, got ${outcome(w)}`);
    },
  },
];

/** An example's map as set up, before its rule runs. */
export function exampleWorld(example) {
  const w = blankWorld();
  example.setup(w);
  // A hex holds one unit, the base included: a map that breaks this shows something the game cannot.
  const seen = new Set();
  for (const u of units(w)) {
    const k = `${u.hex.q},${u.hex.r}`;
    if (seen.has(k)) throw new Error(`${example.id}: two units on one hex (${k})`);
    seen.add(k);
  }
  // A rebel can't step into a fence, so a map that starts with one inside a fence shows something
  // the rebels could not have done.
  for (const u of units(w)) {
    if (u.side === REBELS && u.canMove.length > 0 && territory.isFenced(w, u.hex, REBELS)) {
      throw new Error(`${example.id}: a rebel starts inside a fence (${u.hex.q},${u.hex.r})`);
    }
  }
  return w;
}

/**
 * Builds an example's map twice: `before` as set up, and `world` after its rule runs, with the
 * log lines the run wrote. Setting up is deterministic, so the two start the same.
 */
export function runExample(example) {
  const before = exampleWorld(example);
  const world = exampleWorld(example);
  const log = example.act ? example.act(world) : [];
  return { before, world, log };
}
