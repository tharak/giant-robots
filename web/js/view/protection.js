// The protection view: a row of shields on every owned hex that something defends, one for
// each point of defence (Owner, with the units and towns that protect it). The shields are only
// outlines, in the protecting owner's colour. A hex with a unit or town on it keeps the row in
// its upper-right corner, clear of the unit.

import { key } from '../core/hex.js';
import { snapshot, protectionAt } from '../sim/rules.js';
import * as c from '../game/colours.js';
import { worldPos } from '../game/geometry.js';
import { HEX } from './common.js';
import { drawRow } from './stack.js';

export function drawProtection({ ctx, world }) {
  const occupied = new Set(snapshot(world).map((u) => key(u.hex)));
  const towns = new Set(world.query('HexPos', 'Town').map((id) => key(world.get(id, 'HexPos').hex)));
  for (const id of world.query('HexPos', 'Owner')) {
    const h = world.get(id, 'HexPos').hex;
    const owner = world.get(id, 'Owner').owner;
    if (owner === null) continue;
    const power = protectionAt(world, h);
    if (power === 0) continue;
    const p = worldPos(h);
    const busy = occupied.has(key(h)) || towns.has(key(h));
    const at = busy ? { x: p.x + HEX * 0.42, y: p.y + HEX * 0.42 } : p;
    drawRow(ctx, at, { kind: 'defense', count: power, colour: c.FACTION_COLOURS[owner] }, { size: HEX * 0.3, width: HEX * 0.6 }, true);
  }
}
