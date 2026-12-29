// Draws the game's structure as a graph and writes it to web/graph.html. The graph is read from
// the source, so it always matches the code:
//
//   - a module node for each file in web/js, with an arrow to each module it imports;
//   - a component node for each ECS component and resource, with an arrow from each module that
//     reads or writes it (gold);
//   - an element node for each id in web/game.html, with an arrow from each module that looks
//     it up by id (blue).
//
// Columns run left to right from the entry point to the page: entry, game, views, sim, components,
// page. Usage: node web/tools/graph.mjs

import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const web = resolve(here, '..');
const jsRoot = join(web, 'js');

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return walk(p);
    return p.endsWith('.js') ? [p] : [];
  });
}

const files = walk(jsRoot);
const rel = (p) => relative(jsRoot, p).split('\\').join('/');
const byRel = new Map(files.map((f) => [rel(f), f]));

const COLUMN = { entry: 0, game: 1, view: 2, sim: 3, component: 4, page: 5 };

/** Which column a module sits in, from its path. */
function columnOf(path) {
  if (path === 'app.js' || path === 'build.js') return COLUMN.entry;
  if (path.startsWith('game/') || path.startsWith('net/')) return COLUMN.game;
  if (path.startsWith('ascii/') || path.startsWith('view3d/') || path.startsWith('models/') || path.startsWith('duel/') || path.startsWith('vendor/')) return COLUMN.view;
  return COLUMN.sim;
}

const nodes = new Map();
const edges = [];
const addNode = (id, label, column, kind) => {
  if (!nodes.has(id)) nodes.set(id, { id, label, column, kind });
  return id;
};

// Modules.
for (const f of files) {
  const path = rel(f);
  addNode(`m:${path}`, path, columnOf(path), 'module');
}

