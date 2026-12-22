// The tutorial: short lessons, each a small map played with the game's own controls. A lesson
// explains one rule, sets a goal, and is done when the world shows the goal reached; then the
// next lesson starts. The rules themselves are the game's: nothing here bends them.
//
// A lesson's map is two layers of text, one line per row, the top line the top of the map:
//   land:  ~ water   . neutral land   ^ mountain   1 2 3  land of you, rival 1, rival 2
//   units: . nothing   B base   v level 1 robot   p level 4   k level 8   t tower   r rebel   z zombie
// A unit belongs to whoever owns its tile; rebels and zombies to no one.

import { fromOffset } from '../core/hex.js';
import { islandMap } from '../map/islands.js';
import { openWorld, basesPerFaction } from '../sim/world.js';
import { spawnBase, spawnUnit, snapshot } from '../sim/rules.js';
import { beginFaction } from '../sim/economy.js';
import { REBELS, ZOMBIES } from '../sim/constants.js';
import { UnitType } from '../sim/tier.js';
import { sync } from '../sim/robots.js';
import * as territory from '../sim/territory.js';
import { isCutOff } from '../sim/treasury.js';

const UNIT_LETTERS = { v: UnitType.VILLAGER, p: UnitType.PIKEMAN, k: UnitType.KNIGHT, t: UnitType.TOWER, r: UnitType.REBEL, z: UnitType.ZOMBIE };

