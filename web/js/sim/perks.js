// Perks and ranks. A perk is a rule its unit breaks (Swift walks one hex further, Cloak is seen only
// from beside it, and so on); the rules ask hasPerk at the one place each rule is decided. A unit
// earns perks by its rank: its service record (battles, kills, fire it lived through) gives it
// experience, and each rank it reaches offers it three perks, drawn from the PerkRng resource, to
// pick one from (an Upgrade order with stat 'perk', rules.js). A unit keeps its perks and rank
// when it is upgraded and when it rebels; a rank adds RANK_UPKEEP to its upkeep and RANK_REGARD to
// the regard its death costs its killer.
//
// Components: Perks {list}: the perks a unit has (an immunity is `immunity:<attack type>`).
// Service {xp, rank, battles, kills, survived, killsOf, offers, spent}: its record. `killsOf`
// counts its kills by the victim's UnitType, for bonuses to come; `offers` are the perk choices its
// ranks have given it and it has not taken yet, oldest first; `spent` lists the once-a-game perks
// it has used (Last stand, Evasive).
//
// This file reads components only: it imports no rule, so every rule can import it.

import { ATTACK_TYPES } from './tier.js';

/** Every perk: its name, what it does, and how much the AI values it (higher is picked first). */
export const PERKS = Object.freeze({
  swift: { name: 'Swift', text: 'Walks one hex further each round.', ai: 8 },
  blink: { name: 'Blink', text: 'Its jump inside the province costs no move.', ai: 7 },
  jetpack: { name: 'Jetpack', text: 'Flies over below-land and above-land hexes, and may stop on them.', ai: 5 },
  retreat: { name: 'Retreat', text: 'Stopped short by a unit it meets, it steps one hex back instead.', ai: 4 },
  scout: { name: 'Scout', text: 'Sees round the hex it is ordered to while you plan.', ai: 4 },
  spotter: { name: 'Spotter', text: 'What it sees while moving shows at once, not after the damage phase.', ai: 2 },
  charge: { name: 'Charge', text: 'Walks on through a unit its attack would kill.', ai: 5 },
  guard: { name: 'Guard', text: 'Moving onto one of your units, it trades places with it.', ai: 3 },
  doubleShot: { name: 'Double shot', text: 'Shoots twice in a round it did not move.', ai: 8 },
  marksman: { name: 'Marksman', text: 'Shoots the strongest enemy in range it can kill.', ai: 6 },
  artillery: { name: 'Artillery', text: 'Needs no line of sight: an ally seeing the target is enough.', ai: 5 },
  runAndGun: { name: 'Run and gun', text: 'Shoots with the units that held their ground, even after moving.', ai: 5 },
  sneakAttack: { name: 'Sneak attack', text: 'Its shots land first: a unit they kill fires no shot.', ai: 7 },
  lastStand: { name: 'Last stand', text: 'Lives through the first deadly hit, once a game.', ai: 6 },
  armored: { name: 'Armored', text: 'The smallest shot at it does nothing.', ai: 7 },
  bulwark: { name: 'Bulwark', text: 'Shields over it add to its defence, not replace it.', ai: 6 },
  guardian: { name: 'Guardian', text: 'Its shield reaches one hex further.', ai: 5 },
  evasive: { name: 'Evasive', text: 'Killed, it steps to a free hex beside it instead, once a game.', ai: 5 },
  salvager: { name: 'Salvager', text: 'Gets the minerals of every unit it helped kill.', ai: 3 },
  ambush: { name: 'Ambush', text: '+1 attack in a round it did not move.', ai: 7 },
  eagleEye: { name: 'Eagle eye', text: '+1 vision.', ai: 3 },
  sensorArray: { name: 'Sensor array', text: 'Sees over higher ground.', ai: 3 },
  cloak: { name: 'Cloak', text: 'Only enemy units beside it see it, or can shoot it.', ai: 6 },
  banner: { name: 'Banner', text: 'Takes a contested hex it stands on for its side.', ai: 3 },
  occupier: { name: 'Occupier', text: 'A contested hex of its side it stands on still makes minerals.', ai: 2 },
  collector: { name: 'Collector', text: 'Collects minerals one hex further.', ai: 3 },
  prospector: { name: 'Prospector', text: 'The hex it stands on makes one more mineral.', ai: 3 },
  frugal: { name: 'Frugal', text: 'Half upkeep.', ai: 5 },
  loyal: { name: 'Loyal', text: 'Never rebels when its province cannot pay.', ai: 3 },
  relay: { name: 'Relay', text: 'Keeps communication when cut off from its side\'s land: it can still be moved.', ai: 3 },
  warden: { name: 'Warden', text: 'Fences the hexes it defends: rebels and zombies stay out.', ai: 3 },
  immunity: { name: 'Immunity', text: 'Takes no damage from one attack type.', ai: 4 },
  discreet: { name: 'Discreet', text: 'Its kills cost no regard.', ai: 1 },
});

