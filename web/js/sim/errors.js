/** A refused command. Rules are checked before anything changes, so a refusal leaves the world as it was. */
export class CommandError extends Error {
  /**
   * @param {string} code  why it was refused: game/text.js has the words for each
   * @param {object} [extra] e.g. { need, have } for Cannot
   */
  constructor(code, extra = {}) {
    super(code);
    this.name = 'CommandError';
    this.code = code;
    Object.assign(this, extra);
  }
}
