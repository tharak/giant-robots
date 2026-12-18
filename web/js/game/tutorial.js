// The tutorial: short lessons, each a small map played with the game's own controls. A lesson
// explains one rule, sets a goal, and is done when the world shows the goal reached; then the
// next lesson starts. The rules themselves are the game's: nothing here bends them.
//
// A lesson's map is two layers of text, one line per row, the top line the top of the map:
//   land:  ~ water   . neutral land   ^ mountain   1 2 3  land of you, rival 1, rival 2
//   units: . nothing   B base   v villager   p pikeman   k knight   t tower   r rebel   z zombie
// A unit belongs to whoever owns its tile; rebels and zombies to no one.

import { fromOffset } from '../core/hex.js';
import { islandMap } from '../map/islands.js';
import { openWorld, basesPerFaction } from '../sim/world.js';
import { spawnBase, spawnUnit, snapshot } from '../sim/rules.js';
import { beginFaction } from '../sim/economy.js';
import { REBELS, ZOMBIES } from '../sim/constants.js';
import { UnitType } from '../sim/tier.js';
import * as territory from '../sim/territory.js';
import { isCutOff } from '../sim/treasury.js';

const UNIT_LETTERS = { v: UnitType.VILLAGER, p: UnitType.PIKEMAN, k: UnitType.KNIGHT, t: UnitType.TOWER, r: UnitType.REBEL, z: UnitType.ZOMBIE };

/** The world of a lesson, with your first turn begun. */
export function lessonWorld(lesson) {
  const map = islandMap({ id: lesson.id, rows: lesson.land });
  const world = openWorld(map.tiles, 7);
  for (const t of map.tiles) if (t.region >= 1) territory.setOwner(world, t.hex, t.region - 1);
  const coins = lesson.coins ?? [0, 0, 0];
  lesson.units.forEach((line, i) => {
    const row = lesson.units.length - 1 - i;
    [...line].forEach((ch, col) => {
      if (ch === '.' || ch === ' ') return;
      const hex = fromOffset(col, row);
      const owner = territory.ownerAt(world, hex);
      if (ch === 'B') spawnBase(world, owner, hex, coins[owner]);
      else if (ch === 'r') spawnUnit(world, REBELS, hex, UnitType.REBEL, false);
      else if (ch === 'z') spawnUnit(world, ZOMBIES, hex, UnitType.ZOMBIE, false);
      else if (UNIT_LETTERS[ch]) spawnUnit(world, owner, hex, UNIT_LETTERS[ch], false);
      else throw new Error(`lesson ${lesson.id}: unknown unit letter ${ch}`);
    });
  });
  world.resource('EventLog').push(...beginFaction(world, 0));
  return world;
}

// What a goal looks at.
const events = (w) => w.resource('EventLog');
const happened = (w, type, pred = () => true) => events(w).some((e) => e.type === type && pred(e));
const yourTiles = (w) => w.query('HexPos', 'Owner').filter((id) => w.get(id, 'Owner').owner === 0).length;
const yours = (w, tier) => snapshot(w).some((u) => u.side === 0 && u.tier === tier);
const sideLeft = (w, side) => snapshot(w).some((u) => u.side === side);

// A small island with your home in the middle, used by several lessons.
const HOME = [
  '~~~~~~~~~',
  '~.......~',
  '~..111..~',
  '~.1111..~',
  '~..111..~',
  '~.......~',
  '~~~~~~~~~',
];
// Your home beside rival 1's.
const NEIGHBOURS = [
  '~~~~~~~~~~~',
  '~.........~',
  '~..11.22..~',
  '~.111222..~',
  '~..11.22..~',
  '~.........~',
  '~~~~~~~~~~~',
];