/** The ranks, lowest first, and the experience each needs. Each rank above the first offers a perk. */
export const RANKS = Object.freeze([
  { name: 'Recruit', xp: 0 },
  { name: 'Private', xp: 3 },
  { name: 'Corporal', xp: 8 },
  { name: 'Sergeant', xp: 15 },
  { name: 'Lieutenant', xp: 25 },
  { name: 'Captain', xp: 40 },
]);

/** The upkeep each rank adds. */
export const RANK_UPKEEP = 1;
/** The regard each rank adds to what killing the unit costs. */
export const RANK_REGARD = 10;
/** How many perks a rank offers to choose from. */
export const OFFER_SIZE = 3;

/** The perk `id` names: its PERKS entry, an immunity counting as 'immunity'. */
const entry = (id) => PERKS[id.startsWith('immunity:') ? 'immunity' : id];

/** What a perk is called: "Swift", or "Immunity to siege". */
export function perkName(id) {
  if (id.startsWith('immunity:')) return `Immunity to ${id.slice(9)}`;
  return PERKS[id]?.name ?? id;
}

/** What a perk does, in a sentence. */
export function perkText(id) {
  if (id.startsWith('immunity:')) return `Takes no damage from ${id.slice(9)} attacks.`;
  return PERKS[id]?.text ?? '';
}

/** How much the AI values the perk `id`. */
export const perkValue = (id) => entry(id)?.ai ?? 0;

/** Whether `id` is a perk. */
export function isPerk(id) {
  if (typeof id !== 'string') return false;
  if (id.startsWith('immunity:')) return ATTACK_TYPES.includes(id.slice(9));
  return id !== 'immunity' && id in PERKS;
}

const NONE = Object.freeze([]);

/** The perks of unit `id`. */
export function perksOf(world, id) {
  return world.get(id, 'Perks')?.list ?? NONE;
}

/** Whether unit `id` has the perk `perk`. */
export function hasPerk(world, id, perk) {
  return id !== undefined && perksOf(world, id).includes(perk);
}

/** The attack types unit `id`'s perks make it immune to. */
export function perkImmunities(world, id) {
  return perksOf(world, id)
    .filter((p) => p.startsWith('immunity:'))
    .map((p) => p.slice(9));
}

/** Gives unit `id` the perk `perk`. */
export function grantPerk(world, id, perk) {
  if (!world.has(id, 'Perks')) world.insert(id, 'Perks', { list: [] });
  const list = world.get(id, 'Perks').list;
  if (!list.includes(perk)) list.push(perk);
}

/** A fresh service record. */
export function freshService() {
  return { xp: 0, rank: 0, battles: 0, kills: 0, survived: 0, killsOf: {}, offers: [], spent: [] };
}

/** Unit `id`'s service record, or null when it has none yet. */
export function serviceOf(world, id) {
  return world.get(id, 'Service') ?? null;
}

