// A player's hangar from battle to battle (hangar.html; its battles are games, game.html?campaign, on a small map:
// sim/scenario.js fieldGame): the pilots grow by the experience of each battle, parts are won and sold for scrap, and scrap buys boxes with a part by chance. Every function
// gives a new state and leaves the old one as it was. A state is plain data, kept in the browser.

import { Mulberry32 } from '../core/rng.js';
import { BODY_SLOTS } from '../combat/robots.js';
import { SETS } from '../combat/sets.js';
import { WEAPONS_CATEGORY } from '../combat/skills.js';
import { START, NAMES, rollStart, rollSide, rollPart, rollPilot, atLevel, ownWeapon, plainCore, MAKES, rollMake, bare, works, fits, autoEquip, squad, heal, fit, xpFor, seat, WORTH } from '../combat/hangar.js';
import { fieldGame } from '../sim/scenario.js';
import { outcome } from '../sim/world.js';
import { setHumans } from '../sim/players.js';
import { rosterOf } from '../sim/roster.js';
import { pilotOf } from '../sim/robots.js';
import { coinsOf } from '../sim/treasury.js';
import { FACTIONS } from '../sim/constants.js';

export { WORTH };
/** A box holds one part, rolled as those of the start (hangar.js rollPart). It costs more than its part is worth on average, 4.4. */
export const BOX_PRICE = 6;

export function newCampaign(seed, level = 1) {
  const { player } = rollStart(seed, level);
  return withRecruits({ version: VERSION, seed, ...player, loadout: bare(), scrap: 0, boxes: 0, battles: 0, wins: 0, turn: 0, fallen: [] });
}
/** The same, with the squad equipped, so that a player can go to battle at once. */
export function readyCampaign(seed, level = 1) {
  const state = newCampaign(seed, level);
  return { ...state, loadout: autoEquip(state) };
}
const VERSION = 11;

/** How many pilots look for work each turn. */
export const RECRUITS = 3;
/** What it costs to hire one: by its level alone, as chance made the rest. */
export const pilotPrice = (pilot) => 8 + 4 * (pilot.level - 1);
/** What a turn at the base costs, for those who live there. */
export const REST_PRICE = 1;

const average = (pilots) => (pilots.length ? Math.round(pilots.reduce((sum, p) => sum + p.level, 0) / pilots.length) : 1);

/** New pilots for hire, by chance: of any level up to the average of the player's three best. */
function withRecruits(state) {
  const rng = new Mulberry32(state.seed * 613 + state.turn * 15485863 + 3);
  const most = average([...state.pilots].sort((a, b) => b.level - a.level).slice(0, START.pilots));
  const free = NAMES.filter((n) => ![...state.pilots, ...state.fallen].some((p) => p.name === n));
  const names = free.length >= RECRUITS ? free : [...NAMES];
  return { ...state, recruits: Array.from({ length: RECRUITS }, () => atLevel(rollPilot(rng, names.splice(rng.range(0, names.length), 1)[0]), rng.range(1, most + 1))) };
}

/** Hires recruit `n`, who brings a weapon. */
export function hire(state, n) {
  const pilot = state.recruits[n];
  if (!pilot) throw new Error('No such pilot');
  if (state.scrap < pilotPrice(pilot)) throw new Error('Not enough scrap');
  return { ...state, scrap: state.scrap - pilotPrice(pilot), pilots: [...state.pilots, pilot], parts: [...state.parts, ownWeapon(pilot)], recruits: without(state.recruits, n) };
}

/** A turn at the base with no battle: every pilot heals. It can put the player in debt, so that nobody is ever stuck. */
export const rest = (state) => withRecruits({ ...state, last: null, pilots: state.pilots.map(heal), scrap: state.scrap - REST_PRICE, turn: state.turn + 1 });

const without = (list, n) => list.filter((_, i) => i !== n);

/** Whether part `n` can be sold: a frame does not work without a core, so there is always one left for each. */
export const canSell = (state, n) => state.parts[n].slot !== 'core' || state.parts.filter((p) => p.slot === 'core').length > state.frames;

