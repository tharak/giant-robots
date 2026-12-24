// The host's table: the one copy of a game with friends that counts. It seats the people, takes the orders each gives for the
// round, plans for the factions the AI plays, and, once everyone is ready, plays the round and sends its commands to all: each
// browser plays them out by the same rules (game/session.js). No one's orders are sent to the others before that.
//
// It knows nothing of how messages travel: a person joins with a function that sends to them. What comes from them is not trusted.
//
// To a person:    { t: 'seats', phase, map, you, host, people }   who is here, each time that changes
//                 { t: 'game', side, world, orders }              the game, at the planning of a round, with the orders they gave
//                 { t: 'round', round, commands }                 a round's orders, everyone's
//                 { t: 'refused', why }                           they cannot join, or not stay
// From a person:  { t: 'ready', round, orders, sum }              their orders, and the number of their game (save.js sumOf)
//                 { t: 'plan', round }                            they take them back
//                 { t: 'bye' }                                    they leave

import { applyCommand, outcome, inGame } from '../sim/world.js';
import { planning, factionsPlaying, aiOrders } from '../sim/orders.js';
import { setHumans } from '../sim/players.js';
import { saved, sumOf } from './save.js';
import { GRACE_MS } from './config.js';

/** The most orders taken from one person in a round. */
const MOST_ORDERS = 200;

/** A name as someone typed it, made fit to show. */
export const cleanName = (text) =>
  (typeof text === 'string' ? text : '').replace(/[^\p{L}\p{M}\p{N}\p{P}\p{Zs}\p{S}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16).trim() || 'Player';

const hexOf = (h) => (Number.isInteger(h?.q) && Number.isInteger(h?.r) ? { q: h.q, r: h.r } : null);

/** The order `o` with nothing in it but what an order has, or null when it is none. */
export function cleanOrder(o) {
  if (o?.type === 'Move' && Number.isInteger(o.unit) && hexOf(o.to)) return { type: 'Move', unit: o.unit, to: hexOf(o.to) };
  if (o?.type === 'Deploy' && typeof o.recruit === 'string' && hexOf(o.from) && hexOf(o.at)) return { type: 'Deploy', from: hexOf(o.from), at: hexOf(o.at), recruit: o.recruit };
  return null;
}

export class Table {
  /** `build` is the version of the host's page: a friend's has to be the same. `later(fn, ms)` calls `fn` in `ms`. */
  constructor({ build, later = (fn, ms) => setTimeout(fn, ms) }) {
    this.build = build;
    this.later = later;
    this.phase = 'lobby';
    /** In the order they came: { id, token, name, side, send, here, gone, orders, strikes }. The first is the host. */
    this.people = [];
    this.count = 0;
    this.map = null;
    this.world = null;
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
    const p = { id: ++this.count, token, name: this.freeName(cleanName(name)), side, send, here: true, gone: false, orders: null, strikes: 0 };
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
    const people = this.people.map(({ name, side, here, gone, orders }) => ({ name, side, here, gone, ready: orders !== null, out: this.phase !== 'lobby' && side !== null && !inGame(this.world, side) }));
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
    this.phase = 'playing';
    this.seat();
    this.open();
    this.tell();
    for (const p of this.people) this.deal(p);
  }

  /** Back to before the game, everyone still here, to play again. */
  again() {
    this.people = this.people.filter((p) => p.here);
    this.phase = 'lobby';
    for (const p of this.people) p.orders = null;
    this.seat();
    this.tell();
  }

  /** The planning of a round begins. The AI plans meanwhile. */
  open() {
    this.sum = sumOf(this.world);
    this.plans = new Map();
    for (const p of this.people) p.orders = null;
    this.think();
  }

  get round() {
    return this.world.resource('Turn').round;
  }

  /** Whether someone plays `side` themselves: not when they are gone. */
  played(side) {
    return this.people.some((p) => p.side === side && !p.gone);
  }

  /** Plans for the AI, a faction at a time so that the host's page does not stop. */
  think() {
    if (this.thinking) return;
    this.thinking = true;
    this.later(() => {
      this.thinking = false;
      if (this.phase !== 'playing') return;
      const side = factionsPlaying(this.world).find((f) => !this.played(f) && !this.plans.has(f));
      if (side === undefined) return;
      this.plans.set(side, aiOrders(this.world, side));
      this.goOn();
      this.think();
    }, 0);
  }

  /** The game as it stands goes to `p`. */
  deal(p) {
    this.say(p, { t: 'game', side: p.side, world: saved(this.world), orders: p.orders });
  }

  /** A message from the person `id`. */
  receive(id, message) {
    const p = this.person(id);
    if (!p || !message) return;
    if (message.t === 'bye') return this.leave(id);
    if (this.phase !== 'playing' || message.round !== this.round) return;
    if (message.t === 'plan') p.orders = null;
    else if (message.t === 'ready' && Array.isArray(message.orders)) {
      if (message.sum !== this.sum) return this.apart(p);
      p.strikes = 0;
      p.orders = message.orders.slice(0, MOST_ORDERS).map(cleanOrder).filter(Boolean);
    } else return;
    this.tell();
    this.goOn();
  }

  /** The game of `p` is not the table's: it is sent anew, twice at most. */
  apart(p) {
    p.strikes += 1;
    if (p.strikes < 3) return this.deal(p);
    this.say(p, { t: 'refused', why: 'Your browser works this game out differently from the host\'s. Try another browser.' });
    this.leave(p.id);
  }

  /** Plays the round when everyone's orders are here. */
  goOn() {
    if (this.phase !== 'playing') return;
    const factions = factionsPlaying(this.world);
    const orders = new Map(factions.map((f) => [f, this.people.find((p) => p.side === f)?.orders ?? (this.played(f) ? null : this.plans.get(f) ?? null)]));
    if ([...orders.values()].includes(null)) return void this.think();
    const { world, round } = this;
    const commands = [];
    for (const [side, list] of orders) {
      for (const cmd of [...list.map((order) => ({ type: 'Order', side, order })), { type: 'Ready', side }]) {
        try {
          applyCommand(world, cmd);
          commands.push(cmd);
        } catch {
          // An order the rules refuse, or that makes no sense: nothing has changed (giveOrder), and the round goes on without it.
        }
      }
    }
    while (!planning(world) && outcome(world) === 'ongoing') applyCommand(world, { type: 'Step' });
    if (outcome(world) === 'ongoing') this.open();
    else this.phase = 'over';
    for (const p of this.people) this.say(p, { t: 'round', round, commands });
    this.tell();
  }
}
