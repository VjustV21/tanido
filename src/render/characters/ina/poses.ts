import type { Pose } from '../../anim/pose';

/** Qué hace cada mano y dónde están las armas. Nunca hay dos armas fuera a la vez: solo la derecha las lleva. */
export interface Stance {
  readonly pose: Partial<Pose>;
  /** Derecha: suelta, en la empuñadura de la katana, en la culata (aún en la espalda) o con el revólver fuera. */
  readonly right: 'suelta' | 'katana' | 'culata' | 'revolver';
  /** Izquierda: sobre la empuñadura envainada o sujetando la vaina por la boca. */
  readonly left: 'puño' | 'vaina';
  /** Metros de hoja fuera de la vaina. Sin valor y con la katana en la mano, está fuera del todo. */
  readonly out?: number;
  /** Hacia dónde apunta el revólver y hacia dónde miran sus miras, en el pecho. */
  readonly aim?: readonly [barrel: V3, sights: V3];
  /** Codo derecho, en el pecho. */
  readonly elbow?: V3;
  /** Cuánto se aparta la chaqueta por detrás a la derecha, en radianes. */
  readonly sweep?: number;
}
type V3 = readonly [x: number, y: number, z: number];

/** De pie, sin más: recta, el peso repartido y la vista al frente. */
export const CALM: Partial<Pose> = {
  hx: 0, hy: 0.062, hz: 0, hp: 0, hw: -4, hr: 0, cp: -1, cw: 3, cr: 0, kp: 2, kw: 1, two: 0,
  rhx: -0.15, rhy: -0.6, rhz: 0.05, lhx: 0.04, lhy: -0.475, lhz: 0.2, az: -20, el: -62,
  rx: -0.12, rz: -0.02, fx: 0.125, fz: 0.045,
};
/** Algo de lado, con la cabeza al frente. */
export const SIDE: Partial<Pose> = { ...CALM, hw: -18, cw: -7, kw: 25, rx: -0.13, rz: -0.085, fx: 0.12, fz: 0.09 };

export const STANCES = {
  /** Quieta con las dos armas guardadas: la izquierda descansa en la katana. */
  quieto: { pose: CALM, right: 'suelta', left: 'puño', elbow: [-0.35, -0.2, -1] },
  /** La izquierda sujeta la vaina y la derecha saca la hoja. También sirve para envainar. */
  desenvaina: {
    pose: { ...CALM, hy: 0.03, hp: 4, hw: 10, cp: 7, cw: 24, kp: -2, kw: -30, lhx: 0.03, lhy: -0.46, lhz: 0.16, rx: -0.15, rz: 0.13, fx: 0.15, fz: -0.16 },
    right: 'katana', left: 'vaina', out: 0.27, elbow: [-0.75, -0.45, 0.35],
  },
  /** Hoja fuera, baja y a un lado; la izquierda no suelta la vaina. */
  katana: { pose: { ...CALM, hy: 0.035, hw: -8, cw: -6, kw: 13, rhx: -0.1, rhy: -0.42, rhz: 0.3, az: 10, el: 38, rx: -0.15, rz: -0.1, fx: 0.13, fz: 0.12 }, right: 'katana', left: 'vaina', elbow: [-0.5, -0.3, -1] },
  /** La derecha va a la espalda, aparta la chaqueta y coge la culata. */
  saca: { pose: { ...CALM, hw: -8, cw: -20, cr: 7, kw: 26, cp: 0 }, right: 'culata', left: 'puño', elbow: [-1, 0.1, -0.45], sweep: 0.6 },
  /** Preparada: el revólver junto al hombro, cañón arriba, codo pegado y el índice fuera del gatillo. */
  listo: { pose: { ...SIDE, rhx: -0.03, rhy: -0.055, rhz: 0.245 }, right: 'revolver', left: 'puño', aim: [[-0.05, 1, 0.2], [0.1, 0.2, -1]], elbow: [-0.46, -1, 0.1] },
  /** Brazo al frente. */
  apunta: { pose: { ...SIDE, rhx: 0.22, rhy: 0.01, rhz: 0.59 }, right: 'revolver', left: 'puño', aim: [[0.47, 0.02, 1], [0, 1, 0]], elbow: [-0.5, -1, 0] },
} as const satisfies Record<string, Stance>;
export type StanceName = keyof typeof STANCES;
