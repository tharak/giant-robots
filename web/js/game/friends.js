// Playing with friends: the card where one player hosts a game and the others join it with a link or a code, and what goes between
// their browsers during it. The host's browser keeps the table (net/table.js); the host sits at it as everyone else does, only
// nearer. The game itself is a session as any other (session.js onlineSession), shown by the page.

import { Table, cleanName } from '../net/table.js';
import { restored, sumOf } from '../net/save.js';
import { host, join, canMeet, newCode } from '../net/link.js';
import { onlineSession, seatPeople, act, sendOrders } from './session.js';
import { planning, isReady } from '../sim/orders.js';
import { css, sideColour } from './colours.js';
import { BUILD } from '../build.js';

const el = (id) => document.getElementById(id);

/** What this browser is known by at a table, so that a page loaded again gets its seat back. */
function token() {
  const kept = sessionStorage.getItem('friends-token');
  if (kept) return kept;
  const made = [...crypto.getRandomValues(new Uint32Array(4))].map((n) => n.toString(36)).join('');
  sessionStorage.setItem('friends-token', made);
  return made;
}

/** The people who still plan, but for `you`: the round waits for them. */
export const waitedFor = ({ people, you }) => people.filter((p, i) => i !== you && !p.ready && !p.gone && !p.out && p.side !== null).map((p) => p.name);

/** What changed among the people between two lists of them, in words, or ''. */
export function news(before, now) {
  const was = new Map(before.map((p) => [p.name, p]));
  const lines = now.flatMap((p) => {
    const old = was.get(p.name);
    if (!old) return [`${p.name} joins the game.`];
    if (!old.gone && p.gone) return [`The computer plays on for ${p.name}, until they are back.`];
    if (old.here && !p.here) return [`${p.name}'s connection broke. The game waits a little for them.`];
    return !old.here && p.here ? [`${p.name} is back.`] : [];
  });
  const left = before.filter((p) => !now.some((q) => q.name === p.name)).map((p) => `${p.name} left. The computer plays on for them.`);
  return [...lines, ...left].join(' ');
}

/**
 * The card and the game behind it. `choices()` lists the maps: { name, blurb, make }, `picked()` is the one to begin with;
 * `show(name)` puts a screen up; `play(session)` shows a game.
 */
