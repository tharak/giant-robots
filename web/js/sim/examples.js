// Sample maps: one small hand-built battlefield for each rule in RULES.md. Each example
// sets up a few hexes, runs the rule, and checks the result. rules.html draws each one,
// before and after, with the game's own map views.

import { fromOffset, toOffset, sameHex } from '../core/hex.js';

/** A hex as the examples name it, [col, row]. */
const offsetOf = (h) => [toOffset(h).col, toOffset(h).row];
import { openWorld, outcome, applyCommand } from './world.js';
import { carryOut, newRound } from './round.js';
import { robotKey } from './initiative.js';
import { dealPools, reserves } from './roster.js';
import { snapshot, spawnUnit, spawnBase, spawnHauntedBase, checkMove } from './rules.js';
import { sync, named, wreck, setEnergy } from './robots.js';
import { plainSuit } from '../combat/suits.js';
import { refit } from '../combat/hangar.js';
import { standoff } from './combat.js';
import { zombiesAct } from './zombies.js';
import { CommandError } from './errors.js';
import * as territory from './territory.js';
import * as treasury from './treasury.js';
import * as economy from './economy.js';
import { ZOMBIES, FACTIONS, SCAVENGERS } from './constants.js';
import { TERRAIN } from '../map/mapgen.js';
import { GROUNDS } from '../map/ground.js';
import { stealth } from './vision.js';
import { percentile, hiding } from '../combat/percentile.js';
import { CONDITIONS } from '../combat/robots.js';
import { salvage } from './salvage.js';
import { scavengerActs } from './scavengers.js';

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
/** Makes the ground of `p` `ground` (map/ground.js). */
function lay(w, p, ground) {
  Object.assign(w.get(tileOf(w, p), 'TileTerrain'), { terrain: GROUNDS[ground].terrain, ground });
}
function base(w, p, owner, coins) {
  own(w, p, owner);
  spawnBase(w, owner, H(p), coins);
}
function unit(w, side, p, tier) {
  return spawnUnit(w, side, H(p), tier);
}
/** A plain level 1 robot with no parts: 3 moves, 6 energy a round out of a core of 30. */
const plainRobot = () => named(plainSuit('Taurus'));
/** `spec` with a relay on its chest. */
const withRelay = (spec) => ({ ...spec, attachments: [...spec.attachments, { kind: 'relay', bonus: 0, on: 'onChest' }] });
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
/** The robots on `from` take their turns in this order, the first with the higher initiative: each walks to its `to`, and its turn ends. Returns log lines. */
function inTurn(w, ...walks) {
  const order = walks.map(([from]) => robotKey(w, unitIdAt(w, from)));
  w.setResource('Initiative', { order, rolls: Object.fromEntries(order.map((k, i) => [k, 20 - i])) });
  return walks.map(([from, to]) => {
    const unit = unitIdAt(w, from);
    const { side } = w.get(unit, 'Side');
    applyCommand(w, { type: 'Step' });
    const said = attempt(w, `${at(from)} -> ${at(to)}`, { type: 'Move', side, unit, to: H(to) }, applyCommand);
    if (w.resource('Turn').now) applyCommand(w, { type: 'Pass', side, unit });
    return said;
  });
}
/** Deploys the robot of your pool from the mothership on `from`, on `to`. */
function deploy(w, from, to) {
  return attempt(w, `Deploy a robot at ${at(to)}`, { type: 'Deploy', side: 0, from: H(from), at: H(to), recruit: 'one' });
}

function must(ok, message) {
  if (!ok) throw new Error(message);
}

/** Every armed robot strikes, by initiative (combat.js standoff). Returns log lines. */
const fight = (w) =>
  standoff(w)
    .filter((e) => e.type === 'Fought' || e.type === 'Defeated')
    .map((e) => (e.type === 'Fought' ? e.text : `${at(offsetOf(e.hex))} is out`));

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

