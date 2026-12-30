import { clamp, lerp, wrapAngle } from '../../core/math';
import { ticks } from '../../core/time';
import type { AttackDef } from '../../sim/combat/types';

/**
 * Pose de la Tañedora como números sueltos. Ángulos en grados, distancias en metros.
 * Espacio local: +Z delante, +X izquierda. El martillo se define por azimut y elevación
 * (az 0 = delante, negativo = derecha; el > 90 = por encima y hacia atrás) y los brazos lo siguen
 * por cinemática inversa: el arco que se ve es siempre el arco que golpea.
 */
export const POSE_KEYS = [
  'hx', 'hy', 'hz', // cadera respecto al reposo
  'hp', 'hw', 'hr', // cadera: cabeceo, giro, alabeo
  'cp', 'cw', 'cr', // pecho respecto a la cadera
  'kp', 'kw', // cabeza
  'az', 'el', 'reach', // martillo
  'gx', 'gy', 'gz', // desplazamiento del agarre
  'two', // 1 = la mano izquierda también agarra
  'lx', 'ly', 'lz', // mano izquierda libre, respecto a los hombros
  'rx', 'ry', 'rz', // pie derecho
  'fx', 'fy', 'fz', // pie izquierdo
  'ext', 'laz', 'lel', 'lext', // cuerdas: longitud soltada, y rumbo y elevación de la izquierda
  // Cuerdas: cada mano por su cuenta, desde su hombro y girando con el pecho.
  'rhx', 'rhy', 'rhz', 'lhx', 'lhy', 'lhz',
  'spin', 'flip', // giro del cuerpo entero
  // Instrumento: 0 en la correa, 1 en las manos, 2 en la boca; inclinación, rumbo y ladeo; manos en las llaves.
  'horn', 'hpit', 'hyaw', 'hrol', 'gripR', 'gripL',
] as const;
export type PoseKey = (typeof POSE_KEYS)[number];
export type Pose = Record<PoseKey, number>;

/** Guardia: martillo bajo y atrás, cabeza rozando el suelo. */
export const STANCE: Pose = {
  hx: 0, hy: -0.07, hz: 0, hp: 8, hw: -14, hr: 0, cp: 6, cw: -10, cr: 0, kp: -8, kw: 22,
  az: -152, el: -24, reach: 0.3, gx: -0.2, gy: -0.42, gz: -0.1, two: 0, lx: 0.24, ly: -0.42, lz: 0.2,
  rx: -0.17, ry: 0, rz: -0.2, fx: 0.17, fy: 0, fz: 0.2, ext: 0, laz: 120, lel: -60, lext: 0, spin: 0, flip: 0,
  rhx: -0.17, rhy: -0.44, rhz: 0.1, lhx: 0.17, lhy: -0.44, lhz: 0.1,
  horn: 0, hpit: 0, hyaw: 0, hrol: 0, gripR: 0, gripL: 0,
};

export const GRIP: Partial<Pose> = { gx: 0, gy: -0.12, gz: 0.05, two: 1, reach: 0.46, kw: 0 };

type Ease = 'lin' | 'in' | 'out' | 'io';
const EASE: Record<Ease, (t: number) => number> = {
  lin: (t) => t,
  in: (t) => t * t * t,
  out: (t) => 1 - (1 - t) ** 3,
  io: (t) => t * t * (3 - 2 * t),
};

interface Key {
  /** 0..1 arranque, 1..2 activo, 2..3 recuperación: retocar tiempos no descuadra la animación. */
  p: number;
  e: Ease;
  pose: Pose;
}
export type Clip = readonly Key[];

/** Cada clave hereda de la anterior lo que no menciona. */
export function clip(...keys: (readonly [number, Ease, Partial<Pose>])[]): Clip {
  let last: Pose = { ...STANCE, ...GRIP };
  return keys.map(([p, e, part]) => ({ p, e, pose: (last = { ...last, ...part }) }));
}