/** The world of a lesson, with your first turn begun. */
export function lessonWorld(lesson) {
  const map = islandMap({ id: lesson.id, rows: lesson.land });
  const world = openWorld(map.tiles, lesson.seed ?? 7);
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
  lesson.prepare?.(world);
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
      'This is your island. The blue hexes are your province, and the big ship is its mothership. Every unit holds minerals, and the province spends them all together.',
      'The figure is a robot, with a pilot in it. Click it: the hexes it can reach light up, and its card shows the robot, its parts and its pilot. Click a lit hex to move there.',
      'Each robot moves once a turn. How far depends on its pilot and its legs.',
    ],
    goal: 'Move the robot to another hex of your province.',
    land: HOME,
    units: ['.........', '.........', '.........', '...B.v...', '.........', '.........', '.........'],
    done: (w) => happened(w, 'Moved') || happened(w, 'Jumped'),
  },
  {
    id: 'conquer',
    title: 'Taking land',
    text: [
      'A unit takes a hex next to its province by moving onto it. Neutral land (the dark hexes) has nothing on it, so any robot can take it.',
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
      'Press 1 to buy a robot for 10 minerals: the hexes it can go on are ringed. Place it in your province, or on a hex next to it, which it takes at once.',
      'The table at the bottom left lists what each unit costs (the mineral) and its upkeep (the red one). In a battle it lists your pool instead: twelve robots, each with its own pilot, parts and price.',
    ],
    goal: 'Buy a unit.',
    land: HOME,
    coins: [10, 0, 0],
    units: ['.........', '.........', '.........', '...B.v...', '.........', '.........', '.........'],
    done: (w) => happened(w, 'Bought'),
  },
  {
    id: 'attack',
    title: 'Fighting',
    text: [
      'Red is a rival. After the moves every robot strikes an enemy in its reach by itself: a sword, axe, lance or hammer reaches the next hex, a rifle five hexes and a cannon four, if nothing higher stands between.',
      'A strike rolls a d100, adds the attacker\'s OB and takes off the target\'s DB. The total says how many hits it takes off the hull, and a good one is a critical: it breaks a part, stuns the robot or hurts its pilot. Read it in the log.',
      'Click your robot to see its weapon, then bring it near red and end your turn.',
    ],
    goal: 'Strike a red robot.',
    land: NEIGHBOURS,
    coins: [20, 10, 0],
    units: ['...........', '...........', '...v.......', '..B.p..vB..', '...........', '...........', '...........'],
    done: (w) => happened(w, 'Fought', (e) => e.unit !== e.target && w.has(e.unit, 'Side') && w.get(e.unit, 'Side').side === 0),
  },
  {
    id: 'repair',
    title: 'Repairs',
    text: [
      'Damage stays. Your robot is hurt: its card shows the broken parts in colour, and it fights and moves the worse for them.',
      'Bring it beside your mothership. At the start of the next round, if no one fought it, the robot is whole again. Its pilot heals there too, but a bad injury takes more rounds.',
      'A robot whose hull is gone is out, and its pilot ejects and goes back to your pool. Only when a reactor blows up can a pilot die.',
    ],
    goal: 'Repair the robot.',
    land: HOME,
    units: ['.........', '.........', '.........', '..B.v....', '.........', '.........', '.........'],
    prepare: (w) => {
      const id = w.query('Robot', 'Move').find((u) => w.get(u, 'Move').amount > 0);
      const r = w.get(id, 'Robot');
      r.taken = 15;
      r.parts.armL = 3;
      r.parts.chest = 2;
      sync(w, id);
    },
    done: (w) => happened(w, 'Repaired'),
  },
  {
    id: 'tower',
    title: 'Towers and fences',
    text: [
      'Red has a strong robot at your border, and it will come for your land when you end your turn.',
      'A tower (key 5, 20 minerals) has a thick hull and a cannon that reaches four hexes. The belt round it is its fence: rebels and parasites do not cross it.',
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
    // Rolls you a robot that hits this rebel easily.
    seed: 5,
    text: [
      'A province that can\'t pay its units\' upkeep loses them: they turn into rebels. The bottom line warns you in red when a province is short.',
      'Rebels belong to no one. Your units can\'t collect the mineral of a hex with a rebel on it: the rebel steals it, and rebels wander at the end of every round.',
      'A rebel does not strike back. Move your robot near it: it strikes by itself, and takes the hex when the rebel is out.',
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
      'Take a hex in the middle of red\'s long province: the far end has none of red\'s units, so it is cut off. Its hexes earn nothing.',
    ],
    goal: 'Cut off part of red\'s province.',
    land: ['~~~~~~~~~~~', '~.........~', '~222222...~', '~..111....~', '~..111....~', '~.........~', '~~~~~~~~~~~'],
    coins: [0, 0, 0],
    units: ['...........', '...........', '.....vB....', '...v.......', '....B......', '...........', '...........'],
    done: (w) => w.query('HexPos', 'Owner').some((id) => w.get(id, 'Owner').owner === 1 && isCutOff(w, w.get(id, 'HexPos').hex)),
  },
  {
    id: 'zombies',
    title: 'Alien parasites',
    text: [
      'Alien parasites crawl toward the nearest mothership at the end of each round. A robot they reach is taken over, robot and pilot: the pilot may die in the assimilation, and the robot fights on for them with nothing of its pilot; or it lives, and fights for them as it fought for you. A mothership they reach is infested and spawns more.',
      'Fences keep plain parasites out, but climbing parasites get over them. A parasite has a thin hull: one good strike does for it.',
    ],
    goal: 'Destroy the parasite before it reaches you.',
    land: HOME,
    units: ['.........', '.........', '.........', '...B.p.z.', '.........', '.........', '.........'],
    done: (w) => !sideLeft(w, ZOMBIES),
  },
  {
    id: 'win',
    title: 'Winning',
    text: [
      'You win when no rival has a unit left, and lose when you have none. Whoever puts a unit out takes its minerals: a mothership holds the most. It has no weapon, but a hull of 150, so bring several robots to it.',
      'Grow, buy, repair and strike: red plays back this time.',
    ],
    goal: 'Destroy red\'s mothership.',
    land: ['~~~~~~~~~~~~~', '~....^^.....~', '~.111...222.~', '~.1111.2222.~', '~.111...222.~', '~...........~', '~~~~~~~~~~~~~'],
    coins: [20, 10, 0],
    units: ['.............', '.............', '....p........', '..vB.....B...', '.........v...', '.............', '.............'],
    done: (w) => basesPerFaction(w)[1] === 0,
    // Its robots are rolled from the seed: this one gives both sides a fair draw (the others use 7).
    seed: 8,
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