/** Unit `id`'s service record, made fresh when it has none. */
function record(world, id) {
  if (!world.has(id, 'Service')) world.insert(id, 'Service', freshService());
  return world.get(id, 'Service');
}

/** Unit `id`'s rank, 0 for a recruit. */
export function rankOf(world, id) {
  return world.get(id, 'Service')?.rank ?? 0;
}

/** The rank `xp` experience earns. */
export function rankFor(xp) {
  let rank = 0;
  for (let i = 0; i < RANKS.length; i++) if (xp >= RANKS[i].xp) rank = i;
  return rank;
}

/** Whether unit `id` has used its once-a-game perk `perk`. */
export function spent(world, id, perk) {
  return world.get(id, 'Service')?.spent.includes(perk) ?? false;
}

/** Unit `id` uses its once-a-game perk `perk`. */
export function spend(world, id, perk) {
  record(world, id).spent.push(perk);
}

/**
 * `OFFER_SIZE` perks drawn with `rng` (Mulberry32) that a unit with the perks `owned` and the
 * immunities `immune` does not have. An immunity is drawn as one perk, its attack type with it.
 */
export function drawOffer(rng, owned = [], immune = []) {
  const pool = Object.keys(PERKS).filter((p) => !owned.includes(p));
  const types = ATTACK_TYPES.filter((t) => !immune.includes(t) && !owned.includes(`immunity:${t}`));
  if (types.length === 0) pool.splice(pool.indexOf('immunity'), 1);
  const out = [];
  while (out.length < OFFER_SIZE && pool.length > 0) {
    const [pick] = pool.splice(rng.range(0, pool.length), 1);
    out.push(pick === 'immunity' ? `immunity:${types[rng.range(0, types.length)]}` : pick);
  }
  return out;
}

/**
 * Unit `id` earns `xp` experience. Each rank it reaches gives it a free point and offers it a
 * choice of perks (drawOffer, from the PerkRng resource). Returns the events: `RankedUp` for each rank.
 */
export function earn(world, id, xp) {
  const s = record(world, id);
  s.xp += xp;
  const events = [];
  const rng = world.resource('PerkRng');
  while (s.rank < rankFor(s.xp)) {
    s.rank += 1;
    // Each rank brings a free point to place on a stat (rules.js upgrade 'raise').
    if (!world.has(id, 'Points')) world.insert(id, 'Points', { free: 0 });
    world.get(id, 'Points').free += 1;
    if (rng) {
      const offered = s.offers.flat();
      s.offers.push(drawOffer(rng, [...perksOf(world, id), ...offered], world.get(id, 'Unit')?.resistances ?? []));
    }
    events.push({ type: 'RankedUp', unit: id, rank: s.rank, hex: world.get(id, 'HexPos')?.hex });
  }
  return events;
}

/** Unit `id` was in a battle this round: it shot, or was shot at. */
export function noteBattle(world, id, survived) {
  const s = record(world, id);
  s.battles += 1;
  if (survived) s.survived += 1;
  return earn(world, id, 1 + (survived ? 1 : 0));
}

/**
 * Unit `id` helped kill a unit of `tier` with might `might` (the larger of its attack and defence);
 * `half`: a rebel or a zombie, worth half. Returns the events.
 */
export function noteKill(world, id, tier, might, half) {
  const s = record(world, id);
  s.kills += 1;
  s.killsOf[tier] = (s.killsOf[tier] ?? 0) + 1;
  return earn(world, id, Math.max(1, half ? Math.floor(might / 2) : might));
}

/** Unit `id` takes the perk `perk` from its oldest offer. */
export function choosePerk(world, id, perk) {
  const s = record(world, id);
  s.offers.shift();
  grantPerk(world, id, perk);
}

/** The perks unit `id` may choose now: its oldest offer, or none. */
export function offerOf(world, id) {
  return world.get(id, 'Service')?.offers[0] ?? NONE;
}
