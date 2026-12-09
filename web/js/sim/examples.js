// Sample maps: one small hand-built battlefield for each rule in RULES.md. Each example
// sets up a few hexes, runs the rule, and checks the result. The maps are drawn as text
// so they can be read without the game.
//
// Cell legend (4 characters per hex):
//   1st: tile owner 0, 1, 2, or '.' for neutral land; '~' level -1, 'f' level 1
//   2nd: 'B' base, 'R' rebel base, or ' '
//   3rd: unit side 0, 1, 2, or 'R' for rebels, or ' ' for none
//   4th: unit tier v villager, p pikeman, k knight, h hero, t tower, or ' '

import { fromOffset, neighbors, sameHex } from '../core/hex.js';
import { openWorld, applyCommand, outcome } from './world.js';
import { snapshot, spawnUnit, spawnBase } from './rules.js';
import { CommandError } from './errors.js';
import * as territory from './territory.js';
import * as economy from './economy.js';
import { REBELS } from './constants.js';
import { LAND_LEVEL, WATER_LEVEL, FOREST_LEVEL } from '../map/mapgen.js';

/** Sample maps are small so each one fits on screen. */
export const SAMPLE_COLS = 9;
export const SAMPLE_ROWS = 7;

const TIER_GLYPH = { villager: 'v', pikeman: 'p', knight: 'k', hero: 'h', tower: 't' };
/** The glyph of a tile that is not flat land: '~' for level -1, 'f' for level 1. */
const LEVEL_GLYPH = { [WATER_LEVEL]: '~', [FOREST_LEVEL]: 'f' };

