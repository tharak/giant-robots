// A second UI for the same game, drawn on a canvas. It is a test of the split between the
// rules and the page: it imports only the simulation (sim/), the hex maths (core/) and the
// map (map/), never game/ or ascii/. Everything the first UI keeps in game/ that this page
// needed is written again below, marked "Rewritten from game/…": those are the places where
// logic that is not about drawing lives outside sim/.

import { toPixel, fromPixel, neighbors, within, key, sameHex } from '../core/hex.js';
import { TERRAIN } from '../map/mapgen.js';
import { STARTER_SEED } from '../map/starter.js';
import { skirmish } from '../sim/scenario.js';
import { applyCommand, outcome } from '../sim/world.js';
import { nextCommand } from '../sim/ai.js';
import { CommandError } from '../sim/errors.js';
import { snapshot, checkMove, checkBuy, protectionAt } from '../sim/rules.js';
import { provinceIncome, provinceUpkeep } from '../sim/economy.js';
import { ALL_TIERS, TIERS, UnitType, priceOf, upkeepOf, attackOf, defenseOf } from '../sim/tier.js';
import { FACTIONS, REBELS, ZOMBIES, MAX_ROUNDS } from '../sim/constants.js';
import { regard } from '../sim/relations.js';
import * as territory from '../sim/territory.js';
import * as treasury from '../sim/treasury.js';

// ---- Look: this page's own palette, nothing shared with the first UI. ----

const SIDE = [
  { name: 'You', fill: '#8fb3d9', dark: '#2f5d8c' },
  { name: 'Red', fill: '#e3a08a', dark: '#9c3b28' },
  { name: 'Violet', fill: '#bfa6d8', dark: '#5e3f86' },
  { name: 'Teal', fill: '#9fd3c7', dark: '#2f7a6b' },
  { name: 'Rust', fill: '#e0b08a', dark: '#8a4a24' },
  { name: 'Sand', fill: '#efe0a0', dark: '#8c7a2a' },
];
const REBEL = { fill: '#b9b4a8', dark: '#4a4640' };
const ZOMBIE = { fill: '#a9c29a', dark: '#3f5a36' };
const TERRAIN_FILL = { [TERRAIN.WATER]: '#7fa9b8', [TERRAIN.LAND]: '#e4d6ac', [TERRAIN.MOUNTAIN]: '#9db57a' };
const INK = '#2b2a33';
const FENCE = '#d0782a';
const REACH = '#fff6c8';
const AI_STEP_MS = 140;

// ---- State ----

const canvas = document.getElementById('map');
const ctx = canvas.getContext('2d');
const $ = (id) => document.getElementById(id);

let s;
let view = { size: 20, ox: 0, oy: 0 };

function newGame(seed) {
  s = { seed, world: skirmish(seed), history: [], selected: null, placing: null, hover: null, message: '', result: 'ongoing', clock: 0 };
  layout();
}

// ---- Rewritten from game/targets.js: rule questions the page asks, built on checkMove and checkBuy. ----

function allowed(check) {
  try { check(); return true; } catch (e) { if (e instanceof CommandError) return false; throw e; }
}

function unitAt(h) {
  return snapshot(s.world).find((u) => sameHex(u.hex, h)) ?? null;
}

function reach(unit) {
  const u = snapshot(s.world).find((x) => x.entity === unit);
  const province = u && territory.provinceOf(s.world, u.hex);
  if (!province) return [];
  const seen = new Map();
  for (const t of province.tiles) for (const h of within(t, Math.max(1, u.attackRange))) seen.set(key(h), h);
  return [...seen.values()].filter((h) => allowed(() => checkMove(s.world, unit, h)));
}

/** Where a bought `tier` can go, each with a hex of the province that pays: province tiles, and hexes in reach it can take. */
function placements(tier) {
  const found = new Map();
  const reachOf = Math.max(1, TIERS[tier].attackRange);
  for (const p of territory.provinces(s.world, 0).filter((p) => treasury.isAlive(s.world, p))) {
    for (const t of p.tiles) {
      for (const h of within(t, reachOf)) {
        if (!found.has(key(h)) && allowed(() => checkBuy(s.world, 0, p.tiles[0], tier, h))) found.set(key(h), { hex: h, from: p.tiles[0] });
      }
    }
  }
  return [...found.values()];
}

function placeable(tier) {
  return placements(tier).map((p) => p.hex);
}

// ---- Rewritten from game/session.js: the command record, undo and the AI's turn. ----

