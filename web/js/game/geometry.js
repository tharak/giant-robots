// The map's size and zoom. A hex's size on screen is worked out from the session's scale (world
// units per CSS pixel) by hexPixels in session.js; these constants set that scale's range.

import { HEX_SIZE as SIM_HEX_SIZE } from '../map/mapgen.js';

/** Circumradius of one hex in the simulation's pixel space. */
export const HEX_SIZE = SIM_HEX_SIZE;
/** Sim pixels drawn per hex size unit; the view scale is applied on top. */
export const ZOOM = 1.3;
/** The zoom the map opens at, and the zoom shown as 1.00x in the readout. */
export const START_ZOOM = 1.5;
/** World units per screen pixel at zoom 1.00x. Above 1 draws the map smaller. */
export const BASE_VIEW_SCALE = 1.0;
/** Scale at the start: the base scale at the starting zoom. */
export const DEFAULT_VIEW_SCALE = BASE_VIEW_SCALE / START_ZOOM;
/** The closest the view goes: 5x. */
export const MIN_VIEW_SCALE = BASE_VIEW_SCALE / 5;
/** The furthest out the view goes: 0.75x. */
export const MAX_VIEW_SCALE = BASE_VIEW_SCALE / 0.75;