export const WIDE: Partial<Pose> = { rx: -0.3, rz: -0.34, fx: 0.26, fz: 0.36 };

export const CLIPS: Record<string, Clip> = {
  l1: clip(
    [0, 'lin', { az: -125, el: 18, hw: -30, cw: -30, hy: -0.1, ...WIDE }],
    [0.6, 'out', { az: -155, el: 24, hw: -42, cw: -46, cp: 2, hy: -0.14, kw: 40 }],
    [1, 'in', { az: -46, el: 5, hw: -6, cw: -8, cp: 13, kw: 6 }],
    [2, 'lin', { az: 95, el: -4, hw: 32, cw: 38, cp: 16, reach: 0.52, kw: -30, rz: -0.44, hy: -0.18 }],
    [2.35, 'out', { az: 138, el: 6, hw: 40, cw: 50, kw: -44 }],
    [3, 'io', { az: 150, el: 0, hw: 24, cw: 30, cp: 8, hy: -0.1, kw: -30 }],
  ),
  l2: clip(
    [0, 'lin', { az: 145, el: 12, hw: 40, cw: 46, hy: -0.12, ...WIDE, kw: -44 }],
    [0.5, 'out', { az: 160, el: 22, hw: 44, cw: 52, cp: 2 }],
    [1, 'in', { az: 46, el: 6, hw: 8, cw: 10, cp: 13, kw: -6 }],
    [2, 'lin', { az: -95, el: -6, hw: -30, cw: -40, cp: 16, reach: 0.52, kw: 30, fz: 0.44, hy: -0.18 }],
    [2.35, 'out', { az: -140, el: 4, hw: -38, cw: -52, kw: 42 }],
    [3, 'io', { az: -150, el: -8, hw: -20, cw: -22, cp: 8, hy: -0.08, kw: 24 }],
  ),
  l3: clip(
    [0, 'lin', { az: -140, el: -10, hw: -40, cw: -40, hy: -0.16, ...WIDE }],
    [0.6, 'out', { az: -160, el: -22, hw: -50, cw: -50, hy: -0.24, spin: -20 }],
    [1, 'in', { az: -100, el: -6, spin: 62, cw: -26, hy: -0.2, reach: 0.55 }],
    [2, 'lin', { az: -70, el: 16, spin: 350, cw: -10, hw: 0, hy: -0.06, cr: -8, fy: 0.12 }],
    [2.4, 'out', { az: 10, el: 60, spin: 372, cw: 8, hy: 0.02, fy: 0 }],
    [3, 'io', { az: 6, el: 104, spin: 360, cw: 0, hy: -0.02 }],
  ),
  l4: clip(
    [0, 'lin', { az: 4, el: 100, hy: 0, hw: -8, cw: -8, ...WIDE }],
    [0.65, 'out', { az: 0, el: 158, cp: -20, hp: -6, hy: 0.1, hz: -0.08, fy: 0.16, fz: 0.5, reach: 0.5 }],
    [1, 'in', { az: 0, el: -24, cp: 32, hp: 23, hy: -0.29, fy: 0, fz: 0.56, gy: -0.26, kp: -24 }],
    [1.2, 'lin', { el: -34, cp: 38, hp: 26, hy: -0.34, hz: 0.12, gy: -0.3, kp: -30 }],
    [2.4, 'out', { el: -30, cp: 34, hy: -0.32 }],
    [3, 'io', { el: -22, cp: 14, hp: 10, hy: -0.14, hz: 0, kp: -10 }],
  ),
  h1: clip(
    [0, 'lin', { az: -40, el: 70, hw: -20, cw: -20, ...WIDE }],
    [0.5, 'out', { az: -12, el: 150, cp: -18, hp: -8, cw: -26, hy: -0.06, hz: -0.14, reach: 0.5, rz: -0.46 }],
    [0.7, 'io', { az: -8, el: 164, cp: -24, hz: -0.16, fy: 0.12 }],
    [1, 'in', { az: 0, el: -26, cp: 34, hp: 24, cw: 0, hw: 0, hy: -0.32, hz: 0.12, fy: 0, fz: 0.56, gy: -0.26, kp: -26 }],
    [1.2, 'lin', { el: -36, cp: 40, hp: 28, hy: -0.38, hz: 0.16, gy: -0.3, kp: -32 }],
    [2.4, 'out', { el: -32, hy: -0.34 }],
    [3, 'io', { el: -26, az: -30, cp: 16, hp: 10, hy: -0.16, hz: 0, kp: -10 }],
  ),
  h2: clip(
    [0, 'lin', { az: -60, el: -20, hy: -0.2, cp: 20, ...WIDE }],
    [0.6, 'out', { az: -165, el: -4, hw: -40, cw: -56, cp: 10, hy: -0.2, spin: -30, reach: 0.55 }],
    [1, 'in', { az: -110, el: 0, spin: 74, cw: -32 }],
    [2, 'lin', { az: -70, el: 2, spin: 400, cw: -10, hw: 0, cp: 14, cr: -10 }],
    [2.4, 'out', { az: -40, spin: 420, el: 20 }],
    [3, 'io', { az: -30, el: 70, spin: 360, cw: -16, cr: 0, hy: -0.08 }],
  ),
  h3: clip(
    [0, 'lin', { az: -20, el: 90, ...WIDE }],
    [0.6, 'out', { az: 0, el: 172, cp: -30, hp: -12, hy: 0.42, ry: 0.5, rz: -0.44, fy: 0.62, fz: 0.12, reach: 0.54 }],
    [0.75, 'lin', { el: 180, cp: -34, hy: 0.46 }],
    [1, 'in', { el: -30, cp: 40, hp: 30, hy: -0.38, ry: 0, fy: 0, rz: -0.5, fz: 0.6, gy: -0.28, kp: -34 }],
    [1.2, 'lin', { el: -40, cp: 46, hp: 34, hy: -0.46, hz: 0.18, gy: -0.32, kp: -40 }],
    [2.55, 'out', { el: -38 }],
    [3, 'io', { el: -26, az: -40, cp: 18, hp: 10, hy: -0.16, hz: 0, ry: 0, kp: -10 }],
  ),
  lh: clip(
    [0, 'lin', { az: 40, el: 0, ...WIDE }],
    [0.7, 'out', { az: -10, el: 2, reach: 0.16, hw: -46, cw: -30, hz: -0.22, hy: -0.2, gx: -0.2, cp: 6, kw: 50 }],
    [1, 'in', { az: 0, el: 0, reach: 0.6, hw: 10, cw: 20, hz: 0.2, hp: 26, cp: 14, gx: 0, kw: -20, rz: -0.7, fz: 0.5 }],
    [2, 'lin', { reach: 0.66, hz: 0.3, hy: -0.28 }],
    [3, 'io', { reach: 0.46, hz: 0, hp: 10, cw: -10, az: -30, el: -10, hy: -0.12, kw: 0 }],
  ),
  llh: clip(
    [0, 'lin', { az: -120, el: 0, hy: -0.18, ...WIDE }],
    [0.6, 'out', { az: -165, el: -4, cw: -50, hw: -30, spin: -40, reach: 0.56 }],
    [1, 'in', { az: -96, el: 0, spin: 62, cw: -22, hw: 0, cr: -10 }],
    [2, 'lin', { az: -80, el: 4, spin: 1090, cw: -14, cp: 12 }],
    [2.4, 'out', { az: -20, el: 30, spin: 1110, cr: 0 }],
    [3, 'io', { az: -10, el: 80, spin: 1080, cw: 0, hy: -0.08 }],
  ),
  lllh: clip(
    [0, 'lin', { az: 0, el: 100, ...WIDE }],
    [0.65, 'out', { el: 176, cp: -30, hp: -12, hy: 0.3, ry: 0.36, fy: 0.46, reach: 0.52 }],
    [1, 'in', { el: -32, cp: 38, hp: 26, hy: -0.36, ry: 0, fy: 0, gy: -0.28, kp: -34 }],
    [1.2, 'lin', { el: -42, cp: 44, hp: 30, hy: -0.44, gy: -0.32, kp: -40 }],
    [2.3, 'out', { el: -20, cp: 20, hy: -0.2 }],
    [3, 'io', { el: 20, az: -20, cp: 0, hp: 0, hy: -0.04, kp: 0 }],
  ),
  launcher: clip(
    [0, 'lin', { az: -30, el: -60, hy: -0.24, ...WIDE }],
    [0.6, 'out', { az: -14, el: -122, cp: 32, hp: 18, hy: -0.4, cw: -20, reach: 0.4, kp: -36 }],
    [1, 'in', { az: -4, el: -40, cp: 12, hy: -0.24, cw: 0, reach: 0.52 }],
    [2, 'lin', { az: 4, el: 112, cp: -26, hp: -10, hy: 0.08, ry: 0.12, kp: -16, reach: 0.56 }],
    [2.4, 'out', { el: 140, cp: -30 }],
    [3, 'io', { el: 120, cp: -6, hp: 0, hy: -0.02, ry: 0, kp: 0 }],
  ),
  estela: clip(
    [0, 'lin', { az: -150, el: -14, hy: -0.32, hp: 26, ...WIDE }],
    [1, 'in', { az: -58, el: -4, cw: -20, hw: -14, hp: 24, hy: -0.36, reach: 0.54, rz: -0.8, fz: 0.6 }],
    [2, 'lin', { az: 120, el: 2, cw: 46, hw: 34, cp: 14 }],
    [2.4, 'out', { az: 150, el: 10, cw: 54, hy: -0.26 }],
    [3, 'io', { az: 150, el: 6, cw: 32, hp: 8, hy: -0.1, rz: -0.3, fz: 0.3 }],
  ),
  // Planta el Badajo y todo se queda quieto; gira despacio alrededor de él, y lo descarga.
  binstante: clip(
    [0, 'lin', { az: -60, el: 60, hy: -0.12, ...WIDE }],
    [0.6, 'out', { az: 0, el: 150, cp: -20, hp: -8, hy: 0.06, reach: 0.4 }],
    [1, 'in', { az: 0, el: -80, cp: 22, hp: 12, hy: -0.24, reach: 0.34, gy: -0.24, kp: -14 }],
    [1.15, 'lin', { el: -84, cp: 26, hy: -0.28 }],
    [1.55, 'io', { el: -60, az: -30, cp: 10, hp: 4, hy: -0.16, cw: -40, hw: -26, spin: -30, kp: -4 }],
    [1.84, 'in', { az: -110, el: 6, cw: -40, spin: 60, reach: 0.56, cp: 14, hy: -0.24 }],
    [2, 'lin', { az: -60, el: 14, cw: 0, hw: 0, spin: 330 }],
    [2.4, 'out', { az: 40, el: 40, cw: 30, spin: 372, hy: -0.1 }],
    [3, 'io', { az: 60, el: 70, spin: 360, cw: 10, cp: 6 }],
  ),
  // El remate de la Mano: se arrodilla y mete el brazo en la grieta, con el Badajo por delante.
  bbrazo: clip(
    [0, 'lin', { az: -150, el: -20, hy: -0.06, two: 0 }],
    [0.5, 'io', { az: -20, el: 40, cp: 0, hp: 2, hy: -0.04, reach: 0.42, gx: -0.1, gy: -0.1, gz: 0.1, cw: -16, lx: 0.3, ly: -0.3, lz: 0.2 }],
    [0.8, 'io', { az: 0, el: 96, cp: -12, cw: -20, hp: -4, hy: 0.02, kp: 6 }],
    [1, 'in', { az: 0, el: -88, cp: 44, hp: 30, cw: -26, hy: -0.5, reach: 0.3, gx: -0.12, gy: -0.62, gz: 0.3, rx: -0.2, rz: -0.52, fx: 0.24, fz: 0.32, kp: -20, lx: 0.3, ly: -0.62, lz: 0.36 }],
    [1.05, 'lin', { cp: 50, hy: -0.56, gy: -0.7, kp: -26 }],
    [1.5, 'io', { cp: 47, cw: -22, hy: -0.54, kp: -4, kw: 10 }],
    [1.8, 'io', { cp: 50, cw: -28, hy: -0.57, kp: 14, kw: 26 }],
    [2, 'io', { cp: 48, kp: 18 }],
    [3, 'io', { cp: 44, kp: 10 }],
  ),
  contra: clip(
    [0, 'lin', { az: 60, el: 20, hy: -0.2, ...WIDE }],
    [0.7, 'out', { az: -170, el: 10, spin: -60, cw: -60, hw: -40, hy: -0.36, reach: 0.56 }],
    [1, 'in', { az: -110, el: 2, spin: 78, cw: -36, hy: -0.32 }],
    [2, 'lin', { az: 80, el: 14, spin: 360, cw: 50, hw: 30, hy: -0.16, cp: 10, rz: -0.6 }],
    [2.5, 'out', { az: 140, el: 40, cw: 60, hy: -0.1 }],
    [3, 'io', { az: 150, el: 10, cw: 30, hw: 10, hy: -0.08 }],
  ),

  a1: clip(
    [0, 'lin', { az: -130, el: 26, hr: 14, ry: 0.42, rz: -0.36, fy: 0.3, fz: 0.2 }],
    [0.6, 'out', { az: -160, el: 36, cw: -50, hw: -30, hr: 20 }],
    [1, 'in', { az: -44, el: 6, cw: -8, hr: 0 }],
    [2, 'lin', { az: 110, el: -20, cw: 46, hw: 34, hr: -16, reach: 0.55 }],
    [3, 'io', { az: 145, el: 0, cw: 40, hr: -8 }],
  ),
  a2: clip(
    [0, 'lin', { az: 145, el: 20, hr: -14, ry: 0.24, rz: -0.12, fy: 0.46, fz: 0.02 }],
    [0.6, 'out', { az: 162, el: 34, cw: 52, hw: 30, hr: -20 }],
    [1, 'in', { az: 44, el: 5, cw: 8, hr: 0 }],
    [2, 'lin', { az: -110, el: -18, cw: -46, hw: -34, hr: 16, reach: 0.55 }],
    [3, 'io', { az: -145, el: 0, cw: -40, hr: 8 }],
  ),
  a3: clip(
    [0, 'lin', { az: -30, el: 60, ry: 0.5, rz: 0.1, fy: 0.56, fz: 0.24, hp: 20 }],
    [0.6, 'out', { az: 0, el: 130, flip: -20, cp: -10 }],
    [1, 'in', { az: 0, el: 70, flip: 40, cp: 24, reach: 0.56 }],
    [2, 'lin', { el: 50, flip: 720, cp: 30 }],
    [2.4, 'out', { el: 80, flip: 730 }],
    [3, 'io', { el: 120, flip: 720, cp: 0 }],
  ),
  a4: clip(
    [0, 'lin', { az: 0, el: 110, ry: 0.3, rz: -0.3, fy: 0.5, fz: 0.2 }],
    [0.7, 'out', { el: 186, cp: -40, hp: -20, rz: -0.5, reach: 0.54, kp: 20 }],
    [1, 'in', { el: 14, cp: 34, hp: 26, kp: -20 }],
    [2, 'lin', { el: -68, cp: 52, hp: 40, ry: 0.5, rz: -0.6, fy: 0.4, fz: -0.1, kp: -40, reach: 0.56 }],
    [3, 'io', { el: -50, cp: 24, hp: 10, kp: -10 }],
  ),
  relift: clip(
    [0, 'lin', { az: 0, el: -80, ry: 0.3, fy: 0.4 }],
    [0.6, 'out', { el: -128, cp: 34, hp: 20, hy: -0.1 }],
    [1, 'in', { el: -40, cp: 10, flip: 0 }],
    [2, 'lin', { el: 116, cp: -28, hp: -10, flip: -200, ry: 0.5, fy: 0.5 }],
    [2.5, 'out', { el: 130, flip: -340 }],
    [3, 'io', { el: 110, flip: -360, cp: 0, hp: 0 }],
  ),
  plunge: clip(
    [0, 'lin', { az: 0, el: 90, ry: 0.4, fy: 0.5 }],
    [0.8, 'out', { el: 176, cp: -34, hp: -14, ry: 0.6, rz: -0.3, fy: 0.66, fz: 0.1, reach: 0.54 }],
    [1, 'in', { el: 100, cp: 0 }],
    // La caída dura lo que dure: la fase activa apenas avanza, así que la pose se fija enseguida.
    [1.012, 'out', { el: -62, cp: 40, hp: 34, ry: 0.7, rz: -0.5, fy: 0.62, fz: -0.2, kp: -40, gy: -0.2 }],
    [3, 'lin', {}],
  ),
  plunge_land: clip(
    [0, 'lin', { az: 0, el: -40, cp: 46, hp: 36, hy: -0.52, gy: -0.32, hz: 0.1, kp: -44, ...WIDE, rz: -0.55 }],
    [2, 'lin', { hy: -0.54 }],
    [2.4, 'out', { hy: -0.48 }],
    [3, 'io', { az: -60, el: -26, cp: 14, hp: 10, hy: -0.14, hz: 0, kp: -10, rz: -0.3 }],
  ),
};

