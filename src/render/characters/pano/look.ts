import { Color } from 'three';
import type { Pose } from '../../anim/pose';
import type { Look } from '../../look';
import { PanoFlair } from './flair';
import { PanoRig } from './rig';

const COBALT = new Color(0.2, 0.42, 1.1);
const HOT = new Color(0.6, 0.78, 1.3);
const MARBLE = new Color(1.15, 1.12, 1.05);

/** Una mano en la Pala, clavada como un bastón, y la otra recoge la toga: va a decir algo. */
const ORATOR: Partial<Pose> = {
  hy: -0.02, hz: 0, hp: 0, hw: -5, hr: 2, cp: 3, cw: 3, cr: -2, kp: 3, kw: 6,
  az: -34, el: -80, two: 0, rhx: -0.2, rhy: -0.49, rhz: 0.3, lhx: -0.1, lhy: -0.42, lhz: 0.36,
  rx: -0.22, rz: -0.02, fx: 0.23, fz: 0.09,
};

/** La Pala a la espalda, un brazo cruzado y la otra mano en la barba. */
const THINKER: Partial<Pose> = {
  hy: -0.02, hz: 0, hp: 0, hw: 5, hr: -2, cp: 5, cw: -3, cr: 2, kp: 6, kw: -8, two: 0,
  rhx: 0.27, rhy: 0.0, rhz: 0.3, lhx: -0.42, lhy: -0.33, lhz: 0.3,
  rx: -0.23, rz: 0.06, fx: 0.22, fz: -0.03,
};

export const PANO_LOOK: Look = {
  rig: (scene) => new PanoRig(scene),
  tones: { main: COBALT, hot: HOT, gold: MARBLE, flare: 0.45, snap: new Color(0.4, 0.55, 0.95), spark: new Color(0.8, 0.95, 1.4), rank: [COBALT, COBALT, HOT, HOT, MARBLE, MARBLE] },
  trail: { rank: [COBALT, COBALT, HOT, HOT, MARBLE, MARBLE], ringing: HOT },
  cloth: [],
  lamp: 11,
  shows: 'pala',
  rest: { pala: ORATOR, manos: THINKER },
  flair: (scene, fx, rig) => new PanoFlair(scene, fx, rig as PanoRig),
};
