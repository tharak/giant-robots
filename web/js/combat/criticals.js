// Critical tables for robots, in the shape of Rolemaster's: a d100 picks the row, the attack's
// severity (A to E) the column. The rows, parts and numbers are our own, written for machines; none
// of the book's text is here. The row says which part is struck, as most of the book's results do.
//
// A cell is a list of effects, a letter and a number each:
//   h hits on the hull        w steps of damage to the part (4 destroys it)
//   s turns stunned           m turns it must defend
//   p penalty, for good       l hits leaked at the end of every round
//   d knocked down            k destroyed: at once, or in that many rounds

export const SEVERITIES = 'ABCDE';

const table = (rows) => rows.map(([from, to, part, cells]) => ({ from, to, part, cells: cells.split('|').map((c) => c.trim()) }));

export const CRITICALS = Object.freeze({
  crush: table([
    [1, 10, 'chest', 'h0 | h1 | h2 | h3 | h4'],
    [11, 20, 'armL', 'h2 | h3 | h4 w1 | h5 w1 | h6 w1 m1'],
    [21, 30, 'legR', 'h2 m1 | h3 w1 | h4 w1 d | h5 w1 d | h6 w2 d p10'],
    [31, 40, 'waist', 'h3 | h4 w1 | h5 w1 m1 | h6 w1 p10 | h8 w2 p10'],
    [41, 50, 'armR', 'h3 w1 | h4 w1 p5 | h5 w1 m1 | h6 w2 p10 | h8 w2 s1 p10'],
    [51, 60, 'chest', 'h4 w1 | h5 w1 m1 | h6 w1 s1 | h8 w1 s1 p10 | h10 w2 s1 p15'],
    [61, 65, 'footL', 'h3 w1 | h4 w1 d | h5 w2 d | h6 w2 d p10 | h8 w3 d s1'],
    [66, 66, 'head', 'h5 w2 s2 | h6 w2 s2 | h8 w3 s3 | h10 w4 s3 | h10 w4 k'],
    [67, 75, 'legL', 'h5 w1 d | h6 w2 d | h7 w2 d p15 | h8 w3 d p20 | h10 w4 d s1 p25'],
    [76, 85, 'head', 'h5 w1 s1 | h6 w1 s1 p10 | h8 w2 s2 | h9 w2 s2 p15 | h10 w3 s3 p20'],
    [86, 95, 'handR', 'h6 w2 | h7 w2 p10 | h8 w3 s1 | h9 w4 s1 | h12 w4 s2 p20'],
    [96, 100, 'chest', 'h10 w2 s2 | h12 w2 s3 p20 | h15 w3 s3 p25 | h15 w3 k3 | h20 w4 k'],
  ]),
  slash: table([
    [1, 10, 'chest', 'h0 | h1 | h2 | h3 | h4'],
    [11, 20, 'handL', 'h1 | h2 | h3 w1 | h3 w1 m1 | h4 w2'],
    [21, 30, 'armL', 'h2 | h2 w1 | h3 w1 l1 | h3 w2 l1 | h4 w2 l2 s1'],
    [31, 40, 'legR', 'h2 | h2 w1 l1 | h3 w1 l1 | h4 w2 l2 | h5 w2 l2 p10 d'],
    [41, 50, 'chest', 'h2 w1 | h3 w1 l1 | h4 w1 l2 | h5 w1 l2 m1 | h6 w2 l3 p10'],
    [51, 60, 'armR', 'h2 w1 | h3 w1 l1 p5 | h4 w2 l1 p10 | h5 w2 l2 p10 | h6 w3 l3 s1'],
    [61, 65, 'sensor', 'h1 w1 | h2 w2 | h2 w2 m1 | h3 w3 | h4 w4 s1'],
    [66, 66, 'head', 'h4 w2 s1 | h5 w3 s2 | h6 w3 s2 l2 | h8 w4 s3 | h10 w4 k'],
    [67, 75, 'waist', 'h3 w1 l2 | h4 w1 l2 p5 | h5 w2 l3 | h6 w2 l3 p15 | h8 w3 l4 p20 d'],
    [76, 85, 'handR', 'h4 w2 | h5 w2 p10 | h5 w3 m1 | h6 w4 | h8 w4 s1 p15'],
    [86, 95, 'legL', 'h5 w2 l2 d | h6 w2 l3 d | h7 w3 l3 d p15 | h8 w4 l4 d | h10 w4 l5 d s2 p25'],
    [96, 100, 'armR', 'h6 w3 l3 s1 | h8 w4 l3 s2 | h9 w4 l5 s2 | h10 w4 l6 s3 | h15 w4 k'],
  ]),
  puncture: table([
    [1, 10, 'chest', 'h0 | h1 | h1 | h2 | h3'],
    [11, 20, 'footR', 'h1 | h1 w1 | h2 w1 | h3 w1 m1 | h3 w2 d'],
    [21, 30, 'waist', 'h1 l1 | h2 w1 l1 | h2 w1 l1 | h3 w1 l2 | h4 w2 l2 p10'],
    [31, 40, 'armL', 'h1 w1 | h2 w1 l1 | h3 w1 l2 | h3 w2 l2 | h4 w2 l3 p10'],
    [41, 50, 'chest', 'h2 l1 | h2 w1 l1 | h3 w1 l2 m1 | h4 w1 l3 | h5 w2 l3 s1'],
    [51, 60, 'legR', 'h2 w1 | h2 w1 l1 m1 | h3 w2 l2 | h4 w2 l2 d | h5 w3 l3 d p10'],
    [61, 65, 'sensor', 'h1 w2 | h2 w2 | h2 w3 | h3 w4 | h4 w4 s2'],
    [66, 66, 'chest', 'h4 w2 s2 | h5 w2 s3 l3 | h6 w3 s3 p25 | h8 w3 k3 | h10 w4 k'],
    [67, 75, 'armR', 'h2 w1 l2 | h3 w2 l2 | h4 w2 l2 p15 | h5 w3 l3 p15 | h6 w4 l3 s1'],
    [76, 85, 'legL', 'h3 w1 l2 d | h3 w2 l3 | h4 w2 l3 p15 | h5 w3 l4 d | h6 w4 l4 d s1'],
    [86, 95, 'head', 'h4 w2 s1 | h5 w2 s2 | h6 w3 s2 p15 | h7 w4 s3 | h9 w4 s3 k6'],
    [96, 100, 'chest', 'h6 w2 l4 s1 | h7 w2 l5 s2 | h8 w3 l6 k6 | h10 w3 k3 | h12 w4 k'],
  ]),
});

