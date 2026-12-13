// Sample maps: one small hand-built battlefield for each rule in RULES.md. Each example
// sets up a few hexes, runs the rule, and checks the result. rules.html draws each one,
// before and after, with the game's own map views.

import { fromOffset, neighbors, sameHex } from '../core/hex.js';
import { openWorld, applyCommand, outcome } from './world.js';
import { snapshot, spawnUnit, spawnBase, spawnRebelBase, spawnHauntedBase, protectionAt } from './rules.js';
import { zombiesAct, zombieCanEnter, zombieEnter } from './zombies.js';
import { CommandError } from './errors.js';
import * as territory from './territory.js';
import * as treasury from './treasury.js';
import * as economy from './economy.js';
import { REBELS, ZOMBIES } from './constants.js';
import { TERRAIN } from '../map/mapgen.js';
import { UnitType, TIERS, attackOf, defenseOf } from './tier.js';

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
function water(w, p, terrain = TERRAIN.WATER) {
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
  return spawnUnit(w, side, H(p), tier, false);
}
/** Puts `coins` on the hex `p`, as if its owner's turn had made them and no unit collected them. */
function hexCoins(w, p, coins) {
  treasury.setHexCoins(w, H(p), coins);
}
/** Sets the coins the unit on `p` holds. */
function setCoins(w, p, coins) {
  w.get(unitIdAt(w, p), 'Coins').coins = coins;
}
function setTurn(w, side) {
  w.setResource('Turn', { side, round: w.resource('Turn').round });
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

// Units are named by their numbers, attack/defence: a 1/1, a 0/2. The page names no unit kind.
const statsOf = (u) => `${u.attack}/${u.defense}`;
const at = ([c, r]) => `(${c},${r})`;
/** Moves the unit on `from` to `to`, logged by the numbers of the units on both. */
function move(w, from, to, note = '') {
  const label = (p) => (unitsAt(w, p)[0] ? `${statsOf(unitsAt(w, p)[0])} ${at(p)}` : at(p));
  return attempt(w, `${label(from)} -> ${label(to)}${note}`, { type: 'Move', unit: unitIdAt(w, from), to: H(to) });
}
/** Buys a unit of `tier` at the base on `basePos`, placed on `to`, logged by its numbers. */
function buy(w, basePos, tier, to) {
  return attempt(w, `Buy a ${attackOf(tier)}/${defenseOf(tier)} at ${at(to)}`, { type: 'Buy', from: H(basePos), tier, at: H(to) });
}

/** Buys one point of `stat` (or the immunity `resist`) for the unit on `p`. */
function upgrade(w, p, stat, resist = null) {
  const name = stat === 'resist' ? `immunity to ${resist}` : `+1 ${stat}`;
  return attempt(w, `${statsOf(unitsAt(w, p)[0])} ${at(p)} buys ${name}`, { type: 'Upgrade', unit: unitIdAt(w, p), stat, resist });
}

function must(ok, message) {
  if (!ok) throw new Error(message);
}

/** Runs a command and reports ok or the refusal code, without throwing on refusal. */
function attempt(w, label, cmd) {
  try {
    applyCommand(w, cmd);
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
      'Your base on (2,4) holds (1,4)-(3,4): a province of 3 tiles, so it earns 3 and goes from 0 to 3 coins. The three tiles on row 1 are a province with none of your units: cut off. They stay yours, but no unit there holds coins, so they earn nothing.',
    setup(w) {
      base(w, [2, 4], 0, 0);
      for (const p of [[1, 4], [3, 4]]) own(w, p, 0);
      for (const p of [[1, 1], [2, 1], [3, 1]]) own(w, p, 0);
    },
    act(w) {
      economy.beginFaction(w, 0);
      return ['Your turn begins.', `Base coins now ${coinsOf(w, [2, 4])}`];
    },
    check(w) {
      for (const p of [[1, 1], [2, 1], [3, 1]]) must(ownerOf(w, p) === 0, `${p} should stay yours`);
      must(treasury.isCutOff(w, H([2, 1])), 'no unit: the province is cut off');
      must(territory.provinces(w, 0).length === 2, 'two provinces, one of them with no unit');
      must(coinsOf(w, [2, 4]) === 3, 'the base earns only for its own 3 tiles');
    },
  },
  {
    id: 'bridge-captured',
    rule: 'Provinces',
    title: 'Taking a bridge tile cuts off the tiles beyond it',
    expect:
      'A rival 3/3 takes (2,3), the bridge between your base and (3,3)-(4,3). Those two tiles hold none of your units: they stay yours, as a province that earns nothing. Your base keeps (1,3).',
    setup(w) {
      base(w, [1, 3], 0, 10);
      for (const p of [[2, 3], [3, 3], [4, 3]]) own(w, p, 0);
      base(w, [2, 1], 1, 10);
      own(w, [2, 2], 1);
      unit(w, 1, [2, 2], 'knight');
      setTurn(w, 1);
    },
    act(w) {
      return [move(w, [2, 2], [2, 3])];
    },
    check(w) {
      must(ownerOf(w, [2, 3]) === 1, 'the rival holds the bridge');
      must(ownerOf(w, [3, 3]) === 0 && ownerOf(w, [4, 3]) === 0, 'the cut-off tiles stay yours');
      must(treasury.isCutOff(w, H([3, 3])), '(3,3) should be in a province with no unit');
      must(territory.provinceOf(w, H([1, 3])).tiles.length === 1, 'your province is only the base tile');
      must(ownerOf(w, [1, 3]) === 0, 'your base keeps its tile');
    },
  },

  // ---------------------------------------------------------------- Retreat
  {
    id: 'retreat-inside-fence',
    rule: 'Conquest and protection',
    title: 'A unit inside its own fence retreats instead of being destroyed',
    expect:
      'A rival 3/3 takes (2,3). Your 1/1 there stands inside your base\'s fence, so it is not destroyed: it retreats to the free hex beside it in its province with the most fence defence, (2,4), which your base also defends.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      for (const p of [[2, 3], [3, 3], [2, 4]]) own(w, p, 0);
      unit(w, 0, [2, 3], 'villager');
      base(w, [2, 1], 1, 10);
      own(w, [2, 2], 1);
      unit(w, 1, [2, 2], 'knight');
      setTurn(w, 1);
    },
    act(w) {
      return [move(w, [2, 2], [2, 3])];
    },
    check(w) {
      must(ownerOf(w, [2, 3]) === 1, 'the rival takes the hex');
      must(unitsAt(w, [2, 4]).length === 1 && unitsAt(w, [2, 4])[0].side === 0, 'your unit should be on (2,4)');
      must(units(w).filter((u) => u.side === 0 && u.tier === 'villager').length === 1, 'your unit is kept');
    },
  },
  {
    id: 'no-retreat-outside-fence',
    rule: 'Conquest and protection',
    title: 'A unit outside every fence of its side is destroyed',
    expect: 'A rival 3/3 takes (3,3). Your 1/1 there is two hexes from your base, outside its fence, so it is destroyed.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      for (const p of [[2, 3], [3, 3], [3, 4]]) own(w, p, 0);
      unit(w, 0, [3, 3], 'villager');
      base(w, [3, 1], 1, 10);
      own(w, [3, 2], 1);
      unit(w, 1, [3, 2], 'knight');
      setTurn(w, 1);
    },
    act(w) {
      return [move(w, [3, 2], [3, 3])];
    },
    check(w) {
      must(ownerOf(w, [3, 3]) === 1, 'the rival takes the hex');
      must(units(w).every((u) => !(u.side === 0 && u.tier === 'villager')), 'your unit should be destroyed');
    },
  },

  // ---------------------------------------------------------------- Zombies
  {
    id: 'zombie-turns-unit',
    rule: 'Zombies',
    title: 'A zombie turns the unit it reaches into a zombie',
    expect:
      'The zombie on (2,3) steps to its best hex: your 1/1 on (3,3), a fighting unit, outside any fence. The 1/1 turns into a zombie and the zombie stays where it was. The tile stays yours, but a tile with a zombie on it earns nothing.',
    setup(w) {
      base(w, [6, 3], 0, 10);
      for (const p of [[3, 3], [4, 3], [5, 3]]) own(w, p, 0);
      unit(w, 0, [3, 3], 'villager');
      unit(w, ZOMBIES, [2, 3], 'zombie');
    },
    act(w) {
      zombiesAct(w);
      return ['The zombies act.'];
    },
    check(w) {
      must(unitsAt(w, [3, 3])[0]?.side === ZOMBIES, 'the 1/1 should be a zombie');
      must(unitsAt(w, [2, 3])[0]?.tier === 'zombie', 'the zombie should stay on (2,3)');
      must(ownerOf(w, [3, 3]) === 0, 'the tile stays yours');
    },
  },
  {
    id: 'zombie-ladder',
    rule: 'Zombies',
    title: 'A zombie stopped by a fence on its way to a base picks up a ladder',
    expect:
      'Your 0/2 on (3,3) fences the hexes around it, and resists zombies. Every hex the zombie on (2,3) could step to without crossing the fence leads away from your base, so it stays, and picks up a ladder.',
    setup(w) {
      base(w, [5, 3], 0, 10);
      for (const p of [[3, 2], [3, 3], [3, 4], [4, 2], [4, 3], [4, 4]]) own(w, p, 0);
      unit(w, 0, [3, 3], 'tower');
      unit(w, ZOMBIES, [2, 3], 'zombie');
    },
    act(w) {
      zombiesAct(w);
      return ['The zombies act.'];
    },
    check(w) {
      must(unitsAt(w, [2, 3])[0]?.tier === 'ladderZombie', 'the zombie should be a ladder zombie on (2,3)');
      must(unitsAt(w, [3, 3])[0]?.tier === 'tower', 'the tower resists zombies');
    },
  },
  {
    id: 'ladder-zombie-base',
    rule: 'Zombies',
    title: 'A ladder zombie climbs the fence of a base and haunts it',
    expect:
      'The base on (3,3) fences its own hex. The ladder zombie on (2,3) climbs over: the base turns into a haunted base that keeps its 10 coins, its hex loses its owner, and the ladder zombie is gone into it.',
    setup(w) {
      base(w, [3, 3], 1, 10);
      own(w, [4, 3], 1);
      unit(w, ZOMBIES, [2, 3], 'ladderZombie');
    },
    act(w) {
      zombiesAct(w);
      return ['The zombies act.'];
    },
    check(w) {
      const u = unitsAt(w, [3, 3])[0];
      must(u?.tier === 'hauntedBase', 'a haunted base should stand on (3,3)');
      must(u.coins === 10, 'it keeps the 10 coins');
      must(ownerOf(w, [3, 3]) === null, 'its hex has no owner');
    },
  },
  {
    id: 'haunted-base-spreads',
    rule: 'Zombies',
    title: 'A haunted base turns a hex beside it each round',
    expect: 'The haunted base on (3,3) reaches for your 1/1 on (4,3), its best hex, and turns it into a zombie.',
    setup(w) {
      spawnHauntedBase(w, H([3, 3]), 0);
      base(w, [7, 3], 0, 10);
      for (const p of [[4, 3], [5, 3], [6, 3]]) own(w, p, 0);
      unit(w, 0, [4, 3], 'villager');
    },
    act(w) {
      zombiesAct(w);
      return ['The zombies act.'];
    },
    check(w) {
      must(unitsAt(w, [4, 3])[0]?.side === ZOMBIES, 'the 1/1 should be a zombie');
    },
  },
  {
    id: 'zombie-no-income',
    rule: 'Zombies',
    title: 'A tile with a zombie on it earns nothing',
    expect: 'Your base holds 3 tiles, one with a zombie on it, so it earns 2.',
    setup(w) {
      base(w, [1, 3], 0, 0);
      for (const p of [[2, 3], [3, 3]]) own(w, p, 0);
      unit(w, ZOMBIES, [3, 3], 'zombie');
    },
    act(w) {
      economy.beginFaction(w, 0);
      return ['Your turn begins.', `Base coins now ${coinsOf(w, [1, 3])}`];
    },
    check(w) {
      must(coinsOf(w, [1, 3]) === 2, 'the base should earn 2');
    },
  },
  {
    id: 'kill-pest-in-province',
    rule: 'Zombies',
    title: 'A unit kills a zombie or rebel inside its own province',
    expect: 'Your 1/1 on (2,3) moves onto the zombie on (3,3), inside your province: its attack of 1 beats the zombie\'s defence of 0, so the zombie is destroyed. The same goes for a rebel.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      for (const p of [[2, 3], [3, 3]]) own(w, p, 0);
      unit(w, 0, [2, 3], 'villager');
      unit(w, ZOMBIES, [3, 3], 'zombie');
    },
    act(w) {
      return [move(w, [2, 3], [3, 3])];
    },
    check(w) {
      must(unitsAt(w, [3, 3]).length === 1 && unitsAt(w, [3, 3])[0].side === 0, 'your unit should stand on (3,3)');
    },
  },

  // ---------------------------------------------------------------- Income and upkeep
  {
    id: 'income',
    rule: 'Income, upkeep and rebellion',
    title: 'Income is one coin per tile',
    expect: 'Your province has 4 tiles and no units, so the base goes from 10 coins to 14.',
    setup(w) {
      base(w, [2, 3], 0, 10);
      for (const p of [[3, 3], [2, 2], [3, 2]]) own(w, p, 0);
    },
    act(w) {
      economy.beginFaction(w, 0);
      return [`Base coins now ${coinsOf(w, [2, 3])}`];
    },
    check(w) {
      must(coinsOf(w, [2, 3]) === 14, `expected 14 coins, got ${coinsOf(w, [2, 3])}`);
    },
  },
  {
    id: 'rebel-tile-no-income',
    rule: 'Income, upkeep and rebellion',
    title: 'A tile with a rebel on it earns nothing',
    expect:
      'Your base on (2,3) holds (3,3), (2,2) and (4,3). A rebel stands on (4,3), two hexes from the base: the base fences only the hexes beside it, so a rebel can stand there. The tile with the rebel earns nothing, so income is 3 and the base goes to 13.',
    setup(w) {
      base(w, [2, 3], 0, 10);
      for (const p of [[3, 3], [2, 2], [4, 3]]) own(w, p, 0);
      unit(w, REBELS, [4, 3], 'rebel');
    },
    act(w) {
      economy.beginFaction(w, 0);
      return [`Base coins now ${coinsOf(w, [2, 3])}`];
    },
    check(w) {
      must(coinsOf(w, [2, 3]) === 13, `expected 13 coins, got ${coinsOf(w, [2, 3])}`);
    },
  },
  {
    id: 'upkeep-paid',
    rule: 'Income, upkeep and rebellion',
    title: 'Upkeep is paid from the budget',
    expect: 'Budget is 10 + 4 = 14. The 2/2 on (2,2) costs 6 upkeep, so the base keeps 8 and the unit stays loyal.',
    setup(w) {
      base(w, [2, 3], 0, 10);
      for (const p of [[3, 3], [2, 2], [3, 2]]) own(w, p, 0);
      unit(w, 0, [2, 2], 'pikeman');
    },
    act(w) {
      economy.beginFaction(w, 0);
      return [`Base coins now ${coinsOf(w, [2, 3])}`];
    },
    check(w) {
      must(coinsOf(w, [2, 3]) === 8, `expected 8 coins, got ${coinsOf(w, [2, 3])}`);
      must(unitsAt(w, [2, 2])[0].side === 0, 'the pikeman should still be yours');
    },
  },
  {
    id: 'unpaid-units-rebel',
    rule: 'Income, upkeep and rebellion',
    title: 'A province that cannot pay rebels',
    expect:
      'Budget is 0 + 4 = 4 and the 2/2 costs 6 upkeep, so it cannot pay. The 2/2 turns rebel, and the coins it held go to the base: the province keeps the whole budget, 4 coins.',
    setup(w) {
      base(w, [2, 3], 0, 0);
      for (const p of [[3, 3], [2, 2], [3, 2]]) own(w, p, 0);
      unit(w, 0, [2, 2], 'pikeman');
    },
    act(w) {
      economy.beginFaction(w, 0);
      return [`Base coins now ${coinsOf(w, [2, 3])}`];
    },
    check(w) {
      must(unitsAt(w, [2, 2])[0].side === REBELS, 'the pikeman should be a rebel');
      must(coinsOf(w, [2, 3]) === 4, `expected 4 coins kept, got ${coinsOf(w, [2, 3])}`);
    },
  },

  // ---------------------------------------------------------------- Coins on units
  {
    id: 'coin-to-nearest-unit',
    rule: 'Income, upkeep and rebellion',
    title: "Each hex makes a coin, collected by the nearest unit that defends it; a hex no unit defends keeps it",
    expect:
      'Your province is (1,3)-(5,3), with the base (defence 1, range 1) on (1,3) and a 0/2 (range 1) on (3,3). Each hex makes a coin. The base collects (1,3). (2,3) is 1 from both, and goes to the 0/2, whose defence is higher; the 0/2 also collects (3,3) and (4,3), and pays its 2 upkeep from those 3. (5,3) is out of every unit\'s range, so its coin stays on the hex. The base goes from 10 to 11, the 0/2 from 0 to 1.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      for (const p of [[2, 3], [3, 3], [4, 3], [5, 3]]) own(w, p, 0);
      unit(w, 0, [3, 3], 'tower');
    },
    act(w) {
      economy.beginFaction(w, 0);
      return ['Your turn begins.', `Base ${unitsAt(w, [1, 3])[0].coins}, 0/2 ${unitsAt(w, [3, 3])[0].coins}, coins left on (5,3): ${treasury.hexCoinsAt(w, H([5, 3]))}`];
    },
    check(w) {
      must(unitsAt(w, [1, 3])[0].coins === 11, `the base should hold 11, got ${unitsAt(w, [1, 3])[0].coins}`);
      must(unitsAt(w, [3, 3])[0].coins === 1, `the 0/2 should hold 1, got ${unitsAt(w, [3, 3])[0].coins}`);
      must(treasury.hexCoinsAt(w, H([5, 3])) === 1, 'the coin of (5,3) should stay on the hex');
      must(treasury.hexCoinsAt(w, H([2, 3])) === 0, 'the collected hexes should be empty');
    },
  },
  {
    id: 'hex-coins-replaced',
    rule: 'Income, upkeep and rebellion',
    title: 'Coins left on a hex are gone when its owner\'s next turn begins',
    expect:
      '(4,3) holds 3 coins no unit collected. Your next turn begins: they are gone, and (4,3) makes 1 new coin. It is out of the base\'s range, so that coin stays on the hex.',
    setup(w) {
      base(w, [1, 3], 0, 0);
      for (const p of [[2, 3], [3, 3], [4, 3]]) own(w, p, 0);
      hexCoins(w, [4, 3], 3);
    },
    act(w) {
      economy.beginFaction(w, 0);
      return ['Your turn begins.', `Coins on (4,3): ${treasury.hexCoinsAt(w, H([4, 3]))}`];
    },
    check(w) {
      must(treasury.hexCoinsAt(w, H([4, 3])) === 1, `(4,3) should hold 1 coin, got ${treasury.hexCoinsAt(w, H([4, 3]))}`);
    },
  },
  {
    id: 'conquest-loots-hex-coins',
    rule: 'Income, upkeep and rebellion',
    title: 'Taking a hex loots the coins lying on it',
    expect:
      'A rival\'s hex (3,3) holds 2 coins none of its units collected. Your 2/2 on (2,3) takes it, and carries the 2 coins off.',
    setup(w) {
      base(w, [1, 3], 0, 0);
      own(w, [2, 3], 0);
      unit(w, 0, [2, 3], 'pikeman');
      base(w, [6, 3], 1, 0);
      for (const p of [[3, 3], [4, 3], [5, 3]]) own(w, p, 1);
      hexCoins(w, [3, 3], 2);
    },
    act(w) {
      return [move(w, [2, 3], [3, 3])];
    },
    check(w) {
      must(unitsAt(w, [3, 3])[0]?.coins === 2, `the 2/2 should carry 2 coins, got ${unitsAt(w, [3, 3])[0]?.coins}`);
      must(treasury.hexCoinsAt(w, H([3, 3])) === 0, 'the hex should be empty');
    },
  },
  {
    id: 'buy-spends-nearest',
    rule: 'Buying',
    title: 'A purchase is paid by the units nearest where it is placed',
    expect:
      'Your base on (1,3) holds 10 coins and your 1/1 on (5,3) holds 10. The province pools them: 20. A 1/1 bought onto (6,3) costs 10, taken from the 1/1 beside it; the base keeps its 10.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      for (const p of [[2, 3], [3, 3], [4, 3], [5, 3], [6, 3]]) own(w, p, 0);
      unit(w, 0, [5, 3], 'villager');
      setCoins(w, [5, 3], 10);
    },
    act(w) {
      return [buy(w, [1, 3], 'villager', [6, 3])];
    },
    check(w) {
      must(unitsAt(w, [6, 3])[0]?.side === 0, 'a 1/1 should stand on (6,3)');
      must(unitsAt(w, [5, 3])[0].coins === 0, 'the 1/1 on (5,3) paid');
      must(unitsAt(w, [1, 3])[0].coins === 10, 'the base keeps its 10');
    },
  },
  {
    id: 'loot-to-attacker',
    rule: 'Conquest and protection',
    title: 'A unit that destroys another takes its coins',
    expect: "The rival 1/1 on (3,3) holds 5 coins. Your 2/2 takes its hex: the 1/1 is destroyed and your 2/2 now holds its 5 coins.",
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      unit(w, 0, [2, 3], 'pikeman');
      base(w, [6, 3], 1, 0);
      own(w, [3, 3], 1);
      unit(w, 1, [3, 3], 'villager');
      setCoins(w, [3, 3], 5);
    },
    act(w) {
      return [move(w, [2, 3], [3, 3])];
    },
    check(w) {
      const u = unitsAt(w, [3, 3])[0];
      must(u?.side === 0 && u.tier === 'pikeman', 'your 2/2 should stand on (3,3)');
      must(u.coins === 5, `it should hold the 5 coins, got ${u.coins}`);
    },
  },
  {
    id: 'merge-keeps-coins',
    rule: 'Units and Acting (merge)',
    title: 'Two units that merge keep the coins of both',
    expect: 'Your 1/1 on (2,3) holds 3 coins and your 1/1 on (3,3) holds 4. They merge into a 2/2 on (3,3) that holds 7.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      for (const p of [[2, 3], [3, 3]]) own(w, p, 0);
      unit(w, 0, [2, 3], 'villager');
      unit(w, 0, [3, 3], 'villager');
      setCoins(w, [2, 3], 3);
      setCoins(w, [3, 3], 4);
    },
    act(w) {
      return [move(w, [2, 3], [3, 3])];
    },
    check(w) {
      const u = unitsAt(w, [3, 3])[0];
      must(u?.tier === 'pikeman' && u.coins === 7, `a 2/2 holding 7 should stand on (3,3), got ${u?.tier} ${u?.coins}`);
    },
  },

  // ---------------------------------------------------------------- Buying stats
  {
    id: 'upgrade-attack',
    rule: 'Buying stats',
    title: 'Buying a point of attack costs what it adds to the unit\'s worth',
    expect:
      'Your 1/1 on (2,3) is worth 10 with upkeep 2. A 2/1 is worth 20 with upkeep 6, so +1 attack costs 10 coins and raises its upkeep by 4. The base pays: 20 becomes 10.',
    setup(w) {
      base(w, [1, 3], 0, 20);
      for (const p of [[2, 3], [3, 3]]) own(w, p, 0);
      unit(w, 0, [2, 3], 'villager');
    },
    act(w) {
      return [upgrade(w, [2, 3], 'attack')];
    },
    check(w) {
      const u = unitsAt(w, [2, 3])[0];
      must(u.attack === 2 && u.defense === 1, `the unit should be a 2/1, got ${statsOf(u)}`);
      must(u.upkeep === 6, `its upkeep should be 6, got ${u.upkeep}`);
      must(coinsOf(w, [1, 3]) === 10, `the province should hold 10, got ${coinsOf(w, [1, 3])}`);
    },
  },
  {
    id: 'upgrade-lesser-stat',
    rule: 'Buying stats',
    title: 'Raising the lesser of attack and defence still costs a point\'s floor',
    expect:
      'A 2/2 bought +1 attack is a 3/2, worth 40 with upkeep 18. Raising its defence to 3 makes no change to its might, but a point never costs less than 10 coins and 2 upkeep.',
    setup(w) {
      base(w, [1, 3], 0, 100);
      for (const p of [[2, 3], [3, 3]]) own(w, p, 0);
      unit(w, 0, [2, 3], 'pikeman');
    },
    act(w) {
      return [upgrade(w, [2, 3], 'attack'), upgrade(w, [2, 3], 'defense')];
    },
    check(w) {
      const u = unitsAt(w, [2, 3])[0];
      must(statsOf(u) === '3/3', `the unit should be a 3/3, got ${statsOf(u)}`);
      must(u.upkeep === 20, `upkeep should be 6 + 12 + 2 = 20, got ${u.upkeep}`);
      must(coinsOf(w, [1, 3]) === 100 - 20 - 10, `the province should hold 70, got ${coinsOf(w, [1, 3])}`);
    },
  },
  {
    id: 'upgrade-immunity',
    rule: 'Buying stats',
    title: 'A unit with a bought immunity cannot be taken by that attack',
    expect:
      'Your 1/1 on (3,3) buys immunity to slash for 20 coins. The rival 3/3 on (4,3) attacks with slash, so it is refused.',
    setup(w) {
      base(w, [1, 3], 0, 20);
      for (const p of [[2, 3], [3, 3]]) own(w, p, 0);
      unit(w, 0, [3, 3], 'villager');
      base(w, [6, 3], 1, 0);
      for (const p of [[4, 3], [5, 3]]) own(w, p, 1);
      unit(w, 1, [4, 3], 'knight');
    },
    act(w) {
      const bought = upgrade(w, [3, 3], 'resist', 'slash');
      setTurn(w, 1);
      return [bought, move(w, [4, 3], [3, 3])];
    },
    check(w) {
      must(unitsAt(w, [3, 3])[0]?.side === 0, 'your 1/1 should still hold (3,3)');
      must(unitsAt(w, [3, 3])[0].resistances.includes('slash'), 'it should resist slash');
      must(coinsOf(w, [1, 3]) === 0, 'the immunity cost 20');
    },
  },
  {
    id: 'upgrade-capped',
    rule: 'Buying stats',
    title: 'A stat at its cap cannot be raised',
    expect: 'Ranges stop at 3. Your 1/1 buys attack range 2, then 3; a fourth point is refused (Maxed).',
    setup(w) {
      base(w, [1, 3], 0, 100);
      for (const p of [[2, 3], [3, 3]]) own(w, p, 0);
      unit(w, 0, [2, 3], 'villager');
    },
    act(w) {
      return [upgrade(w, [2, 3], 'attackRange'), upgrade(w, [2, 3], 'attackRange'), upgrade(w, [2, 3], 'attackRange')];
    },
    check(w) {
      must(unitsAt(w, [2, 3])[0].attackRange === 3, 'attack range should be 3');
      must(coinsOf(w, [1, 3]) === 80, `two points of range cost 20, got ${100 - coinsOf(w, [1, 3])}`);
    },
  },
  {
    id: 'upgrade-paid-nearest',
    rule: 'Buying stats',
    title: 'A bought stat is paid by the coins nearest the unit',
    expect: 'Your base on (1,3) holds 10 and your 1/1 on (5,3) holds 10. The 1/1 buys +1 defence for 10: it pays from its own coins, and the base keeps its 10.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      for (const p of [[2, 3], [3, 3], [4, 3], [5, 3]]) own(w, p, 0);
      unit(w, 0, [5, 3], 'villager');
      setCoins(w, [5, 3], 10);
    },
    act(w) {
      return [upgrade(w, [5, 3], 'defense')];
    },
    check(w) {
      must(unitsAt(w, [5, 3])[0].coins === 0, 'the 1/1 paid');
      must(unitsAt(w, [1, 3])[0].coins === 10, 'the base keeps its 10');
    },
  },
  {
    id: 'merge-keeps-upgrades',
    rule: 'Buying stats',
    title: 'A merge keeps the stats either unit bought',
    expect: 'Your 1/1 on (2,3) bought defence range 2. It merges with the 1/1 on (3,3) into a 2/2 that keeps defence range 2, and its upkeep is 6 + 2.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      for (const p of [[2, 3], [3, 3]]) own(w, p, 0);
      unit(w, 0, [2, 3], 'villager');
      unit(w, 0, [3, 3], 'villager');
    },
    act(w) {
      return [upgrade(w, [2, 3], 'defenseRange'), move(w, [2, 3], [3, 3])];
    },
    check(w) {
      const u = unitsAt(w, [3, 3])[0];
      must(statsOf(u) === '2/2' && u.defenseRange === 2, `a 2/2 with defence range 2 should stand on (3,3), got ${statsOf(u)} range ${u.defenseRange}`);
      must(u.upkeep === 8, `its upkeep should be 8, got ${u.upkeep}`);
    },
  },
  {
    id: 'upgrade-tower-range',
    rule: 'Buying stats',
    title: 'A tower that buys defence range fences more of your land',
    expect: 'Your tower on (3,3) fences the hexes beside it. With defence range 2 it fences (5,3) too.',
    setup(w) {
      base(w, [1, 3], 0, 20);
      for (const p of [[2, 3], [3, 3], [4, 3], [5, 3]]) own(w, p, 0);
      unit(w, 0, [3, 3], 'tower');
    },
    act(w) {
      const before = territory.isFenced(w, H([5, 3]));
      return [`(5,3) fenced before: ${before}`, upgrade(w, [3, 3], 'defenseRange')];
    },
    check(w) {
      must(territory.isFenced(w, H([5, 3])), '(5,3) should be fenced');
      must(unitsAt(w, [3, 3])[0].upkeep === 4, `the tower's upkeep should be 2 + 2, got ${unitsAt(w, [3, 3])[0].upkeep}`);
    },
  },

  // ---------------------------------------------------------------- Rebels: turning
  {
    id: 'cut-off-unit-rebels',
    rule: 'Rebels',
    title: 'A unit in a province with no base lives on its own tiles',
    expect: 'The 1/1 on (5,3) is in a province of 3 tiles with no base. It holds the province\'s coins: it earns 3, pays its 2 upkeep and keeps 1. It does not rebel.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      for (const p of [[4, 3], [5, 3], [6, 3]]) own(w, p, 0);
      unit(w, 0, [5, 3], 'villager');
    },
    act(w) {
      economy.beginFaction(w, 0);
      return ['Your turn begins.', `The 1/1 holds ${unitsAt(w, [5, 3])[0].coins} coins`];
    },
    check(w) {
      must(unitsAt(w, [5, 3])[0].side === 0, 'the villager should still be yours');
      must(unitsAt(w, [5, 3])[0].coins === 1, `it should hold 1 coin, got ${unitsAt(w, [5, 3])[0].coins}`);
      must(!treasury.isCutOff(w, H([5, 3])), 'its province is not cut off');
    },
  },
  {
    id: 'cut-off-tower-base',
    rule: 'Rebels',
    title: 'A unit that rebels as a rebel base, alone on a province too small to pay it, becomes one',
    expect: 'The 0/2 on (5,3) cannot move, and when it rebels it becomes a rebel base. Its province is its own hex: it earns 1 and costs 2 upkeep, so it cannot be paid. It is removed and leaves a rebel base on its hex, with 0 coins.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      own(w, [5, 3], 0);
      unit(w, 0, [5, 3], 'tower');
    },
    act(w) {
      economy.beginFaction(w, 0);
      return ['Your turn begins.'];
    },
    check(w) {
      must(unitsAt(w, [5, 3]).every((u) => u.tier === 'rebelBase'), 'the tower should be gone');
      must(rebelBaseAt(w, [5, 3]) !== null && rebelBaseAt(w, [5, 3]).coins === 0, 'a rebel base with 0 coins should stand there');
    },
  },
  {
    id: 'unpaid-tower-base',
    rule: 'Rebels',
    title: 'A unit that rebels as a rebel base, unpaid, becomes one',
    expect:
      'Budget is 0 + 3 = 3. Upkeep is 2 for the 1/1 plus 2 for the 0/2, 4 in all, so it cannot pay. The 1/1 turns rebel and the 0/2, which rebels as a rebel base, becomes a rebel base on (3,2).',
    setup(w) {
      base(w, [2, 3], 0, 0);
      for (const p of [[3, 3], [3, 2]]) own(w, p, 0);
      unit(w, 0, [3, 3], 'villager');
      unit(w, 0, [3, 2], 'tower');
    },
    act(w) {
      economy.beginFaction(w, 0);
      return ['Your turn begins.'];
    },
    check(w) {
      must(unitsAt(w, [3, 3])[0].side === REBELS, 'the villager should be a rebel');
      must(unitsAt(w, [3, 2]).every((u) => u.tier === 'rebelBase'), 'the tower should be gone');
      must(rebelBaseAt(w, [3, 2]) !== null, 'a rebel base should stand on (3,2)');
    },
  },

  // ---------------------------------------------------------------- Rebels: stealing
  {
    id: 'mint-nearest-base',
    rule: 'Rebels, 1. Steal',
    title: 'A rebel steals the coin on its hex for the nearest rebel base',
    expect: 'The rebel on (3,3) stands on a coin no unit collected. It is 2 hexes from the rebel base on (1,3) and 3 from (6,3). The coin goes to (1,3).',
    setup(w) {
      rebelBase(w, [1, 3], 0);
      rebelBase(w, [6, 3], 0);
      unit(w, REBELS, [3, 3], 'rebel');
      hexCoins(w, [3, 3], 1);
    },
    act(w) {
      economy.rebelsAct(w);
      return [`Base (1,3) coins ${rebelBaseAt(w, [1, 3]).coins}, rebel base (6,3) coins ${rebelBaseAt(w, [6, 3]).coins}`];
    },
    check(w) {
      must(rebelBaseAt(w, [1, 3]).coins === 1, 'the near rebel base should get the coin');
      must(rebelBaseAt(w, [6, 3]).coins === 0, 'the far rebel base should get nothing');
    },
  },
  {
    id: 'mint-tie',
    rule: 'Rebels, 1. Steal',
    title: 'A tie goes to the rebel base first in hex order',
    expect: 'The rebel on (4,3) steals the coin on its hex. It is 2 hexes from both (2,3) and (6,3). (2,3) comes first in hex order, so it gets the coin.',
    setup(w) {
      rebelBase(w, [2, 3], 0);
      rebelBase(w, [6, 3], 0);
      unit(w, REBELS, [4, 3], 'rebel');
      hexCoins(w, [4, 3], 1);
    },
    act(w) {
      economy.rebelsAct(w);
      return [`Base (2,3) coins ${rebelBaseAt(w, [2, 3]).coins}, rebel base (6,3) coins ${rebelBaseAt(w, [6, 3]).coins}`];
    },
    check(w) {
      must(rebelBaseAt(w, [2, 3]).coins === 1, 'the first rebel base in hex order should get the coin');
      must(rebelBaseAt(w, [6, 3]).coins === 0, 'the other rebel base should get nothing');
    },
  },
  {
    id: 'mint-creates-base',
    rule: 'Rebels, 1. Steal',
    title: 'With no rebel base, the stolen coin pays for one beside the rebel',
    expect:
      'There are no rebel bases. The rebel on (4,4) steals the coin on its hex and pays for a rebel base with it. The rebel base is a unit and a hex holds one unit, so it goes on the first free land hex beside the rebel in hex order, (3,4). The new rebel base has 0 coins. The rebel picks (5,4) and moves there.',
    setup(w) {
      unit(w, REBELS, [4, 4], 'rebel');
      hexCoins(w, [4, 4], 1);
    },
    act(w) {
      rebelPicks(w, [[4, 4], [5, 4]]);
      economy.rebelsAct(w);
      return ['Round over.'];
    },
    check(w) {
      must(rebelBaseAt(w, [3, 4]) !== null && rebelBaseAt(w, [3, 4]).coins === 0, 'a rebel base with 0 coins should stand on (3,4)');
      must(unitsAt(w, [5, 4])[0]?.side === REBELS, 'the rebel should move to (5,4)');
    },
  },
  {
    id: 'rebel-steals-nothing',
    rule: 'Rebels, 1. Steal',
    title: 'A rebel on a hex with no coins takes nothing',
    expect: 'The rebel on (3,3) stands on a hex with no coins: it makes none, so the rebel base on (1,3) stays at 0, and no new rebel base is made.',
    setup(w) {
      rebelBase(w, [1, 3], 0);
      unit(w, REBELS, [3, 3], 'rebel');
    },
    act(w) {
      economy.rebelsAct(w);
      return [`Rebel base (1,3) coins ${rebelBaseAt(w, [1, 3]).coins}`];
    },
    check(w) {
      must(rebelBaseAt(w, [1, 3]).coins === 0, 'the rebel base should still hold 0');
    },
  },
  {
    id: 'rebel-not-onto-base',
    rule: 'Rebels, 2. Move',
    title: 'A rebel never steps onto a base: the base is a unit',
    expect:
      'Every neighbour of the rebel on (4,3) is water but (5,3), and your base stands there. The base is a unit, and a hex holds one unit, so the rebel has nowhere to go and stays on (4,3).',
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
      must(treasury.isBase(w, H([5, 3])), 'the base should still stand on (5,3)');
    },
  },
  {
    id: 'rebel-moves',
    rule: 'Rebels, 2. Move',
    title: 'A rebel picks a random hex: a free one beside it, so it moves',
    expect:
      'A rebel picks one hex at random from its own and the six beside it. Here the rebel on (4,3) picks (5,3), which is free land, so it moves there. The far rebel base on (0,6) takes the coin.',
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
      'Two rebels stand on your tiles (3,3) and (4,4). The first picks its own hex, the second picks water on (5,4). Neither moves, so both hexes lose their owner. Your base on (1,3) keeps the rest.',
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
    expect: 'The rebel on (4,3) picks (5,3). Your 0/2 on (6,3) fences the hexes it defends, and its defence range 1 covers (5,3), which is yours, so (5,3) is fenced and the rebel stays put.',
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
    title: 'A rebel cannot step onto a hex beside a base',
    expect: 'As the example above, but your base on (6,3) defends (5,3), which is yours, at range 1, so it fences it. The rebel stays put.',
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
    expect: 'As the 0/2 example, but (5,3) is neutral. The 0/2 defends it, but a fence stands only on hexes its owner holds, so (5,3) is not fenced and the rebel moves there.',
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
      return [`Rebel base (5,3) coins ${rebelBaseAt(w, [5, 3]).coins}`];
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
      'The rebel on (5,3) is beside a 0/2 on (6,3) that fences, so it stands on a fenced hex. It picks (4,3), which is not fenced, so it moves there.',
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
    title: 'A rebel base with more than 2 coins spawns a rebel',
    expect: 'The rebel base on (4,3) has 3 coins. It spends 3 and creates one rebel on a free land hex beside it.',
    setup(w) {
      rebelBase(w, [4, 3], 3);
    },
    act(w) {
      economy.rebelsAct(w);
      return [`Base coins now ${rebelBaseAt(w, [4, 3]).coins}, rebels ${rebelCount(w)}`];
    },
    check(w) {
      must(rebelBaseAt(w, [4, 3]).coins === 0, 'the rebel base should spend 3 coins');
      must(rebelCount(w) === 1, 'one rebel should appear');
    },
  },
  {
    id: 'base-needs-coins',
    rule: 'Rebels, 3. Spawn',
    title: 'A rebel base with 2 coins spawns nothing',
    expect: 'The rebel base on (4,3) has 2 coins, which is not more than 2. It keeps its coins and spawns nothing.',
    setup(w) {
      rebelBase(w, [4, 3], 2);
    },
    act(w) {
      economy.rebelsAct(w);
      return [`Base coins ${rebelBaseAt(w, [4, 3]).coins}, rebels ${rebelCount(w)}`];
    },
    check(w) {
      must(rebelBaseAt(w, [4, 3]).coins === 2, 'the rebel base should keep 2 coins');
      must(rebelCount(w) === 0, 'no rebel should appear');
    },
  },
  {
    id: 'base-spawns-once',
    rule: 'Rebels, 3. Spawn',
    title: 'A rebel base spawns at most one rebel a round',
    expect: 'The rebel base on (4,3) has 9 coins. It spawns one rebel, spending 3, and keeps 6.',
    setup(w) {
      rebelBase(w, [4, 3], 9);
    },
    act(w) {
      economy.rebelsAct(w);
      return [`Base coins ${rebelBaseAt(w, [4, 3]).coins}, rebels ${rebelCount(w)}`];
    },
    check(w) {
      must(rebelBaseAt(w, [4, 3]).coins === 6, `expected 6 coins, got ${rebelBaseAt(w, [4, 3]).coins}`);
      must(rebelCount(w) === 1, 'only one rebel should appear');
    },
  },

  // ---------------------------------------------------------------- Conquest
  {
    id: 'strength-beats-protection',
    rule: 'Conquest and protection',
    title: 'A unit conquers when its attack beats the protection',
    expect: 'A unit takes a hex when its attack is greater than the hex\'s protection. The rival 2/2 on (3,3) gives protection 2. Your 3/3 attacks for 3, so it takes the tile and the 2/2 dies.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      own(w, [3, 3], 1);
      unit(w, 1, [3, 3], 'pikeman');
      unit(w, 0, [2, 3], 'knight');
    },
    act(w) {
      return [move(w, [2, 3], [3, 3])];
    },
    check(w) {
      must(ownerOf(w, [3, 3]) === 0, 'the knight should take the tile');
      must(unitsAt(w, [3, 3]).every((u) => u.side === 0), 'the pikeman should be gone');
    },
  },
  {
    id: 'equal-protection-refused',
    rule: 'Conquest and protection',
    title: 'Equal attack does not conquer',
    expect: 'A unit with attack 2 cannot take a hex with protection 2. The rival 2/2 on (3,3) gives protection 2, and your 2/2 attacks for 2, which is not greater, so it is refused as Protected.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      own(w, [3, 3], 1);
      unit(w, 1, [3, 3], 'pikeman');
      unit(w, 0, [2, 3], 'pikeman');
    },
    act(w) {
      return [move(w, [2, 3], [3, 3])];
    },
    check(w) {
      must(ownerOf(w, [3, 3]) === 1, 'the tile should stay with the rival');
    },
  },
  {
    id: 'base-protects',
    rule: 'Conquest and protection',
    title: 'A base protects the tiles beside it',
    expect: 'The rival base on (4,3) is a 0/1 with defence range 1, so it gives its neighbour (3,3) protection 1. Your 1/1 attacks for 1, which is not greater, so it is refused.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      base(w, [4, 3], 1, 0);
      own(w, [3, 3], 1);
      unit(w, 0, [2, 3], 'villager');
    },
    act(w) {
      return [move(w, [2, 3], [3, 3])];
    },
    check(w) {
      must(ownerOf(w, [3, 3]) === 1, 'the tile should stay with the rival');
    },
  },
  {
    id: 'tower-protects',
    rule: 'Conquest and protection',
    title: 'A unit protects the hexes in its defence range',
    expect: 'The rival 0/2 on (4,3) has defence range 1, so it protects (3,3) with 2. Your 1/1 attacks for 1, which is not greater, so it is refused.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      own(w, [3, 3], 1);
      unit(w, 1, [4, 3], 'tower');
      unit(w, 0, [2, 3], 'villager');
    },
    act(w) {
      return [move(w, [2, 3], [3, 3])];
    },
    check(w) {
      must(ownerOf(w, [3, 3]) === 1, 'the tile should stay with the rival');
    },
  },
  {
    id: 'hero-beats-hero',
    rule: 'Conquest and protection',
    title: 'A 4/3 beats a 4/3: attack 4 is greater than defence 3',
    expect: 'The rival 4/3 on (3,3) gives protection 3. Your 4/3 attacks for 4, which is greater, so it takes the tile and the rival dies.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      own(w, [3, 3], 1);
      unit(w, 1, [3, 3], 'hero');
      unit(w, 0, [2, 3], 'hero');
    },
    act(w) {
      return [move(w, [2, 3], [3, 3])];
    },
    check(w) {
      must(ownerOf(w, [3, 3]) === 0, 'the hero should take the tile');
      must(unitsAt(w, [3, 3]).every((u) => u.side === 0), 'the rival hero should be gone');
    },
  },
  {
    id: 'conquest-kills-rebel',
    rule: 'Conquest and protection',
    title: 'Taking a tile kills the rebel on it',
    expect: 'The tile (3,3) is neutral with a rebel (1/0) on it, so its protection is 0. Your 1/1 takes it and the rebel dies.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      unit(w, REBELS, [3, 3], 'rebel');
      unit(w, 0, [2, 3], 'villager');
    },
    act(w) {
      return [move(w, [2, 3], [3, 3])];
    },
    check(w) {
      must(ownerOf(w, [3, 3]) === 0, 'the villager should take the tile');
      must(unitsAt(w, [3, 3]).every((u) => u.side === 0), 'the rebel should be gone');
    },
  },
  {
    id: 'conquest-takes-rebel-base',
    rule: 'Conquest and protection',
    title: 'A rebel base defends its hex: a 1/1 cannot take it, a 2/2 can',
    expect:
      'The neutral tile (3,3) holds a rebel base with 4 coins. It is a 0/1 with defence range 0, so it protects only its own hex, with 1. Your 1/1 (attack 1) is refused as Protected. Your 2/2 (attack 2) takes the tile and the rebel base is removed.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      own(w, [2, 4], 0);
      rebelBase(w, [3, 3], 4);
      unit(w, 0, [2, 3], 'villager');
      unit(w, 0, [2, 4], 'pikeman');
    },
    act(w) {
      return [
        move(w, [2, 3], [3, 3]),
        move(w, [2, 4], [3, 3]),
      ];
    },
    check(w) {
      must(unitsAt(w, [2, 3]).length === 1, 'the villager should be refused and stay');
      must(ownerOf(w, [3, 3]) === 0, 'the pikeman should take the tile');
      must(rebelBaseAt(w, [3, 3]) === null, 'the rebel base should be removed');
    },
  },
  {
    id: 'water-and-mountain-block',
    rule: 'Map and setup',
    title: 'Water and mountains cannot be entered or taken',
    expect: 'The 1/1 on (2,3) moves only onto land, so it is refused on water (3,3) and on mountain (3,2). Those tiles stay as they are.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      water(w, [3, 3], TERRAIN.WATER);
      water(w, [3, 2], TERRAIN.MOUNTAIN);
      unit(w, 0, [2, 3], 'villager');
    },
    act(w) {
      return [
        move(w, [2, 3], [3, 3], ' water'),
        move(w, [2, 3], [3, 2], ' mountain'),
      ];
    },
    check(w) {
      must(ownerOf(w, [3, 3]) === null, 'the water tile should stay neutral');
      must(ownerOf(w, [3, 2]) === null, 'the mountain tile should stay neutral');
      must(unitsAt(w, [2, 3])[0].side === 0, 'the villager should not have moved');
    },
  },
  {
    id: 'move-only-in-province',
    rule: 'Acting',
    title: 'A unit moves only inside its own province',
    expect: 'The 1/1 on (2,3) belongs to the province of base (1,3). The tile (4,3) belongs to the province of base (5,3), so the move is refused.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      base(w, [5, 3], 0, 10);
      own(w, [4, 3], 0);
      unit(w, 0, [2, 3], 'villager');
    },
    act(w) {
      return [move(w, [2, 3], [4, 3])];
    },
    check(w) {
      must(unitsAt(w, [2, 3])[0].side === 0 && unitsAt(w, [4, 3]).length === 0, 'the villager should not have moved');
    },
  },
  {
    id: 'acts-once',
    rule: 'Acting',
    title: 'A unit acts once per turn',
    expect: 'The 1/1 moves from (2,3) to (3,3). A second move in the same turn, back to (2,3), is refused as Acted.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      own(w, [3, 3], 0);
      unit(w, 0, [2, 3], 'villager');
    },
    act(w) {
      return [
        move(w, [2, 3], [3, 3]),
        move(w, [3, 3], [2, 3]),
      ];
    },
    check(w) {
      must(unitsAt(w, [3, 3]).length === 1, 'the first move should succeed');
      must(unitsAt(w, [2, 3]).length === 0, 'the second move should be refused');
    },
  },

  // ---------------------------------------------------------------- Merging and towers
  {
    id: 'all-merges',
    rule: 'Units and Acting (merge)',
    title: 'Every merge: 1/1 + 1/1 = 2/2, 2/2 + 2/2 = 3/3, 3/3 + 3/3 = 4/3',
    expect:
      'Two units of one kind merge into the kind they merge into. Three pairs, one of each step; each left one moves onto the right one: two 1/1 make a 2/2 on (3,2), two 2/2 make a 3/3 on (3,3), and two 3/3 make a 4/3 on (3,4).',
    setup(w) {
      base(w, [1, 1], 0, 10);
      for (let r = 1; r <= 4; r++) for (let c = 1; c <= 4; c++) own(w, [c, r], 0);
      unit(w, 0, [2, 2], 'villager');
      unit(w, 0, [3, 2], 'villager');
      unit(w, 0, [2, 3], 'pikeman');
      unit(w, 0, [3, 3], 'pikeman');
      unit(w, 0, [2, 4], 'knight');
      unit(w, 0, [3, 4], 'knight');
    },
    act(w) {
      return [
        move(w, [2, 2], [3, 2]),
        move(w, [2, 3], [3, 3]),
        move(w, [2, 4], [3, 4]),
      ];
    },
    check(w) {
      must(unitsAt(w, [3, 2])[0]?.tier === 'pikeman', 'two villagers should make a pikeman');
      must(unitsAt(w, [3, 3])[0]?.tier === 'knight', 'two pikemen should make a knight');
      must(unitsAt(w, [3, 4])[0]?.tier === 'hero', 'two knights should make a hero');
      for (const p of [[2, 2], [2, 3], [2, 4]]) must(unitsAt(w, p).length === 0, `the mover on ${p} should be gone`);
    },
  },
  {
    id: 'no-merge',
    rule: 'Units and Acting (merge)',
    title: 'A unit that merges into nothing, or cannot move, does not merge',
    expect:
      'A 4/3 onto a 4/3 is refused as Blocked: the 4/3 merges into nothing. A 0/2 and the base cannot move at all, so each is refused as CantMove. A 1/1 onto the base is refused as Blocked: the base is a unit of another kind.',
    setup(w) {
      base(w, [1, 1], 0, 10);
      for (let r = 1; r <= 4; r++) for (let c = 1; c <= 4; c++) own(w, [c, r], 0);
      unit(w, 0, [2, 3], 'hero');
      unit(w, 0, [3, 3], 'hero');
      unit(w, 0, [2, 4], 'tower');
      unit(w, 0, [3, 4], 'tower');
      unit(w, 0, [2, 1], 'villager');
    },
    act(w) {
      return [
        move(w, [2, 3], [3, 3]),
        move(w, [2, 4], [3, 4]),
        move(w, [1, 1], [1, 2]),
        move(w, [2, 1], [1, 1]),
      ];
    },
    check(w) {
      for (const p of [[2, 3], [3, 3], [2, 4], [3, 4], [1, 1], [2, 1]]) must(unitsAt(w, p).length === 1, `${p} should keep its unit`);
      must(unitsAt(w, [3, 3])[0].tier === 'hero' && unitsAt(w, [3, 4])[0].tier === 'tower', 'nothing should merge');
      must(unitsAt(w, [1, 1])[0].tier === 'base', 'the base should stay');
    },
  },
  {
    id: 'tower-fixed',
    rule: 'Units and Acting (merge)',
    title: 'A unit that cannot move never moves, and nothing merges into it',
    expect: 'The 0/2 on (2,3) cannot move, so its move to (3,3) is refused as CantMove. A 1/1 moving onto it from (2,2) is refused as Blocked.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      own(w, [2, 2], 0);
      own(w, [3, 3], 0);
      unit(w, 0, [2, 3], 'tower');
      unit(w, 0, [2, 2], 'villager');
    },
    act(w) {
      return [
        move(w, [2, 3], [3, 3]),
        move(w, [2, 2], [2, 3]),
      ];
    },
    check(w) {
      must(unitsAt(w, [2, 3])[0].tier === 'tower', 'the tower should stay on (2,3)');
      must(unitsAt(w, [2, 2])[0].tier === 'villager', 'the villager should stay on (2,2)');
    },
  },

  // ---------------------------------------------------------------- Buying
  {
    id: 'buy-villager',
    rule: 'Buying',
    title: 'Buy a unit at a base and place it in the province',
    expect: 'The base (1,3) has 10 coins. A 1/1 costs 10 and is placed on (2,3), which is in the province. The coins go to 0.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
    },
    act(w) {
      return [buy(w, [1, 3], UnitType.VILLAGER, [2, 3])];
    },
    check(w) {
      must(unitsAt(w, [2, 3])[0]?.tier === 'villager', 'a villager should appear on (2,3)');
      must(coinsOf(w, [1, 3]) === 0, 'the base should pay 10');
    },
  },
  {
    id: 'buy-too-expensive',
    rule: 'Buying',
    title: 'A base cannot buy what the province cannot pay for',
    expect: 'The base has 10 coins and a 2/2 costs 20, so the buy is refused as Cannot.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
    },
    act(w) {
      return [buy(w, [1, 3], UnitType.PIKEMAN, [2, 3])];
    },
    check(w) {
      must(unitsAt(w, [2, 3]).length === 0, 'nothing should be bought');
      must(coinsOf(w, [1, 3]) === 10, 'the coins should be untouched');
    },
  },
  {
    id: 'buy-merges',
    rule: 'Buying',
    title: 'Buying onto your own unit of the same kind merges them',
    expect: 'Your 1/1 stands on (2,3). Buying a 1/1 there merges them into a 2/2, and you pay the 1/1 price, 10.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      unit(w, 0, [2, 3], 'villager');
    },
    act(w) {
      return [buy(w, [1, 3], UnitType.VILLAGER, [2, 3])];
    },
    check(w) {
      must(unitsAt(w, [2, 3]).length === 1 && unitsAt(w, [2, 3])[0].tier === 'pikeman', 'a pikeman should stand there');
      must(coinsOf(w, [1, 3]) === 0, 'the base should pay 10');
    },
  },
  {
    id: 'buy-onto-neutral',
    rule: 'Buying',
    title: 'A bought unit can be placed on a neutral hex in its reach, and takes it',
    expect: 'The province is (1,3) and (2,3). The neutral hex (3,3) is next to it, so a 1/1 bought there conquers it: (3,3) becomes yours, and the 1/1 has used its action.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
    },
    act(w) {
      return [buy(w, [1, 3], UnitType.VILLAGER, [3, 3])];
    },
    check(w) {
      const u = unitsAt(w, [3, 3])[0];
      must(u?.tier === 'villager', 'a villager should appear on (3,3)');
      must(u?.acted, 'it should have used its action');
      must(ownerOf(w, [3, 3]) === 0, '(3,3) should be yours');
      must(coinsOf(w, [1, 3]) === 0, 'the base should pay 10');
    },
  },
  {
    id: 'buy-onto-guarded-neutral',
    rule: 'Buying',
    title: 'A bought unit placed outside must beat the hex\'s defence',
    expect: 'A 1/1 is placed on the neutral hex (3,3), where a rebel base (defence 1) stands. 1 does not beat 1, so the buy is refused as Protected.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      rebelBase(w, [3, 3], 0);
    },
    act(w) {
      return [buy(w, [1, 3], UnitType.VILLAGER, [3, 3])];
    },
    check(w) {
      must(unitsAt(w, [3, 3])[0]?.tier === 'rebelBase', 'the rebel base should stay');
      must(coinsOf(w, [1, 3]) === 10, 'the coins should be untouched');
    },
  },
  {
    id: 'buy-onto-rival',
    rule: 'Buying',
    title: 'A bought unit can be placed on a rival hex in its reach, if it beats its defence',
    expect: 'Faction 1 holds (3,3), defended only by its base at (5,3), two hexes away. A 2/2 bought onto (3,3) beats defence 0, so (3,3) becomes yours.',
    setup(w) {
      base(w, [1, 3], 0, 20);
      own(w, [2, 3], 0);
      base(w, [5, 3], 1, 0);
      own(w, [3, 3], 1);
      own(w, [4, 3], 1);
    },
    act(w) {
      return [buy(w, [1, 3], UnitType.PIKEMAN, [3, 3])];
    },
    check(w) {
      must(unitsAt(w, [3, 3])[0]?.tier === 'pikeman', 'a pikeman should appear on (3,3)');
      must(ownerOf(w, [3, 3]) === 0, '(3,3) should be yours');
    },
  },
  {
    id: 'buy-onto-guarded-rival',
    rule: 'Buying',
    title: 'A bought unit placed on a rival hex must beat its defence',
    expect: 'Faction 1 holds (3,3) with a 1/1 on it. A 1/1 bought onto (3,3) does not beat defence 1, so the buy is refused as Protected.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      base(w, [5, 3], 1, 0);
      own(w, [3, 3], 1);
      own(w, [4, 3], 1);
      unit(w, 1, [3, 3], 'villager');
    },
    act(w) {
      return [buy(w, [1, 3], UnitType.VILLAGER, [3, 3])];
    },
    check(w) {
      must(unitsAt(w, [3, 3])[0]?.side === 1, 'the rival villager should stay');
      must(coinsOf(w, [1, 3]) === 10, 'the coins should be untouched');
    },
  },
  {
    id: 'buy-outside-province',
    rule: 'Buying',
    title: 'A unit cannot be bought out of its reach of the province',
    expect: 'The neutral hex (4,3) is two hexes from the province and a 1/1 reaches one, so the buy is refused as TooFar.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
    },
    act(w) {
      return [buy(w, [1, 3], UnitType.VILLAGER, [4, 3])];
    },
    check(w) {
      must(unitsAt(w, [4, 3]).length === 0, 'nothing should be bought');
    },
  },

  // ---------------------------------------------------------------- Winning
  {
    id: 'win',
    rule: 'Goal',
    title: 'You win when no rival has a unit left',
    expect: 'Your base is the only unit on the map. The rival still holds (5,3) and (6,3), but has no unit there, so the outcome is won.',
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
    expect: 'The rival base on (5,3) stands. You still hold (1,3) and (2,3), but have no unit there, so the outcome is lost.',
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
    title: 'A rival with no base but a unit is still in the game',
    expect: 'The rival has lost its base, but its 1/1 on (5,3) stands on its own land, so the game goes on.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      for (const p of [[5, 3], [6, 3]]) own(w, p, 1);
      unit(w, 1, [5, 3], 'villager');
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
    title: 'Past round 40 with no winner is a draw',
    expect: 'Both sides still hold a base and the round is 41, so the outcome is a draw.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      base(w, [5, 3], 1, 10);
      w.setResource('Turn', { side: 0, round: 41 });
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

// ---------------------------------------------------------------- Every unit against every unit
// The rule is one line: a unit takes a hex when its attack is greater than the hex's protection.
// These maps run it for each pair of kinds, so the page can show which takes which.

/** The kinds that take orders and attack: every unit that can move and has an attack, but the rebel. */
export const ATTACKERS = Object.values(UnitType).filter(
  (t) => t !== UnitType.NONE && t !== UnitType.REBEL && TIERS[t].canMove.length > 0 && TIERS[t].attack > 0,
);
/** The kinds that can stand on a hex to defend it: every unit. */
export const DEFENDERS = Object.values(UnitType).filter((t) => t !== UnitType.NONE);

/** The zombies: they don't take orders, they step by the zombie rule (sim/zombies.js). */
export const ZOMBIE_ATTACKERS = [UnitType.ZOMBIE, UnitType.LADDER_ZOMBIE];

/** The defender of `combination` standing on (3,3): a rival's on a rival tile, or the rebels' on a neutral one. */
function placeDefender(w, defender) {
  if (defender === UnitType.BASE) base(w, [3, 3], 1, 0);
  else if (defender === UnitType.REBEL_BASE) rebelBase(w, [3, 3], 0);
  else if (defender === UnitType.REBEL) unit(w, REBELS, [3, 3], defender);
  else {
    own(w, [3, 3], 1);
    unit(w, 1, [3, 3], defender);
  }
}

/**
 * Your `attacker` on (2,3), in your base's province, moves onto (3,3), where a `defender` stands:
 * a rival's on a rival tile, or the rebels' on a neutral one. Nothing else defends (3,3).
 * Returns the map before and after, the protection of (3,3), and whether the attacker took it.
 */
export function combination(attacker, defender) {
  if (ZOMBIE_ATTACKERS.includes(attacker)) return zombieCombination(attacker, defender);
  const ex = {
    id: `combination-${attacker}-${defender}`,
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      unit(w, 0, [2, 3], attacker);
      placeDefender(w, defender);
    },
    act(w) {
      return [move(w, [2, 3], [3, 3])];
    },
  };
  const before = exampleWorld(ex);
  const protection = protectionAt(before, H([3, 3]));
  const { world, log } = runExample(ex);
  const took = ownerOf(world, [3, 3]) === 0;
  return { before, world, log, protection, took };
}

/**
 * A zombie (`attacker`) on the neutral (2,3) steps onto (3,3), where `defender` stands, if the zombie
 * rule lets it. `took` says whether (3,3) holds a zombie or a haunted base afterwards.
 */
function zombieCombination(attacker, defender) {
  const ex = {
    id: `combination-${attacker}-${defender}`,
    setup(w) {
      unit(w, ZOMBIES, [2, 3], attacker);
      placeDefender(w, defender);
    },
    act(w) {
      const from = H([2, 3]);
      const to = H([3, 3]);
      if (!zombieCanEnter(w, from, to, attacker === UnitType.LADDER_ZOMBIE)) return [`${attacker} (2,3) -> (3,3): refused by the zombie rule`];
      zombieEnter(w, unitIdAt(w, [2, 3]), from, to);
      return [`${attacker} (2,3) -> (3,3): ok`];
    },
  };
  const before = exampleWorld(ex);
  const protection = protectionAt(before, H([3, 3]));
  const { world, log } = runExample(ex);
  const took = unitsAt(world, [3, 3]).some((u) => u.side === ZOMBIES);
  return { before, world, log, protection, took, zombie: true };
}
