// Plays one turn of a rival AI on each of Konkr's test maps for its AI, and reports what it did
// and how it left its position, so our AI can be measured against what each map's name asks for.
// Each map is a saved position (web/js/game/konkr-position.js): the AI plays the faction whose
// turn it is. It also plays whole AI-only games on a few seeds.
// Run: node web/tools/ai-test-maps.mjs [current|greedy] [path to a Konkr release's assets folder]

import { readFileSync } from 'node:fs';
import { readKonkrText } from '../js/game/konkr-map.js';
import { konkrPosition } from '../js/game/konkr-position.js';
import { applyCommand, outcome } from '../js/sim/world.js';
import { snapshot, canConquer } from '../js/sim/rules.js';
import { skirmish } from '../js/sim/scenario.js';
import { FACTIONS } from '../js/sim/constants.js';
import { CommandError } from '../js/sim/errors.js';
import * as territory from '../js/sim/territory.js';
import * as treasury from '../js/sim/treasury.js';
import { provinceIncome, provinceUpkeep } from '../js/sim/economy.js';
import * as current from '../js/sim/ai.js';
import * as greedy from '../js/sim/ai-greedy.js';

const which = process.argv[2] ?? 'current';
const ai = which === 'greedy' ? greedy : current;
const assets = process.argv[3] ?? '/home/tharak/Documents/git/hexmapGame/_site/releases/2.38.7/assets';
const levels = JSON.parse(readFileSync(`${assets}/test-maps.json`, 'utf8')).levels;

const hexText = (h) => `${h.q},${h.r}`;

/** Plays `side`'s turn with the AI, up to 64 commands. Returns what it did, as text. */
function playTurn(world, side) {
  const done = [];
  for (let i = 0; i < 64; i++) {
    const cmd = ai.nextCommand(world, side);
    if (!cmd) break;
    const before = cmd.type === 'Move' ? world.get(cmd.unit, 'HexPos').hex : null;
    const tier = cmd.type === 'Move' ? world.get(cmd.unit, 'Unit').tier : cmd.tier;
    const owner = cmd.type === 'Move' ? territory.ownerAt(world, cmd.to) : territory.ownerAt(world, cmd.at ?? cmd.from);
    try {
      applyCommand(world, cmd);
    } catch (e) {
      if (e instanceof CommandError) {
        done.push(`REFUSED ${cmd.type} (${e.code ?? e.message})`);
        break;
      }
      throw e;
    }
    const whose = owner === side ? 'own' : owner === null ? 'neutral' : `f${owner}`;
    if (cmd.type === 'Move') done.push(`${tier} ${hexText(before)}>${hexText(cmd.to)} (${whose})`);
    else if (cmd.type === 'Buy') done.push(`buy ${cmd.tier} @${hexText(cmd.at)} (${whose})`);
    else done.push(`${cmd.type} ${tier ?? ''}`);
  }
  return done;
}

/** The hexes of `side` some rival unit could take next turn, and whether a base of `side` is among them. */
function threats(world, side) {
  const rivals = snapshot(world).filter((u) => u.side !== side && u.side < FACTIONS && u.canMove.length > 0);
  const mine = [...world.resource('TileIndex').values()]
    .map((t) => world.get(t, 'HexPos').hex)
    .filter((h) => territory.ownerAt(world, h) === side);
  let open = 0;
  let baseOpen = false;
  for (const h of mine) {
    const takeable = rivals.some((r) => {
      try {
        canConquer(world, r.entity, h);
        return true;
      } catch (e) {
        if (e instanceof CommandError) return false;
        throw e;
      }
    });
    if (takeable) {
      open++;
      if (treasury.isBase(world, h)) baseOpen = true;
    }
  }
  return { open, baseOpen };
}

/** A summary of `side`'s position: hexes, units, coins, next turn's income and upkeep, threats. */
function position(world, side) {
  const provinces = territory.provinces(world, side);
  const units = snapshot(world).filter((u) => u.side === side);
  return {
    hexes: provinces.reduce((n, p) => n + p.tiles.length, 0),
    army: units.filter((u) => u.canMove.length > 0).length,
    towers: units.filter((u) => u.tier === 'tower').length,
    coins: provinces.reduce((n, p) => n + treasury.treasuryOf(world, p), 0),
    income: provinces.reduce((n, p) => n + provinceIncome(world, p), 0),
    upkeep: provinces.reduce((n, p) => n + provinceUpkeep(world, p), 0),
    idle: units.filter((u) => u.canMove.length > 0 && !u.acted).length,
    ...threats(world, side),
  };
}

const show = (p) => `hex ${p.hexes} army ${p.army} tow ${p.towers} coins ${p.coins} inc ${p.income} upk ${p.upkeep} open ${p.open}${p.baseOpen ? ' BASE-OPEN' : ''}`;

console.log(`AI: ${which}\n`);
for (const level of levels) {
  const { world, side, notes } = konkrPosition(await readKonkrText(level.data));
  const before = position(world, side);
  const did = playTurn(world, side);
  const after = position(world, side);
  console.log(`${level.id} — ${level.name}`);
  console.log(`  before ${show(before)}`);
  console.log(`  after  ${show(after)} idle ${after.idle}`);
  console.log(`  did    ${did.length ? did.join('; ') : 'nothing'}`);
  if (notes.length) console.log(`  notes  ${notes.join('; ')}`);
}

// Whole games with the AI on every faction.
console.log('\nAI-only games:');
for (const seed of [1, 2, 3, 9, 11, 17]) {
  const world = skirmish(seed);
  let result = outcome(world);
  while (result === 'ongoing') {
    const side = world.resource('Turn').side;
    for (let i = 0; i < 64; i++) {
      const cmd = ai.nextCommand(world, side);
      if (!cmd) break;
      applyCommand(world, cmd);
    }
    applyCommand(world, { type: 'EndTurn' });
    result = outcome(world);
  }
  console.log(`  seed ${seed}: ${result} in ${world.resource('Turn').round} rounds`);
}
