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
  return weapons.map(([kind, w]) => ({ category, name: ATTACHMENTS[kind]?.name ?? w.name, kind: 'used', does: `Attacks with the ${w.name} (OB)` })).filter((s) => s.name !== 'ram');
}

/** The items of the set `make`: its body parts, then its weapon: { slot, name, where, helps, categories }: the skills it helps, and the whole categories. */
export function itemsOf(make) {
  const { parts, weapon, armor } = SETS[make];
  const { name, size, helps } = ATTACHMENTS[weapon.kind];
  return [
    ...BODY_SLOTS.map((slot) => ({ slot, name: parts[slot], where: `${ITEMS[slot].name}, ${armor}`, helps: [], categories: ITEMS[slot].helps })),
    { slot: 'weapon', name: weapon.name, where: `${name}, ${size}`, helps, categories: [] },
  ];
}
/** What a set gives, in words. */
export const bonusOf = () => [...SET_BONUS].reverse().map(([n, bonus]) => `${n} items: +${bonus}`).join(', ');

/**
 * The graph: { nodes, edges }. A node: { id, column, name, group, does }. `group`, of a part: the name of its set, or 'none' for
 * the attachments of no set; of a skill: 'helped' (an item helps it, or its whole category), 'whole' (only a whole set does),
 * 'bare' (nothing does) or 'unused'; of a category: 'used' or 'unused'. An edge: { from, to, kind }, `kind` 'has' (a set, its
 * items), 'helps', 'whole' (a body part or a set helps a whole category) or 'in'. With `all`, the skills and categories the game does not use too.
 */
export function graphOf({ all = false } = {}) {
  const nodes = [];
  const edges = [];
  const helped = new Set();
  const covered = new Set(BODY_SLOTS.flatMap((slot) => ITEMS[slot].helps));
  const whole = new Set(Object.values(SETS).map((set) => set.core));
  const helps = (id, names) => names.forEach((n) => { helped.add(n); edges.push({ from: id, to: `skill:${n}`, kind: 'helps' }); });

  for (const [make, set] of Object.entries(SETS)) {
    nodes.push({ id: `set:${make}`, column: 'set', name: make, group: 'set', does: `${set.theme}. ${bonusOf()} to every skill of ${set.core}` });
    edges.push({ from: `set:${make}`, to: `category:${set.core}`, kind: 'whole' });
    for (const x of itemsOf(make)) {
      const id = `part:${make}/${x.slot}`;
      nodes.push({ id, column: 'part', name: x.name, group: make, does: `${x.where} of the ${make} set` });
      edges.push({ from: `set:${make}`, to: id, kind: 'has' });
      helps(id, x.helps);
      for (const c of x.categories) edges.push({ from: id, to: `category:${c}`, kind: 'whole' });
    }
  }
  const own = new Set(Object.values(SETS).map((set) => set.weapon.kind));
  for (const [kind, a] of Object.entries(ATTACHMENTS).filter(([k]) => !own.has(k))) {
    nodes.push({ id: `part:${kind}`, column: 'part', name: a.name, group: 'none', does: `${a.size[0].toUpperCase()}${a.size.slice(1)} attachment, ${Object.values(MOUNTS).filter((m) => m.size === a.size).map((m) => m.name.toLowerCase()).join(', ')}` });
    helps(`part:${kind}`, a.helps);
  }
  // What the game uses comes first, so it stays near the parts.
  const isUsed = (c) => USED_CATEGORIES.includes(c);
  const inUseOf = (s) => s.kind === 'used';
  for (const category of Object.keys(CATEGORIES).sort((a, b) => isUsed(b) - isUsed(a))) {
    const used = isUsed(category);
    if (!used && !all) continue;
    nodes.push({ id: `category:${category}`, column: 'category', name: category, group: used ? 'used' : 'unused', does: used ? (covered.has(category) ? 'A body part helps every skill of it' : 'No body part helps it') : 'The game does not use it' });
    for (const s of skillsOf(category).sort((a, b) => inUseOf(b) - inUseOf(a))) {
      const inUse = inUseOf(s);
      if (!inUse && !all) continue;
      // Some skills share a name with one of another category, so those not in use go by both.
      const id = inUse ? `skill:${s.name}` : `skill:${category}/${s.name}`;
      nodes.push({ id, column: 'skill', name: s.name, group: !inUse ? 'unused' : helped.has(s.name) || covered.has(category) ? 'helped' : whole.has(category) ? 'whole' : 'bare', does: inUse ? s.does : s.does ? `Not in use. An idea: ${s.does}` : 'Not in use' });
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
    const items = step([id], false, ['helps']);
    if (group !== 'unused') items.push(...step(categories, false, ['whole']));
    step(items, false, ['has']);
  } else if (column === 'category') {
    step(step(step([id], false, ['in']), false, ['helps']), false, ['has']);
    step(step([id], false, ['whole']), false, ['has']);
  } else {
    // An item or a set: the skills its items help, and the whole of each category that they or the set do.
    const items = column === 'set' ? step([id], true, ['has']) : [id];
    if (column === 'part') step([id], false, ['has']);
    step(step(items, true, ['helps']), true, ['in']);
    step(step([id, ...items], true, ['whole']), false, ['in']);
  }
  return { nodes: seen, edges: lit };
}
