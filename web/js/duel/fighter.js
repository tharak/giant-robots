// A robot of the duel in motion: what it does now, how it stands when it does nothing, and how it shakes when it is struck.

import { ANKLE, CHANNELS, REST, during, strike } from './moves.js';
import { Style } from './styles.js';

/** What a blow shakes: how much each number gives, for a push of 1. */
const SHAKES = { trunkX: 16, trunkY: 10, trunkZ: 9, headX: 22, headZ: 14, hipsX: 5, y: 0.14, z: 0.22, armLZ: 14, armRZ: 12, elbowR: 14, elbowL: 16 };
const STIFF = 190;
const DAMP = 8.5;

export class Fighter {
  /** `mech` (mech.js) with its home at `x`, `z`, turned by `yaw`. */
  constructor(mech, { x = 0, z = 0, yaw = 0 } = {}) {
    this.mech = mech;
    mech.root.position.set(x, 0, z);
    mech.root.rotation.y = yaw;
    this.style = new Style(mech);
    this.stance = 'guard';
    this.pose = { ...this.style.guard };
    this.shown = { ...REST };
    this.shaking = Object.fromEntries(Object.keys(SHAKES).map((c) => [c, { at: 0, going: 0 }]));
    this.move = null;
    this.time = 0; // of the move
    this.clock = Math.random() * 20;
    this.alive = 1; // how much it breathes
    this.settle();
  }

  /** It has lost its weapon: from now on it stands and fights without. */
  disarm() {
    this.style = new Style(this.mech, false);
  }

  /** Begins `move`, one of its style's by name or one made for it, from where it is. `heard`: { fires(), lands(), step(at), done() }, called as they come. */
  play(move, heard = {}) {
    this.named = typeof move === 'string' ? move : null;
    this.move = this.named ? this.style.moves[move] : move;
    this.time = 0;
    this.from = { ...this.pose };
    this.heard = heard;
  }

  /** Stands as `stance` from now on, once its move is over. */
  stand(stance) {
    this.stance = stance;
  }

  /** Struck: a push of `force` back, `side` (-1 to 1) to its left. */
  shake(force, side = 0) {
    for (const [c, by] of Object.entries(SHAKES)) {
      const way = ['trunkY', 'trunkZ', 'headZ'].includes(c) ? side + (Math.random() - 0.5) * 0.5 : c === 'y' || c === 'elbowL' ? -1 : c === 'armRZ' ? -1 : c === 'armLZ' ? 1 : -1;
      this.shaking[c].going += by * way * force * 9;
    }
  }

  /** Is the fire of its hammer lit? */
  get burning() {
    const b = this.move?.burn;
    return Boolean(b && this.time >= b[0] && this.time <= b[1]);
  }

  update(dt) {
    this.clock += dt;
    if (this.move) {
      const [was, m, heard] = [this.time, this.move, this.heard];
      this.time += dt;
      const now = this.time;
      during(m, this.from, Math.min(now, m.time), this.pose);
      for (const s of m.fires ?? []) if (was < s && now >= s) heard.fires?.(s);
      if (m.lands && was < m.lands && now >= m.lands) {
        // Where it is as it lands, not as it was a moment before.
        during(m, this.from, m.lands, this.pose);
        this.time = m.lands;
        this.settle();
        heard.lands?.();
      }
      for (const s of m.steps ?? []) if (was < s && now >= s) heard.step?.(s);
      if (now >= m.time && this.move === m) {
        this.move = null;
        if (m.stays) this.stance = 'fallen';
        this.resting = { ...this.pose };
        this.rested = 0;
        heard.done?.();
      }
    } else {
      // Back to its stance, from wherever the move left it.
      const to = (this.stance === 'fallen' && this.resting) || this.style.stances[this.stance];
      const k = 1 - Math.exp(-dt * 4.5);
      for (const c of CHANNELS) this.pose[c] += (to[c] - this.pose[c]) * k;
    }
    for (const s of Object.values(this.shaking)) {
      // In short steps, or a slow frame would shake it apart.
      for (let left = dt; left > 0; left -= 0.008) {
        const h = Math.min(left, 0.008);
        s.going += (-STIFF * s.at - DAMP * s.going) * h;
        s.at += s.going * h;
      }
    }
    this.settle();
  }

  /** Puts the robot in its pose, with its breath and its shaking on top. */
  settle() {
    const p = Object.assign(this.shown, this.pose);
    const t = this.clock;
    const down = this.stance === 'fallen';
    this.alive += ((down ? 0 : 1) - this.alive) * 0.02;
    const a = this.alive * (this.stance === 'dazed' ? 2.2 : 1);
    p.y += Math.sin(t * 1.7) * 0.035 * a;
    p.x += Math.sin(t * 0.63) * 0.05 * a;
    p.trunkX += Math.sin(t * 1.7 + 0.6) * 0.9 * a;
    p.trunkY += Math.sin(t * 0.51) * 1.6 * a;
    p.trunkZ += Math.sin(t * 0.63) * 0.7 * a;
    p.headY += Math.sin(t * 0.37 + 1) * 3.5 * a;
    p.headX += Math.sin(t * 0.83) * 1.6 * a;
    p.armRX += Math.sin(t * 1.7 + 1.1) * 1.4 * a;
    p.elbowR += Math.sin(t * 1.1) * 2.0 * a;
    p.armLX += Math.sin(t * 1.7 + 0.9) * 1.6 * a;
    p.elbowL += Math.sin(t * 0.9 + 2) * 2.2 * a;
    for (const [c, s] of Object.entries(this.shaking)) p[c] += s.at;
    p.tailY += Math.sin(t * 0.8) * 15 * a;
    p.tailX += Math.sin(t * 0.47) * 5 * a;
    p.sway = down ? undefined : t;
    strike(this.mech, p);
    this.mech.settle();
  }

  /** Where the sole of its foot `side` ('R' or 'L') is, in the world. */
  sole(side, into) {
    return this.mech.joints[`foot${side}`].localToWorld(into.set(0, -ANKLE, 0.3));
  }
}