function myTurn() {
  return s.result === 'ongoing' && s.world.resource('Turn').side === 0;
}

function act(cmd) {
  const side = s.world.resource('Turn').side;
  try {
    applyCommand(s.world, cmd);
    s.history.push({ side, cmd });
    s.message = '';
  } catch (e) {
    if (!(e instanceof CommandError)) throw e;
    s.message = `Refused: ${e.message || e.code || 'rule'}`;
    return false;
  }
  s.result = outcome(s.world);
  return true;
}

function undo() {
  let i = s.history.length - 1;
  while (i >= 0 && s.history[i].side !== 0) i--;
  if (i < 0) { s.message = 'Nothing to undo.'; return; }
  s.history.length = i;
  s.world = skirmish(s.seed);
  for (const r of s.history) allowed(() => applyCommand(s.world, r.cmd));
  s.result = outcome(s.world);
  s.selected = null;
  s.placing = null;
  s.message = 'Undone.';
}

function aiStep() {
  const side = s.world.resource('Turn').side;
  if (s.result !== 'ongoing' || side === 0) return;
  const cmd = nextCommand(s.world, side);
  // A refused AI command would repeat forever, so the AI ends its turn instead.
  if (!cmd || !act(cmd)) act({ type: 'EndTurn' });
}

// ---- Input ----

function onClick(h) {
  if (!myTurn() || !h) return;
  if (s.placing) {
    const spot = placements(s.placing).find((p) => sameHex(p.hex, h));
    if (spot) {
      act({ type: 'Buy', from: spot.from, tier: s.placing, at: h });
      s.placing = null;
    } else s.message = 'Place it on a ringed tile.';
    return;
  }
  if (s.selected !== null && reach(s.selected).some((t) => sameHex(t, h))) {
    if (act({ type: 'Move', unit: s.selected, to: h })) s.selected = null;
    return;
  }
  const u = unitAt(h);
  s.selected = u && u.side === 0 && !u.acted && u.canMove.length > 0 ? u.entity : null;
}

function startBuy(tier) {
  if (!myTurn()) return;
  if (placeable(tier).length === 0) { s.message = `Can't place a ${tierLabel(tier)} anywhere now.`; return; }
  s.selected = null;
  s.placing = s.placing === tier ? null : tier;
}

function hexAtEvent(e) {
  const r = canvas.getBoundingClientRect();
  const h = fromPixel({ x: e.clientX - r.left - view.ox, y: e.clientY - r.top - view.oy }, view.size);
  return territory.tileEntity(s.world, h) === undefined ? null : h;
}

canvas.addEventListener('click', (e) => onClick(hexAtEvent(e)));
canvas.addEventListener('mousemove', (e) => { s.hover = hexAtEvent(e); });
canvas.addEventListener('mouseleave', () => { s.hover = null; });
canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (s.placing || s.selected !== null) { s.placing = null; s.selected = null; } else undo();
});
addEventListener('keydown', (e) => {
  const n = Number(e.key);
  if (n >= 1 && n <= ALL_TIERS.length) startBuy(ALL_TIERS[n - 1]);
  else if (e.key === 'e' || e.key === 'E') endTurn();
  else if (e.key === 'Escape') { s.placing = null; s.selected = null; }
  else if (e.key === 'n' || e.key === 'N') newGame((Math.random() * 2 ** 31) | 0);
});
$('end').onclick = () => endTurn();
$('undo').onclick = () => undo();
$('new').onclick = () => newGame((Math.random() * 2 ** 31) | 0);
$('starter').onclick = () => newGame(STARTER_SEED);

function endTurn() {
  if (!myTurn()) return;
  s.selected = null;
  s.placing = null;
  act({ type: 'EndTurn' });
}

// ---- Drawing ----

function tiles() {
  return s.world.query('HexPos', 'TileTerrain').map((id) => ({
    hex: s.world.get(id, 'HexPos').hex,
    terrain: s.world.get(id, 'TileTerrain').terrain,
    owner: s.world.get(id, 'Owner').owner,
  }));
}

function layout() {
  const dpr = devicePixelRatio || 1;
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const pts = tiles().map((t) => toPixel(t.hex, 1));
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const w = Math.max(...xs) - Math.min(...xs) + Math.sqrt(3);
  const h = Math.max(...ys) - Math.min(...ys) + 2;
  const size = Math.min((W - 24) / w, (H - 24) / h);
  view = { size, ox: (W - (Math.max(...xs) + Math.min(...xs)) * size) / 2, oy: (H - (Math.max(...ys) + Math.min(...ys)) * size) / 2 };
}
addEventListener('resize', layout);

