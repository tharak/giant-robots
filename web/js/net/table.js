// The host's table: the one copy of a game with friends that counts. It seats the people, takes the command each gives in the turn of a
// unit of theirs, plays everything else, the factions of the AI too, and sends every command to all: each
// browser plays them by the same rules (game/session.js).
//
// It knows nothing of how messages travel: a person joins with a function that sends to them. What comes from them is not trusted.
//
// To a person:    { t: 'seats', phase, map, you, host, people }   who is here, each time that changes
//                 { t: 'game', side, world, n, anew }             the game, after `n` commands; `anew` when theirs is not the table's any more
//                 { t: 'do', n, commands, sum }                   what is done next, the first of them the `n`th command; as a round begins, `sum`, the number of the game after them (save.js sumOf)
//                 { t: 'refused', why }                           they cannot join, or not stay
// From a person:  { t: 'act', n, cmd }                            their command in their unit's turn, the `n`th
//                 { t: 'apart' }                                  their game is not the table's any more
//                 { t: 'bye' }                                    they leave

import { applyCommand, playNext, outcome, inGame } from '../sim/world.js';
import { factionsPlaying, turnNow } from '../sim/round.js';
import { setHumans } from '../sim/players.js';
import { saved, sumOf } from './save.js';
import { GRACE_MS } from './config.js';

/** How long the table plays by itself at a time, in ms, so that the host's page does not stop. */
const WORK_MS = 40;
/** How often, in rounds on end, someone's game may turn out not to be the table's before they have to leave. */
const MOST_APART = 5;

