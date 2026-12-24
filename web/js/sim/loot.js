// The parts of a wreck, there for whoever stops on it. A faction's robot that ends its walk on a hex with wrecks, or comes out of its mothership
// there, puts on at once every part of theirs that is not destroyed and that it has a free slot for (round.js carryOut):
//
// - A body part goes in its own slot, free when nothing is in it or something of what is there is destroyed. It keeps the wear it has.
// - An attachment goes on a mount of its size with nothing on it, whose part is not destroyed. One no better than another of its kind the robot carries stays.
//
// The best go first, body parts before attachments. The core is never taken: with it the wreck can still be repaired, or taken whole (salvage.js), without what is gone.

import { sameHex } from '../core/hex.js';
import { BODY_SLOTS, MOUNTS, PART_IDS, SLOT_OF, DESTROYED, mounts, holds } from '../combat/robots.js';
import { build } from '../combat/percentile.js';
import { refit, partName } from '../combat/hangar.js';
import { FACTIONS } from './constants.js';
import { isPacifist } from './rules.js';
import { sync } from './robots.js';

/** The robot's parts that make up each body slot: an arm and its hand, a leg and its foot. */
const PARTS_OF = Object.freeze(Object.fromEntries(BODY_SLOTS.map((slot) => [slot, PART_IDS.filter((p) => SLOT_OF[p] === slot)])));
const isBody = (slot) => BODY_SLOTS.includes(slot);
/** Whether anything of the body slot `slot` of `r` is destroyed. */
const broken = (r, slot) => PARTS_OF[slot].some((p) => r.parts[p] >= DESTROYED);

/** The slots of the robot `r` ({ spec, parts }) with room for a part: of its body, then its mounts. */
export const freeSlots = (r) => [
  ...BODY_SLOTS.filter((slot) => !r.spec.makes[slot] || broken(r, slot)),
  ...Object.keys(MOUNTS).filter((m) => holds(r, m) && !r.spec.attachments.some((a) => a.on === m)),
];
/** The parts of the wreck `w` that are there to take: [slot, part] each. */
export const partsOn = (w) => Object.entries(w.spec.equipped ?? {}).filter(([slot, part]) => part && slot !== 'core' && (isBody(slot) ? !broken(w, slot) : holds(w, slot)));

/** The slot of `r` that `part`, from the slot `slot` of a wreck, would go in, or null. */
function roomFor(r, slot, part) {
  const free = freeSlots(r);
  if (isBody(slot)) return free.includes(slot) ? slot : null;
  if (r.spec.attachments.some((a) => a.kind === part.kind && a.bonus >= part.bonus)) return null;
  return free.find((m) => MOUNTS[m] && mounts(m, part.kind)) ?? null;
}

/** The robot `r` as it would be with what it can use of the wrecks `lying`, [id, robot] each: { spec, parts, found }, `found` each { wreck, slot, to, part }. */
function fitted(r, lying) {
  const out = { spec: r.spec, parts: { ...r.parts }, found: [] };
  const loose = lying.flatMap(([wreck, w]) => partsOn(w).map(([slot, part]) => ({ wreck, slot, part, worn: w.parts })));
  loose.sort((a, b) => isBody(b.slot) - isBody(a.slot) || b.part.bonus - a.part.bonus);
  for (const { wreck, slot, part, worn } of loose) {
    const to = roomFor(out, slot, part);
    if (!to) continue;
    out.spec = refit(out.spec, { [to]: part });
    if (isBody(to)) for (const p of PARTS_OF[to]) out.parts[p] = worn[p];
    out.found.push({ wreck, slot, to, part });
  }
  return out;
}

/** What the unit `id` would have of the wrecks on the hex `h`, or null for nothing: see fitted. */
function wouldTake(world, id, h) {
  const r = world.get(id, 'Robot');
  const { side } = world.get(id, 'Side');
  if (side >= FACTIONS || !r || r.wreck || r.spec.crew === false) return null;
  const ours = (x) => world.get(x, 'Side').side === side;
  const lying = world.query('Robot', 'HexPos').filter((x) => x !== id && world.get(x, 'Robot').wreck && sameHex(world.get(x, 'HexPos').hex, h) && (ours(x) || !isPacifist(world, side)));
  const out = lying.length ? fitted(r, lying.map((x) => [x, world.get(x, 'Robot')])) : null;
  return out?.found.length ? out : null;
}

/** The parts the unit `id` would put on if it stopped on `h`. */
export const finds = (world, id, h) => wouldTake(world, id, h)?.found.map(({ part }) => part) ?? [];

/** The unit `id` has stopped where it stands: it puts on what it finds there. Returns the event, in a list, or an empty one. */
export function pickUp(world, id) {
  const { hex } = world.get(id, 'HexPos');
  const out = wouldTake(world, id, hex);
  if (!out) return [];
  const r = world.get(id, 'Robot');
  const wrecks = [...new Set(out.found.map((f) => f.wreck))];
  const from = wrecks.map((w) => world.get(w, 'Robot').spec.called);
  for (const w of wrecks) {
    const one = world.get(w, 'Robot');
    wear(world, w, refit(one.spec, Object.fromEntries(out.found.filter((f) => f.wreck === w).map((f) => [f.slot, null]))));
    one.taken = Math.min(one.taken, one.build.hull);
  }
  // A new part has its armor whole.
  r.pierced = Object.fromEntries(Object.entries(r.pierced).filter(([slot]) => !out.found.some((f) => f.to === slot)));
  r.parts = out.parts;
  wear(world, id, out.spec);
  return [{ type: 'PickedUp', unit: id, hex, side: world.get(id, 'Side').side, name: r.spec.called, from, parts: out.found.map((f) => partName(f.part)), hidden: r.hidden }];
}

/** The robot of the unit `id` is `spec` from now on, its pilot the same. */
function wear(world, id, spec) {
  const r = world.get(id, 'Robot');
  r.spec = spec;
  r.build = build(r.spec);
  sync(world, id);
}
