// Runs every sample map in js/sim/examples.js and checks it shows what its rule says.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EXAMPLES, runExample, ATTACKERS, DEFENDERS, ZOMBIE_ATTACKERS, combination } from '../js/sim/examples.js';
import { TIERS, UnitType } from '../js/sim/tier.js';
import { konkrTakes } from '../js/sim/konkr.js';

for (const ex of EXAMPLES) {
  test(`${ex.rule}: ${ex.title}`, () => {
    const { world } = runExample(ex);
    ex.check(world);
  });
}

// Every unit against every unit: the attacker takes the hex only when its attack beats the
// defender's defence, the hex's only protection.
// A zombie ignores attack and defence: it enters any hex but a zombie-resistant unit's, and never
// crosses a fence (the tower's, the base's and the rebel base's own hex), but a ladder zombie climbs
// onto a base.
const zombieTakes = (a, d) =>
 !TIERS[d].resistances.includes(TIERS[a].attackType) && !([UnitType.TOWER, UnitType.BASE, UnitType.REBEL_BASE].includes(d) && !(a === UnitType.LADDER_ZOMBIE && d === UnitType.BASE));

// Every unit strikes at once (rules.js clash): a rival's unit (any defender but a base, a rebel base or
// a rebel, which stand for no faction or have no attack) strikes the attacker back, and kills it when
// its attack beats the attacker's defence.
const NOT_A_RIVALS = [UnitType.BASE, UnitType.REBEL_BASE, UnitType.REBEL];
const strikesBack = (a, d) =>
  !NOT_A_RIVALS.includes(d) && TIERS[d].attack > TIERS[a].defense && !TIERS[a].resistances.includes(TIERS[d].attackType);

for (const a of ATTACKERS) {
  for (const d of DEFENDERS) {
    test(`${a} against ${d}`, () => {
      const c = combination(a, d);
      assert.equal(c.protection, TIERS[d].defense);
      assert.equal(c.took, ZOMBIE_ATTACKERS.includes(a) ? zombieTakes(a, d) : TIERS[a].attack > TIERS[d].defense && !strikesBack(a, d));
    });
  }
}

// Every pair Konkr has gives the same result here, but the ones we changed on purpose: our zombies
// don't resist zombies, so a zombie may step onto another side's (the table's defender is a rival's).
const MEANT_TO_DIFFER = ['zombie against zombie', 'zombie against ladderZombie', 'ladderZombie against zombie', 'ladderZombie against ladderZombie'];
test('every unit against every unit matches Konkr', () => {
  const differ = [];
  for (const a of ATTACKERS) {
    for (const d of DEFENDERS) {
      const k = konkrTakes(a, d);
      if (k && k.took !== combination(a, d).took) differ.push(`${a} against ${d}`);
    }
  }
  // And where the defender strikes back and kills the attacker: Konkr has no strike back.
  const struck = ATTACKERS.flatMap((a) => DEFENDERS.filter((d) => !ZOMBIE_ATTACKERS.includes(a) && TIERS[a].attack > TIERS[d].defense && strikesBack(a, d)).map((d) => `${a} against ${d}`));
  assert.deepEqual(differ.filter((x) => !struck.includes(x)), MEANT_TO_DIFFER);
  assert.ok(struck.every((x) => differ.includes(x) || !konkrTakes(...x.split(' against '))));
});
