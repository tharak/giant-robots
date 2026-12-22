// The page of the parts and skills graph (parts-graph.html): draws parts-graph.js in columns, and lights what the picked box is connected with.

import { graphOf, connected, COLUMNS } from './parts-graph.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const X = { socket: 4, part: 194, category: 414, skill: 714 };
const W = { socket: 130, part: 130, skill: 180, category: 215 };
const TITLES = { socket: 'Sockets of a frame', part: 'Parts', skill: 'Skills', category: 'Categories' };
const HEADS = { frame: 'Frame', light: 'Light', medium: 'Medium', heavy: 'Heavy', core: 'Core', body: 'Body parts', set: 'Sets of body parts' };
const ROW = 26;
const BOX = 20;
const TOP = 44;

let graph;
let at;
let picked = null;

/** Where each box stands: skills in the order of their categories, each category beside the middle of its skills. */
function layout({ nodes, edges }) {
  const y = new Map();
  let row = TOP;
  const labels = [];
  for (const c of nodes.filter((n) => n.column === 'category')) {
    const own = edges.filter((e) => e.kind === 'in' && e.to === c.id).map((e) => e.from);
    const start = row;
    for (const s of own) { y.set(s, row); row += ROW; }
    if (!own.length) row += ROW;
    y.set(c.id, (start + row - ROW) / 2);
    row += 8;
  }
  const height = row;
  // The two columns on the left, by kind and size, each kind under its name.
  for (const column of ['socket', 'part']) {
    const list = nodes.filter((n) => n.column === column);
    const groups = [...new Set(list.map((n) => n.group))].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
    let top = TOP;
    // Spread over the height of the skills, but not so far that the lines lose their way.
    const need = list.length * ROW + groups.length * 24;
    const gap = Math.min(40, Math.max(6, (Math.min(height, 1100) - TOP - need) / Math.max(1, groups.length - 1)));
    for (const g of groups) {
      labels.push({ x: X[column], y: top + 14, text: HEADS[g], group: g });
      top += 24;
      for (const n of list.filter((x) => x.group === g)) { y.set(n.id, top); top += ROW; }
      top += gap;
    }
    row = Math.max(row, top);
  }
  return { y, labels, height: row + 10 };
}
const ORDER = ['frame', 'core', 'body', 'light', 'medium', 'heavy', 'set'];

function draw() {
  graph = graphOf({ all: $('all').checked });
  $('unused').hidden = !$('all').checked;
  const { y, labels, height } = layout(graph);
  at = new Map(graph.nodes.map((n) => [n.id, n]));
  const width = X.skill + W.skill + 4;
  const wire = (e, i) => {
    const [a, b] = [at.get(e.from), at.get(e.to)];
    // Drawn left to right: a category stands before its skills.
    const [l, r] = X[a.column] < X[b.column] ? [a, b] : [b, a];
    const [x1, y1, x2, y2] = [X[l.column] + W[l.column], y.get(l.id) + BOX / 2, X[r.column], y.get(r.id) + BOX / 2];
    const bend = Math.min(110, (x2 - x1) / 2);
    const colour = e.kind === 'in' ? 'in' : e.kind === 'fits' ? b.group : a.group;
    return `<path class="edge ${e.kind} g-${colour}" data-edge="${i}" d="M${x1},${y1} C${x1 + bend},${y1} ${x2 - bend},${y2} ${x2},${y2}"/>`;
  };
  const box = (n) => `<g class="node ${n.column} g-${n.group}" data-id="${esc(n.id)}" transform="translate(${X[n.column]} ${y.get(n.id)})" tabindex="0" role="button" aria-pressed="false" aria-label="${esc(`${n.name}, ${n.column}. ${n.does}`)}"><title>${esc(n.does)}</title><rect width="${W[n.column]}" height="${BOX}" rx="3"/>${n.column === 'part' ? `<rect class="tab" width="4" height="${BOX}" rx="2"/>` : ''}<text x="10" y="14">${esc(n.name)}</text></g>`;
  $('graph').innerHTML = `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="group" aria-label="Sockets, parts, categories and skills, and what helps what">
    <rect class="ground" width="${width}" height="${height}"/>
    ${COLUMNS.map((c) => `<text class="title" x="${X[c]}" y="22">${TITLES[c]} (${graph.nodes.filter((n) => n.column === c).length})</text>`).join('')}
    <g>${graph.edges.map(wire).join('')}</g>
    ${labels.map((l) => `<text class="head g-${l.group}" x="${l.x}" y="${l.y}">${l.text}</text>`).join('')}
    ${graph.nodes.map(box).join('')}</svg>`;
  if (picked && !at.has(picked)) picked = null;
  show(picked);
  tell(picked);
  table();
}

