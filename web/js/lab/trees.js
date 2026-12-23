// The trees of trees.html, read from the game's own tables. A node: { name, note, children }, `note` what it does or helps.

import { ITEMS, MOUNTS, ATTACHMENTS, BODY_SLOTS, CORES } from '../combat/robots.js';
import { CATEGORIES } from '../combat/skills.js';
import { SETS } from '../combat/sets.js';
import { partName, partDoes, helpText } from '../combat/hangar.js';
import { skillsOf, itemsOf, bonusOf } from './parts-graph.js';

/** Rolemaster's categories of skills, each with its skills. */
export const skillTree = () => Object.keys(CATEGORIES).map((category) => ({
  name: category,
  note: skillsOf(category).length ? '' : 'The game has no weapon of this kind',
  children: skillsOf(category).map((s) => ({ name: s.name, note: s.kind === 'could' ? `Idea: ${s.does}` : s.does, children: [] })),
}));

const helps = (names) => `Bonus to ${names.join(', ')}`;
/** The sets, each with its items. */
export const setTree = () => Object.entries(SETS).map(([make, set]) => ({
  name: make,
  note: `${set.theme}. ${bonusOf()} to ${set.core}`,
  children: itemsOf(make).map((x) => ({ name: x.name, note: `${x.where}. ${x.helps.length ? helps(x.helps) : helpText(x.slot)}`, children: [] })),
}));
/** A weapon of a set goes by its own name. */
const attachmentsOf = (kind) => {
  const makes = Object.keys(SETS).filter((m) => SETS[m].weapon.kind === kind);
  return makes.length ? makes.map((m) => `${SETS[m].weapon.name} (${m} ${ATTACHMENTS[kind].name.toLowerCase()})`) : [ATTACHMENTS[kind].name];
};
/** The frame: its sockets, each with every item that goes in it. */
export const frameTree = () => ({
  name: 'Frame',
  note: '',
  children: [
    { name: 'Core', note: '', children: Object.keys(CORES).map((kind) => { const p = { slot: 'core', bonus: 0, kind }; return { name: partName(p), note: partDoes(p), children: [] }; }) },
    ...BODY_SLOTS.map((slot) => ({ name: ITEMS[slot].name, note: helpText(slot), children: Object.entries(SETS).map(([make, set]) => ({ name: `${set.parts[slot]} (${make})`, note: `${set.armor} armor`, children: [] })) })),
    ...Object.values(MOUNTS).map((m) => ({ name: m.name, note: m.size, children: Object.entries(ATTACHMENTS).filter(([, a]) => a.size === m.size).flatMap(([kind, a]) => attachmentsOf(kind).map((name) => ({ name, note: helps(a.helps), children: [] }))) })),
  ],
});
