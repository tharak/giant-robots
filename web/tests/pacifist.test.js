import { test } from 'node:test';
import assert from 'node:assert/strict';

import { formulaGame } from '../js/sim/scenario.js';
import { setHumans } from '../js/sim/players.js';
import { applyCommand, outcome } from '../js/sim/world.js';
import { aiOrders, planning, factionsPlaying, isReady } from '../js/sim/orders.js';
import { snapshot } from '../js/sim/rules.js';
import { FACTIONS } from '../js/sim/constants.js';
import { CommandError } from '../js/sim/errors.js';

test('pacifists never shoot one another, nor take a hex another faction holds', () => {
  const w = formulaGame('rose', 1);
  setHumans(w, [0, 1, 2]);
  w.setResource('Pacifists', [0, 1, 2]);
  const ownerOf = () => new Map(w.query('HexPos', 'Owner').map((id) => [id, w.get(id, 'Owner').owner]));
  let before = ownerOf();
  let round = 1;
  let grew = false;
  while (w.resource('Turn').round <= 20 && outcome(w) === 'ongoing') {
    if (planning(w)) {
      for (const side of factionsPlaying(w)) {
        if (isReady(w, side)) continue;
        for (const order of aiOrders(w, side)) {
          try {
            applyCommand(w, { type: 'Order', side, order });
          } catch (e) {
            if (!(e instanceof CommandError)) throw e;
          }
        }
        applyCommand(w, { type: 'Ready', side });
      }
    } else applyCommand(w, { type: 'Step' });
    if (w.resource('Turn').round !== round) {
      round = w.resource('Turn').round;
      const now = ownerOf();
      for (const [id, owner] of now) {
        const was = before.get(id);
        if (was !== null && was < FACTIONS && owner !== null && owner !== was) assert.fail(`round ${round}: faction ${owner} took a hex of faction ${was}`);
        if (was === null && owner !== null) grew = true;
      }
      before = now;
    }
  }
  const sides = (id) => snapshot(w).find((u) => u.entity === id)?.side;
  const shots = w.resource('EventLog').filter((e) => e.type === 'Attacked');
  for (const s of shots) {
    const a = sides(s.unit);
    const t = sides(s.target);
    if (a !== undefined && t !== undefined) assert.ok(!(a < FACTIONS && t < FACTIONS && a !== t), 'a pacifist shot another faction');
  }
  assert.ok(grew, 'they still claim free land');
  // Every faction is still in the game: no one was knocked out.
  for (const f of [0, 1, 2]) assert.ok(snapshot(w).some((u) => u.side === f), `faction ${f} is still in`);
});
