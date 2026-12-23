// Sample maps: one small hand-built battlefield for each rule in RULES.md. Each example
// sets up a few hexes, runs the rule, and checks the result. rules.html draws each one,
// before and after, with the game's own map views.

import { fromOffset, toOffset, sameHex } from '../core/hex.js';

/** A hex as the examples name it, [col, row]. */
const offsetOf = (h) => [toOffset(h).col, toOffset(h).row];
import { openWorld, outcome } from './world.js';
import { carryOut, planningTurn } from './orders.js';
import { snapshot, unitSnapshot, spawnUnit, spawnBase, spawnHauntedBase, isContested } from './rules.js';
import { sync, named } from './robots.js';
import { ROBOTS, man } from '../combat/robots.js';
import { attackPhase, damagePhase } from './combat.js';
import { zombiesAct } from './zombies.js';
import { CommandError } from './errors.js';
import * as territory from './territory.js';
import * as treasury from './treasury.js';
import * as economy from './economy.js';
import { ZOMBIES, FACTIONS } from './constants.js';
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
const unitIdAt = (w, p) => {
  const u = unitsAt(w, p)[0];
  if (!u) throw new Error(`no unit at ${p}`);
  return u.entity;
};
const ownerOf = (w, p) => territory.ownerAt(w, H(p));
// The coins of the province holding the hex: every unit of its side in it holds some.
const coinsOf = (w, p) => treasury.treasuryOf(w, territory.provinceOf(w, H(p)));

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
    id: 'unit-with-no-mothership',
    rule: 'Income, upkeep and supply',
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
