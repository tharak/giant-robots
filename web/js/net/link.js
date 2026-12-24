// How a friend's browser reaches the host's: straight, over WebRTC, introduced by PeerJS at the meeting point (config.js). No game
// data goes through that. Messages are plain objects, sent as text in pieces a data channel takes.

import { MEETING_POINT, PREFIX, PATIENCE_MS, RETRY_MS, AGAIN_MS } from './config.js';

/** The length of a piece, in characters: a browser takes 16 KB at once from any other, and a character is 3 bytes at most. */
const PIECE = 5000;
/** The most the host takes from a friend in one message, in characters. */
const MOST_FROM_FRIEND = 200_000;

/** `message` as the pieces to send: each begins with "+" when more follows, else with ".". */
export function pieces(message) {
  const text = JSON.stringify(message);
  const out = [];
  for (let i = 0; i < text.length; i += PIECE) out.push(`${i + PIECE < text.length ? '+' : '.'}${text.slice(i, i + PIECE)}`);
  return out;
}

/** Puts pieces together again: a function to give each to, which calls `then` with each whole message. What is no message is passed over, and one longer than `most`. */
export function gather(then, most = Infinity) {
  let text = '';
  return (piece) => {
    if (typeof piece !== 'string') return;
    text += piece.slice(1);
    if (text.length > most) text = '';
    if (piece[0] === '+') return;
    const whole = text;
    text = '';
    let message;
    try {
      message = JSON.parse(whole);
    } catch {
      return;
    }
    then(message);
  };
}

let library = null;
/** PeerJS, loaded when it is first needed. */
function loadPeer() {
  library ??= new Promise((done, fail) => {
    const script = document.createElement('script');
    script.src = new URL('../vendor/peerjs.js', import.meta.url);
    script.onload = () => done(window.Peer);
    script.onerror = () => {
      library = null;
      fail(new Error('PeerJS did not load'));
    };
    document.head.append(script);
  });
  return library;
}

/** Whether this page can reach another browser: one shown inside another site may not. */
export const canMeet = () => Boolean(window.RTCPeerConnection) && window.top === window;

/** A code for a new game: four letters, none easily taken for another. */
export function newCode() {
  const letters = 'ABCDEFGHJKMNPQRSTUVWXYZ';
  return Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => letters[n % letters.length]).join('');
}

const OFFLINE = 'Could not open the game to others. Check your connection and try again.';

/**
 * Opens the `table` to friends under `code`. `onOpen` is called when they can join, `onEnd(why)` if they can't. Returns { close }.
 */
export function host({ code, table, onOpen, onEnd }) {
  let peer = null;
  let open = false;
  let over = false;
  const friends = new Set();
  const leave = () => peer?.destroy();
  const finish = (why) => {
    if (over) return;
    over = true;
    removeEventListener('pagehide', leave);
    for (const send of friends) send({ t: 'refused', why: 'The host ended the game.' });
    // That message goes out first.
    setTimeout(leave, 400);
    if (why) onEnd(why);
  };
  const welcome = (link) => {
    let id = null;
    const send = (message) => {
      if (link.open) for (const piece of pieces(message)) link.send(piece);
    };
    link.on('open', () => {
      if (over) return link.close();
      friends.add(send);
      link.on('data', gather((message) => {
        if (over) return;
        if (id !== null) return table.receive(id, message);
        if (message?.t !== 'hello') return;
        id = table.join(message, send);
        if (id === null) setTimeout(() => link.close(), 400);
      }, MOST_FROM_FRIEND));
    });
    link.on('close', () => {
      friends.delete(send);
      if (id !== null && !over) table.lost(id, send);
    });
    link.on('error', () => link.close());
  };
  loadPeer().then((Peer) => {
    if (over) return;
    peer = new Peer(PREFIX + code, MEETING_POINT);
    peer.on('open', () => {
      open = true;
      onOpen();
    });
    peer.on('connection', welcome);
    // Friends already here do not need the meeting point; new ones do.
    peer.on('disconnected', () => setTimeout(() => {
      if (!over && !peer.destroyed) peer.reconnect();
    }, AGAIN_MS));
    peer.on('error', (e) => {
      if (!open) finish(e.type === 'unavailable-id' ? 'That code is already in use. Host again to get another.' : OFFLINE);
    });
  }).catch(() => finish(OFFLINE));
  addEventListener('pagehide', leave);
  return { close: () => finish() };
}

/**
 * Reaches the game hosted under `code`. `hello()` is what to say each time the connection opens; `onMessage(message)` gets the table's,
 * `onDown` is called when the connection breaks (it is tried again for a while) and `onEnd(why)` when it is over. Returns { send, close }.
 */
export function join({ code, hello, onMessage, onDown, onEnd }) {
  let peer = null;
  let link = null;
  let met = false;
  let over = false;
  let patience = null;
  const leave = () => peer?.destroy();
  const finish = (why) => {
    if (over) return;
    over = true;
    link = null;
    clearTimeout(patience);
    clearTimeout(next);
    removeEventListener('pagehide', leave);
    // What was last sent goes out first.
    setTimeout(leave, 200);
    if (why) onEnd(why);
  };
  const wait = (ms) => {
    clearTimeout(patience);
    patience = setTimeout(() => finish(met
      ? 'The connection to the host is lost.'
      : 'Could not get through to the host. Some mobile and office networks block direct connections: try another network, or let someone else host.'), ms);
  };
  const send = (message) => {
    if (link?.open) for (const piece of pieces(message)) link.send(piece);
  };
  let next = null;
  /** Tries again in `ms`: one try at a time. */
  const again = (ms = AGAIN_MS) => {
    clearTimeout(next);
    next = setTimeout(() => {
      if (over || link) return;
      if (peer.destroyed) meet();
      else if (peer.disconnected) peer.reconnect();
      else connect();
    }, ms);
  };
  /** The connection broke. */
  const down = () => {
    if (over) return;
    link = null;
    wait(RETRY_MS);
    onDown();
    again();
  };
  const connect = () => {
    const to = peer.connect(PREFIX + code, { reliable: true, serialization: 'raw' });
    // One that has not opened by then is given up.
    if (met) again(PATIENCE_MS);
    to.on('open', () => {
      if (over || link) return to.close();
      clearTimeout(next);
      clearTimeout(patience);
      met = true;
      link = to;
      send(hello());
    });
    to.on('data', gather((message) => {
      if (over || link !== to) return;
      if (message?.t === 'refused') finish(String(message.why));
      else onMessage(message);
    }));
    to.on('close', () => {
      if (link === to) down();
      else if (met && !link) again();
    });
    to.on('error', () => to.close());
  };
  let Peer = null;
  const meet = () => {
    peer = new Peer(MEETING_POINT);
    peer.on('open', () => {
      if (!link && !over) connect();
    });
    peer.on('error', (e) => {
      if (over || link) return;
      if (met) return again();
      finish(e.type === 'peer-unavailable' ? 'Nobody is hosting with that code. Ask your friend for a new link.' : 'Could not connect. Check your connection and try again.');
    });
  };
  loadPeer().then((P) => {
    Peer = P;
    if (!over) meet();
  }).catch(() => finish('Could not connect. Check your connection and try again.'));
  wait(PATIENCE_MS);
  addEventListener('pagehide', leave);
  return { send, close: () => finish() };
}
