// What helps what, as a graph (parts-graph.html): each socket of a frame, the parts that go in it, the categories
// of skills and the skills in each that the parts help, read from the game's own tables (combat/robots.js, combat/skills.js).

import { ITEMS, MOUNTS, ATTACHMENTS, WEAPONS } from '../combat/robots.js';
import { SETS, SET_BONUS } from '../combat/sets.js';
import { CATEGORIES, SKILLS, USED_CATEGORIES } from '../combat/skills.js';

/** The columns, left to right. */
export const COLUMNS = Object.freeze(['socket', 'part', 'category', 'skill']);

/** The skills as the game counts them: a weapon category has one for each of its weapons. */
export function skillsOf(category) {
  const rows = SKILLS.filter((s) => s.category === category);
  if (!category.startsWith('Weapon')) return rows;
  const weapons = Object.entries(WEAPONS).filter(([, w]) => w.category && `Weapon • ${w.category}` === category);
  return weapons.map(([kind, w]) => ({ category, name: ATTACHMENTS[kind]?.name ?? w.name, kind: 'fight', does: `Attacks with the ${w.name} (OB)` })).filter((s) => s.name !== 'ram');
}

/**
 * The graph: { nodes, edges }. A node: { id, column, name, group, does }. `group`, of a part: 'core', 'body', its size, or 'set' for enough parts of a set;
 * of a socket: 'frame' or its size; of a skill: 'helped' (a part of its own helps it), 'core' (only a core or a set does) or
 * 'unused'; of a category: 'used' or 'unused'. An edge: { from, to, kind }, `kind` 'fits', 'helps', 'core' (a core or a set helps
 * a whole category) or 'in'. With `all`, the skills and categories the game does not use too.
 */
export function graphOf({ all = false } = {}) {
  const nodes = [];
  const edges = [];
  const helped = new Set();
  const helps = (id, names) => names.forEach((n) => { helped.add(n); edges.push({ from: id, to: `skill:${n}`, kind: 'helps' }); });

  for (const [slot, item] of Object.entries(ITEMS)) {
    const group = slot === 'core' ? 'core' : 'body';
    nodes.push({ id: `socket:${slot}`, column: 'socket', name: item.name, group: 'frame', does: `Takes a ${item.name.toLowerCase()}${slot === 'core' ? '. A frame does not work without one' : ' of any design'}` });
    nodes.push({ id: `part:${slot}`, column: 'part', name: item.name, group, does: item.does });
    edges.push({ from: `socket:${slot}`, to: `part:${slot}`, kind: 'fits' });
    helps(`part:${slot}`, item.helps);
  }
  for (const [mount, m] of Object.entries(MOUNTS)) nodes.push({ id: `socket:${mount}`, column: 'socket', name: m.name, group: m.size, does: `Takes one ${m.size} attachment` });
  for (const [kind, a] of Object.entries(ATTACHMENTS)) {
    nodes.push({ id: `part:${kind}`, column: 'part', name: a.name, group: a.size, does: `${a.size[0].toUpperCase()}${a.size.slice(1)} attachment${kind === 'shield' ? ', with 20 defence of its own' : ''}` });
    for (const [mount, m] of Object.entries(MOUNTS)) if (m.size === a.size) edges.push({ from: `socket:${mount}`, to: `part:${kind}`, kind: 'fits' });
    helps(`part:${kind}`, a.helps);
  }
  for (const [make, set] of Object.entries(SETS)) {
    nodes.push({ id: `part:set:${make}`, column: 'part', name: `${make} set`, group: 'set', does: `${set.theme}. ${[...SET_BONUS].reverse().map(([n, bonus]) => `${n} of its body parts on a robot add ${bonus}`).join(', ')} to every skill of ${set.core}` });
    edges.push({ from: `part:set:${make}`, to: `category:${set.core}`, kind: 'core' });
  }
  // What the game uses comes first, so it stays near the parts.
  const isUsed = (c) => USED_CATEGORIES.includes(c);
  const inUseOf = (s) => s.kind === 'fight' || s.kind === 'map';
  for (const category of Object.keys(CATEGORIES).sort((a, b) => isUsed(b) - isUsed(a))) {
    const used = isUsed(category);
    if (!used && !all) continue;
    nodes.push({ id: `category:${category}`, column: 'category', name: category, group: used ? 'used' : 'unused', does: used ? 'A core can be for this category' : 'The game does not use it' });
    if (used) edges.push({ from: 'part:core', to: `category:${category}`, kind: 'core' });
    for (const s of skillsOf(category).sort((a, b) => inUseOf(b) - inUseOf(a))) {
      const inUse = inUseOf(s);
      if (!inUse && !all) continue;
      // Some skills share a name with one of another category, so those not in use go by both.
      const id = inUse ? `skill:${s.name}` : `skill:${category}/${s.name}`;
      nodes.push({ id, column: 'skill', name: s.name, group: !inUse ? 'unused' : helped.has(s.name) ? 'helped' : 'core', does: inUse ? s.does : s.does ? `Not in use. An idea: ${s.does}` : 'Not in use' });
      edges.push({ from: id, to: `category:${category}`, kind: 'in' });
    }
  }
  return { nodes, edges };
}

/** The nodes and edges (by number) that `id` is connected with: what leads to it, and what it leads to. A core or a set helps the skills in use of its categories. */
export function connected({ nodes, edges }, id) {
  const { column, group } = nodes.find((n) => n.id === id);
  const seen = new Set([id]);
  const lit = new Set();
  const inUse = new Set(nodes.filter((n) => n.group !== 'unused').map((n) => n.id));
  const walk = (at, forward, kinds) => edges.forEach((e, i) => {
    if (!kinds.includes(e.kind) || (forward ? e.from : e.to) !== at) return;
    const next = forward ? e.to : e.from;
    if (e.kind === 'in' && !forward && column !== 'category' && !inUse.has(next)) return;
    lit.add(i);
    if (!seen.has(next)) { seen.add(next); walk(next, forward, kinds); }
  });
  walk(id, true, ['fits', 'helps', 'core', 'in']);
  // From a core (or its socket) or a set, to the skills of the categories it may be for.
  if (id === 'part:core' || id === 'socket:core' || group === 'set') for (const c of [...seen].filter((n) => n.startsWith('category:'))) walk(c, false, ['in']);
  walk(id, false, ['fits', 'helps', 'core', 'in']);
  // A skill in use is helped by a core for its category, and by its set.
  if (column === 'skill' && group !== 'unused') for (const c of [...seen].filter((n) => n.startsWith('category:'))) walk(c, false, ['core', 'fits']);
  return { nodes: seen, edges: lit };
}
