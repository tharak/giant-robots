// The map editor page. A map is { name, blurb, rows }: the same text the islands in
// map/islands.js are drawn with. Export writes it as JSON; import reads it back. The map is kept
// in the browser (game/custom-map.js) whenever it can be played, so the game's menu offers it.

import { toOffset, key } from './core/hex.js';
import { ISLANDS, islandMap, islandProblems, mapRows, MAP_LETTERS } from './map/islands.js';
import { drawPreview, previewView } from './game/preview.js';
import { loadCustomMap, saveCustomMap } from './game/custom-map.js';
import * as c from './game/colours.js';
import { isKonkrMap, islandToKonkrText, konkrTextToIsland } from './game/konkr-map.js';

const $ = (id) => document.getElementById(id);
const canvas = $('map');

/** The brushes, one per map letter. */
const BRUSHES = [
  { ch: '~', name: 'Water', colour: c.WATER },
  { ch: '.', name: 'Land', colour: c.LAND },
  { ch: '^', name: 'Mountain', colour: c.MOUNTAIN },
  { ch: '1', name: 'Your home', colour: c.FACTION_COLOURS[0] },
  { ch: '2', name: 'Rival 1 home', colour: c.FACTION_COLOURS[1] },
  { ch: '3', name: 'Rival 2 home', colour: c.FACTION_COLOURS[2] },
  { ch: 'r', name: 'Rebel', colour: c.REBEL },
  { ch: 'R', name: 'Rebel base', colour: c.REBEL_ACTED },
  { ch: 'z', name: 'Zombie', colour: 0x5a8a3c },
  { ch: 'l', name: 'Ladder zombie', colour: 0x5a8a3c },
  { ch: 'h', name: 'Haunted base', colour: 0x2f4f2a },
];

let map = loadCustomMap() ?? blank(24, 16);
let brush = '.';
let hover = null;
let painting = null;

function blank(cols, rows) {
  return { name: 'My island', blurb: '', rows: Array.from({ length: rows }, () => '~'.repeat(cols)) };
}

/** The map as the game reads it, for the picture. */
function picture() {
  return islandMap({ id: 'editing', rows: map.rows });
}

function draw() {
  drawPreview(canvas, picture(), hover);
}

/** Sets the letter at (col, row). */
function paint(col, row, ch) {
  if (row < 0 || row >= map.rows.length || col < 0 || col >= map.rows[row].length) return;
  const line = map.rows[row];
  if (line[col] === ch) return;
  map.rows[row] = line.slice(0, col) + ch + line.slice(col + 1);
  changed();
}

/** After any change: redraw, check, and keep a playable map for the game's menu. */
function changed() {
  draw();
  const problems = islandProblems(map);
  const list = $('problems');
  list.className = problems.length ? '' : 'ok';
  list.replaceChildren(
    ...(problems.length ? problems : ['Ready to play.']).map((p) => {
      const li = document.createElement('li');
      li.textContent = p;
      return li;
    }),
  );
  $('play').disabled = problems.length > 0;
  // Konkr gets the game this map starts, so the map must be playable.
  $('copy-konkr').disabled = problems.length > 0;
  $('json').value = JSON.stringify({ name: map.name, blurb: map.blurb, rows: map.rows }, null, 2);
  $('cols').value = Math.max(...map.rows.map((r) => r.length));
  $('rows').value = map.rows.length;
  if (problems.length === 0) saveCustomMap(map);
}

function setMap(next) {
  map = { name: next.name ?? 'My island', blurb: next.blurb ?? '', rows: [...next.rows] };
  $('name').value = map.name;
  $('blurb').value = map.blurb;
  changed();
}

/**
 * The letter under a mouse event, as { col, row, hex }: `row` is its line of `map.rows` (the top
 * line first) and `hex` the hex the game puts it on. Null off the map. The game counts hex rows
 * from the bottom (see islandMap), so the last line is hex row 0.
 */
function cellAt(event) {
  const r = canvas.getBoundingClientRect();
  const view = previewView(picture(), canvas.clientWidth, canvas.clientHeight);
  const hex = view.hexAt(event.clientX - r.left, event.clientY - r.top);
  const { col, row: hexRow } = toOffset(hex);
  const row = map.rows.length - 1 - hexRow;
  if (row < 0 || row >= map.rows.length || col < 0 || col >= map.rows[row].length) return null;
  return { col, row, hex };
}