/** Sells the part of number `n`. It is taken off the frame it is on. */
export function sell(state, n) {
  const part = state.parts[n];
  if (!part) throw new Error('No such part');
  if (!canSell(state, n)) throw new Error('Every frame needs a core');
  const loadout = state.loadout.map((o) => ({ ...o, parts: Object.fromEntries(Object.entries(o.parts).map(([s, i]) => [s, i === null || i === n ? null : i > n ? i - 1 : i])) }));
  return { ...state, parts: without(state.parts, n), loadout, scrap: state.scrap + WORTH[part.bonus] };
}

/** Buys a box and opens it: the new part is the last. The same boxes come in the same order, whenever they are bought. */
export function buyBox(state) {
  if (state.scrap < BOX_PRICE) throw new Error('Not enough scrap');
  const part = rollPart(new Mulberry32(state.seed * 1009 + state.boxes * 7919 + 1));
  return { ...state, parts: [...state.parts, part], scrap: state.scrap - BOX_PRICE, boxes: state.boxes + 1 };
}

/** The enemy of the next battle: as many frames as the player's, pilots of the average level of those seated, and as many rolled parts as the player owns. */
export function nextEnemy(state) {
  const rng = new Mulberry32(state.seed * 31 + state.battles * 104729 + 5);
  const seated = state.loadout.filter(works).map((o) => state.pilots[o.pilot]);
  return rollSide(rng, state.frames, average(seated.length ? seated : state.pilots), Math.max(START.parts, state.parts.length - START.pilots - START.frames * (1 + BODY_SLOTS.length)));
}
/** The seed of the next battle, and of its map. */
export const battleSeed = (state) => 1 + ((state.seed * 131 + state.battles * 17) % 999983);

/** Both squads, ready to fight. */
export function matchOf(state) {
  const enemy = nextEnemy(state);
  return [...squad(state, state.loadout), ...squad(enemy, autoEquip(enemy), 1)];
}

/**
 * The battle of the next turn: a game on the small map of battleSeed, the player's squad against the next enemy's
 * (fieldGame). With `dice`, the same battle with other dice: to try it.
 */
export function battleOf(state, dice = null) {
  const world = fieldGame(battleSeed(state), squadsOf(state));
  setHumans(world, [0]);
  if (dice !== null) world.setResource('Dice', new Mulberry32(dice));
  return world;
}
/** Both squads, by side, as fieldGame takes them. */
const squadsOf = (state) => {
  const specs = matchOf(state);
  return Array.from({ length: FACTIONS }, (_, side) => (side < 2 ? specs.filter((spec) => spec.side === side) : null));
};

/** Minerals at the end of a battle, a tenth of them, are scrap for the hangar. */
export const MINERALS_A_SCRAP = 10;

/** Each recruit of `side` as it is now: those back in the pool, and those still on the map, their pilots as hurt as they are. */
function recruitsNow(world, side) {
  const now = new Map(rosterOf(world, side).map((r) => [r.id, r.spec]));
  for (const id of world.query('Recruit', 'Robot', 'Side')) {
    if (world.get(id, 'Side').side !== side) continue;
    const r = world.get(id, 'Robot');
    now.set(world.get(id, 'Recruit').id, seat(r.spec, pilotOf(world.resource('Dice'), r)));
  }
  return now;
}

/**
 * The state after the battle `world` (battleOf) was played to its end, and what came of it: { state, report }. Each pilot
 * is as the game left it: grown by what it learnt, hurt by what it took. A pilot who died in a reactor's blast is gone,
 * and so is one the parasites took (the game takes it off its pool: sim/roster.js desert).
 * The squad's minerals become scrap (MINERALS_A_SCRAP), and a win takes a part, by chance, off each enemy robot put out.
 * Robots are repaired. Those who stayed at the base heal a turn.
 */