/** Fase 0..3 de un ataque en el tick (fraccionario) `t`. */
export function attackPhase(def: AttackDef, t: number): number {
  const s = ticks(def.startup);
  const a = ticks(def.active);
  const r = ticks(def.recovery);
  if (t < s) return t / s;
  if (t < s + a) return 1 + (t - s) / a;
  return r > 0 ? 2 + clamp((t - s - a) / r, 0, 1) : 2;
}

/** Solo unas claves: para seguir una mano en el pasado sin muestrear el cuerpo entero. */
export function sampleKey(c: Clip, p: number, k: PoseKey): number {
  let i = 0;
  while (i < c.length - 1 && p >= c[i + 1]!.p) i++;
  const a = c[i]!;
  const b = c[i + 1];
  return b ? lerp(a.pose[k], b.pose[k], EASE[b.e](clamp((p - a.p) / (b.p - a.p), 0, 1))) : a.pose[k];
}

export function sampleClip(c: Clip, p: number, out: Pose): void {
  let i = 0;
  while (i < c.length - 1 && p >= c[i + 1]!.p) i++;
  const a = c[i]!;
  const b = c[i + 1];
  if (!b) {
    Object.assign(out, a.pose);
    return;
  }
  const t = EASE[b.e](clamp((p - a.p) / (b.p - a.p), 0, 1));
  for (const k of POSE_KEYS) out[k] = lerp(a.pose[k], b.pose[k], t);
}

const RAD = Math.PI / 180;
const nearest = (from: number, to: number): number => to + wrapAngle((from - to) * RAD) / RAD;

/** Mezcla desde una pose congelada. Los ángulos cíclicos van por el camino corto. */
export function blendFrom(from: Pose, t: number, io: Pose): void {
  for (const k of POSE_KEYS) {
    const f = k === 'az' || k === 'laz' || k === 'spin' || k === 'flip' ? nearest(from[k], io[k]) : from[k];
    io[k] = lerp(f, io[k], t);
  }
}