const centre = (h) => {
  const p = toPixel(h, view.size);
  return { x: p.x + view.ox, y: p.y + view.oy };
};

function corners(h, shrink = 1) {
  const c = centre(h);
  const r = view.size * shrink;
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 180) * (60 * i - 30);
    return { x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) };
  });
}

function hexPath(h, shrink = 1) {
  const cs = corners(h, shrink);
  ctx.beginPath();
  cs.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
}

/** The two corners of `h` on the side it shares with neighbour `n`. */
function edge(h, n) {
  const a = centre(h);
  const b = centre(n);
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  return corners(h).sort((p, q) => Math.hypot(p.x - mid.x, p.y - mid.y) - Math.hypot(q.x - mid.x, q.y - mid.y)).slice(0, 2);
}

function strokeEdges(hexes, outside, colour, width, dash = []) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.beginPath();
  for (const h of hexes) for (const n of neighbors(h)) if (outside(n)) {
    const [p, q] = edge(h, n);
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
  }
  ctx.stroke();
  ctx.setLineDash([]);
}

function draw() {
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  ctx.fillStyle = '#7fa9b8';
  ctx.fillRect(0, 0, W, H);
  const all = tiles();
  const ownerOf = new Map(all.map((t) => [key(t.hex), t.owner]));

  for (const t of all) {
    hexPath(t.hex);
    ctx.fillStyle = t.owner !== null && t.owner < FACTIONS ? SIDE[t.owner].fill : TERRAIN_FILL[t.terrain];
    ctx.fill();
    ctx.strokeStyle = 'rgba(43,42,51,.18)';
    ctx.lineWidth = 1;
    ctx.stroke();
    if (t.terrain === TERRAIN.MOUNTAIN) drawTrees(centre(t.hex));
    if (t.terrain === TERRAIN.WATER) drawWaves(centre(t.hex));
  }

  // Borders between owners, then the fences.
  for (let f = 0; f < FACTIONS; f++) {
    const mine = all.filter((t) => t.owner === f).map((t) => t.hex);
    strokeEdges(mine, (n) => ownerOf.get(key(n)) !== f, SIDE[f].dark, 2.5);
  }
  for (const fence of territory.fences(s.world)) {
    const set = new Set(fence.hexes.map(key));
    strokeEdges(fence.hexes.map((h) => h), (n) => !set.has(key(n)), FENCE, 2, [5, 4]);
  }

  // Where the player's units can go, and where a held unit can be placed.
  if (myTurn()) {
    // A hex outline at 80% of every hex the player's ready units can take, selected or not,
    // except the player's own hexes; the tile keeps its colour.
    const side = s.world.resource('Turn').side;
    const takeable = new Map();
    for (const u of snapshot(s.world)) {
      if (u.side !== side || u.acted) continue;
      for (const h of reach(u.entity)) takeable.set(key(h), h);
    }
    for (const h of takeable.values()) {
      if (ownerOf.get(key(h)) === side) continue;
      hexPath(h, 0.8);
      ctx.strokeStyle = REACH;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
  }
  if (s.placing) {
    for (const h of placeable(s.placing)) {
      const c = centre(h);
      ctx.beginPath();
      ctx.arc(c.x, c.y, view.size * 0.7, 0, Math.PI * 2);
      ctx.strokeStyle = '#fffaf0';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
  }

  for (const u of snapshot(s.world)) drawUnit(u);

  if (s.hover) {
    hexPath(s.hover, 0.95);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function drawTrees(c) {
  const r = view.size * 0.28;
  ctx.fillStyle = '#5d7d43';
  for (const [dx, dy] of [[-0.35, 0.1], [0.3, 0.15], [0, -0.3]]) {
    const x = c.x + dx * view.size;
    const y = c.y + dy * view.size;
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r * 0.7, y + r * 0.6);
    ctx.lineTo(x - r * 0.7, y + r * 0.6);
    ctx.closePath();
    ctx.fill();
  }
}

function drawWaves(c) {
  const r = view.size * 0.3;
  ctx.strokeStyle = 'rgba(255,255,255,.35)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(c.x - r, c.y);
  ctx.quadraticCurveTo(c.x - r / 2, c.y - r / 3, c.x, c.y);
  ctx.quadraticCurveTo(c.x + r / 2, c.y + r / 3, c.x + r, c.y);
  ctx.stroke();
}

function colourOf(u) {
  return u.side === REBELS ? REBEL : u.side === ZOMBIES ? ZOMBIE : SIDE[u.side];
}

function drawUnit(u) {
  const c = centre(u.hex);
  const r = view.size;
  const col = colourOf(u);
  const dim = u.acted && u.side === 0 && u.canMove.length > 0;
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.lineWidth = Math.max(1.2, r * 0.07);
  ctx.strokeStyle = INK;
  ctx.fillStyle = dim ? '#d8d2c4' : '#fffaf0';
  if (u.tier === UnitType.BASE) drawHouse(r, col);
  else if (u.tier === UnitType.TOWER) drawTower(r, col);
  else if (u.tier === UnitType.REBEL_BASE) drawTent(r);
  else drawPawn(r, col, u.side >= FACTIONS, dim);
  ctx.restore();

  // Numbers: attack/defence under every unit, coins on bases.
  const label = u.tier === UnitType.BASE
    ? `${coinsOf(u)}¢`
    : u.tier === UnitType.REBEL_BASE ? `${u.coins}¢` : `${u.attack}/${u.defense}`;
  ctx.font = `bold ${Math.max(9, r * 0.42)}px ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#fffaf0';
  ctx.strokeText(label, c.x, c.y + r * 0.62);
  ctx.fillStyle = INK;
  ctx.fillText(label, c.x, c.y + r * 0.62);

  if (u.entity === s.selected) {
    hexPath(u.hex, 0.9);
    ctx.strokeStyle = '#fffaf0';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
}

/** The coins of the province under the base: every unit of its side in it holds some. */
function coinsOf(base) {
  const p = territory.provinceOf(s.world, base.hex);
  return p && p.owner === base.side ? treasury.treasuryOf(s.world, p) : base.coins;
}

function drawPawn(r, col, rebel, dim) {
  ctx.fillStyle = dim ? '#cfc8b8' : col.dark;
  ctx.beginPath();
  ctx.moveTo(-r * 0.32, r * 0.28);
  ctx.quadraticCurveTo(-r * 0.3, -r * 0.1, 0, -r * 0.12);
  ctx.quadraticCurveTo(r * 0.3, -r * 0.1, r * 0.32, r * 0.28);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -r * 0.3, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (rebel) {
    ctx.fillStyle = '#fffaf0';
    ctx.fillRect(-r * 0.15, -r * 0.35, r * 0.3, r * 0.08);
  }
}

function drawHouse(r, col) {
  ctx.fillStyle = col.dark;
  ctx.beginPath();
  ctx.moveTo(-r * 0.38, r * 0.3);
  ctx.lineTo(-r * 0.38, -r * 0.1);
  ctx.lineTo(0, -r * 0.45);
  ctx.lineTo(r * 0.38, -r * 0.1);
  ctx.lineTo(r * 0.38, r * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f2c14e';
  ctx.fillRect(-r * 0.1, r * 0.02, r * 0.2, r * 0.28);
}

function drawTower(r, col) {
  ctx.fillStyle = col.dark;
  ctx.beginPath();
  const w = r * 0.32;
  ctx.moveTo(-w, r * 0.32);
  ctx.lineTo(-w, -r * 0.42);
  for (let i = 0; i < 3; i++) {
    const x = -w + (i * 2 * w) / 2.5;
    ctx.lineTo(x + w * 0.4, -r * 0.42);
    ctx.lineTo(x + w * 0.4, -r * 0.3);
    ctx.lineTo(x + w * 0.8, -r * 0.3);
    ctx.lineTo(x + w * 0.8, -r * 0.42);
  }
  ctx.lineTo(w, -r * 0.42);
  ctx.lineTo(w, r * 0.32);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawTent(r) {
  ctx.fillStyle = REBEL.dark;
  ctx.beginPath();
  ctx.moveTo(-r * 0.4, r * 0.3);
  ctx.lineTo(0, -r * 0.42);
  ctx.lineTo(r * 0.4, r * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fffaf0';
  ctx.beginPath();
  ctx.moveTo(-r * 0.1, r * 0.3);
  ctx.lineTo(0, r * 0.02);
  ctx.lineTo(r * 0.1, r * 0.3);
  ctx.fill();
}

// ---- Panel (rewritten from game/text.js and game/buy.js) ----

function tierLabel(t) {
  if (t === UnitType.TOWER) return 'tower';
  return `${attackOf(t)}/${defenseOf(t)} unit`;
}

let lastPanel = '';

function panel() {
  const turn = s.world.resource('Turn');
  const who = turn.side === 0 ? 'Your turn' : `${SIDE[turn.side].name} is moving…`;
  const result = { won: 'You won', lost: 'You lost', draw: `Draw after ${MAX_ROUNDS} rounds` }[s.result];
  const units = snapshot(s.world);
  const provs = territory.provinces(s.world, 0).map((p, i) => {
    const coins = treasury.treasuryOf(s.world, p);
    const inc = provinceIncome(s.world, p, units);
    const up = provinceUpkeep(s.world, p, units);
    const net = inc - up;
    if (!treasury.isAlive(s.world, p)) return `#${i + 1}  ${p.tiles.length} tiles  no units: cut off`;
    return `#${i + 1}  ${p.tiles.length} tiles  ${coins}¢  ${net >= 0 ? '+' : ''}${net}/turn${coins + net < 0 ? '  ⚠ can\'t pay' : ''}`;
  });
  const buy = ALL_TIERS.map((t) => `${t}:${placeable(t).length > 0}`).join();
  const key_ = [turn.side, turn.round, s.result, s.placing, s.message, provs.join(), buy, s.world.resource('EventLog').length, hoverKey()].join('|');
  if (key_ === lastPanel) return;
  lastPanel = key_;

  $('turn').textContent = `Round ${turn.round} of ${MAX_ROUNDS} · ${who} · regard ${regard(s.world, 1, 0)} / ${regard(s.world, 2, 0)}`;
  $('provinces').textContent = provs.join('\n') || 'None left.';
  const buyEl = $('buy');
  buyEl.replaceChildren(...ALL_TIERS.map((t, i) => {
    const b = document.createElement('button');
    b.innerHTML = `${i + 1}. ${tierLabel(t)}<small>${priceOf(t)}¢ · −${upkeepOf(t)}/turn</small>`;
    b.disabled = !myTurn() || placeable(t).length === 0;
    b.classList.toggle('on', s.placing === t);
    b.onclick = () => startBuy(t);
    return b;
  }));
  $('end').disabled = !myTurn();
  $('message').textContent = s.message;
  $('info').textContent = hexInfo(s.hover);
  $('log').textContent = s.world.resource('EventLog').slice(-10).map(eventText).filter(Boolean).join('\n');
  const over = $('over');
  over.style.display = result ? 'block' : 'none';
  over.textContent = result ?? '';
}

function hoverKey() {
  return s.hover ? key(s.hover) : '';
}

function hexInfo(h) {
  if (!h) return 'Hover a hex.';
  const owner = territory.ownerAt(s.world, h);
  const lines = [
    `${h.q},${h.r}  ${territory.terrainAt(s.world, h)}`,
    `owner: ${owner === null ? 'none' : SIDE[owner].name}`,
    `protection: ${protectionAt(s.world, h)} (an attack must beat this)`,
    `fenced: ${territory.isFenced(s.world, h) ? 'yes' : 'no'}`,
  ];
  const u = unitAt(h);
  if (u) {
    lines.push(`unit: ${u.tier}${u.side === REBELS ? ' (rebel)' : u.side === ZOMBIES ? ' (zombie)' : ''}${u.acted ? ', acted' : ''}`);
    lines.push(`  attack ${u.attack} r${u.attackRange} · defence ${u.defense} r${u.defenseRange} · upkeep ${u.upkeep}`);
  }
  return lines.join('\n');
}

function eventText(e) {
  const at = e.hex ? ` ${e.hex.q},${e.hex.r}` : e.to ? ` ${e.to.q},${e.to.r}` : '';
  switch (e.type) {
    case 'TurnEnded': return `— ${e.side === 0 ? 'you' : SIDE[e.side].name} end round ${e.round}`;
    case 'Income': return `${SIDE[e.faction]?.name ?? e.faction} +${e.coins}¢`;
    case 'Minted': return null;
    default: return `${e.type}${at}`;
  }
}

// ---- Loop ----

function frame(t) {
  if (!myTurn() && s.result === 'ongoing' && t - s.clock > AI_STEP_MS) {
    s.clock = t;
    aiStep();
  }
  draw();
  panel();
  requestAnimationFrame(frame);
}

newGame(STARTER_SEED);
requestAnimationFrame(frame);