/** A world of plain land, with no owners, bases or units. */
export function blankWorld(seed = 1) {
  const tiles = [];
  for (let r = 0; r < SAMPLE_ROWS; r++) {
    for (let c = 0; c < SAMPLE_COLS; c++) {
      tiles.push({ hex: fromOffset(c, r), biome: 'plains', level: LAND_LEVEL, region: 0 });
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
function water(w, p, level = WATER_LEVEL) {
  w.get(tileOf(w, p), 'TileTerrain').level = level;
}
function base(w, p, owner, coins) {
  own(w, p, owner);
  spawnBase(w, owner, H(p), coins);
}
function rebelBase(w, p, coins) {
  w.insert(tileOf(w, p), 'RebelBase', { coins });
}
function unit(w, side, p, tier) {
  return spawnUnit(w, side, H(p), tier, false);
}
function setTurn(w, side) {
  w.setResource('Turn', { side, round: w.resource('Turn').round });
}

const units = (w) => snapshot(w);
// The units on a hex, not counting the base: the base is a unit, but the examples count the army.
const unitsAt = (w, p) => units(w).filter((u) => sameHex(u.hex, H(p)) && u.tier !== 'base');
const unitIdAt = (w, p) => {
  const u = unitsAt(w, p)[0];
  if (!u) throw new Error(`no unit at ${p}`);
  return u.entity;
};
const ownerOf = (w, p) => territory.ownerAt(w, H(p));
const coinsOf = (w, p) => w.get(territory.baseAt(w, H(p)), 'Base').coins;
const rebelBaseAt = (w, p) => (w.has(tileOf(w, p), 'RebelBase') ? w.get(tileOf(w, p), 'RebelBase') : null);
const rebelCount = (w) => units(w).filter((u) => u.side === REBELS).length;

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

/** Draws the map as text: one row per line, odd rows shifted right. */
export function render(w) {
  const lines = [];
  for (let r = 0; r < SAMPLE_ROWS; r++) {
    const cells = [];
    for (let c = 0; c < SAMPLE_COLS; c++) {
      const h = H([c, r]);
      const tile = territory.tileEntity(w, h);
      const level = w.get(tile, 'TileTerrain').level;
      const owner = territory.ownerAt(w, h);
      const first = level in LEVEL_GLYPH ? LEVEL_GLYPH[level] : owner === null ? '.' : String(owner);
      const second = territory.isBase(w, h) ? 'B' : w.has(tile, 'RebelBase') ? 'R' : ' ';
      const u = unitsAt(w, [c, r])[0];
      const third = u ? (u.side === REBELS ? 'R' : String(u.side)) : ' ';
      const fourth = u ? TIER_GLYPH[u.tier] : ' ';
      cells.push(first + second + third + fourth);
    }
    lines.push(`${r % 2 ? '  ' : ''}${cells.join(' ')}`);
  }
  return lines.join('\n');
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
    title: 'Land with no base is not a province',
    expect: 'The three tiles have no base, so they are in no province. They stay yours, but earn nothing at the start of your turn.',
    setup(w) {
      for (const p of [[1, 1], [2, 1], [3, 1]]) own(w, p, 0);
    },
    act(w) {
      economy.beginFaction(w, 0);
      return ['Your turn begins.'];
    },
    check(w) {
      for (const p of [[1, 1], [2, 1], [3, 1]]) must(ownerOf(w, p) === 0, `${p} should stay yours`);
      must(territory.provinces(w, 0).length === 0, 'no base, no province');
    },
  },
  {
    id: 'bridge-captured',
    rule: 'Provinces',
    title: 'Taking a bridge tile cuts off the tiles beyond it',
    expect:
      'The rival knight takes (2,3), the bridge between your base and (3,3)-(4,3). Those two tiles are no longer joined to a base: they stay yours, but are in no province and earn nothing. Your base keeps (1,3).',
    setup(w) {
      base(w, [1, 3], 0, 10);
      for (const p of [[2, 3], [3, 3], [4, 3]]) own(w, p, 0);
      base(w, [2, 1], 1, 10);
      own(w, [2, 2], 1);
      unit(w, 1, [2, 2], 'knight');
      setTurn(w, 1);
    },
    act(w) {
      return [attempt(w, 'Knight (2,2) -> (2,3)', { type: 'Move', unit: unitIdAt(w, [2, 2]), to: H([2, 3]) })];
    },
    check(w) {
      must(ownerOf(w, [2, 3]) === 1, 'the rival holds the bridge');
      must(ownerOf(w, [3, 3]) === 0 && ownerOf(w, [4, 3]) === 0, 'the cut-off tiles stay yours');
      must(territory.provinceOf(w, H([3, 3])) === null, '(3,3) should be in no province');
      must(territory.provinceOf(w, H([1, 3])).tiles.length === 1, 'your province is only the base tile');
      must(ownerOf(w, [1, 3]) === 0, 'your base keeps its tile');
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
    expect: 'The same province as the income example, but a rebel stands on (3,3). Income is 3, so the base goes to 13.',
    setup(w) {
      base(w, [2, 3], 0, 10);
      for (const p of [[3, 3], [2, 2], [3, 2]]) own(w, p, 0);
      unit(w, REBELS, [3, 3], 'villager');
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
    expect: 'Budget is 10 + 4 = 14. The pikeman costs 6 upkeep, so the base keeps 8 and the pikeman stays loyal.',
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
      'Budget is 0 + 4 = 4 and the pikeman costs 6, so it cannot pay. The pikeman turns rebel. The base keeps the whole budget, 4 coins.',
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

  // ---------------------------------------------------------------- Rebels: turning
  {
    id: 'cut-off-unit-rebels',
    rule: 'Rebels',
    title: 'A unit cut off from every base turns rebel',
    expect: 'The villager on (5,3) has no province to belong to, so it turns rebel at the start of your turn.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      own(w, [5, 3], 0);
      unit(w, 0, [5, 3], 'villager');
    },
    act(w) {
      economy.beginFaction(w, 0);
      return ['Your turn begins.'];
    },
    check(w) {
      must(unitsAt(w, [5, 3])[0].side === REBELS, 'the villager should be a rebel');
    },
  },
  {
    id: 'cut-off-tower-base',
    rule: 'Rebels',
    title: 'A tower cut off from every base becomes a rebel base',
    expect: 'The tower on (5,3) is removed and leaves a rebel base on its hex, with 0 coins.',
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
      must(unitsAt(w, [5, 3]).length === 0, 'the tower should be gone');
      must(rebelBaseAt(w, [5, 3]) !== null && rebelBaseAt(w, [5, 3]).coins === 0, 'a rebel base with 0 coins should stand there');
    },
  },
  {
    id: 'unpaid-tower-base',
    rule: 'Rebels',
    title: 'A tower whose province cannot pay becomes a rebel base',
    expect:
      'Budget is 0 + 3 = 3. Upkeep is 2 for the villager plus 2 for the tower, 4 in all, so it cannot pay. The villager turns rebel and the tower becomes a rebel base on (3,2).',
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
      must(unitsAt(w, [3, 2]).length === 0, 'the tower should be gone');
      must(rebelBaseAt(w, [3, 2]) !== null, 'a rebel base should stand on (3,2)');
    },
  },

  // ---------------------------------------------------------------- Rebels: minting
  {
    id: 'mint-nearest-base',
    rule: 'Rebels, 1. Mint',
    title: 'A rebel mints into the nearest rebel base',
    expect: 'The rebel on (3,3) is 2 hexes from the rebel base on (1,3) and 3 from (6,3). The coin goes to (1,3).',
    setup(w) {
      rebelBase(w, [1, 3], 0);
      rebelBase(w, [6, 3], 0);
      unit(w, REBELS, [3, 3], 'villager');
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
    rule: 'Rebels, 1. Mint',
    title: 'A tie goes to the rebel base first in hex order',
    expect: 'The rebel on (4,3) is 2 hexes from both (2,3) and (6,3). (2,3) comes first in hex order, so it gets the coin.',
    setup(w) {
      rebelBase(w, [2, 3], 0);
      rebelBase(w, [6, 3], 0);
      unit(w, REBELS, [4, 3], 'villager');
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
    rule: 'Rebels, 1. Mint',
    title: 'With no rebel base, the coin pays for one under the rebel',
    expect:
      'There are no rebel bases. The rebel on (4,4) pays for a rebel base on its own hex. No coin is made, the new rebel base has 0 coins, and it fences the rebel in, so the rebel stays put.',
    setup(w) {
      unit(w, REBELS, [4, 4], 'villager');
    },
    act(w) {
      economy.rebelsAct(w);
      return ['Round over.'];
    },
    check(w) {
      must(rebelBaseAt(w, [4, 4]) !== null && rebelBaseAt(w, [4, 4]).coins === 0, 'a rebel base with 0 coins should stand on (4,4)');
      must(unitsAt(w, [4, 4]).length === 1, 'the rebel should still be on (4,4)');
    },
  },
  {
    id: 'mint-no-base-on-base',
    rule: 'Rebels, 1. Mint',
    title: 'No rebel base can be made on a base',
    expect:
      'There are no rebel bases and the rebel stands on a base at (4,4). No rebel base is made and no coin is minted. The rebel then moves to a neighbouring hex.',
    setup(w) {
      base(w, [4, 4], null, 0);
      unit(w, REBELS, [4, 4], 'villager');
    },
    act(w) {
      economy.rebelsAct(w);
      return ['Round over.'];
    },
    check(w) {
      must(rebelBaseAt(w, [4, 4]) === null, 'no rebel base should be made on the base');
      must(unitsAt(w, [4, 4]).length === 0, 'the rebel should have moved off the base');
    },
  },

  // ---------------------------------------------------------------- Rebels: moving and fences
  {
    id: 'rebel-moves',
    rule: 'Rebels, 2. Move',
    title: 'A rebel moves to a random empty land hex beside it',
    expect:
      'The rebel on (4,3) has six land neighbours and nothing on them. It moves to one of them. The far rebel base on (0,6) takes the coin.',
    setup(w) {
      rebelBase(w, [0, 6], 0);
      unit(w, REBELS, [4, 3], 'villager');
    },
    act(w) {
      economy.rebelsAct(w);
      const r = units(w).find((u) => u.side === REBELS);
      return [`Rebel now on (${r.hex.q},${r.hex.r})`];
    },
    check(w) {
      const r = units(w).find((u) => u.side === REBELS);
      must(neighbors(H([4, 3])).some((n) => sameHex(n, r.hex)), 'the rebel should move to a neighbour of (4,3)');
    },
  },
  {
    id: 'rebel-stays-boxed-in',
    rule: 'Rebels, 2. Move',
    title: 'A rebel with no empty land beside it stays put',
    expect: 'Every neighbour of (4,3) is water, so the rebel has nowhere to go and stays on (4,3).',
    setup(w) {
      rebelBase(w, [0, 6], 0);
      unit(w, REBELS, [4, 3], 'villager');
      for (const p of [[5, 3], [3, 3], [4, 2], [5, 2], [4, 4], [5, 4]]) water(w, p);
    },
    act(w) {
      economy.rebelsAct(w);
      return ['Round over.'];
    },
    check(w) {
      must(unitsAt(w, [4, 3])[0]?.side === REBELS, 'the rebel should stay on (4,3)');
    },
  },
  {
    id: 'fenced-by-tower',
    rule: 'Rebels, 2. Move (fenced)',
    title: 'A rebel cannot step onto a hex beside a tower',
    expect:
      'The only free neighbour of the rebel on (4,3) is (5,3). A tower on (6,3) fences (5,3), so the rebel stays put.',
    setup(w) {
      rebelBase(w, [0, 6], 0);
      unit(w, REBELS, [4, 3], 'villager');
      for (const p of [[3, 3], [4, 2], [5, 2], [4, 4], [5, 4]]) water(w, p);
      unit(w, 0, [6, 3], 'tower');
    },
    act(w) {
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
    title: 'A rebel cannot step onto a hex beside a rebel base',
    expect:
      'As the tower example, but a rebel base on (6,3) fences (5,3). The rebel stays put. The rebel base is nearest, so it takes the coin.',
    setup(w) {
      rebelBase(w, [0, 6], 0);
      rebelBase(w, [6, 3], 0);
      unit(w, REBELS, [4, 3], 'villager');
      for (const p of [[3, 3], [4, 2], [5, 2], [4, 4], [5, 4]]) water(w, p);
    },
    act(w) {
      economy.rebelsAct(w);
      return [`Base (6,3) coins ${rebelBaseAt(w, [6, 3]).coins}`];
    },
    check(w) {
      must(unitsAt(w, [4, 3])[0]?.side === REBELS, 'the rebel should stay on (4,3)');
      must(rebelBaseAt(w, [6, 3]).coins === 1, 'the nearest rebel base should get the coin');
    },
  },
  {
    id: 'leave-a-fence',
    rule: 'Rebels, 2. Move (fenced)',
    title: 'A rebel already on a fenced hex may leave it',
    expect:
      'The rebel on (5,3) is beside a tower on (6,3), so it stands on a fenced hex. Its only free neighbour is (4,3), which is not fenced, so it moves there.',
    setup(w) {
      rebelBase(w, [0, 6], 0);
      unit(w, REBELS, [5, 3], 'villager');
      unit(w, 0, [6, 3], 'tower');
      for (const p of [[5, 2], [6, 2], [5, 4], [6, 4]]) water(w, p);
    },
    act(w) {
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
    expect: 'The rival pikeman on (3,3) gives protection 2. Your knight has attack 3, so it takes the tile and the pikeman dies.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      own(w, [3, 3], 1);
      unit(w, 1, [3, 3], 'pikeman');
      unit(w, 0, [2, 3], 'knight');
    },
    act(w) {
      return [attempt(w, 'Knight (2,3) -> (3,3)', { type: 'Move', unit: unitIdAt(w, [2, 3]), to: H([3, 3]) })];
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
    expect: 'The rival pikeman on (3,3) gives protection 2. Your pikeman also has attack 2, which is not greater, so it is refused as Protected.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      own(w, [3, 3], 1);
      unit(w, 1, [3, 3], 'pikeman');
      unit(w, 0, [2, 3], 'pikeman');
    },
    act(w) {
      return [attempt(w, 'Pikeman (2,3) -> (3,3)', { type: 'Move', unit: unitIdAt(w, [2, 3]), to: H([3, 3]) })];
    },
    check(w) {
      must(ownerOf(w, [3, 3]) === 1, 'the tile should stay with the rival');
    },
  },
  {
    id: 'base-protects',
    rule: 'Conquest and protection',
    title: 'A base protects the tiles beside it',
    expect: 'The rival base on (4,3) gives its neighbour (3,3) protection 1. A villager has attack 1, so it is refused.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      base(w, [4, 3], 1, 0);
      own(w, [3, 3], 1);
      unit(w, 0, [2, 3], 'villager');
    },
    act(w) {
      return [attempt(w, 'Villager (2,3) -> (3,3)', { type: 'Move', unit: unitIdAt(w, [2, 3]), to: H([3, 3]) })];
    },
    check(w) {
      must(ownerOf(w, [3, 3]) === 1, 'the tile should stay with the rival');
    },
  },
  {
    id: 'tower-protects',
    rule: 'Conquest and protection',
    title: 'A tower protects the tiles beside it',
    expect: 'The rival tower on (4,3) has defence 1 and protects (3,3). A villager has attack 1, which is not greater, so it is refused.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      own(w, [3, 3], 1);
      unit(w, 1, [4, 3], 'tower');
      unit(w, 0, [2, 3], 'villager');
    },
    act(w) {
      return [attempt(w, 'Villager (2,3) -> (3,3)', { type: 'Move', unit: unitIdAt(w, [2, 3]), to: H([3, 3]) })];
    },
    check(w) {
      must(ownerOf(w, [3, 3]) === 1, 'the tile should stay with the rival');
    },
  },
  {
    id: 'hero-ignores-protection',
    rule: 'Conquest and protection',
    title: 'A hero ignores protection',
    expect: 'The rival hero on (3,3) gives protection 4. Your hero still takes the tile, and the rival hero dies.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      own(w, [3, 3], 1);
      unit(w, 1, [3, 3], 'hero');
      unit(w, 0, [2, 3], 'hero');
    },
    act(w) {
      return [attempt(w, 'Hero (2,3) -> (3,3)', { type: 'Move', unit: unitIdAt(w, [2, 3]), to: H([3, 3]) })];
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
    expect: 'The tile (3,3) is neutral with a rebel on it. Your villager takes it and the rebel dies.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      unit(w, REBELS, [3, 3], 'villager');
      unit(w, 0, [2, 3], 'villager');
    },
    act(w) {
      return [attempt(w, 'Villager (2,3) -> (3,3)', { type: 'Move', unit: unitIdAt(w, [2, 3]), to: H([3, 3]) })];
    },
    check(w) {
      must(ownerOf(w, [3, 3]) === 0, 'the villager should take the tile');
      must(unitsAt(w, [3, 3]).every((u) => u.side === 0), 'the rebel should be gone');
    },
  },
  {
    id: 'conquest-takes-rebel-base',
    rule: 'Conquest and protection',
    title: 'Taking a tile removes the rebel base on it',
    expect: 'The neutral tile (3,3) holds a rebel base with 4 coins. Your villager takes the tile and the base is removed.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      rebelBase(w, [3, 3], 4);
      unit(w, 0, [2, 3], 'villager');
    },
    act(w) {
      return [attempt(w, 'Villager (2,3) -> (3,3)', { type: 'Move', unit: unitIdAt(w, [2, 3]), to: H([3, 3]) })];
    },
    check(w) {
      must(ownerOf(w, [3, 3]) === 0, 'the villager should take the tile');
      must(rebelBaseAt(w, [3, 3]) === null, 'the base should be removed');
    },
  },
  {
    id: 'water-and-forest-block',
    rule: 'Map and setup',
    title: 'Water and forest cannot be entered or taken',
    expect: 'The villager on (2,3) is refused on water (3,3) and on forest (3,2). Those tiles stay as they are.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      water(w, [3, 3], WATER_LEVEL);
      water(w, [3, 2], FOREST_LEVEL);
      unit(w, 0, [2, 3], 'villager');
    },
    act(w) {
      const id = unitIdAt(w, [2, 3]);
      return [
        attempt(w, 'Villager (2,3) -> (3,3) water', { type: 'Move', unit: id, to: H([3, 3]) }),
        attempt(w, 'Villager (2,3) -> (3,2) forest', { type: 'Move', unit: id, to: H([3, 2]) }),
      ];
    },
    check(w) {
      must(ownerOf(w, [3, 3]) === null, 'the water tile should stay neutral');
      must(ownerOf(w, [3, 2]) === null, 'the forest tile should stay neutral');
      must(unitsAt(w, [2, 3])[0].side === 0, 'the villager should not have moved');
    },
  },
  {
    id: 'move-only-in-province',
    rule: 'Acting',
    title: 'A unit moves only inside its own province',
    expect: 'The villager on (2,3) belongs to the province of base (1,3). The tile (4,3) belongs to the province of base (5,3), so the move is refused.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      base(w, [5, 3], 0, 10);
      own(w, [4, 3], 0);
      unit(w, 0, [2, 3], 'villager');
    },
    act(w) {
      return [attempt(w, 'Villager (2,3) -> (4,3)', { type: 'Move', unit: unitIdAt(w, [2, 3]), to: H([4, 3]) })];
    },
    check(w) {
      must(unitsAt(w, [2, 3])[0].side === 0 && unitsAt(w, [4, 3]).length === 0, 'the villager should not have moved');
    },
  },
  {
    id: 'acts-once',
    rule: 'Acting',
    title: 'A unit acts once per turn',
    expect: 'The villager moves from (1,3) to (2,3). A second move in the same turn is refused as Acted.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      own(w, [2, 2], 0);
      unit(w, 0, [1, 3], 'villager');
    },
    act(w) {
      const id = unitIdAt(w, [1, 3]);
      return [
        attempt(w, 'Villager (1,3) -> (2,3)', { type: 'Move', unit: id, to: H([2, 3]) }),
        attempt(w, 'Villager (2,3) -> (2,2)', { type: 'Move', unit: id, to: H([2, 2]) }),
      ];
    },
    check(w) {
      must(unitsAt(w, [2, 3]).length === 1, 'the first move should succeed');
      must(unitsAt(w, [2, 2]).length === 0, 'the second move should be refused');
    },
  },

  // ---------------------------------------------------------------- Merging and towers
  {
    id: 'villagers-merge',
    rule: 'Units and Acting (merge)',
    title: 'Two villagers merge into a pikeman',
    expect: 'The villager on (1,3) moves onto the villager on (2,3). The moving one is removed and the other becomes a pikeman.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      unit(w, 0, [1, 3], 'villager');
      unit(w, 0, [2, 3], 'villager');
    },
    act(w) {
      return [attempt(w, 'Villager (1,3) -> (2,3)', { type: 'Move', unit: unitIdAt(w, [1, 3]), to: H([2, 3]) })];
    },
    check(w) {
      must(unitsAt(w, [2, 3]).length === 1 && unitsAt(w, [2, 3])[0].tier === 'pikeman', 'a pikeman should stand on (2,3)');
      must(unitsAt(w, [1, 3]).length === 0, 'the villager should be gone from (1,3)');
    },
  },
  {
    id: 'heroes-no-merge',
    rule: 'Units and Acting (merge)',
    title: 'Heroes do not merge',
    expect: 'The hero on (1,3) moves onto the hero on (2,3). The move is refused as Blocked.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      unit(w, 0, [1, 3], 'hero');
      unit(w, 0, [2, 3], 'hero');
    },
    act(w) {
      return [attempt(w, 'Hero (1,3) -> (2,3)', { type: 'Move', unit: unitIdAt(w, [1, 3]), to: H([2, 3]) })];
    },
    check(w) {
      must(unitsAt(w, [1, 3]).length === 1 && unitsAt(w, [2, 3]).length === 1, 'both heroes should stay');
    },
  },
  {
    id: 'tower-fixed',
    rule: 'Towers',
    title: 'Towers never move and cannot be merged into',
    expect: 'The tower on (2,3) cannot move, so it is refused as Fixed. A villager moving onto it is refused as Blocked.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      own(w, [2, 2], 0);
      unit(w, 0, [2, 3], 'tower');
      unit(w, 0, [1, 3], 'villager');
    },
    act(w) {
      return [
        attempt(w, 'Tower (2,3) -> (2,2)', { type: 'Move', unit: unitIdAt(w, [2, 3]), to: H([2, 2]) }),
        attempt(w, 'Villager (1,3) -> (2,3)', { type: 'Move', unit: unitIdAt(w, [1, 3]), to: H([2, 3]) }),
      ];
    },
    check(w) {
      must(unitsAt(w, [2, 3])[0].tier === 'tower', 'the tower should stay on (2,3)');
      must(unitsAt(w, [1, 3])[0].tier === 'villager', 'the villager should stay on (1,3)');
    },
  },

  // ---------------------------------------------------------------- Buying
  {
    id: 'buy-villager',
    rule: 'Buying',
    title: 'Buy a unit at a base and place it in the province',
    expect: 'The base (1,3) has 10 coins. A villager costs 10 and is placed on (2,3), which is in the province. The coins go to 0.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
    },
    act(w) {
      try {
        applyCommand(w, { type: 'Buy', base: H([1, 3]), tier: 'villager', at: H([2, 3]) });
        return ['Bought a villager on (2,3)'];
      } catch (e) {
        return [`Buy refused: ${e.code}`];
      }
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
    expect: 'The base has 10 coins and a pikeman costs 20, so the buy is refused as Cannot.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
    },
    act(w) {
      return [attempt(w, 'Buy pikeman at (2,3)', { type: 'Buy', base: H([1, 3]), tier: 'pikeman', at: H([2, 3]) })];
    },
    check(w) {
      must(unitsAt(w, [2, 3]).length === 0, 'nothing should be bought');
      must(coinsOf(w, [1, 3]) === 10, 'the coins should be untouched');
    },
  },
  {
    id: 'buy-merges',
    rule: 'Buying',
    title: 'Buying onto your own unit of the same tier merges them',
    expect: 'Your villager stands on (2,3). Buying a villager there merges them into a pikeman, and you pay the villager price, 10.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
      unit(w, 0, [2, 3], 'villager');
    },
    act(w) {
      return [attempt(w, 'Buy villager onto (2,3)', { type: 'Buy', base: H([1, 3]), tier: 'villager', at: H([2, 3]) })];
    },
    check(w) {
      must(unitsAt(w, [2, 3]).length === 1 && unitsAt(w, [2, 3])[0].tier === 'pikeman', 'a pikeman should stand there');
      must(coinsOf(w, [1, 3]) === 0, 'the base should pay 10');
    },
  },
  {
    id: 'buy-outside-province',
    rule: 'Buying',
    title: 'A unit cannot be bought outside the base\'s province',
    expect: 'The hex (4,3) is neutral and outside the base\'s province, so the buy is refused as Occupied.',
    setup(w) {
      base(w, [1, 3], 0, 10);
      own(w, [2, 3], 0);
    },
    act(w) {
      return [attempt(w, 'Buy villager at (4,3)', { type: 'Buy', base: H([1, 3]), tier: 'villager', at: H([4, 3]) })];
    },
    check(w) {
      must(unitsAt(w, [4, 3]).length === 0, 'nothing should be bought');
    },
  },

  // ---------------------------------------------------------------- Winning
  {
    id: 'win',
    rule: 'Goal',
    title: 'You win when both rivals have no bases',
    expect: 'Your base is the only base on the map, so the outcome is won.',
    setup(w) {
      base(w, [1, 3], 0, 10);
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
    title: 'You lose when you have no bases',
    expect: 'The rival base on (5,3) stands and you have none, so the outcome is lost.',
    setup(w) {
      base(w, [5, 3], 1, 10);
    },
    act(w) {
      return [`Outcome: ${outcome(w)}`];
    },
    check(w) {
      must(outcome(w) === 'lost', `expected lost, got ${outcome(w)}`);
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

/** Builds an example's map, runs it, and returns the text for printing or reporting. */
export function runExample(example) {
  const w = blankWorld();
  example.setup(w);
  territory.assignBases(w);
  const before = render(w);
  const log = example.act ? example.act(w) : [];
  const after = render(w);
  return { world: w, before, after, log };
}
