// Writes every sample map to SAMPLE_MAPS.md beside this file: before and after each rule runs.
// Usage: node web/examples/print.mjs

import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXAMPLES, runExample, SAMPLE_COLS, SAMPLE_ROWS } from '../js/sim/examples.js';

const here = dirname(fileURLToPath(import.meta.url));
const out = [];
out.push('# Sample maps for each rule', '');
out.push(
  `Each map is ${SAMPLE_COLS} by ${SAMPLE_ROWS} hexes, drawn in odd-r layout (odd rows shift right). Hexes are written as (col,row).`,
  '',
  'Cell legend, 4 characters per hex: owner (0, 1, 2, `.` neutral, `~` level -1 (water), `f` level 1 (forest), `s` level -0.5 (swamp)), town `T` or rebel base `B`, unit side (`R` for rebels), unit tier (`v` villager, `p` pikeman, `k` knight, `h` hero, `t` tower).',
  '',
);
for (const ex of EXAMPLES) {
  const { before, after, log } = runExample(ex);
  out.push(`## ${ex.rule}: ${ex.title}`, '', ex.expect, '', '**Before**', '', '```', before, '```', '');
  if (log.length) out.push(...log.map((l) => `- ${l}`), '');
  out.push('**After**', '', '```', after, '```', '');
}
writeFileSync(join(here, 'SAMPLE_MAPS.md'), out.join('\n'));
console.log(`Wrote ${EXAMPLES.length} examples to ${join(here, 'SAMPLE_MAPS.md')}`);
