// Runs every sample map in js/sim/examples.js and checks it shows what its rule says.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EXAMPLES, runExample, ATTACKERS, DEFENDERS, combination } from '../js/sim/examples.js';
import { TIERS } from '../js/sim/tier.js';

for (const ex of EXAMPLES) {
  test(`${ex.rule}: ${ex.title}`, () => {
    const { world } = runExample(ex);
    ex.check(world);
  });
}

// Every unit against every unit: the attacker takes the hex only when its attack beats the
// defender's defence, the hex's only protection.
for (const a of ATTACKERS) {
  for (const d of DEFENDERS) {
    test(`${a} against ${d}`, () => {
      const c = combination(a, d);
      assert.equal(c.protection, TIERS[d].defense);
      assert.equal(c.took, TIERS[a].attack > TIERS[d].defense);
    });
  }
}
