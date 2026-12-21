// A player's hangar from battle to battle (hangar.html, battle.html): the pilots grow by the experience of
// each battle, parts are won and sold for scrap, and scrap buys boxes with a part by chance. Every function
// gives a new state and leaves the old one as it was. A state is plain data, kept in the browser.

import { Mulberry32 } from '../core/rng.js';
import { ROBOTS, ITEMS } from './robots.js';
import { START, NAMES, rollStart, rollSide, rollPart, rollPilot, atLevel, ownWeapon, bare, autoEquip, squad, levelUp, injure, heal, fit } from './hangar.js';
import { experience } from './field.js';

/** What a part is worth in scrap, by its bonus. A weapon a pilot brings, plain, as any plain part. */
export const WORTH = Object.freeze({ 0: 1, 5: 2, 10: 4, 15: 8, 20: 16, 25: 32 });
/** A box holds one part, rolled as those of the start (hangar.js rollPart). It costs more than its part is worth on average, 4.4. */
export const BOX_PRICE = 6;

export function newCampaign(seed, level = 1) {
  const { player } = rollStart(seed, level);
  return withRecruits({ version: VERSION, seed, ...player, loadout: bare(), scrap: 0, boxes: 0, battles: 0, wins: 0, turn: 0, fallen: [] });
}
const VERSION = 2;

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
export const rest = (state) => withRecruits({ ...state, pilots: state.pilots.map(heal), scrap: state.scrap - REST_PRICE, turn: state.turn + 1 });

const without = (list, n) => list.filter((_, i) => i !== n);

/** Sells the part of number `n`. It is taken off the frame it is on. */
export function sell(state, n) {
  const part = state.parts[n];
  if (!part) throw new Error('No such part');
  const loadout = state.loadout.map((o) => ({ ...o, parts: Object.fromEntries(Object.entries(o.parts).map(([s, i]) => [s, i === null || i === n ? null : i > n ? i - 1 : i])) }));
  return { ...state, parts: without(state.parts, n), loadout, scrap: state.scrap + WORTH[part.bonus] };
}

/** Buys a box and opens it: the new part is the last. The same boxes come in the same order, whenever they are bought. */
export function buyBox(state) {
  if (state.scrap < BOX_PRICE) throw new Error('Not enough scrap');
  const part = rollPart(new Mulberry32(state.seed * 1009 + state.boxes * 7919 + 1));
  return { ...state, parts: [...state.parts, part], scrap: state.scrap - BOX_PRICE, boxes: state.boxes + 1 };
}

/** The enemy of the next battle: other pilots in the other three frames, of the average level of the pilots seated, with as many rolled parts as the player owns. */
export function nextEnemy(state) {
  const rng = new Mulberry32(state.seed * 31 + state.battles * 104729 + 5);
  const frames = ROBOTS.map((_, i) => i).filter((i) => !state.frames.includes(i));
  const seated = state.loadout.filter((o) => o.pilot !== null).map((o) => state.pilots[o.pilot]);
  return rollSide(rng, frames, average(seated.length ? seated : state.pilots), Math.max(START.parts, state.parts.length - START.pilots));
}
/** The seed of the next battle, and of its map. */
export const battleSeed = (state) => 1 + ((state.seed * 131 + state.battles * 17) % 999983);

/** Both squads, ready to fight. */
export function matchOf(state) {
  const enemy = nextEnemy(state);
  return [...squad(state, state.loadout), ...squad(enemy, autoEquip(enemy), 1)];
}

/** The experience a pilot needs from `level` to the next one (table T-2.6). */
export const xpFor = (level) => 10000 * Math.min(5, Math.ceil((level + 1) / 5));

/** The pilot with `xp` more: past what its level needs, it goes up by itself. */
export function learnFrom(pilot, xp) {
  let p = { ...pilot, xp: pilot.xp + xp };
  while (p.xp >= xpFor(p.level)) { const left = p.xp - xpFor(p.level); p = { ...levelUp(p), xp: left }; }
  return p;
}

/**
 * The state after the battle, and what came of it: { state, report }. Each pilot learns; the scrap the squad picked up
 * is kept; and a win takes a part, by chance and whole, off each enemy robot that is out. Robots are repaired. A pilot
 * who died in a reactor's blast is gone, those who fought keep their injuries, and those who stayed at the base heal a turn.
 */
export function afterBattle(state, battle) {
  const xp = experience(battle);
  const won = battle.winner === 0;
  const rng = new Mulberry32(battle.seed + 11);
  const loot = [];
  if (won) for (const r of battle.robots.filter((o) => o.spec.side === 1 && o.out)) {
    const whole = Object.entries(ITEMS).filter(([slot, item]) => r.spec.equipped[slot] && item.parts.some((p) => r.parts[p] < 4));
    if (whole.length) loot.push(r.spec.equipped[whole[rng.range(0, whole.length)][0]]);
  }
  const own = battle.robots.filter((r) => r.spec.side === 0);
  const pilots = state.pilots.map(heal);
  const dead = new Set();
  const grown = own.map((r) => {
    const n = state.loadout[r.spec.frame].pilot;
    const before = state.pilots[n];
    if (r.fate === 'lost') { dead.add(n); return { name: before.name, from: before.level, dead: true }; }
    pilots[n] = injure(rng, learnFrom(before, xp[r.id]), r.injuries);
    return { name: before.name, xp: xp[r.id], from: before.level, to: pilots[n].level, pilot: pilots[n] };
  });
  // The dead leave the list, so the seats count again. Who cannot fight leaves the seat.
  const number = new Map(pilots.map((_, n) => n).filter((n) => !dead.has(n)).map((n, i) => [n, i]));
  const loadout = state.loadout.map((o) => ({ ...o, pilot: o.pilot !== null && !dead.has(o.pilot) && fit(pilots[o.pilot]) ? number.get(o.pilot) : null }));
  const fallen = [...state.fallen, ...[...dead].map((n) => ({ name: state.pilots[n].name, level: state.pilots[n].level, battle: state.battles + 1 }))];
  return {
    state: withRecruits({ ...state, pilots: pilots.filter((_, n) => !dead.has(n)), loadout, fallen, turn: state.turn + 1, parts: [...state.parts, ...loot], scrap: state.scrap + battle.gathered[0], battles: state.battles + 1, wins: state.wins + (won ? 1 : 0) }),
    report: { winner: battle.winner, grown, loot, scrap: battle.gathered[0] },
  };
}

const KEY = 'giant-robots-hangar';
/** The campaign kept in this browser, or null. */
export function load(storage = globalThis.localStorage) {
  try {
    const state = JSON.parse(storage.getItem(KEY));
    // Before version 2 nobody was hurt, hired or dead.
    if (state?.version === 1) return withRecruits({ ...state, version: VERSION, turn: state.battles, fallen: [] });
    return state?.version === VERSION ? state : null;
  } catch { return null; }
}
export const save = (state, storage = globalThis.localStorage) => storage.setItem(KEY, JSON.stringify(state));
