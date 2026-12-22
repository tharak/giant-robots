// What helps what, as a graph (parts-graph.html): the sets, the items of each, the categories of skills and the skills
// in each that the items help, read from the game's own tables (combat/sets.js, combat/robots.js, combat/skills.js).

import { ITEMS, MOUNTS, ATTACHMENTS, BODY_SLOTS, WEAPONS } from '../combat/robots.js';
import { SETS, SET_BONUS } from '../combat/sets.js';
import { CATEGORIES, SKILLS, USED_CATEGORIES } from '../combat/skills.js';

/** The columns, left to right. */
export const COLUMNS = Object.freeze(['set', 'part', 'category', 'skill']);

/** The skills as the game counts them: a weapon category has one for each of its weapons. */
export function skillsOf(category) {
  const rows = SKILLS.filter((s) => s.category === category);
  if (!category.startsWith('Weapon')) return rows;
  const weapons = Object.entries(WEAPONS).filter(([, w]) => w.category && `Weapon • ${w.category}` === category);
  return weapons.map(([kind, w]) => ({ category, name: ATTACHMENTS[kind]?.name ?? w.name, kind: 'fight', does: `Attacks with the ${w.name} (OB)` })).filter((s) => s.name !== 'ram');
}

/** The items of the set `make`: its body parts, then its weapon: { slot, name, where, helps }. */
export function itemsOf(make) {
  const { parts, weapon } = SETS[make];
  const { name, size, helps } = ATTACHMENTS[weapon.kind];
  return [
    ...BODY_SLOTS.map((slot) => ({ slot, name: parts[slot].name, where: ITEMS[slot].name, helps: parts[slot].helps })),
    { slot: 'weapon', name: weapon.name, where: `${name}, ${size}`, helps },
  ];
}
/** What a set gives, in words. */
export const bonusOf = () => [...SET_BONUS].reverse().map(([n, bonus]) => `${n} items: +${bonus}`).join(', ');

/**
 * The graph: { nodes, edges }. A node: { id, column, name, group, does }. `group`, of a part: the name of its set, or 'none' for
 * the core and the attachments of no set; of a skill: 'helped' (an item helps it), 'core' (only a core or a whole set does) or
 * 'unused'; of a category: 'used' or 'unused'. An edge: { from, to, kind }, `kind` 'has' (a set, its items), 'helps', 'core'
 * (a core or a set helps a whole category) or 'in'. With `all`, the skills and categories the game does not use too.
 */
export function graphOf({ all = false } = {}) {
  const nodes = [];
  const edges = [];
  const helped = new Set();
  const helps = (id, names) => names.forEach((n) => { helped.add(n); edges.push({ from: id, to: `skill:${n}`, kind: 'helps' }); });

  for (const [make, set] of Object.entries(SETS)) {
    nodes.push({ id: `set:${make}`, column: 'set', name: make, group: 'set', does: `${set.theme}. ${bonusOf()} to every skill of ${set.core}` });
    edges.push({ from: `set:${make}`, to: `category:${set.core}`, kind: 'core' });
    for (const x of itemsOf(make)) {
      const id = `part:${make}/${x.slot}`;
      nodes.push({ id, column: 'part', name: x.name, group: make, does: `${x.where} of the ${make} set` });
      edges.push({ from: `set:${make}`, to: id, kind: 'has' });
      helps(id, x.helps);
    }
  }
  nodes.push({ id: 'part:core', column: 'part', name: 'Core', group: 'none', does: 'A frame does not work without one. It helps every skill of one category' });
  const own = new Set(Object.values(SETS).map((set) => set.weapon.kind));
  for (const [kind, a] of Object.entries(ATTACHMENTS).filter(([k]) => !own.has(k))) {
    nodes.push({ id: `part:${kind}`, column: 'part', name: a.name, group: 'none', does: `${a.size[0].toUpperCase()}${a.size.slice(1)} attachment, ${Object.values(MOUNTS).filter((m) => m.size === a.size).map((m) => m.name.toLowerCase()).join(', ')}` });
    helps(`part:${kind}`, a.helps);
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

/** The nodes and edges (by number) that `id` is connected with: what leads to it, and what it leads to. */
export function connected({ nodes, edges }, id) {
  const { column, group } = nodes.find((n) => n.id === id);
  const seen = new Set([id]);
  const lit = new Set();
  const used = new Set(nodes.filter((n) => n.group !== 'unused').map((n) => n.id));
  /** Lights the edges of `kinds` from (`forward`) or to each of `ids`; gives the nodes they lead to. */
  const step = (ids, forward, kinds) => edges.flatMap((e, i) => {
    if (!kinds.includes(e.kind) || !ids.includes(forward ? e.from : e.to)) return [];
    const next = forward ? e.to : e.from;
    if (e.kind === 'in' && !forward && column !== 'category' && !used.has(next)) return [];
    lit.add(i);
    seen.add(next);
    return [next];
  });
  if (column === 'skill') {
    const categories = step([id], true, ['in']);
    step(step([id], false, ['helps']), false, ['has']);
    if (group !== 'unused') step(categories, false, ['core']);
  } else if (column === 'category') {
    step(step(step([id], false, ['in']), false, ['helps']), false, ['has']);
    step([id], false, ['core']);
  } else {
    // An item or a set: the skills its items help, and the whole of the category that a core or a set does.
    const items = column === 'set' ? step([id], true, ['has']) : [id];
    if (column === 'part') step([id], false, ['has']);
    step(step(items, true, ['helps']), true, ['in']);
    step(step([id], true, ['core']), false, ['in']);
  }
  return { nodes: seen, edges: lit };
}