/** Carries out the command `cmd`, by default whoever's turn it is, and reports ok or the refusal code, without throwing on refusal. */
function attempt(w, label, cmd, carry = carryOut) {
  try {
    const short = carry(w, cmd).find((e) => e.type === 'Stopped');
    return `${label}: ${short ? `stops on ${at(offsetOf(short.to))}` : 'ok'}`;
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
    title: 'A parasite stopped by a fence on its way to a unit starts to climb',
    expect:
      'Your tower on (3,3) fences the hexes around it, and resists parasites. Every hex the parasite on (2,3) could step to without crossing the fence leads no nearer to your mothership, the nearest unit it can take, so it stays, and starts to climb.',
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
    title: 'A nest of the parasites turns a hex beside it each round',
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
    id: 'infested-mothership',
    rule: 'Parasites',
    title: 'A mothership the parasites take gives them the robots of its side, one a round',
    expect: 'The mothership on (3,3), just infested, was yours. Of your pool one robot is still inside, and one is out on (7,3). The first round the one inside comes out, a host. The next, the one on (7,3) turns, however far it is.',
    setup(w) {
      pool(w);
      spawnHauntedBase(w, H([3, 3]), 0, 0);
      own(w, [7, 3], 0);
      robot(w, 0, [7, 3]);
    },
    act(w) {
      return [1, 2].flatMap(() => zombiesAct(w).map((e) => `A robot turns on ${at(offsetOf(e.hex))}`));
    },
    check(w) {
      must(units(w).filter((u) => u.tier === 'host').length === 2, 'both robots should be hosts');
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

  // ---------------------------------------------------------------- Income and energy
  {
    id: 'income',
    rule: 'Income and energy',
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
    id: 'energy-made',
    rule: 'Income and energy',
    title: 'The mothership turns minerals into energy for the robots it reaches',
    expect: 'Your province goes from 10 minerals to 14. The robot on (2,2) uses 6 energy a round out of a core of 30, which leaves it 24: a mineral makes 1 energy, so the mothership spends 6 to fill it again, and keeps 8.',
    setup(w) {
      base(w, [2, 3], 0, 10);
      for (const p of [[3, 3], [2, 2], [3, 2]]) own(w, p, 0);
      robot(w, 0, [2, 2]);
    },
    act(w) {
      economy.beginFaction(w, 0);
      return [`Mothership minerals now ${coinsOf(w, [2, 3])}; the robot holds ${unitsAt(w, [2, 2])[0].energy} of ${unitsAt(w, [2, 2])[0].store} energy`];
    },
    check(w) {
      must(coinsOf(w, [2, 3]) === 8, `expected 8 minerals, got ${coinsOf(w, [2, 3])}`);
      must(unitsAt(w, [2, 2])[0].energy === 30, `expected 30 energy, got ${unitsAt(w, [2, 2])[0].energy}`);
    },
  },
  {
    id: 'energy-runs-out',
    rule: 'Income and energy',
    title: 'Too far from the mothership a robot runs on its core, and is off when it is empty',
    expect:
      'Energy goes 5 hexes. Your province is (1,3)-(8,3): the robot on (6,3) is 5 from the mothership and gets some, the one on (7,3) is 6 away and gets none. Its core lasts 5 rounds of 6 energy. Empty, it is off: it neither moves nor attacks, but it stays yours.',
    setup(w) {
      base(w, [1, 3], 0, 20);
      for (let c = 2; c <= 8; c++) own(w, [c, 3], 0);
      robot(w, 0, [6, 3]);
      robot(w, 0, [7, 3]);
    },
    act(w) {
      const lines = [];
      for (let round = 1; round <= 5; round++) {
        economy.beginFaction(w, 0);
        lines.push(`Round ${round}: energy on (6,3) ${unitsAt(w, [6, 3])[0].energy}, on (7,3) ${unitsAt(w, [7, 3])[0].energy}`);
      }
      return [...lines, move(w, [7, 3], [8, 3])];
    },
    check(w) {
      const [near] = unitsAt(w, [6, 3]);
      const [far] = unitsAt(w, [7, 3]);
      must(near.energy > 15 && !near.off, 'the nearer robot is fed');
      must(far.off && !far.armed && far.side === 0, 'the further is off, and yours');
      must(unitsAt(w, [8, 3]).length === 0, 'it should not move');
    },
  },
  {
    id: 'energy-relay',
    rule: 'Income and energy',
    title: 'A relay sends the energy on',
    expect: 'As before, but the robot on (6,3) carries a relay. The mothership reaches it, and it sends the energy on another 5 hexes: the robot on (7,3) is fed too.',
    setup(w) {
      base(w, [1, 3], 0, 20);
      for (let c = 2; c <= 8; c++) own(w, [c, 3], 0);
      spawnUnit(w, 0, H([6, 3]), 'robot', false, 0, { spec: withRelay(plainRobot()) });
      robot(w, 0, [7, 3]);
    },
    act(w) {
      for (let round = 1; round <= 5; round++) economy.beginFaction(w, 0);
      return [`After 5 rounds the robot on (7,3) holds ${unitsAt(w, [7, 3])[0].energy} energy`];
    },
    check(w) {
      must(unitsAt(w, [7, 3])[0].energy > 15, 'the robot past the relay should be fed');
    },
  },

  // ---------------------------------------------------------------- Coins on units
  {
    id: 'coin-to-nearest-unit',
    rule: 'Income and energy',
    title: "Each hex makes a mineral, collected by the nearest unit that reaches it; a mineral no unit collects is gone",
    expect:
      'Your province is (1,3)-(5,3), with the mothership (reach 1) on (1,3) and a tower (reach 1) on (3,3). Each hex makes a mineral. The mothership collects (1,3). (2,3) is 1 from both, and goes to the one first in hex order, the mothership; the tower collects (3,3) and (4,3). It used 4 energy, which takes 4 minerals to make again, taken from what the units nearest it hold: its own 2, then 2 of those on the mothership. (5,3) is out of every unit\'s reach, so its mineral is gone after the upkeep: no hex holds a mineral while units move. The mothership goes from 10 to 12 and back to 10, the tower stays at 0.',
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
      must(unitsAt(w, [1, 3])[0].coins === 10, `the mothership should hold 10, got ${unitsAt(w, [1, 3])[0].coins}`);
      must(unitsAt(w, [3, 3])[0].coins === 0, `the tower should hold 0, got ${unitsAt(w, [3, 3])[0].coins}`);
      must(treasury.hexCoinsAt(w, H([5, 3])) === 0, 'the mineral of (5,3) should be gone');
      must(treasury.hexCoinsAt(w, H([2, 3])) === 0, 'the collected hexes should be empty');
    },
  },
  {
    id: 'no-mothership-no-energy',
    rule: 'Income and energy',
    title: 'A province with no mothership makes no energy',
    expect: 'The robot on (5,3) is in a province of 3 tiles with no mothership. It collects their 3 minerals and holds them, but nothing there turns them into energy: its core goes from 30 to 24.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      for (const p of [[4, 3], [5, 3], [6, 3]]) own(w, p, 0);
      robot(w, 0, [5, 3]);
    },
    act(w) {
      economy.beginFaction(w, 0);
      return ['A new round begins.', `The robot holds ${unitsAt(w, [5, 3])[0].coins} minerals and ${unitsAt(w, [5, 3])[0].energy} energy`];
    },
    check(w) {
      const [u] = unitsAt(w, [5, 3]);
      must(u.side === 0 && u.coins === 3, `it should hold 3 minerals, got ${u.coins}`);
      must(u.energy === 24, `it should hold 24 energy, got ${u.energy}`);
      must(!treasury.isCutOff(w, H([5, 3])), 'its province is not cut off');
    },
  },

  // ---------------------------------------------------------------- Conquest
  {
    id: 'hard-ground',
    rule: 'Acting',
    title: 'Going above or below land takes a roll',
    expect: "(3,3) is water and (3,2) a mountain. Every robot may try them: an open-ended d100 and the pilot's Swimming or Flying/Gliding, Climbing or Scaling, and 30, past 100. One that slips stops before the hex, its move spent. No one owns such a hex.",
    setup(w) {
      base(w, [1, 3], 0, 10);
      for (const p of [[2, 3], [2, 2]]) own(w, p, 0);
      lay(w, [3, 3], 'water');
      lay(w, [3, 2], 'mountains');
      robot(w, 0, [2, 3]);
      robot(w, 0, [2, 2]);
    },
    act(w) {
      return [[[2, 3], [3, 3]], [[2, 2], [3, 2]]].map(([from, to]) => move(w, from, to, `, ${Math.round(100 * checkMove(w, unitIdAt(w, from), H(to)).chance)}% likely`));
    },
    check(w) {
      for (const [from, to] of [[[2, 3], [3, 3]], [[2, 2], [3, 2]]]) must(unitsAt(w, from).length + unitsAt(w, to).length === 1 && [...unitsAt(w, from), ...unitsAt(w, to)][0].acted, 'it stands on one of the two, its move spent');
      must(ownerOf(w, [3, 3]) === null && ownerOf(w, [3, 2]) === null, 'the hexes stay no one\'s');
    },
  },
  {
    id: 'runs',
    rule: 'Acting',
    title: 'A robot runs as far as its moves go, and may sprint 2 hexes further',
    expect: 'The robot on (2,3) has 2 moves (how many a robot has comes from its pilot and its legs). It runs to (4,3) for sure. (6,3) is 4 hexes away: it gets there only if its sprint comes off, and else stops on (4,3). (7,3) is refused as TooFar.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      robot(w, 0, [2, 3]);
      moves(w, [2, 3], 2);
    },
    act(w) {
      return [move(w, [2, 3], [7, 3]), move(w, [2, 3], [6, 3], `, ${Math.round(100 * checkMove(w, unitIdAt(w, [2, 3]), H([6, 3])).chance)}% likely`)];
    },
    check(w) {
      must(unitsAt(w, [6, 3]).length + unitsAt(w, [4, 3]).length === 1, 'it should sprint to (6,3), or stop on (4,3)');
      must(ownerOf(w, [3, 3]) === 0 && ownerOf(w, [4, 3]) === 0, 'the hexes it ran through should be yours');
    },
  },
  {
    id: 'forest',
    rule: 'Acting',
    title: 'A forest slows a robot, and hides what is behind it',
    expect: '(3,3) is a forest. It costs the robot on (2,3) 2 of its 3 moves, for its pilot is no good at Stalking, so it gets to (4,3) and no further. No one sees or shoots through it.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      for (const p of [[3, 3], [3, 2], [3, 4], [2, 2], [2, 4]]) lay(w, p, 'forest');
      robot(w, 0, [2, 3]);
      Object.assign(w.get(unitIdAt(w, [2, 3]), 'Move'), { amount: 3, sprint: 0 });
    },
    act(w) {
      return [move(w, [2, 3], [5, 3]), move(w, [2, 3], [4, 3])];
    },
    check(w) {
      must(unitsAt(w, [4, 3])[0]?.side === 0, 'it should reach (4,3)');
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
    id: 'one-unit-a-hex',
    rule: 'Units and Acting',
    title: 'A hex holds one unit, and units walk round each other',
    expect: 'A robot moving onto another of yours is refused as Blocked, and so is one onto the mothership. The robot on (2,3) goes to (4,3) round the one on (3,3), 3 hexes in place of 2.',
    setup(w) {
      base(w, [1, 1], 0, 100);
      for (let r = 1; r <= 4; r++) for (let c = 1; c <= 4; c++) own(w, [c, r], 0);
      robot(w, 0, [2, 3]);
      robot(w, 0, [3, 3]);
      robot(w, 0, [2, 1]);
      moves(w, [2, 3], 3);
    },
    act(w) {
      return [move(w, [2, 3], [3, 3]), move(w, [2, 1], [1, 1]), move(w, [2, 3], [4, 3])];
    },
    check(w) {
      for (const p of [[3, 3], [1, 1], [2, 1], [4, 3]]) must(unitsAt(w, p).length === 1, `${p} should hold one unit`);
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
    rule: 'Acting',
    title: 'A unit takes every hex it walks through',
    expect: 'Your robot walks out of its province, through (3,3) and onto (4,3). Both were neutral, and are yours.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      robot(w, 0, [2, 3]);
    },
    act(w) {
      return [move(w, [2, 3], [4, 3])];
    },
    check(w) {
      must(ownerOf(w, [3, 3]) === 0 && ownerOf(w, [4, 3]) === 0, '(3,3) and (4,3) should be yours');
      must(unitsAt(w, [4, 3])[0]?.side === 0, 'your unit should stand on (4,3)');
    },
  },
  {
    id: 'strike-in-reach',
    rule: 'Combat',
    title: 'A robot strikes an enemy in its reach in its turn, and the damage stays',
    expect: 'Your level 8 robot on (3,3) and the rival level 1 robot on (4,3) stand side by side: each strikes the other in its own turn, the one of higher initiative first. What they take off each other\'s hull, and the parts they break, stay until they are repaired.',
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
      must(!unitsAt(w, [4, 3])[0] || robotAt(w, [4, 3]).wreck, 'the rival robot should be out');
      must(unitsAt(w, [3, 3])[0].coins >= 5, 'its minerals should be yours');
    },
  },
  {
    id: 'repaired-at-base',
    rule: 'Combat',
    title: 'A mothership repairs the robots beside it a step a round, for energy',
    expect: 'Your robot on (2,3), beside your mothership, has lost all but a few points of its hull and has a broken arm. Each round your mothership has a quiet one, it spends 2 minerals to give it a quarter of its hull back and to mend its arm a step.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      for (const p of [[2, 3], [3, 3]]) own(w, p, 0);
      robot(w, 0, [2, 3]);
      damage(w, [2, 3], robotAt(w, [2, 3]).build.hull - 5, { armL: 3 });
    },
    act(w) {
      const { most } = percentile.health(robotAt(w, [2, 3]));
      return [1, 2].map(() => {
        w.resource('Turn').round += 1;
        economy.beginFaction(w, 0);
        return `A new round begins: hull ${percentile.health(robotAt(w, [2, 3])).left} of ${most}, left arm ${CONDITIONS[robotAt(w, [2, 3]).parts.armL]}`;
      });
    },
    check(w) {
      const r = robotAt(w, [2, 3]);
      must(r.parts.armL === 1 && percentile.health(r).left > r.build.hull / 2 && r.taken > 0, 'the robot should be half repaired');
    },
  },
  {
    id: 'meet',
    rule: 'Acting',
    title: 'Units take their turns one at a time: the one of higher initiative goes first',
    expect: "Your robot and the rival's both want (4,3). Yours rolled the higher initiative, so it has its turn first and takes the hex. When the rival's has its turn the hex is taken: its walk is refused as Blocked, and stays where it is.",
    setup(w) {
      base(w, [1, 3], 0, 10);
      for (const p of [[2, 3], [3, 3]]) own(w, p, 0);
      robot(w, 0, [3, 3]);
      base(w, [7, 3], 1, 10);
      for (const p of [[5, 3], [6, 3]]) own(w, p, 1);
      robot(w, 1, [5, 3]);
    },
    act(w) {
      return inTurn(w, [[3, 3], [4, 3]], [[5, 3], [4, 3]]);
    },
    check(w) {
      must(unitsAt(w, [4, 3])[0]?.side === 0, 'your robot stands on (4,3)');
      must(unitsAt(w, [5, 3]).length === 1, 'the rival\'s stands where it was');
      must(ownerOf(w, [4, 3]) === 0, 'the hex is yours');
    },
  },
  {
    id: 'shot-hits-the-first',
    rule: 'Combat',
    title: 'A shot hits the first robot on its line',
    expect: 'The rifle on (1,3) reaches 8 hexes. Two rival robots stand on its line, on (4,3) and (6,3): it can only take aim at the first. If it misses, the shot flies on and goes for the second; if it hits, or is parried, it stops.',
    setup(w) {
      own(w, [1, 3], 0);
      const id = spawnUnit(w, 0, H([1, 3]), 'robot', false, 0, { spec: named(plainSuit('Sagittarius')) });
      w.get(id, 'Robot').build.weapons.rifle = 120;
      for (const p of [[4, 3], [6, 3]]) {
        own(w, p, 1);
        robot(w, 1, p);
      }
    },
    act(w) {
      return fight(w);
    },
    check(w) {
      must(robotAt(w, [6, 3])?.taken === 0, 'the second robot should not be hit');
      must(!robotAt(w, [4, 3]) || robotAt(w, [4, 3]).taken > 0, 'the first should be');
    },
  },
  // ---------------------------------------------------------------- Wrecks
  {
    id: 'repair-arm',
    rule: 'Wrecks and salvage',
    title: 'A robot with a repair arm brings a wreck back, for its own energy',
    expect: 'Your robot on (3,3) is a wreck. The one on (2,3) beside it has a repair arm. Each quiet round it spends 2 energy to give the wreck a share of its hull back. With half of it, the pilot gets back in.',
    setup(w) {
      base(w, [1, 3], 0, 20);
      for (const p of [[2, 3], [3, 3]]) own(w, p, 0);
      const spec = plainRobot();
      spawnUnit(w, 0, H([2, 3]), 'robot', false, 0, { spec: { ...spec, attachments: [...spec.attachments, { kind: 'repair', bonus: 0, on: 'onChest' }] } });
      robot(w, 0, [3, 3]);
      damage(w, [3, 3], robotAt(w, [3, 3]).build.hull);
      wreck(w, unitIdAt(w, [3, 3]));
    },
    act(w) {
      const lines = [];
      for (let i = 0; i < 4 && robotAt(w, [3, 3]).wreck; i++) {
        w.resource('Turn').round += 1;
        economy.beginFaction(w, 0);
        lines.push(`A new round begins: hull ${percentile.health(robotAt(w, [3, 3])).left} of ${robotAt(w, [3, 3]).build.hull}${robotAt(w, [3, 3]).wreck ? '' : ', and it works again'}`);
      }
      return lines;
    },
    check(w) {
      must(!robotAt(w, [3, 3]).wreck, 'the wreck should work again');
    },
  },
  {
    id: 'parts-found',
    rule: 'Wrecks and salvage',
    title: 'A robot that stops on a wreck puts on the parts it has free slots for',
    expect: "The rival's robot on (4,3) is a wreck. Yours has no head, and nothing on its back. It stops there and puts on the head and the cargo pack. The chest stays on the wreck: yours has one.",
    setup(w) {
      base(w, [1, 3], 0, 20);
      own(w, [3, 3], 0);
      const part = (slot, make) => ({ slot, bonus: 10, kind: null, make });
      spawnUnit(w, 0, H([3, 3]), 'robot', false, 0, { spec: named(refit(plainRobot(), { head: null })) });
      spawnUnit(w, 1, H([4, 3]), 'robot', false, 0, { spec: named(refit(plainSuit('Leo'), { head: part('head', 'Leo'), chest: part('chest', 'Leo'), onBack: { slot: 'attachment', bonus: 0, kind: 'cargo', make: null } })) });
      wreck(w, unitIdAt(w, [4, 3]));
    },
    act(w) {
      const events = carryOut(w, { type: 'Move', side: 0, unit: unitIdAt(w, [3, 3]), to: H([4, 3]) });
      return events.filter((e) => e.type === 'PickedUp').map((e) => `Your robot puts on ${e.parts.join(', ')}`);
    },
    check(w) {
      const { makes, attachments } = unitsAt(w, [4, 3]).find((u) => u.side === 0).robot.spec;
      must(makes.head === 'Leo', 'your robot should have the head');
      must(attachments.some((a) => a.kind === 'cargo'), 'your robot should have the cargo pack');
      must(makes.chest === 'Taurus', 'your robot should keep its own chest');
    },
  },
  {
    id: 'taken',
    rule: 'Wrecks and salvage',
    title: 'A robot that is off, with no working one of its side beside it, is taken',
    expect: "Two rival robots are off. The one on (4,2) stands alone beside yours on (3,2): at the end of the round it is yours, with a new pilot. The one on (4,5) has one of its own on (5,5) to guard it, and stays the rival's.",
    setup(w) {
      base(w, [1, 3], 0, 10);
      base(w, [7, 3], 1, 10);
      for (const p of [[3, 2], [3, 5]]) { own(w, p, 0); robot(w, 0, p); }
      for (const p of [[4, 2], [4, 5], [5, 5]]) { own(w, p, 1); robot(w, 1, p); }
      for (const p of [[4, 2], [4, 5]]) setEnergy(w, unitIdAt(w, p), 0);
    },
    act(w) {
      return salvage(w).map((e) => `${at(offsetOf(e.hex))} is taken`);
    },
    check(w) {
      must(unitsAt(w, [4, 2])[0].side === 0, 'the robot on (4,2) should be yours');
      must(unitsAt(w, [4, 5])[0].side === 1, 'the one on (4,5) should be the rival\'s');
    },
  },
  {
    id: 'scavengers',
    rule: 'Wrecks and salvage',
    title: 'A scavenger walks to a robot that lies still, and drives it away',
    expect: 'Your robot on (6,3) is off, and no one guards it. The scavenger on (2,3) walks 3 hexes a round. Beside it, it gets in: the robot fights for the scavengers from then on.',
    setup(w) {
      base(w, [1, 6], 0, 10);
      own(w, [6, 3], 0);
      robot(w, 0, [6, 3]);
      setEnergy(w, unitIdAt(w, [6, 3]), 0);
      unit(w, SCAVENGERS, [2, 3], 'scavenger');
    },
    act(w) {
      return [...scavengerActs(w, unitIdAt(w, [2, 3])).filter((e) => e.type === 'Moved').map((e) => `The scavenger walks to ${at(offsetOf(e.to))}`), ...salvage(w).map((e) => `It takes the robot on ${at(offsetOf(e.hex))}`)];
    },
    check(w) {
      must(unitsAt(w, [6, 3])[0].side === SCAVENGERS, 'the scavengers should have the robot');
    },
  },

  // ---------------------------------------------------------------- Hiding
  {
    id: 'hides',
    rule: 'Hiding',
    title: 'A robot hides where its pilot is at home, or anywhere in camouflage',
    expect: 'Three robots, and a round ends: one stands in the open, one among mountains, whose pilot climbs well, and one in the open with camouflage on its back. The first never hides. The other two roll.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      const wear = (p, a) => spawnUnit(w, 0, H(p), 'robot', false, 0, { spec: { ...plainRobot(), attachments: a } });
      for (const p of [[3, 1], [3, 5]]) own(w, p, 0);
      lay(w, [3, 3], 'mountains');
      wear([3, 1], []);
      wear([3, 3], [{ kind: 'grapple', bonus: 25, on: 'onWaist' }]);
      wear([3, 5], [{ kind: 'camouflage', bonus: 25, on: 'onBack' }]);
    },
    act(w) {
      stealth(w, 1);
      return [[3, 1], [3, 3], [3, 5]].map((p) => `Robot ${at(p)}, ${Math.round(100 * hiding(robotAt(w, p)))}% likely where it can: ${robotAt(w, p).hidden ? 'hides' : 'is seen'}`);
    },
    check(w) {
      must(!robotAt(w, [3, 1]).hidden, 'the robot in the open should be seen');
    },
  },

  // ---------------------------------------------------------------- Deploying
  {
    id: 'deploy',
    rule: 'Deploying',
    title: 'Deploy a robot, at no price',
    expect: 'The mothership (1,3) holds 10 minerals, and your pool is in it. A robot comes out onto (2,3), which is in the province, its core full. The 10 minerals stay.',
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
      must(unitsAt(w, [2, 3])[0].energy === unitsAt(w, [2, 3])[0].store, 'its core should be full');
      must(coinsOf(w, [1, 3]) === 10, 'the mothership should keep its 10');
    },
  },
  {
    id: 'deploy-new',
    rule: 'Deploying',
    title: 'A new robot by chance takes the place of one deployed',
    expect: 'Three robots wait in the mothership on (1,3). One comes out onto (2,3), and a new one joins the other two: three still wait.',
    setup(w) {
      dealPools(w, 5, [0]);
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
    },
    act(w) {
      const waiting = () => `In the mothership: ${reserves(w, 0).map((r) => r.spec.called).join(', ')}`;
      const before = waiting();
      carryOut(w, { type: 'Deploy', side: 0, from: H([1, 3]), at: H([2, 3]), recruit: reserves(w, 0)[0].id });
      return [before, `${robotAt(w, [2, 3]).spec.called} comes out`, waiting()];
    },
    check(w) {
      must(unitsAt(w, [2, 3])[0]?.tier === 'robot', 'a robot should appear on (2,3)');
      must(reserves(w, 0).length === 3, 'three robots should wait in the mothership');
    },
  },
  {
    id: 'deploy-power',
    rule: 'Deploying',
    title: 'No robot comes out that the mothership has too few minerals to power',
    expect: 'The robot on (3,3) uses 6 energy a round, and so does the one in the mothership: 12 minerals a round for both. The mothership on (1,3) holds 11, so the second is refused (Power).',
    setup(w) {
      pool(w);
      base(w, [1, 3], 0, 11);
      own(w, [2, 3], 0);
      own(w, [3, 3], 0);
      robot(w, 0, [3, 3]);
    },
    act(w) {
      return [deploy(w, [1, 3], [2, 3])];
    },
    check(w) {
      must(unitsAt(w, [2, 3]).length === 0, 'no robot should come out');
    },
  },
  {
    id: 'rebuild',
    rule: 'Deploying',
    title: 'The mothership builds a new robot for a pilot with none, for 40 minerals',
    expect: 'Your pilot lost its robot for good, and your mothership holds 50 minerals. A new one comes out on (2,3) for 40 of them, and the 10 left are enough to power it for a round.',
    setup(w) {
      base(w, [1, 3], 0, 50);
      own(w, [2, 3], 0);
      pool(w);
      w.resource('Roster')[0][0].afoot = true;
    },
    act(w) {
      return [deploy(w, [1, 3], [2, 3])];
    },
    check(w) {
      must(unitsAt(w, [2, 3])[0]?.tier === 'robot', 'a new robot should stand on (2,3)');
      must(unitsAt(w, [1, 3])[0].coins === 10, 'it should have taken 40 minerals');
    },
  },
  {
    id: 'deploy-onto-own',
    rule: 'Deploying',
    title: 'A unit cannot be deployed onto one of yours',
    expect: 'Your robot stands on (2,3). Deploying a robot there is refused as Occupied.',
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
    id: 'deploy-and-walk',
    rule: 'Deploying',
    title: 'A deployed robot has its own turn in the same round',
    expect: "The mothership on (1,3) has its turn first, and sends a robot out on (2,3). When the robot has its turn it walks 2 hexes, to the rival's (4,3). (3,3), which it walked through, and (4,3) are yours now.",
    setup(w) {
      pool(w);
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      base(w, [7, 3], 1, 0);
      own(w, [4, 3], 1);
    },
    act(w) {
      return [deploy(w, [1, 3], [2, 3]), move(w, [2, 3], [4, 3])];
    },
    check(w) {
      const u = unitsAt(w, [4, 3])[0];
      must(u?.side === 0 && u.acted, 'a robot should stand on (4,3), its move used');
      must(ownerOf(w, [3, 3]) === 0 && ownerOf(w, [4, 3]) === 0, '(3,3) and (4,3) should be yours');
    },
  },
  {
    id: 'deploy-too-far',
    rule: 'Deploying',
    title: 'A robot comes out beside its mothership',
    expect: '(3,3) is 2 hexes from the mothership on (1,3), so the robot is refused as TooFar.',
    setup(w) {
      pool(w);
      base(w, [1, 3], 0, 10);
    },
    act(w) {
      return [deploy(w, [1, 3], [3, 3])];
    },
    check(w) {
      must(unitsAt(w, [3, 3]).length === 0, 'nothing should be deployed');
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
      w.setResource('Turn', newRound(101));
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