const VERBS = Object.freeze({
  crush: ['rings but holds', 'is dented', 'buckles', 'is crushed', 'is smashed apart'],
  slash: ['is scored', 'is gashed', 'is cut open', 'hangs by its cables', 'is sheared off'],
  puncture: ['is nicked', 'is pierced', 'is run through', 'is shot full of holes', 'is blown out'],
});

/** The effects of a cell, as {h, w, s, m, p, l, d, k}: numbers, 0 where it has none; `k` null, or the rounds left (0: at once). */
export function parseCell(cell) {
  const out = { h: 0, w: 0, s: 0, m: 0, p: 0, l: 0, d: 0, k: null };
  for (const word of cell.split(' ')) {
    const n = word.length > 1 ? Number(word.slice(1)) : word === 'k' ? 0 : 1;
    if (!(word[0] in out) || Number.isNaN(n)) throw new Error(`Bad critical effect: ${word}`);
    out[word[0]] = n;
  }
  return out;
}

/** The critical of `type` and `severity` (a letter) for `roll`: its place in the table, its part and its effects. */
export function lookup(type, severity, roll) {
  const rows = CRITICALS[type];
  const n = Math.max(1, Math.min(100, roll));
  const row = rows.findIndex((r) => n >= r.from && n <= r.to);
  const column = SEVERITIES.indexOf(severity);
  const { part, cells } = rows[row];
  const effects = parseCell(cells[column]);
  return { type, severity, roll: n, row, column, part, effects, verb: VERBS[type][effects.w] };
}

/** A cell's effects in words, for the table and the log. */
export function describe(e) {
  const turns = (n) => (n === 1 ? '1 turn' : `${n} turns`);
  return [
    e.h ? `+${e.h} hits` : '',
    e.s ? `stunned ${turns(e.s)}` : '',
    e.m ? `must defend ${turns(e.m)}` : '',
    e.d ? 'knocked down' : '',
    e.p ? `−${e.p}` : '',
    e.l ? `leaks ${e.l} a round` : '',
    e.k === null ? '' : e.k === 0 ? 'reactor breach' : `reactor breach in ${e.k} rounds`,
  ].filter(Boolean);
}
