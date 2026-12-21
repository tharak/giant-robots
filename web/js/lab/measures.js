// What the combat lab measures of a system's fights (battle.js measure): [what it says, its key, its
// digits, or none for a share]. The page and the history (tools/lab-history.mjs) read the same.
export const MEASURES = [
  ['Rounds a fight lasts', 'rounds', 1],
  ['Attacks that hit', 'hitRate'],
  ['Wounds that land off the torso', 'offTorso'],
  ['Parts destroyed in a fight', 'broken', 1],
  ['Robots that end a fight without their main weapon', 'disarmed'],
  ['Turns lost to stuns and being down, in a fight', 'lost', 1],
  ['Robots lost to a reactor breach rather than worn down', 'breaches'],
  ['Pilots who live when their robot is lost', 'pilots'],
  ['Robots lost to a pilot knocked out', 'knockouts'],
  ['Robots put out in one go while unhurt', 'fresh'],
  ['Fights won by the side that lost a robot first', 'comebacks'],
  ['Fights won by Blue', 'blue'],
  ['Fights the best robot wins', 'best'],
  ['Fights the worst robot wins', 'worst'],
];

/** A measure as the page shows it: a dash where the system has none. */
export const showMeasure = (value, digits) => (value === null || value === undefined ? '–' : digits === undefined ? `${Math.round(100 * value)}%` : value.toFixed(digits));
