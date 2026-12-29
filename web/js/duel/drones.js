// The drones of a robot that has some (Gemini): off their perches, round the other robot, a burst each from where they stop, and back.

import * as T from '../vendor/three.js';

/** When each leaves after the word to go, how long it takes there, and when it is back, in seconds. */
const LAG = 0.09;
const THERE = 1.05;
const HOME = 3.55;
const RETURN = 1.05;
/** From when to when they shoot, and how long between two shots of one. */
const FIRE = [1.2, 2.0];
const EVERY = 0.17;
/** Where they stop: how far from what they shoot at, along the line to it, to its side, and up. */
const STATIONS = [[-4.6, -3.4, 2.6], [-4.2, 3.6, 2.2], [-1.6, -5.2, 0.6], [-1.2, 5.4, 1.0]];
const TRACER = 70; // metres a second

const FORTH = new T.Vector3(0, 0, 1);
const UP = new T.Vector3(0, 1, 0);
const smooth = (k) => { const x = Math.min(1, Math.max(0, k)); return x * x * x * (x * (6 * x - 15) + 10); };
const bent = (a, b, c, d, k, into) => into.set(0, 0, 0).addScaledVector(a, (1 - k) ** 3).addScaledVector(b, 3 * k * (1 - k) ** 2).addScaledVector(c, 3 * k * k * (1 - k)).addScaledVector(d, k ** 3);

/** One sortie of the drones of `mech` against the place `at` of the world. `shoots(from, to, time)` is told of each shot. */
export class Sortie {
  constructor(mech, at, shoots) {
    this.mech = mech;
    this.at = at.clone();
    this.shoots = shoots;
    this.time = 0;
    this.drones = mech.info.weapon.drones.map((name, i) => {
      const joint = mech.joints[name];
      return { joint, i, was: joint.getWorldPosition(new T.Vector3()), turn: joint.getWorldQuaternion(new T.Quaternion()), next: FIRE[0] + i * 0.05, place: new T.Vector3() };
    });
    const line = at.clone().sub(mech.root.position).setY(0).normalize();
    const side = new T.Vector3().crossVectors(UP, line);
    for (const d of this.drones) {
      const [along, across, up] = STATIONS[d.i % STATIONS.length];
      d.stop = this.at.clone().addScaledVector(line, along).addScaledVector(side, across).add(new T.Vector3(0, up, 0));
      d.stop.y = Math.max(2.2, d.stop.y);
      d.out = new T.Vector3().addScaledVector(line, -1.5).addScaledVector(side, Math.sign(across) * 3.2).setY(4.5);
    }
  }

  /** Ends it, each drone on its perch. */
  end() {
    for (const { joint } of this.drones) {
      joint.position.copy(joint.rest);
      joint.quaternion.identity();
    }
  }

  /** Moves them on by `dt`, once the robot stands as it does now. False when all are back. */
  update(dt) {
    this.time += dt;
    let flying = false;
    const [perch, face, aim] = [new T.Vector3(), new T.Quaternion(), new T.Matrix4()];
    for (const d of this.drones) {
      const { joint } = d;
      const t = this.time - d.i * LAG;
      const { parent } = joint;
      perch.copy(joint.rest).applyMatrix4(parent.matrixWorld);
      const home = smooth((t - (HOME - RETURN)) / RETURN);
      if (t <= 0 || home >= 1) {
        joint.position.copy(joint.rest);
        joint.quaternion.identity();
        flying ||= t <= 0;
        continue;
      }
      flying = true;
      const from = d.place.clone();
      const high = perch.clone().add(d.out);
      const hover = d.stop.clone().add(new T.Vector3(Math.sin(t * 2.3 + d.i * 2), Math.sin(t * 3.1 + d.i), Math.cos(t * 1.9 + d.i * 3)).multiplyScalar(0.22));
      if (home > 0) bent(hover, hover.clone().add(new T.Vector3(0, 2.6, 0)), perch.clone().add(new T.Vector3(0, 3.4, 0)), perch, home, d.place);
      else bent(perch, high, hover.clone().add(new T.Vector3(0, 1.2, 0)), hover, smooth(t / THERE), d.place);
      // Its nose to where it goes, until it is there, and then to what it shoots at; on its perch as the perch is.
      const go = from.lengthSq() ? d.place.clone().sub(from).divideScalar(Math.max(dt, 1e-3)) : new T.Vector3();
      const there = smooth((t - THERE * 0.55) / 0.35) * (1 - smooth((t - FIRE[1] - 0.25) / 0.3));
      const nose = this.at.clone().sub(d.place).normalize().multiplyScalar(there).addScaledVector(go.lengthSq() > 1 ? go.clone().normalize() : FORTH, (1 - there) * Math.min(1, go.length() / 6) + 0.001);
      aim.lookAt(nose, new T.Vector3(), UP);
      face.setFromRotationMatrix(aim);
      const rest = parent.getWorldQuaternion(new T.Quaternion());
      const loose = smooth(t / 0.4) * (1 - smooth((home - 0.72) / 0.28));
      d.turn.slerp(face, 1 - Math.exp(-dt * 9));
      const turn = rest.clone().slerp(d.turn, loose);
      joint.position.copy(d.place).applyMatrix4(parent.matrixWorld.clone().invert());
      joint.quaternion.copy(rest.invert().multiply(turn));
      if (t >= d.next && d.next <= FIRE[1]) {
        d.next += EVERY;
        const muzzle = new T.Vector3((Math.round(d.next / EVERY) % 2 ? 1 : -1) * 0.3, -0.08, 0.76).applyQuaternion(turn).add(d.place);
        this.shoots(muzzle, muzzle.distanceTo(this.at) / TRACER);
      }
    }
    return flying;
  }
}
