// The third system of the combat lab: the game's own rules, to compare the others with. It reads them
// from the game (sim/cost.js, sim/rules.js), so it changes as they do.
//
// A robot spreads the game's points over its seven stats. An attack always hits, and does its power
// less the target's armor; a round's damage lands at once, after everyone has struck
// (sim/combat.js). There are no dice and no parts, so its whole wireframe takes the colour of its HP.
// The lab has no map: a robot fights with the stat of its weapon, and range, move and vision do nothing.

import { WEAPONS, PART_IDS, DESTROYED } from './robots.js';
import { POINTS, BASE_POINTS } from '../sim/cost.js';
import { hitDamage } from '../sim/rules.js';

export { BASE_POINTS };
const DOES = {
  melee: 'Its attack with a blade or a hammer', ranged: 'Its attack with a gun', range: 'Nothing here', armor: 'Taken off each hit',
  hp: 'The damage it can take', move: 'Nothing here', vision: 'Nothing here',
};
const NAMES = { hp: 'HP' };

const power = (r) => r.spec.game[WEAPONS[r.spec.main].ranged ? 'ranged' : 'melee'];
const damage = (r, t) => hitDamage(power(r), t.spec.game.armor);

export const game = {
  id: 'game',
  name: 'Ours',
  parts: false,

  sheet(spec) {
    return {
      budget: `${POINTS.reduce((sum, p) => sum + spec.game[p], 0)} of ${BASE_POINTS} points`,
      groups: [{ name: 'Stats', rows: POINTS.map((p) => [NAMES[p] ?? p[0].toUpperCase() + p.slice(1), spec.game[p], DOES[p] ?? '']) }],
    };
  },

  create(r) {
    Object.assign(r, { taken: 0, incoming: 0 });
  },

  health(r) {
    const most = r.spec.game.hp;
    return { left: Math.max(0, most - r.taken), most, label: 'HP' };
  },

  status: (r) => (r.incoming ? [`${r.incoming} damage on its way`] : []),
  figures: (battle, r) => [['Attack', power(r)], ['Armor', r.spec.game.armor]],

  // The game's order is the units' own; no one has moved here.
  initiative: () => 0,
  beforeTurn: () => null,

  odds(battle, r, order) {
    const t = battle.robots[order.target];
    const d = damage(r, t);
    return { hit: d > 0 ? 1 : 0, damage: d, note: `attack ${power(r)} less armor ${t.spec.game.armor}` };
  },

  attack(battle, r, order, log) {
    const t = battle.robots[order.target];
    const d = damage(r, t);
    t.incoming += d;
    const w = WEAPONS[r.spec.main].name;
    log({
      actor: r.id, target: t.id, tone: d ? 'hit' : 'miss', hit: d > 0,
      text: d ? `${r.spec.name}'s ${w} hits ${t.spec.name} for ${d}.` : `${r.spec.name}'s ${w} can't get through ${t.spec.name}'s armor.`,
      detail: `attack ${power(r)} less armor ${t.spec.game.armor}`,
    });
  },

  endRound(battle, r, log) {
    if (!r.incoming) return;
    r.taken += r.incoming;
    r.incoming = 0;
    const { left, most } = this.health(r);
    const level = left === 0 ? DESTROYED : left === most ? 0 : Math.max(1, Math.min(3, Math.ceil(4 * (1 - left / most))));
    for (const p of PART_IDS) r.parts[p] = level;
    if (left > 0) return;
    r.out = 'hull';
    log({ actor: r.id, tone: 'out', out: 'hull', text: `${r.spec.name} is destroyed.` });
  },

  /** The game's own choice: an enemy already struck this round, else the first (none is nearer here). */
  choose(battle, r) {
    const foes = battle.robots.filter((t) => !t.out && t.spec.side !== r.spec.side);
    return { target: (foes.find((t) => t.incoming > 0) ?? foes[0]).id };
  },
};
