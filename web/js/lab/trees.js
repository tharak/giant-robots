// The two trees of trees.html, read from the game's own tables. A node: { name, note, children }, `note` what it does or helps.

import { ITEMS, MOUNTS, ATTACHMENTS, BODY_SLOTS } from '../combat/robots.js';
import { CATEGORIES, USED_CATEGORIES } from '../combat/skills.js';
import { SETS } from '../combat/sets.js';
import { skillsOf } from './parts-graph.js';

/** Rolemaster's categories of skills, each with its skills. */
export const skillTree = () => Object.keys(CATEGORIES).map((category) => ({
  name: category,
  note: skillsOf(category).length ? '' : 'The game has no weapon of this kind',
  children: skillsOf(category).map((s) => ({ name: s.name, note: s.kind === 'could' ? `Idea: ${s.does}` : s.does, children: [] })),
}));

const helps = (names) => `Bonus to ${names.join(', ')}`;
/** The frame: its sockets, each with every item that goes in it. */
export const frameTree = () => ({
  name: 'Frame',
  note: '',
  children: [
    { name: 'Core', note: '', children: USED_CATEGORIES.map((c) => ({ name: `Core (${c})`, note: `Bonus to every skill of ${c}`, children: [] })) },
    ...BODY_SLOTS.map((slot) => ({ name: ITEMS[slot].name, note: '', children: Object.entries(SETS).map(([make, set]) => ({ name: `${set.parts[slot]} (${make})`, note: helps(ITEMS[slot].helps), children: [] })) })),
    ...Object.values(MOUNTS).map((m) => ({ name: m.name, note: m.size, children: Object.values(ATTACHMENTS).filter((a) => a.size === m.size).map((a) => ({ name: a.name, note: helps(a.helps), children: [] })) })),
  ],
});
