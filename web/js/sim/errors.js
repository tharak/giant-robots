/** A refused command. Rules are checked before anything changes, so a refusal leaves the world as it was. */
export class CommandError extends Error {
  /**
   * @param {string} code  one of: NoSuchUnit, NotYours, Acted, NoMove, Water, NotInProvince,
   *   OtherProvince, TooFar, Protected, Blocked, NoBase, NoProvince, NotOwned, CantMove, Terrain, Cannot, Occupied, Resists, NotPlanning, Ready, NotResolving, OrderSkipped
   * @param {object} [extra] e.g. { need, have } for Cannot
   */
  constructor(code, extra = {}) {
    super(code);
    this.name = 'CommandError';
    this.code = code;
    Object.assign(this, extra);
  }
}
