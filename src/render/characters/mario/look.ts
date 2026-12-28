import { Color } from 'three';
import type { Look } from '../../look';
import { MarioFlair } from './flair';
import { MarioLounge } from './lounge';
import { MarioRig } from './rig';

const WHEAT = new Color(1, 0.68, 0.18);
const HOT = new Color(1.15, 0.86, 0.42);
const GOLD = new Color(1.2, 0.8, 0.32);

/** Encorvado de serie: la cadera adelante, la espalda redonda y la barbilla fuera. */
const SLOUCH = { hy: 0.06, hz: 0.045, hp: -7, cp: 25, kp: 4 } as const;

export const MARIO_LOOK: Look = {
  rig: (scene) => new MarioRig(scene),
  tones: { main: WHEAT, hot: HOT, gold: GOLD, flare: 0.5, snap: new Color(0.7, 0.48, 0.2), spark: new Color(1.4, 0.85, 0.35), rank: [WHEAT, WHEAT, HOT, GOLD, GOLD, new Color(1.5, 1.35, 1)] },
  trail: {
    rank: ([[0.85, 0.62, 0.24], [0.85, 0.62, 0.24], [1, 0.72, 0.28], [1.1, 0.8, 0.34], [1.2, 0.9, 0.42], [1.25, 1.08, 0.75]] as const).map(([r, g, b]) => new Color(r, g, b)),
    ringing: new Color(1.4, 1, 0.45),
  },
  cloth: [],
  lamp: 14,
  shows: 'barra',
  rest: {
    // Apoyado en la Barra como en la del bar.
    barra: {
      ...SLOUCH, hx: -0.035, hw: -6, hr: 5, cw: 4, cr: -6, kw: 10,
      az: -62, el: -74, two: 0, rhx: -0.13, rhy: -0.43, rhz: 0.27, lhx: 0.09, lhy: -0.585, lhz: 0.09,
      rx: -0.13, rz: 0, fx: 0.17, fz: 0.13,
    },
    trigo: {
      ...SLOUCH, hw: 6, hr: -2, cw: 2, cr: 1, kw: -6, two: 0, rhx: -0.09, rhy: -0.34, rhz: 0.3, lhx: 0.07, lhy: -0.6, lhz: 0.05,
      rx: -0.13, rz: 0.06, fx: 0.15, fz: -0.03,
    },
  },
  lounge: (scene, rig, say) => new MarioLounge(scene, rig as MarioRig, say),
  flair: (scene, fx, rig) => new MarioFlair(scene, fx, rig as MarioRig),
};
