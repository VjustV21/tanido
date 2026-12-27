import type { WeaponId } from '../../sim/combat/types';
import type { Pose } from '../anim/pose';

/** Cómo espera con cada arma en la pantalla de Equipo. Solo cambia lo que no comparte con la guardia. */
export const REST: Record<WeaponId, Partial<Pose>> = {
  // Apoyada en el Badajo, clavado en el suelo a su derecha.
  badajo: {
    hy: -0.035, hp: 1, hw: -8, hr: 2.5, cp: 1, cw: 4, cr: 2, kp: -1, kw: 5,
    az: -78, el: -58, rhx: -0.24, rhy: -0.02, rhz: 0.12, lhx: 0.2, lhy: -0.5, lhz: 0.08,
    rx: -0.17, rz: 0.03, fx: 0.16, fz: 0.12,
  },
  // Una mano alta y otra baja, con un cabo colgando de cada una.
  cuerdas: {
    hy: -0.06, hp: 2, hw: 10, hr: -2, cp: 3, cw: -6, cr: -1.5, kp: -4, kw: -4,
    rhx: -0.33, rhy: -0.14, rhz: 0.27, lhx: 0.33, lhy: -0.42, lhz: 0.1,
    rx: -0.2, rz: 0.16, fx: 0.2, fz: -0.12,
  },
};