/** Lights the box `id` and what it is connected with, or everything. */
function show(id) {
  const lit = id ? connected(graph, id) : null;
  $('graph').firstElementChild.classList.toggle('some', Boolean(lit));
  for (const g of $('graph').querySelectorAll('.node')) {
    g.classList.toggle('lit', Boolean(lit?.nodes.has(g.dataset.id)));
    g.classList.toggle('picked', g.dataset.id === id);
    g.setAttribute('aria-pressed', String(g.dataset.id === picked));
  }
  for (const e of $('graph').querySelectorAll('.edge')) e.classList.toggle('lit', Boolean(lit?.edges.has(Number(e.dataset.edge))));
}

/** Says in words what the picked box is connected with. */
function tell(id) {
  if (!id) {
    $('about').innerHTML = '<h2>Nothing picked</h2><p>Point at a box to light its connections, or click it to keep them lit. Click it again, or press Esc, to let go.</p>';
    return;
  }
  const n = at.get(id);
  const lit = connected(graph, id).nodes;
  const lists = COLUMNS.filter((c) => c !== n.column).map((c) => [c, [...at.values()].filter((x) => x.column === c && lit.has(x.id))]).filter(([, l]) => l.length);
  $('about').innerHTML = `<h2>${esc(n.name)}</h2><p>${esc(n.does)}.</p>${lists.map(([c, l]) => `<h3>${TITLES[c]}</h3><ul>${l.map((x) => `<li><button data-pick="${esc(x.id)}">${esc(x.name)}</button></li>`).join('')}</ul>`).join('')}`;
}

/** The same as a table: each skill, its category and what helps it. */
function table() {
  const rows = graph.nodes.filter((n) => n.column === 'skill').map((s) => {
    const category = at.get(graph.edges.find((e) => e.from === s.id).to).name;
    const by = graph.edges.filter((e) => e.to === s.id && e.kind === 'helps').map((e) => at.get(e.from).name);
    const sets = graph.edges.filter((e) => e.kind === 'core' && e.to === `category:${category}` && at.get(e.from).group === 'set').map((e) => at.get(e.from).name);
    return `<tr><td>${esc(category)}</td><th scope="row">${esc(s.name)}</th><td>${s.group === 'unused' ? 'nothing: not in use' : esc([...by, 'Core', ...sets].join(', '))}</td><td>${esc(s.does)}</td></tr>`;
  });
  $('rows').innerHTML = rows.join('');
}

function pick(id) {
  picked = picked === id ? null : id;
  show(picked);
  tell(picked);
}

const nodeOf = (event) => event.target.closest?.('.node')?.dataset.id ?? null;
$('graph').addEventListener('pointerover', (e) => { if (e.pointerType !== 'touch') show(nodeOf(e) ?? picked); });
$('graph').addEventListener('pointerleave', () => show(picked));
$('graph').addEventListener('click', (e) => { const id = nodeOf(e); if (id) pick(id); else if (picked) pick(picked); });
$('graph').addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && nodeOf(e)) { e.preventDefault(); pick(nodeOf(e)); } });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && picked) pick(picked); });
$('about').addEventListener('click', (e) => {
  const id = e.target.dataset.pick;
  if (!id) return;
  pick(id);
  document.querySelector(`.node[data-id="${CSS.escape(id)}"]`).scrollIntoView({ block: 'nearest', inline: 'nearest' });
});
$('all').addEventListener('change', draw);
draw();