canvas.addEventListener('mousedown', (e) => {
  const cell = cellAt(e);
  if (!cell) return;
  painting = e.button === 2 ? '~' : brush;
  paint(cell.col, cell.row, painting);
});
canvas.addEventListener('mousemove', (e) => {
  const cell = cellAt(e);
  hover = cell ? key(cell.hex) : null;
  if (cell && painting) paint(cell.col, cell.row, painting);
  else draw();
});
addEventListener('mouseup', () => {
  painting = null;
});
canvas.addEventListener('mouseleave', () => {
  hover = null;
  draw();
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// Brushes: buttons, and their letters as keys.
$('brushes').replaceChildren(
  ...BRUSHES.map((b) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.ch = b.ch;
    button.innerHTML = `<kbd></kbd><span class="swatch"></span><span></span>`;
    button.querySelector('kbd').textContent = b.ch;
    button.querySelector('.swatch').style.background = c.css(b.colour);
    button.querySelector('span:last-child').textContent = b.name;
    button.addEventListener('click', () => pickBrush(b.ch));
    return button;
  }),
);

function pickBrush(ch) {
  brush = ch;
  for (const b of $('brushes').children) b.classList.toggle('on', b.dataset.ch === ch);
}

addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
  if (MAP_LETTERS.includes(e.key)) pickBrush(e.key);
});

$('name').addEventListener('input', (e) => {
  map.name = e.target.value;
  changed();
});
$('blurb').addEventListener('input', (e) => {
  map.blurb = e.target.value;
  changed();
});

$('resize').addEventListener('click', () => {
  const cols = Math.min(40, Math.max(6, Number($('cols').value) || 24));
  const rows = Math.min(40, Math.max(6, Number($('rows').value) || 16));
  map.rows = Array.from({ length: rows }, (_, r) => (map.rows[r] ?? '').padEnd(cols, '~').slice(0, cols));
  changed();
});

// Start from a blank sea, or from any island.
$('start').replaceChildren(
  new Option('Empty sea', ''),
  ...ISLANDS.map((i) => new Option(i.name, i.id)),
);
$('load-start').addEventListener('click', () => {
  const id = $('start').value;
  const island = ISLANDS.find((i) => i.id === id);
  if (!island) setMap(blank(24, 16));
  else setMap({ name: `${island.name} (copy)`, blurb: island.blurb, rows: mapRows(islandMap(island)) });
  status(island ? `Loaded ${island.name}.` : 'Started an empty sea.');
});

$('play').addEventListener('click', () => {
  saveCustomMap(map);
  location.href = 'game.html#custom';
});

function fileName() {
  return `${(map.name || 'island').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'island'}.json`;
}

$('export').addEventListener('click', () => {
  const blob = new Blob([$('json').value], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fileName();
  a.click();
  URL.revokeObjectURL(a.href);
  status(`Exported ${a.download}.`);
});

$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('json').value);
    status('Copied the map as JSON.');
  } catch {
    $('json').select();
    status('Select the text above and copy it.');
  }
});

/** Reads a map from JSON text or a Konkr map; reports what is wrong instead when it can't. */
async function importText(text) {
  if (isKonkrMap(text)) {
    let island;
    try {
      island = await konkrTextToIsland(text);
    } catch (e) {
      status(`Can't import the Konkr map: ${e.message}.`);
      return;
    }
    setMap(island);
    status(`Imported ${map.name} from Konkr.${island.notes.length ? ` ${island.notes.join('; ')}.` : ''}`);
    return;
  }
  let next;
  try {
    next = JSON.parse(text);
  } catch {
    status('That is not JSON.');
    return;
  }
  const problems = islandProblems(next).filter((p) => !p.startsWith('home'));
  if (problems.length) {
    status(`Can't import: ${problems.join('; ')}.`);
    return;
  }
  setMap(next);
  status(`Imported ${map.name}.`);
}

$('import').addEventListener('click', () => importText($('json').value));

// The map as Konkr's map text: paste it into Konkr's map editor to open it there.
$('copy-konkr').addEventListener('click', async () => {
  const text = islandToKonkrText(map);
  try {
    await navigator.clipboard.writeText(text);
    status("Copied as a Konkr map: paste it into Konkr's map editor.");
  } catch {
    $('json').value = text;
    $('json').select();
    status('Select the Konkr map text above and copy it.');
  }
});
$('open').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (file) importText(await file.text());
  e.target.value = '';
});

function status(text) {
  $('status').textContent = text;
}

addEventListener('resize', draw);
pickBrush('.');
setMap(map);
