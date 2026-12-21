// Adds the combat lab's results as they are now to web/data/lab-history.json, which stat-lab.html
// shows, to follow how the battles change with the rules. Run it after changing the lab's systems or
// the game's own stats or combat:
//
//   node web/tools/lab-history.mjs "what changed"

import { readFileSync, writeFileSync } from 'node:fs';
import { measure, SYSTEMS } from '../js/lab/battle.js';

const FIGHTS = 1000; // of every two robots
const FILE = new URL('../data/lab-history.json', import.meta.url);
const note = process.argv[2];
if (!note) {
  console.error('Say what changed: node web/tools/lab-history.mjs "what changed"');
  process.exit(1);
}
const history = JSON.parse(readFileSync(FILE, 'utf8'));
const round = (key, value) => (typeof value === 'number' ? Number(value.toFixed(3)) : value);
const results = Object.fromEntries(Object.keys(SYSTEMS).map((s) => [s, JSON.parse(JSON.stringify(measure(s, FIGHTS), round))]));
history.push({ date: new Date().toISOString().slice(0, 10), note, fights: FIGHTS, results });
writeFileSync(FILE, `${JSON.stringify(history, null, 1)}\n`);
for (const [s, r] of Object.entries(results)) console.log(s, r.robots.join(' '), r);
