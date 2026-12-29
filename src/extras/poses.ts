import type { Pose } from '../render/anim/pose';

/** Gestos por encima del reposo de cada cual: grados y metros que se suman. Sirven a cualquier cuerpo. */
export type Gesture = Partial<Pose>;

/** Cómo espera a que se lean sus cuentas. */
export const RESULT_POSE = {
  /** Récord o victoria: pecho fuera y la vista en lo alto. */
  gloria: { hy: 0.02, hp: -3, cp: -11, kp: -13, cw: -6 },
  firme: { cp: -4, kp: -3 },
  /** Le ha costado. */
  rendida: { hy: -0.03, hp: 5, cp: 13, kp: 16, kw: 5 },
} as const satisfies Record<string, Gesture>;
