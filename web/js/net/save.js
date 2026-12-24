// A world (ecs/world.js) as text and back, to send a game to another browser, and a number that tells whether two browsers have
// the same game.

import { World } from '../ecs/world.js';
import { Mulberry32 } from '../core/rng.js';
import { Robot } from '../sim/robots.js';

/** What JSON has no words for, each under its own mark. */
const MARK = '$';
const KINDS = {
  map: { is: (v) => v instanceof Map, pack: (v) => [...v], unpack: (v) => new Map(v) },
  dice: { is: (v) => v instanceof Mulberry32, pack: (v) => v.state, unpack: (v) => new Mulberry32(v) },
  robot: { is: (v) => v instanceof Robot, pack: (v) => ({ ...v }), unpack: (v) => Object.assign(new Robot(), v) },
  number: { is: (v) => typeof v === 'number' && !Number.isFinite(v), pack: String, unpack: Number },
  none: { is: (v) => v === undefined, pack: () => 0, unpack: () => undefined },
};

function pack(v) {
  for (const [kind, { is, pack: made }] of Object.entries(KINDS)) if (is(v)) return { [MARK]: kind, v: pack(made(v)) };
  if (Array.isArray(v)) return v.map(pack);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, pack(x)]));
  return v;
}

function unpack(v) {
  if (Array.isArray(v)) return v.map(unpack);
  if (!v || typeof v !== 'object') return v;
  if (Object.hasOwn(v, MARK)) return KINDS[v[MARK]].unpack(unpack(v.v));
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, unpack(x)]));
}

/** `world` as text. */
export const saved = (world) => JSON.stringify(pack({ nextId: world.nextId, components: world.components, resources: world.resources }));

/** The world `text` (saved) tells of. */
export function restored(text) {
  return Object.assign(new World(), unpack(JSON.parse(text)));
}

/** What each player's browser keeps for itself: who plays, the news, and the orders given so far. */
const OWN = ['Players', 'EventLog', 'Orders', 'Turn'];

/** A number for all that the rules go by in `world`: two browsers with the same one have the same game. */
export function sumOf(world) {
  const text = JSON.stringify(pack([world.nextId, world.resource('Turn').round, world.components, new Map([...world.resources].filter(([name]) => !OWN.includes(name)))]));
  let sum = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) sum = Math.imul(sum ^ text.charCodeAt(i), 0x01000193);
  return sum >>> 0;
}