/** A name as someone typed it, made fit to show. */
export const cleanName = (text) =>
  (typeof text === 'string' ? text : '').replace(/[^\p{L}\p{M}\p{N}\p{P}\p{Zs}\p{S}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16).trim() || 'Player';

const hexOf = (h) => (Number.isInteger(h?.q) && Number.isInteger(h?.r) ? { q: h.q, r: h.r } : null);

/** The command `c` of `side` with nothing in it but what a command has, or null when it is none. */
export function cleanCommand(c, side) {
  const unit = Number.isInteger(c?.unit) ? c.unit : null;
  if (c?.type === 'Move' && unit !== null && hexOf(c.to)) return { type: 'Move', side, unit, to: hexOf(c.to) };
  if (c?.type === 'Strike' && unit !== null && Number.isInteger(c.target)) return { type: 'Strike', side, unit, target: c.target };
  if (c?.type === 'Pass' && unit !== null) return { type: 'Pass', side, unit };
  if (c?.type === 'Deploy' && typeof c.recruit === 'string' && hexOf(c.from) && hexOf(c.at)) return { type: 'Deploy', side, from: hexOf(c.from), at: hexOf(c.at), recruit: c.recruit };
  return null;
}

export class Table {
  /** `build` is the version of the host's page: a friend's has to be the same. `later(fn, ms)` calls `fn` in `ms`. */
  constructor({ build, later = (fn, ms) => setTimeout(fn, ms) }) {
    this.build = build;
    this.later = later;
    this.phase = 'lobby';
    /** In the order they came: { id, token, name, side, send, here, gone, strikes, dealt }, `dealt` the number of commands played when they were last sent the game. The first is the host. */
    this.people = [];
    this.count = 0;
    this.map = null;
    this.world = null;
    /** How many commands have been played. */
    this.n = 0;
  }

  // --- the people

  /** Someone comes, or comes back (the same `token`). `send(message)` reaches them. Returns their id, or null when they are refused. */
  join({ name, token, build } = {}, send) {
    const no = (why) => {
      send({ t: 'refused', why });
      return null;
    };
    if (build !== this.build) return no('Your page and the host\'s are of different versions of the game. Reload both, then host again.');
    const back = typeof token === 'string' && this.people.find((p) => p.token === token);
    if (back) return this.comeBack(back, send);
    const side = this.freeSide();
    if (side === null && this.phase !== 'over') return no(`This map seats ${this.map.sides.length}, and every seat is taken.`);
    const p = { id: ++this.count, token, name: this.freeName(cleanName(name)), side, send, here: true, gone: false, strikes: 0, dealt: 0 };
    this.people.push(p);
    this.seat();
    this.tell();
    if (this.phase === 'playing') this.deal(p);
    return p.id;
  }

  comeBack(p, send) {
    if (p.here) p.send({ t: 'refused', why: 'You joined again from another page.' });
    Object.assign(p, { send, here: true, gone: false, strikes: 0 });
    this.tell();
    if (this.phase === 'playing') this.deal(p);
    return p.id;
  }

  /** The connection of the person `id` broke: `send` was theirs. The others wait a while for them. */
  lost(id, send) {
    const p = this.person(id);
    if (!p || p.send !== send || !p.here) return;
    if (this.phase !== 'playing') return this.leave(id);
    p.here = false;
    this.tell();
    this.later(() => {
      if (p.here || p.gone) return;
      p.gone = true;
      this.tell();
      this.goOn();
    }, GRACE_MS);
  }

  /** The person `id` leaves for good: the computer plays on for them, and their seat is free. */
  leave(id) {
    const p = this.person(id);
    if (!p) return;
    this.people.splice(this.people.indexOf(p), 1);
    this.seat();
    this.tell();
    this.goOn();
  }

  person(id) {
    return this.people.find((p) => p.id === id);
  }

  freeName(name) {
    const taken = this.people.map((p) => p.name);
    let free = name;
    for (let i = 2; taken.includes(free); i++) free = `${name} ${i}`;
    return free;
  }

  /** The seat the next one to come takes, or null: during a game, that of a faction still in it which the AI plays. */
  freeSide() {
    if (this.phase === 'over') return null;
    const taken = this.people.map((p) => p.side);
    return this.map.sides.find((side) => !taken.includes(side) && (this.phase === 'lobby' || inGame(this.world, side))) ?? null;
  }

  /** Before a game, the seats go in the order people came. During one, the world is told who sits where. */
  seat() {
    if (this.phase === 'lobby') this.people.forEach((p, i) => { p.side = this.map.sides[i] ?? null; });
    else if (this.phase === 'playing') setHumans(this.world, this.sides(), this.names());
  }

  sides() {
    return this.people.map((p) => p.side).filter((side) => side !== null).sort((a, b) => a - b);
  }

  names() {
    return Object.fromEntries(this.people.filter((p) => p.side !== null).map((p) => [p.side, p.name]));
  }

  /** Tells everyone who is here. */
  tell() {
    const people = this.people.map(({ name, side, here, gone }) => ({ name, side, here, gone, out: this.phase !== 'lobby' && side !== null && !inGame(this.world, side) }));
    this.people.forEach((p, you) => this.say(p, { t: 'seats', phase: this.phase, map: { name: this.map.name, seats: this.map.sides.length }, you, people }));
  }

  say(p, message) {
    if (p.here) p.send(message);
  }

  // --- the game

  /** The host picks the map: its name, and `make`, which makes its world. Only before a game. */
  choose({ name, make }) {
    if (this.phase !== 'lobby') return;
    this.map = { name, make, sides: factionsPlaying(make()) };
    this.seat();
    this.tell();
  }

  /** Whether the game can start: everyone has a seat. */
  canStart() {
    return this.phase === 'lobby' && this.people.length > 0 && this.people.every((p) => p.side !== null);
  }

  start() {
    if (!this.canStart()) return;
    this.world = this.map.make();
    this.n = 0;
    this.phase = 'playing';
    this.seat();
    this.tell();
    for (const p of this.people) this.deal(p);
    this.goOn();
  }

  /** Back to before the game, everyone still here, to play again. */
  again() {
    this.people = this.people.filter((p) => p.here);
    this.phase = 'lobby';
    this.seat();
    this.tell();
  }

  /** The person whose unit has its turn, or null when the table plays on by itself: no one's, the AI's, or that of someone gone. */
  awaited() {
    const now = turnNow(this.world);
    return (now && this.people.find((p) => p.side === now.side && !p.gone)) ?? null;
  }

  /** The game as it stands goes to `p`; `anew`, when what they have is wrong. */
  deal(p, anew = false) {
    p.dealt = this.n;
    this.say(p, { t: 'game', side: p.side, world: saved(this.world), n: this.n, anew });
  }

  /** A message from the person `id`. */
  receive(id, message) {
    const p = this.person(id);
    if (!p || !message) return;
    if (message.t === 'bye') return this.leave(id);
    if (this.phase !== 'playing') return;
    if (message.t === 'apart') return this.apart(p);
    if (message.t !== 'act') return;
    // Sent before they had the game as it was last dealt to them: they know better by now.
    if (message.n < p.dealt || (p.dealt === this.n && message.n > this.n)) return;
    const cmd = cleanCommand(message.cmd, p.side);
    if (message.n !== this.n || !cmd || this.awaited() !== p) return this.apart(p);
    try {
      applyCommand(this.world, cmd);
    } catch {
      // The rules refuse it here, not there: nothing has changed (sim/round.js).
      return this.apart(p);
    }
    this.sent([cmd]);
    this.goOn();
  }

  /** The game of `p` is not the table's: it is sent anew, unless that happens round after round. */
  apart(p) {
    const { round } = this.world.resource('Turn');
    p.strikes = round - (p.apartIn ?? -Infinity) <= 1 ? p.strikes + 1 : 1;
    p.apartIn = round;
    if (p.strikes < MOST_APART) return this.deal(p, true);
    this.say(p, { t: 'refused', why: 'Your browser works this game out differently from the host\'s. Try another browser.' });
    this.leave(p.id);
  }

  /** `commands` have been played: everyone hears of them. */
  sent(commands, sum) {
    for (const p of this.people) this.say(p, { t: 'do', n: this.n, commands, ...(sum === undefined ? {} : { sum }) });
    this.n += commands.length;
    if (outcome(this.world) === 'ongoing') return;
    this.phase = 'over';
    this.tell();
  }

  /** Plays on by itself until someone's unit has its turn, a while at a time. */
  goOn() {
    if (this.phase !== 'playing' || this.working || this.awaited()) return;
    this.working = true;
    this.later(() => {
      this.working = false;
      if (this.phase !== 'playing') return;
      const { round } = this.world.resource('Turn');
      const same = () => this.world.resource('Turn').round === round;
      const until = performance.now() + WORK_MS;
      const commands = [];
      while (!this.awaited() && outcome(this.world) === 'ongoing' && same() && (performance.now() < until || !commands.length)) commands.push(playNext(this.world).cmd);
      if (commands.length) this.sent(commands, same() ? undefined : sumOf(this.world));
      if (!same()) this.tell();
      this.goOn();
    }, 0);
  }
}
