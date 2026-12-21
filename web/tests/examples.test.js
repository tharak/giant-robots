// Runs every sample map in js/sim/examples.js and checks it shows what its rule says.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EXAMPLES, runExample } from '../js/sim/examples.js';

for (const ex of EXAMPLES) {
  test(`${ex.rule}: ${ex.title}`, () => {
    const { world } = runExample(ex);
    ex.check(world);
  });
}
