// The settings of a game with friends.

/**
 * Where the host's browser and a friend's find each other, before they connect straight to each other: options of PeerJS
 * (https://peerjs.com). {} is its free public server; { host, port, path } is one of your own.
 */
export const MEETING_POINT = {};

/** The meeting point is shared with other people's apps: a game's code there begins with this. */
export const PREFIX = 'dominion-isles-';

/** How long the others wait for a friend whose connection broke, in ms, before the computer plays on for them. */
export const GRACE_MS = 45_000;
/** How long a friend tries to reach the host: the first time, and once the connection broke, in ms. */
export const PATIENCE_MS = 25_000;
export const RETRY_MS = 180_000;
/** The pause between two tries, in ms. */
export const AGAIN_MS = 3_000;