export function afterBattle(state, world) {
  const result = outcome(world);
  const won = result === 'won';
  const rng = new Mulberry32((world.resource('Seed') ?? 1) + 11);
  const ours = squad(state, state.loadout);
  const now = recruitsNow(world, 0);
  const loot = [];
  if (won) {
    const theirs = new Map([...rosterOf(world, 1)].map((r) => [r.spec.called, r.spec]));
    for (const e of world.resource('EventLog')) {
      const spec = e.type === 'Defeated' && e.side === 1 ? theirs.get(e.name) : null;
      // One it put out twice, repaired in between, gives a part once.
      if (spec) theirs.delete(e.name);
      const parts = spec ? Object.values(spec.equipped ?? {}).filter(Boolean) : [];
      if (parts.length) loot.push(parts[rng.range(0, parts.length)]);
    }
  }
  // Who died in a blast; any other recruit missing was taken, with its robot, by the parasites (sim/zombies.js).
  const blasted = new Set(world.resource('EventLog').filter((e) => e.type === 'Defeated' && e.side === 0 && e.fate === 'lost').map((e) => e.name));
  const pilots = state.pilots.map(heal);
  const dead = new Set();
  const grown = ours.map((spec, i) => {
    const n = state.loadout[spec.frame].pilot;
    const before = state.pilots[n];
    const after = now.get(`c0-${i}`);
    if (!after) {
      dead.add(n);
      return { name: before.name, from: before.level, dead: true, how: blasted.has(spec.called ?? `${spec.pilot.name}'s ${spec.name}`) ? 'blast' : 'deserted' };
    }
    pilots[n] = after.pilot;
    return { name: before.name, xp: after.pilot.xp - before.xp + xpBetween(before.level, after.pilot.level), from: before.level, to: after.pilot.level, pilot: after.pilot };
  });
  const minerals = world.query('Base', 'Side').filter((id) => world.get(id, 'Side').side === 0).reduce((sum, id) => sum + coinsOf(world, id), 0);
  const scrap = Math.floor(minerals / MINERALS_A_SCRAP);
  // The dead leave the list, so the seats count again. Who cannot fight leaves the seat.
  const number = new Map(pilots.map((_, n) => n).filter((n) => !dead.has(n)).map((n, i) => [n, i]));
  const loadout = state.loadout.map((o) => ({ ...o, pilot: o.pilot !== null && !dead.has(o.pilot) && fit(pilots[o.pilot]) ? number.get(o.pilot) : null }));
  const fallen = [...state.fallen, ...[...dead].map((n) => ({ name: state.pilots[n].name, level: state.pilots[n].level, battle: state.battles + 1 }))];
  const winner = won ? 0 : result === 'lost' ? 1 : 'draw';
  const last = { winner, scrap, loot, rounds: world.resource('Turn').round, grown: grown.map(({ name, xp = 0, from, to = from, dead: gone = false, how = null, pilot = null }) => ({ name, xp, from, to, dead: gone, how, hurt: (pilot?.injuries ?? []).map((i) => i.name) })) };
  return {
    state: withRecruits({ ...state, last, pilots: pilots.filter((_, n) => !dead.has(n)), loadout, fallen, turn: state.turn + 1, parts: [...state.parts, ...loot], scrap: state.scrap + scrap, battles: state.battles + 1, wins: state.wins + (won ? 1 : 0) }),
    report: { winner, grown, loot, scrap, rounds: world.resource('Turn').round },
  };
}

/** The experience spent passing from level `from` to `to` (hangar.js learnFrom keeps only what is over). */
function xpBetween(from, to) {
  let sum = 0;
  for (let l = from; l < to; l++) sum += xpFor(l);
  return sum;
}

/**
 * A hangar of before version 3, with its parts made into those of now: motors into cores, sensors into attachments, what
 * it held into attachments, and a pair of feet into two legs. Every frame gets a core, and is equipped again.
 */
function withNewParts(state) {
  const rng = new Mulberry32(state.seed + 3);
  const part = (slot, { bonus }, kind = null) => ({ slot, bonus, kind, make: BODY_SLOTS.includes(slot) ? MAKES[rng.range(0, MAKES.length)] : null });
  const now = {
    weapon: (p) => [part('attachment', p, p.kind)], off: (p) => [part('attachment', p, p.kind)],
    core: (p) => [p], legs: (p) => [sizedCore(p)],
    sensor: (p) => [part('attachment', p, 'sensor')], feet: (p) => [part('legR', p), part('legL', p)],
    arm: (p) => [part('armR', p)], torso: (p) => [part('chest', p)], waist: (p) => [part('waist', p)], head: (p) => [part('head', p)],
  };
  const next = { ...state, version: VERSION, parts: [...state.parts.flatMap((p) => now[p.slot](p)), ...Array.from({ length: state.frames }, plainCore)] };
  return { ...next, loadout: autoEquip(next) };
}

/** A hangar of version 3, when weapons were not attachments: they are now, and every frame is equipped again. */
function withWeaponsMounted(state) {
  const next = { ...state, version: VERSION, parts: state.parts.map((p) => (p.slot === 'weapon' ? { ...p, slot: 'attachment' } : p)) };
  return { ...next, loadout: autoEquip(next) };
}