// Components and resources, from the calls that read or write them.
const componentsOf = new Map();
const resources = new Set();
const COMPONENT_CALL = /\b(?:query|get|has|insert|remove)\(([^)]*)\)/g;
const SPAWN = /spawn\(\{([\s\S]*?)\}\)/g;
const RESOURCE_CALL = /\b(?:resource|setResource)\('(\w+)'/g;

for (const f of files) {
  const path = rel(f);
  const text = readFileSync(f, 'utf8');
  const found = new Set();
  for (const m of text.matchAll(COMPONENT_CALL)) {
    for (const q of m[1].matchAll(/'([A-Z]\w*)'/g)) found.add(q[1]);
  }
  for (const m of text.matchAll(SPAWN)) {
    for (const k of m[1].matchAll(/\b([A-Z]\w*)\s*:/g)) found.add(k[1]);
  }
  for (const m of text.matchAll(RESOURCE_CALL)) resources.add(m[1]);
  componentsOf.set(path, found);
}

const allComponents = new Set([...componentsOf.values()].flatMap((s) => [...s]));
for (const name of allComponents) addNode(`c:${name}`, name, COLUMN.component, 'component');
for (const name of resources) addNode(`r:${name}`, `${name} (resource)`, COLUMN.component, 'resource');

// Elements on the page.
const html = readFileSync(join(web, 'game.html'), 'utf8');
const ids = new Set([...html.matchAll(/\sid="([\w-]+)"/g)].map((m) => m[1]));
for (const id of ids) addNode(`d:${id}`, `#${id}`, COLUMN.page, 'element');

// Edges.
for (const f of files) {
  const path = rel(f);
  const from = `m:${path}`;
  const text = readFileSync(f, 'utf8');
  const imports = new Set();
  for (const m of text.matchAll(/from\s+'(\.{1,2}\/[^']+)'/g)) imports.add(m[1]);
  for (const spec of imports) {
    const target = rel(resolve(dirname(f), spec));
    if (byRel.has(target)) edges.push({ from, to: `m:${target}`, kind: 'import' });
  }
  for (const name of componentsOf.get(path)) edges.push({ from, to: `c:${name}`, kind: 'component' });
  for (const m of text.matchAll(/\bresource\('(\w+)'|setResource\('(\w+)'/g)) {
    const name = m[1] ?? m[2];
    edges.push({ from, to: `r:${name}`, kind: 'component' });
  }
  for (const m of text.matchAll(/\b(?:el|getElementById)\('([\w-]+)'\)/g)) {
    if (ids.has(m[1])) edges.push({ from, to: `d:${m[1]}`, kind: 'element' });
  }
}

// Layout: columns of nodes, sorted by name.
const W = 200;
const H = 20;
const GAP_X = 250;
const GAP_Y = 28;
const TOP = 70;
const columns = Object.values(COLUMN);
const placed = new Map();
for (const col of columns) {
  const inCol = [...nodes.values()].filter((n) => n.column === col).sort((a, b) => a.label.localeCompare(b.label));
  inCol.forEach((n, i) => placed.set(n.id, { x: 20 + col * GAP_X, y: TOP + i * GAP_Y, node: n }));
}
const height = Math.max(...[...placed.values()].map((p) => p.y)) + 60;
const width = 20 + columns.length * GAP_X + 40;

const COLOURS = { module: '#9babb2', component: '#f9c22b', resource: '#fdcbb0', element: '#91db69' };
const EDGE = { import: '#7d8aa0', component: '#f9c22b', element: '#91db69' };

const svgEdges = edges
  .filter((e) => placed.has(e.from) && placed.has(e.to))
  .map((e) => {
    const a = placed.get(e.from);
    const b = placed.get(e.to);
    const x1 = a.x + W;
    const y1 = a.y + H / 2;
    const x2 = b.x;
    const y2 = b.y + H / 2;
    const dx = Math.max(60, Math.abs(x2 - x1) / 2);
    const d = `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`;
    return `<path class="edge" data-from="${e.from}" data-to="${e.to}" d="${d}" stroke="${EDGE[e.kind]}" fill="none" marker-end="url(#${e.kind})"><title>${escape(e.from)} → ${escape(e.to)}</title></path>`;
  })
  .join('\n');

const svgNodes = [...placed.values()]
  .map(({ x, y, node }) => {
    const incoming = edges.filter((e) => e.to === node.id).length;
    const outgoing = edges.filter((e) => e.from === node.id).length;
    return `<g class="node ${node.kind}" data-id="${node.id}"><rect x="${x}" y="${y}" width="${W}" height="${H}" rx="3" fill="#323353" stroke="${COLOURS[node.kind]}"/><text x="${x + 8}" y="${y + 14}" fill="#c7dcd0">${escape(node.label)}</text><title>${escape(node.label)}: ${incoming} in, ${outgoing} out</title></g>`;
  })
  .join('\n');

const headings = ['Entry', 'Game', 'Views', 'Simulation', 'Components', 'Page'].map(
  (t, i) => `<text x="${20 + i * GAP_X}" y="40" fill="#fdcbb0" font-size="14">${t}</text>`,
).join('\n');

const legend = `<div class="key"><span class="import">module imports</span><span class="component">reads or writes a component</span><span class="element">looks up a page element</span></div>`;

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Dominion Isles: structure graph</title>
<style>
  body { margin: 0; background: #2e222f; color: #c7dcd0; font: 13px system-ui, sans-serif; }
  header { padding: 10px 16px; background: #323353; }
  header h1 { margin: 0 0 4px; font-size: 16px; font-weight: 500; }
  .key { display: flex; gap: 18px; font-size: 12px; }
  .key span::before { content: ''; display: inline-block; width: 18px; height: 3px; margin-right: 6px; vertical-align: middle; }
  .key .import::before { background: #7d8aa0; }
  .key .component::before { background: #f9c22b; }
  .key .element::before { background: #91db69; }
  .wrap { overflow: auto; height: calc(100vh - 70px); }
  svg text { font: 12px ui-monospace, monospace; }
  .edge { stroke-opacity: 0.35; stroke-width: 1.2; }
  .edge.lit { stroke-opacity: 1; stroke-width: 2.2; }
  .edge.dim { stroke-opacity: 0.05; }
  .node { cursor: pointer; }
  .node.dim { opacity: 0.25; }
  .node.picked rect { stroke-width: 3; }
  .hint { color: #9babb2; margin-left: auto; }
</style>
</head>
<body>
<header>
  <h1>Dominion Isles: how the modules, views, components and page elements connect</h1>
  ${legend}
  <div>Generated from the source by web/tools/graph.mjs: ${nodes.size} nodes, ${edges.length} connections. Click a box to see only its connections; click the background to show all. Hover a box for its counts.</div>
</header>
<div class="wrap">
<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <marker id="import" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#7d8aa0"/></marker>
    <marker id="component" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#f9c22b"/></marker>
    <marker id="element" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#91db69"/></marker>
  </defs>
  ${headings}
  <g>${svgEdges}</g>
  <g>${svgNodes}</g>
</svg>
</div>
<script>
  // Click a box to light up only the connections into and out of it.
  const nodes = [...document.querySelectorAll('.node')];
  const edges = [...document.querySelectorAll('.edge')];
  const clear = () => {
    nodes.forEach((n) => n.classList.remove('dim', 'picked'));
    edges.forEach((e) => e.classList.remove('lit', 'dim'));
  };
  nodes.forEach((n) =>
    n.addEventListener('click', (event) => {
      event.stopPropagation();
      const id = n.dataset.id;
      clear();
      const touching = new Set([id]);
      edges.forEach((e) => {
        const hit = e.dataset.from === id || e.dataset.to === id;
        if (hit) {
          touching.add(e.dataset.from);
          touching.add(e.dataset.to);
          e.classList.add('lit');
        } else e.classList.add('dim');
      });
      nodes.forEach((m) => {
        if (!touching.has(m.dataset.id)) m.classList.add('dim');
      });
      n.classList.add('picked');
    }),
  );
  document.querySelector('.wrap').addEventListener('click', clear);
</script>
</body>
</html>
`;

function escape(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

writeFileSync(join(web, 'graph.html'), page);
console.log(`Wrote ${join(web, 'graph.html')}: ${nodes.size} nodes, ${edges.length} connections.`);
