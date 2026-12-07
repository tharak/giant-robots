// The views. Each ECS component or entity type has a view that draws it, and the map is the
// views drawn in order, each reading only the components it shows:
//
//   HexPos, TileTerrain, Owner  -> tiles.js       (terrain, then the owner's land)
//   selected unit, placement    -> selection.js   (reach tiles, rings)
//   Town                        -> town.js        (a disc with the upkeep dots)
//   RebelBase                   -> rebelBase.js   (a diamond with its shield)
//   Unit, Side, Acted           -> unit.js        (the unit's stack of swords and shields)
//   Owner (and the units round it) -> borders.js  (hex outlines in the owner's colour)
//   Owner, protection           -> protection.js  (outline shields on defended hexes)
//   Owner, territory            -> coins.js       (the +1 labels, in screen pixels)
//   Turn, EventLog              -> text.js        (the words in the header, panel and log)

export { drawTiles } from './tiles.js';
export { drawReach, drawRings } from './selection.js';
export { drawTowns } from './town.js';
export { drawRebelBases } from './rebelBase.js';
export { drawUnits } from './unit.js';
export { drawBorders } from './borders.js';
export { drawProtection } from './protection.js';
export { drawCoins } from './coins.js';