/** A hangar of version 4 to 6, when some attachments fitted other mounts than now, and the heavy one was on the chest: each that does not fit moves to a free mount that takes it, or comes off. */
function withSizesMatched(state) {
  const loadout = state.loadout.map((o) => {
    const { onChest = null, ...rest } = o.parts;
    const old = { ...rest, onBack: onChest };
    const parts = Object.fromEntries(Object.entries(old).map(([slot, n]) => [slot, n !== null && fits(state.parts[n], slot) ? n : null]));
    for (const [slot, n] of Object.entries(old)) {
      if (n === null || parts[slot] === n) continue;
      const free = Object.keys(parts).find((s) => parts[s] === null && fits(state.parts[n], s));
      if (free) parts[free] = n;
    }
    return { ...o, parts };
  });
  return { ...state, version: VERSION, loadout };
}

/** A hangar with body parts of the frames' own designs, which are no more, or weapons of no set or of one that has another now: each is of one of the sets, by chance. The plain weapons pilots bring stay so. */
function withSetsOnly(state) {
  const rng = new Mulberry32(state.seed + 8);
  return { ...state, version: VERSION, parts: state.parts.map((p) => (!ofItsSet(p) && (BODY_SLOTS.includes(p.slot) || p.make || p.bonus > 0) ? { ...p, make: rollMake(rng, p.slot, p.kind) } : p)) };
}

const ofItsSet = (p) => MAKES.includes(p.make) && (p.slot !== 'attachment' || SETS[p.make].weapon.kind === p.kind);

/** A core of when it helped a category of skills, by a bonus: a core helps none now, and has a size, the larger the better it was. */
const sizedCore = ({ bonus }) => ({ slot: 'core', bonus: 0, kind: bonus >= 15 ? 'heavy' : bonus >= 10 ? 'medium' : 'light', make: null });
/** A hangar of before version 10, when each frame was one of six robots, with an armor of its own: they are all the same now, so only how many there are counts. */
const withPlainFrames = (state) => ({ ...state, frames: state.frames.length, parts: state.parts.map((p) => (p.slot === 'core' ? sizedCore(p) : p)) });
/** The same, with the mount on the chest, which it had not. */
const withChestMounts = (state) => ({ ...state, loadout: state.loadout.map((o) => ({ ...o, parts: { ...bare(1)[0].parts, ...o.parts } })) });

/** The categories of weapons there were before version 11, which a pilot might prefer one by one. */
const OLD_WEAPONS = Object.freeze(['1-H Edged', '2-Handed', 'Missile', 'Missile Artillery', 'Pole Arms']);
/** A hangar of before version 11, when only some pilots preferred a kind of weapon: weapons are of one category now, and they all prefer it. */
function withWeaponsLiked(state) {
  const now = (p) => ({ ...p, likes: { ...p.likes, skills: [WEAPONS_CATEGORY, ...p.likes.skills.filter((s) => !OLD_WEAPONS.includes(s) && s !== WEAPONS_CATEGORY)] } });
  return { ...state, version: VERSION, pilots: state.pilots.map(now), recruits: state.recruits.map(now) };
}

/** `state`, kept by the version it says, made into one of before version 11. */
function brought(state) {
  const { version } = state;
  // Before version 2 nobody was hurt, hired or dead.
  if (version === 1) return withNewParts(withRecruits({ ...state, turn: state.battles, fallen: [] }));
  if (version === 2) return withNewParts(state);
  if (version === 3) return withSetsOnly(withWeaponsMounted(state));
  if ([4, 5, 6].includes(version)) return withSetsOnly(withSizesMatched(state));
  return withSetsOnly(state);
}

const KEY = 'giant-robots-hangar';
/** The campaign kept in this browser, or null. */
export function load(storage = globalThis.localStorage) {
  try {
    const state = JSON.parse(storage.getItem(KEY));
    if (!(state?.version >= 1 && state.version <= VERSION)) return null;
    return state.version === VERSION ? state : withWeaponsLiked(state.version < 10 ? withChestMounts(brought(withPlainFrames(state))) : state);
  } catch { return null; }
}
export const save = (state, storage = globalThis.localStorage) => storage.setItem(KEY, JSON.stringify(state));
