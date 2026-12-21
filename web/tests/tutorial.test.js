// The tutorial: every lesson builds, isn't done before the player acts, and is done after the
// moves it asks for, made with the game's own commands.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LESSONS, lessonWorld, lessonHex } from '../js/game/tutorial.js';
import { reachTargets } from '../js/game/targets.js';
import { applyCommand, basesPerFaction } from '../js/sim/world.js';
import { nextCommand } from '../js/sim/ai.js';
import { snapshot } from '../js/sim/rules.js';
import { REBELS, ZOMBIES } from '../js/sim/constants.js';
import { attackPhase, damagePhase } from '../js/sim/combat.js';
import { sameHex, distance } from '../js/core/hex.js';
import * as territory from '../js/sim/territory.js';

const lessonOf = (id) => LESSONS.find((l) => l.id === id);

/** The unit on column `col` of line `line` of the lesson's map. */
function unitAt(world, lesson, col, line) {
  const h = lessonHex(lesson, col, line);
  const u = snapshot(world).find((x) => sameHex(x.hex, h));
  assert.ok(u, `no unit at ${col},${line} in ${lesson.id}`);
  return u.entity;
}

const move = (world, lesson, from, to) =>
  applyCommand(world, { type: 'Move', unit: unitAt(world, lesson, ...from), to: lessonHex(lesson, ...to) });
const buy = (world, lesson, base, tier, at) =>
  applyCommand(world, { type: 'Buy', from: lessonHex(lesson, ...base), tier, at: lessonHex(lesson, ...at) });

/**
 * Your robots go for the nearest unit of `side`, and strike, for up to `rounds` rounds, until the lesson
 * is done: each moves to the hex it can reach nearest the target, beside it if it can.
 */
function hunt(world, lesson, side, rounds = 12) {
  for (let round = 0; round < rounds && !lesson.done(world); round++) {
    const prey = snapshot(world).filter((u) => u.side === side);
    for (const u of snapshot(world).filter((x) => x.side === 0 && x.canMove.length > 0)) {
      const near = (h) => Math.min(...prey.map((t) => distance(t.hex, h)));
      const best = reachTargets(world, u.entity).filter((h) => near(h) >= 1).sort((a, b) => near(a) - near(b))[0];
      if (best && near(best) < near(u.hex)) applyCommand(world, { type: 'Move', unit: u.entity, to: best });
    }
    // In the game the robots strike after the moves, before the rebels and zombies act.
    fight(world);
    if (!lesson.done(world)) endRound(world);
  }
}

/** The attack and damage phases: every robot takes aim, then they strike (sim/combat.js). */
function fight(world) {
  // Into the log, as the game's own steps do: a lesson's goal reads it.
  world.resource('EventLog').push(...attackPhase(world), ...damagePhase(world));
}

/** Ends your turn, lets the AI play every other side until it is your turn again, then everyone fights. */
function endRound(world) {
  applyCommand(world, { type: 'EndTurn' });
  // Your side out of the game never gets its turn back: the round loop would never end.
  for (let guard = 0; world.resource('Turn').side !== 0; guard++) {
    if (guard > 20) throw new Error('your side is out of the game');
    const side = world.resource('Turn').side;
    for (let i = 0; i < 64; i++) {
      const cmd = nextCommand(world, side);
      if (!cmd) break;
      applyCommand(world, cmd);
    }
    applyCommand(world, { type: 'EndTurn' });
  }
  fight(world);
}

const SOLUTIONS = {
  move: (w, l) => move(w, l, [5, 3], [4, 3]),
  conquer: (w, l) => {
    for (let round = 0; round < 4 && !l.done(w); round++) {
      for (const u of snapshot(w).filter((x) => x.side === 0 && x.canMove.length > 0)) {
        const to = reachTargets(w, u.entity).find((h) => territory.ownerAt(w, h) === null);
        if (to) applyCommand(w, { type: 'Move', unit: u.entity, to });
      }
      if (!l.done(w)) endRound(w);
    }
  },
  buy: (w, l) => buy(w, l, [3, 3], 'villager', [4, 3]),
  attack: (w, l) => hunt(w, l, 1),
  repair: (w, l) => {
    // Beside the mothership, then a round passes.
    move(w, l, [4, 3], [3, 3]);
    endRound(w);
  },
  tower: (w, l) => buy(w, l, [2, 3], 'tower', [4, 3]),
  rebels: (w, l) => hunt(w, l, REBELS),
  'cut-off': (w, l) => move(w, l, [3, 3], [3, 2]),
  zombies: (w, l) => hunt(w, l, ZOMBIES),
  win: (w, l) => {
    // The AI plays your side too: the lesson must be winnable by plain play.
    for (let round = 0; round < 30 && !l.done(w); round++) {
      for (let i = 0; i < 64 && !l.done(w); i++) {
        const cmd = nextCommand(w, 0);
        if (!cmd) break;
        applyCommand(w, cmd);
      }
      if (!l.done(w)) endRound(w);
    }
  },
};

test('every lesson has a solution in this file', () => {
  assert.deepEqual(LESSONS.map((l) => l.id).sort(), Object.keys(SOLUTIONS).sort());
});

for (const lesson of LESSONS) {
  test(`lesson ${lesson.id}: not done at the start, done after its moves`, () => {
    const world = lessonWorld(lesson);
    assert.equal(lesson.done(world), false, 'done before playing');
    assert.equal(basesPerFaction(world)[0], 1, 'you start with one base');
    // beginFaction would log a rebellion if a lesson's province could not pay its units.
    const log = world.resource('EventLog');
    assert.ok(!log.some((e) => e.type === 'Rebelled' || e.type === 'RebelBaseCreated'), 'no unit rebels at the start');
    SOLUTIONS[lesson.id](world, lesson);
    assert.equal(lesson.done(world), true, 'not done after the solution');
  });
}

test('the tower lesson is lost without a tower: red\'s robot takes your land', () => {
  const lesson = lessonOf('tower');
  const world = lessonWorld(lesson);
  const before = world.query('HexPos', 'Owner').filter((id) => world.get(id, 'Owner').owner === 0).length;
  endRound(world);
  const after = world.query('HexPos', 'Owner').filter((id) => world.get(id, 'Owner').owner === 0).length;
  assert.ok(after < before, 'red\'s robot should take a hex');
});