export const LESSONS = [
  {
    id: 'move',
    title: 'Your units',
    text: [
      'This is your island. The blue hexes are your province, and the house is its base. Every unit holds minerals, and the province spends them all together.',
      'The figure is a robot. Click it: the hexes it can reach light up. Click one of them to move there.',
      'Each unit acts once a turn.',
    ],
    goal: 'Move the villager to another hex of your province.',
    land: HOME,
    units: ['.........', '.........', '.........', '...B.v...', '.........', '.........', '.........'],
    done: (w) => happened(w, 'Moved') || happened(w, 'Jumped'),
  },
  {
    id: 'conquer',
    title: 'Taking land',
    text: [
      'A unit takes a hex next to its province by moving onto it. Neutral land (the dark hexes) has no defence, so any unit can take it.',
      'Hover any hex: your weakest unit that can go there is picked for you, and a click sends it.',
      'When your units have acted, press E (End turn). The rivals play, and your units are ready again.',
    ],
    goal: 'Hold 14 hexes.',
    land: HOME,
    units: ['.........', '.........', '...v.....', '...B.....', '.....v...', '.........', '.........'],
    done: (w) => yourTiles(w) >= 14,
  },
  {
    id: 'buy',
    title: 'Minerals and buying',
    text: [
      'At the start of each turn every province earns one mineral per hex, paid to the unit nearest it, then pays its units\' upkeep. The bottom line shows your minerals, the upkeep, and what you will have next turn.',
      'Press 1 to buy a villager for 10 minerals: the hexes it can go on are ringed. Place it in your province, or on a hex next to it, which it takes at once.',
      'The table at the bottom left lists what each unit costs (the mineral) and its upkeep (the red circle).',
    ],
    goal: 'Buy a unit.',
    land: HOME,
    coins: [10, 0, 0],
    units: ['.........', '.........', '.........', '...B.v...', '.........', '.........', '.........'],
    done: (w) => happened(w, 'Bought'),
  },
  {
    id: 'upgrade',
    title: 'Stats and points',
    text: [
      'A robot has seven stats: melee, ranged, range, armor, HP, move and vision, each starting at 2.',
      'Click your robot: the panel lists them. − takes a point off a stat and keeps it free; + places a free point on a stat, and uses one of its moves this round. Minerals buy more points, and each rank brings one.',
    ],
    goal: 'Place a point on a stat.',
    land: HOME,
    coins: [10, 0, 0],
    units: ['.........', '.........', '.........', '...B.v...', '.........', '.........', '.........'],
    done: (w) => happened(w, 'Retuned', (e) => e.by > 0),
  },
  {
    id: 'attack',
    title: 'Fighting',
    text: [
      'Red is a rival. After the moves every robot strikes once: in melee an enemy on its own hex, else it shoots the nearest enemy from 1 hex away to its range.',
      'A hit does its attack less the target\'s armor off the target\'s HP, and nothing if the armor is as great; at 0 HP it dies. Two fresh robots (2 against armor 2) can\'t hurt each other: move points onto melee or ranged. A base or tower lends its armor to the hexes round it: the shields show it.',
      'Move onto a red hex: its robot is gone, and the hex is yours once nothing of red stands on it.',
    ],
    goal: 'Take a red hex.',
    land: NEIGHBOURS,
    coins: [20, 10, 0],
    units: ['...........', '...........', '...v.......', '..B.p.vB...', '...........', '...........', '...........'],
    done: (w) => happened(w, 'Conquered', (e) => e.from === 1),
  },
  {
    id: 'tower',
    title: 'Towers and fences',
    text: [
      'Red has a strong robot at your border, and it will come for your land when you end your turn.',
      'A tower (key 5, 20 minerals) has armor 2 and lends it to every hex beside it, so hits on your robots there do less. The orange line is its fence: a rival\'s unit can\'t step into a fenced hex it doesn\'t beat.',
    ],
    goal: 'Buy a tower.',
    land: NEIGHBOURS,
    coins: [20, 10, 0],
    units: ['...........', '...........', '...v.......', '..B...pB...', '...........', '...........', '...........'],
    done: (w) => yours(w, UnitType.TOWER),
  },
  {
    id: 'rebels',
    title: 'Rebels',
    text: [
      'A province that can\'t pay its units\' upkeep loses them: they turn into rebels. The bottom line warns you in red when a province is short.',
      'Rebels belong to no one. Your units can\'t collect the mineral of a hex with a rebel on it: the rebel steals it, and rebels wander at the end of every round.',
      'Rebels have no armor and 1 HP: any robot that strikes one kills it, in melee on its hex or with a shot.',
    ],
    goal: 'Get rid of the rebel.',
    land: HOME,
    units: ['.........', '.........', '......r..', '...B.....', '...v.....', '.........', '.........'],
    done: (w) => !sideLeft(w, REBELS),
  },
  {
    id: 'cut-off',
    title: 'Cutting off',
    text: [
      'A province is a group of joined hexes of one side. Only a province with a unit of its side in it earns minerals and pays its units.',
      'Take a hex in the middle of red\'s long province: the far end has none of red\'s units, so it is cut off. Its hexes earn nothing, and you can take them back with no fight.',
    ],
    goal: 'Cut off part of red\'s province.',
    land: ['~~~~~~~~~~~', '~.........~', '~222222...~', '~..111....~', '~..111....~', '~.........~', '~~~~~~~~~~~'],
    coins: [0, 0, 0],
    units: ['...........', '...........', '.....vB....', '...v.......', '....B......', '...........', '...........'],
    done: (w) => w.query('HexPos', 'Owner').some((id) => w.get(id, 'Owner').owner === 1 && isCutOff(w, w.get(id, 'HexPos').hex)),
  },
  {
    id: 'zombies',
    title: 'Zombies',
    text: [
      'Zombies walk toward the nearest base at the end of each round. A unit they reach becomes a zombie, and a base they reach becomes a haunted base that raises more.',
      'Fences keep plain zombies out, but ladder zombies climb over them. Zombies have no armor and 1 HP, so any robot that strikes one kills it.',
    ],
    goal: 'Destroy the zombie before it reaches you.',
    land: HOME,
    units: ['.........', '.........', '.........', '...B.vz..', '.........', '.........', '.........'],
    done: (w) => !sideLeft(w, ZOMBIES),
  },
  {
    id: 'win',
    title: 'Winning',
    text: [
      'You win when no rival has a unit left, and lose when you have none. Taking a hex loots the minerals of the units on it: a base holds the most.',
      'Grow, buy, place points and strike: red plays back this time.',
    ],
    goal: 'Take red\'s base.',
    land: ['~~~~~~~~~~~~~', '~....^^.....~', '~.111...222.~', '~.1111.2222.~', '~.111...222.~', '~...........~', '~~~~~~~~~~~~~'],
    coins: [20, 10, 0],
    units: ['.............', '.............', '....p........', '..vB.....B...', '.........v...', '.............', '.............'],
    done: (w) => basesPerFaction(w)[1] === 0,
  },
];

/** A lesson as the session starts it: an island whose world is built by the lesson. */
export function lessonIsland(index) {
  const lesson = LESSONS[index];
  return { id: `lesson-${lesson.id}`, name: lesson.title, lesson, build: () => lessonWorld(lesson) };
}

/**
 * Checks the session's lesson after anything happens: marks it done when its goal is reached, and
 * says so. Returns true when the lesson has just been done.
 */
export function checkLesson(s) {
  const t = s.tutorial;
  if (!t || t.done || s.replay) return false;
  if (basesPerFaction(s.world)[0] === 0) {
    if (!t.failed) {
      t.failed = true;
      s.message = 'You lost your base. Press Restart to try the lesson again.';
      s.dirty = true;
    }
    return false;
  }
  if (!LESSONS[t.index].done(s.world)) return false;
  t.done = true;
  s.message = t.index + 1 < LESSONS.length ? 'Lesson done! Press N for the next one.' : 'Tutorial done! Press N to pick an island.';
  s.dirty = true;
  return true;
}

/** The hex at column `col` of line `line` of a lesson's map (line 0 is the top). */
export function lessonHex(lesson, col, line) {
  return fromOffset(col, lesson.land.length - 1 - line);
}