export function withFriends({ choices, picked, show, play }) {
  /** The way to the table: { send, close }, or null when in no game. */
  let link = null;
  /** The table, when it is kept here. */
  let table = null;
  let code = '';
  /** The last 'seats' message, or null before the table has answered. */
  let seats = null;
  let session = null;
  /** The line on the card: what is awaited, or went wrong. */
  let note = '';

  const invite = () => {
    const url = new URL(location.href);
    url.hash = '';
    url.search = `?room=${code}`;
    return url.href;
  };

  function receive(message) {
    if (message.t === 'seats') onSeats(message);
    else if (message.t === 'game') onGame(message);
    else if (message.t === 'round') session?.online.rounds.push(message.commands);
  }

  function onSeats(now) {
    const before = seats;
    seats = now;
    note = '';
    if (now.phase === 'lobby') {
      session = null;
      show('friends');
    } else if (session) {
      tellSession();
      const said = before ? news(before.people, now.people) : '';
      if (said) session.message = said;
    } else if (now.phase === 'over') note = 'The game is over. The host can start another.';
    render();
  }

  /** The session learns who plays, and who is still awaited. */
  function tellSession() {
    const playing = seats.people.filter((p) => p.side !== null);
    seatPeople(session, playing.map((p) => p.side).sort((a, b) => a - b), Object.fromEntries(playing.map((p) => [p.side, p.name])));
    session.online.waiting = waitedFor(seats);
  }

  function onGame({ side, world: text, orders }) {
    const world = restored(text);
    // The connection broke for a moment and the round is still the one planned here: the plan stays, and is sent if it was given.
    if (session && session.me === side && planning(session.game) && !session.online.rounds.length && sumOf(session.opening.world) === sumOf(world)) {
      if (isReady(session.game, side) && !orders) sendOrders(session);
      session.message = 'Connected again.';
      session.dirty = true;
      return;
    }
    const again = session !== null;
    session = onlineSession(world, side, (message) => link?.send(message));
    tellSession();
    for (const order of orders ?? []) act(session, order);
    if (orders) act(session, { type: 'Ready', side });
    session.message = orders ? 'Your orders are given.' : again ? 'The game was sent again: give your orders.' : 'Give your orders, then end your turn. The round plays out when everyone has.';
    play(session);
  }

  function end(why = '') {
    const was = link;
    link = null;
    table = null;
    seats = null;
    session = null;
    note = why;
    was?.close();
    removeEventListener('beforeunload', hold);
    if (why) show('friends');
    render();
  }

  /** The browser asks before the host's page is closed: the game would end for everyone. */
  const hold = (event) => event.preventDefault();

  const nameHere = () => {
    const name = cleanName(el('friends-name').value);
    localStorage.setItem('friends-name', name);
    return name;
  };

  function hostGame() {
    const name = nameHere();
    const mine = new Table({ build: BUILD });
    table = mine;
    code = newCode();
    mine.choose(choices()[picked()]);
    const door = host({ code, table: mine, onOpen: () => {
      note = '';
      render();
    }, onEnd: end });
    // The host's own messages take a turn of their own, as everyone's do, and are copies: nothing at the table is shared with the screen.
    const later = (then) => (message) => {
      const copy = structuredClone(message);
      queueMicrotask(() => table === mine && then(copy));
    };
    let id = null;
    link = { send: later((message) => mine.receive(id, message)), close: door.close };
    id = mine.join({ name, token: token(), build: BUILD }, later(receive));
    note = 'Opening the game to friends…';
    addEventListener('beforeunload', hold);
    fillMaps();
    render();
  }

  function joinGame() {
    code = el('friends-code').value.toUpperCase().replace(/[^A-Z]/g, '');
    if (!code) {
      note = 'Type the code your friend gave you, or host a game yourself.';
      return render();
    }
    const name = nameHere();
    // A page loaded again finds the way back.
    history.replaceState(null, '', invite());
    link = join({
      code,
      hello: () => ({ t: 'hello', name, token: token(), build: BUILD }),
      onMessage: receive,
      onDown: () => {
        if (session) session.message = 'The connection to the host broke. Trying again…';
        if (session) session.dirty = true;
        note = 'The connection to the host broke. Trying again…';
        render();
      },
      onEnd: end,
    });
    note = 'Connecting to the host…';
    render();
  }

  function leave() {
    if (!table) link?.send({ t: 'bye' });
    end();
    history.replaceState(null, '', location.pathname);
  }

  async function copy() {
    let done = true;
    try {
      await navigator.clipboard.writeText(invite());
    } catch {
      done = false;
    }
    const said = done ? 'The invite link is copied: send it to your friends.' : `Friends join with the code ${code}, or the link ${invite()}`;
    if (session) {
      session.message = said;
      session.dirty = true;
    } else {
      note = said;
      if (!done) el('friends-link').select();
      render();
    }
  }

  function fillMaps() {
    el('friends-map').replaceChildren(...choices().map((c, i) => new Option(c.name, String(i), false, i === picked())));
  }

  /** The card: how to begin, or who is here. */
  function render() {
    const at = link !== null;
    const { people = [], you = 0, map = null } = seats ?? {};
    el('friends-begin').hidden = at;
    el('friends-lobby').hidden = !at;
    el('friends-note').textContent = note || (at ? '' : canMeet() ? '' : 'This page cannot connect to other browsers here. Open the game on its own page.');
    el('friends-title').textContent = !at ? (invited ? 'A friend invited you' : 'Play with friends') : table ? 'Your game' : seats ? `${people[0]?.name}'s game` : 'Joining';
    for (const id of ['friends-host', 'friends-join']) el(id).disabled = !canMeet();
    if (!at) return;
    el('friends-invite').hidden = !seats;
    el('friends-link').value = invite();
    el('friends-code-shown').textContent = code;
    el('friends-map-row').hidden = !table;
    const lines = people.map((p, i) => {
      const li = document.createElement('li');
      if (p.side !== null) li.style.setProperty('--side', css(sideColour(p.side)));
      li.textContent = `${p.name}${i === you ? ' (you)' : i === 0 ? ' (host)' : ''}${p.side === null ? ': no seat on this map' : ''}`;
      return li;
    });
    el('friends-people').replaceChildren(...lines);
    el('friends-seats').textContent = !map ? '' : `${map.name}: ${map.seats} seats. The computer plays the empty ones.`;
    el('friends-start').hidden = !table;
    el('friends-start').disabled = !table?.canStart();
    if (seats?.phase === 'lobby' && !table && !note) el('friends-note').textContent = `Waiting for ${people[0]?.name} to start.`;
  }

  el('friends-host').addEventListener('click', hostGame);
  el('friends-begin').addEventListener('submit', (event) => {
    event.preventDefault();
    joinGame();
  });
  el('friends-copy').addEventListener('click', copy);
  el('friends-start').addEventListener('click', () => table?.start());
  el('friends-map').addEventListener('change', () => table?.choose(choices()[Number(el('friends-map').value)]));
  el('friends-leave').addEventListener('click', () => {
    leave();
    show('menu');
  });
  el('friends-back').addEventListener('click', () => {
    note = '';
    show('menu');
  });
  el('friends-name').value = localStorage.getItem('friends-name') ?? '';

  // game.html?room=CODE: a friend's invite.
  const invited = new URLSearchParams(location.search).get('room');
  if (invited) el('friends-code').value = invited;
  document.body.classList.toggle('invited', Boolean(invited));
  render();

  return {
    invited: Boolean(invited),
    render,
    copy,
    leave,
    /** Whether a game with friends is on, and whether it is hosted here. */
    on: () => link !== null,
    hosting: () => table !== null,
    /** The host takes everyone back to the card, to play again. */
    again: () => table?.again(),
  };
}
