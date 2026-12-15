// Runs every sample map in js/sim/examples.js and checks it shows what its rule says.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EXAMPLES, runExample, ATTACKERS, DEFENDERS, combination } from '../js/sim/examples.js';
import { TIERS, UnitType } from '../js/sim/tier.js';

for (const ex of EXAMPLES) {
  test(`${ex.rule}: ${ex.title}`, () => {
    const { world } = runExample(ex);
    ex.check(world);
  });
}

// Every unit against every unit, side by side: both shoot at once (combat.js). The defender is
// destroyed when the attacker's attack beats its defence (its own or its side's shield) and it is
// not immune; the attacker likewise, when the defender shoots back (only a faction's unit shoots).
const SHOOTS_BACK = (d) => ![UnitType.REBEL, UnitType.ZOMBIE, UnitType.LADDER_ZOMBIE, UnitType.REBEL_BASE].includes(d) && TIERS[d].attack > 0 && !['bunny', 'ghost'].includes(d);

for (const a of ATTACKERS) {
  for (const d of DEFENDERS) {
    test(`${a} against ${d}`, () => {
      const c = combination(a, d);
      const hits = TIERS[a].attack > c.protection && !TIERS[d].resistances.includes(TIERS[a].attackType);
      assert.equal(c.took, hits, 'the defender is destroyed when the attack beats its defence');
      const back = SHOOTS_BACK(d) && TIERS[d].attack > c.attackerDefence && !TIERS[a].resistances.includes(TIERS[d].attackType);
      assert.equal(c.lost, back, 'the attacker is destroyed when the defender\'s shot beats its defence');
    });
  }
}
