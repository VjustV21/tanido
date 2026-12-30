import { clip, type Clip, type Pose } from '../../anim/pose';
import { STANCES } from './poses';

/**
 * Ina casi no gesticula: el tronco apenas gira y todo lo hace el brazo derecho. La izquierda no sale en ningún clip,
 * porque nunca suelta la vaina (la pone el rig). Con la katana, la mano sigue a `az`/`el`; con el revólver, los clips
 * solo dicen hacia dónde apunta y qué hace el cuerpo.
 */
const FEET: Partial<Pose> = { rx: -0.17, rz: -0.2, fx: 0.15, fz: 0.26, two: 0 };
/** Encogida junto a la vaina: de aquí nace todo desenvaine. */
const COIL: Partial<Pose> = { az: 118, el: -16, hw: 14, cw: 22, cp: 10, hp: 6, hy: -0.09, reach: 0.3, gx: 0.08, gy: -0.3, gz: 0.04, kw: -32, ...FEET };
/** De vuelta a la vaina, sin prisa y con la espalda recta. */
const HOME: Partial<Pose> = { az: 60, el: 20, hw: 6, cw: 12, cr: 0, cp: 5, hp: 2, hz: 0, hy: -0.01, reach: 0.4, gx: 0, gy: -0.24, gz: 0.05, kp: 2, kw: -14, rx: -0.14, ry: 0, rz: -0.06, fx: 0.14, fy: 0, fz: 0.1, spin: 0 };
const OPEN: Partial<Pose> = { reach: 0.56, gx: 0, gy: -0.12, gz: 0.05 };

export const KATANA_CLIPS: Record<string, Clip> = {
  // Sale de la vaina ya cortando: de izquierda a derecha.
  k1: clip(
    [0, 'lin', COIL],
    [1, 'in', { ...OPEN, az: 48, el: 0, hw: 2, cw: 6, cp: 9, kw: -6, fz: 0.32 }],
    [2, 'lin', { az: -84, el: 6, hw: -14, cw: -26, kw: 32, hy: -0.1 }],
    [2.4, 'out', { az: -112, el: 12, cw: -34, kw: 38 }],
    [3, 'io', { az: -100, el: 4, hw: -12, cw: -18, kw: 26, reach: 0.44, hy: -0.04 }],
  ),
  k2: clip(
    [0, 'lin', { ...FEET, ...OPEN, az: -108, el: 16, hw: -16, cw: -30, cp: 6, hp: 4, hy: -0.06, kw: 38 }],
    [0.5, 'out', { az: -128, el: 30, cw: -38, kw: 44 }],
    [1, 'in', { az: -44, el: 8, hw: -4, cw: -8, cp: 9, kw: 10, rz: -0.28 }],
    [2, 'lin', { az: 82, el: -8, hw: 14, cw: 24, kw: -30, hy: -0.09 }],
    [2.3, 'out', { az: 104, el: -14, cw: 30, kw: -36 }],
    // Se queda ahí, quieta: la pausa se tiene que ver.
    [3, 'io', { az: 98, el: -16, hw: 10, cw: 20, kw: -28, hy: -0.05 }],
  ),
  k3: clip(
    [0, 'lin', { ...FEET, ...OPEN, az: 40, el: 60, hw: 6, cw: 10, cp: 2, hp: 2, hy: -0.03, kw: -12 }],
    [0.55, 'out', { az: 8, el: 138, hw: -6, cw: -14, cp: -8, hy: 0.01, reach: 0.5, kw: 18 }],
    [1, 'in', { az: -6, el: 16, hw: 2, cw: 4, cp: 16, hp: 8, hy: -0.13, reach: 0.58, kw: -4, kp: -10, fz: 0.36 }],
    [2, 'lin', { az: -14, el: -36, cp: 20, hy: -0.16 }],
    [2.25, 'out', { az: -18, el: -34, cp: 17, hy: -0.14 }],
    [3, 'io', HOME],
  ),
  // Cinco: las cuatro primeras, de lado a lado; la quinta, de arriba abajo.
  kraf: clip(
    [0, 'lin', { ...FEET, ...OPEN, az: 98, el: -14, hw: 10, cw: 22, cp: 8, hp: 5, hy: -0.07, kw: -30 }],
    [1, 'in', { az: 46, el: 4, hw: 2, cw: 6, kw: -6, fz: 0.34 }],
    [1.1, 'lin', { az: -78, el: 14, cw: -18, kw: 22 }],
    [1.18, 'lin', { az: -44, el: 24, cw: -8, kw: 10 }],
    [1.28, 'lin', { az: 80, el: -10, cw: 18, kw: -20 }],
    [1.36, 'lin', { az: 46, el: -18, cw: 6, kw: -8 }],
    [1.46, 'lin', { az: -80, el: 22, cw: -20, kw: 24 }],
    [1.54, 'lin', { az: -44, el: 6, cw: -8, kw: 10 }],
    [1.64, 'lin', { az: 66, el: 30, cw: 14, kw: -14 }],
    [1.73, 'lin', { az: 6, el: 128, cw: -8, cp: -4, kw: 10, hy: -0.03 }],
    [1.795, 'in', { az: 0, el: 22, cp: 15, hp: 9, hy: -0.13, kp: -8, kw: 0, reach: 0.6 }],
    [2, 'lin', { az: -10, el: -36, cp: 19, hy: -0.16 }],
    [2.25, 'out', { cp: 17, el: -34 }],
    [3, 'io', HOME],
  ),
  // Todo en la cadera y, de golpe, una línea.
  kh1: clip(
    [0, 'lin', COIL],
    [0.8, 'out', { hw: 20, cw: 30, cp: 14, hy: -0.15, kw: -46, fz: 0.32, rz: -0.28 }],
    [1, 'in', { ...OPEN, az: 34, el: 2, reach: 0.6, hw: -2, cw: 2, cp: 12, hp: 10, hz: 0.08, hy: -0.18, kw: 0, fz: 0.46, rz: -0.44 }],
    [2, 'lin', { az: -88, el: 8, hw: -18, cw: -34, kw: 46, hy: -0.18 }],
    [2.35, 'out', { az: -100, el: 12, cw: -38, hy: -0.16 }],
    [3, 'io', HOME],
  ),
  kcarga: clip(
    [0, 'lin', { ...COIL, hw: 20, cw: 30, cp: 14, hy: -0.15, kw: -46, fz: 0.32, rz: -0.28 }],
    [0.7, 'lin', { hy: -0.18, cp: 16 }],
    [1, 'in', { ...OPEN, az: 34, el: 14, reach: 0.6, hw: -2, cw: 2, cp: 10, hp: 6, hy: -0.14, kw: 0 }],
    [2, 'lin', { az: -84, el: 40, hw: -16, cw: -30, cp: 4, kw: 40 }],
    [2.3, 'out', { az: -92, el: 44, cw: -32 }],
    [3, 'io', HOME],
  ),
  klh: clip(
    [0, 'lin', { ...FEET, ...OPEN, az: 88, el: 30, hw: 8, cw: 20, cp: 6, hp: 4, hy: -0.06, kw: -26 }],
    [0.6, 'out', { az: 110, el: 44, cw: 28, kw: -34 }],
    [1, 'in', { az: 40, el: 12, cw: 4, cp: 10, kw: -4, hy: -0.12, fz: 0.36 }],
    [1.33, 'lin', { az: -78, el: -18, hw: -10, cw: -24, kw: 28 }],
    [1.5, 'lin', { az: -20, el: 116, cw: -14, cp: -3, kw: 18, hy: -0.05 }],
    [1.64, 'in', { az: 0, el: 20, hw: 0, cw: 0, cp: 17, hp: 10, hy: -0.16, reach: 0.6, kw: 0, kp: -8 }],
    [2, 'lin', { az: 10, el: -38, cp: 21, hy: -0.18 }],
    [2.25, 'out', { el: -35, cp: 18 }],
    [3, 'io', HOME],
  ),
  klaunch: clip(
    [0, 'lin', { ...FEET, ...OPEN, az: -30, el: -46, hw: -8, cw: -14, cp: 16, hp: 8, hy: -0.14, kw: 18 }],
    [0.55, 'out', { az: -36, el: -58, cp: 22, hy: -0.2, cw: -20, kw: 24, kp: -12 }],
    [1, 'in', { az: -6, el: -14, cp: 8, cw: 0, hy: -0.1, reach: 0.58, kw: 0 }],
    [2, 'lin', { az: 8, el: 100, cp: -12, hp: -3, hy: 0.05, cw: 12, ry: 0.06, kp: -6 }],
    [2.4, 'out', { el: 116, cp: -13 }],
    [3, 'io', { az: 20, el: 84, cp: 0, hp: 0, hy: -0.02, ry: 0, kp: 0, cw: 6 }],
  ),
  kdodge: clip(
    [0, 'lin', { ...COIL, hp: 16, hy: -0.18 }],
    [1, 'in', { ...OPEN, az: 48, el: -2, hw: 0, cw: 6, cp: 10, hp: 16, hy: -0.2, fz: 0.5, rz: -0.52, kw: -6 }],
    [2, 'lin', { az: -96, el: 6, hw: -16, cw: -32, kw: 42 }],
    [2.4, 'out', { az: -112, el: 14, cw: -36, hy: -0.14, hp: 8 }],
    [3, 'io', { az: -100, el: 4, hw: -12, cw: -18, kw: 26, reach: 0.44, hy: -0.04, hp: 3, rz: -0.2, fz: 0.24 }],
  ),
  // Una línea, y quieta: lo demás lo ponen los brazos de él.
  kcuatro: clip(
    [0, 'lin', { ...COIL, hp: 16, hy: -0.2, hw: 20, cw: 28 }],
    [1, 'in', { ...OPEN, az: 40, el: 2, hw: 0, cw: 4, cp: 12, hp: 14, hy: -0.24, fz: 0.54, rz: -0.56, kw: -4 }],
    [1.17, 'lin', { az: -92, el: 4, hw: -16, cw: -30, kw: 40, hy: -0.24 }],
    [1.35, 'out', { az: -104, el: 8, cw: -34, hy: -0.2 }],
    [2, 'io', { az: -108, el: -20, hw: -10, cw: -20, cp: 4, hp: 6, hy: -0.12, kw: 20, kp: -14, reach: 0.42 }],
    [3, 'io', HOME],
  ),
  // El pacto: la hoja delante, el filo hacia ella; baja muy despacio hasta la boca de la vaina, a la vez que las otras cuatro.
  kpacto: clip(
    [0, 'lin', { ...HOME, ...OPEN, az: 20, el: 10, cp: 2 }],
    [0.6, 'io', { ...FEET, az: 64, el: 34, hw: 4, cw: 8, cp: 0, hp: 1, hy: -0.02, reach: 0.52, gx: 0.02, gy: -0.1, gz: 0.08, kw: -8 }],
    [1, 'io', { az: 74, el: 28, cw: 10, kp: 2 }],
    [1.4, 'io', { az: 92, el: 14, cw: 14, hw: 8, reach: 0.44, gy: -0.18, kp: 6 }],
    [1.8, 'io', { ...COIL, hy: -0.04, cp: 6, hp: 3, kw: -18, kp: 8 }],
    [2, 'io', { ...COIL, hy: -0.02, cp: 3, hp: 2, kw: -10, kp: 4 }],
    [3, 'io', HOME],
  ),
  kcontra: clip(
    [0, 'lin', { ...COIL, hw: 20, cw: 30, kw: -46 }],
    [0.6, 'out', { hy: -0.18, cp: 14, hw: 24, cw: 34, kw: -52 }],
    [1, 'in', { ...OPEN, az: 40, el: 6, reach: 0.62, hw: -2, cw: 4, cp: 12, hp: 9, hy: -0.2, kw: -2, fz: 0.44, rz: -0.4 }],
    [2, 'lin', { az: -104, el: 20, hw: -22, cw: -40, kw: 54, hy: -0.18 }],
    [2.35, 'out', { az: -118, el: 24, cw: -44 }],
    [3, 'io', HOME],
  ),

  ka1: clip(
    [0, 'lin', { ...OPEN, two: 0, az: 100, el: -30, hw: 10, cw: 20, cp: 8, hp: 8, hy: 0, rx: -0.14, ry: 0.26, rz: -0.16, fx: 0.14, fy: 0.42, fz: 0.14, kw: -28 }],
    [1, 'in', { az: 42, el: -4, cw: 4, kw: -4 }],
    [2, 'lin', { az: -80, el: 26, hw: -10, cw: -26, kw: 32 }],
    [3, 'io', { az: -100, el: 24, cw: -22, kw: 28 }],
  ),
  ka2: clip(
    [0, 'lin', { ...OPEN, two: 0, az: -104, el: 26, hw: -10, cw: -26, cp: 6, hp: 8, hy: 0, rx: -0.14, ry: 0.36, rz: -0.06, fx: 0.14, fy: 0.3, fz: 0.02, kw: 32 }],
    [1, 'in', { az: -42, el: 4, cw: -4, kw: 4 }],
    [2, 'lin', { az: 84, el: -20, hw: 10, cw: 24, kw: -30 }],
    [3, 'io', { az: 100, el: -16, cw: 20, kw: -26 }],
  ),
  // Una vuelta entera, la única que da.
  ka3: clip(
    [0, 'lin', { ...OPEN, two: 0, az: -40, el: 0, spin: 0, hw: 0, cw: 0, cp: 6, hp: 6, hy: 0, rx: -0.12, ry: 0.4, rz: -0.1, fx: 0.12, fy: 0.46, fz: 0.06, kw: 0 }],
    [0.6, 'out', { az: -76, el: 6, spin: -30, cw: -20 }],
    [1, 'in', { az: -60, el: 0, spin: 58, cw: -8, reach: 0.6 }],
    [2, 'lin', { spin: 330, el: 8 }],
    [2.4, 'out', { spin: 360, az: -70, el: 12, cw: -14 }],
    [3, 'io', { az: -60, el: 20, reach: 0.46 }],
  ),
  krelift: clip(
    [0, 'lin', { ...OPEN, two: 0, az: -20, el: -60, cp: 16, hp: 10, hy: 0, rx: -0.13, ry: 0.4, rz: -0.12, fx: 0.13, fy: 0.5, fz: 0.12, kw: 8 }],
    [1, 'in', { az: -4, el: -16, cp: 6 }],
    [2, 'lin', { az: 8, el: 104, cp: -14, hp: -4, ry: 0.2, fy: 0.26 }],
    [3, 'io', { az: 14, el: 96, cp: -4, hp: 0 }],
  ),
  kplunge: clip(
    [0, 'lin', { ...OPEN, two: 0, az: 0, el: 70, cp: 0, hp: 4, hy: 0, rx: -0.12, ry: 0.4, rz: -0.12, fx: 0.12, fy: 0.5, fz: 0.1 }],
    [0.8, 'out', { el: 138, cp: -12, ry: 0.5, fy: 0.6, reach: 0.5 }],
    [1, 'in', { el: 60, cp: 6 }],
    [1.012, 'out', { az: 0, el: -64, cp: 20, hp: 14, reach: 0.5, gy: -0.02, kp: -20, ry: 0.42, fy: 0.5, rz: -0.24, fz: 0.02 }],
    [3, 'lin', {}],
  ),
  kplunge_land: clip(
    [0, 'lin', { ...FEET, ...OPEN, az: 0, el: -26, cp: 24, hp: 18, hy: -0.4, reach: 0.58, gy: -0.02, kp: -24, rz: -0.36, fz: 0.36 }],
    [2, 'lin', { hy: -0.42 }],
    [2.3, 'out', { hy: -0.36 }],
    [3, 'io', HOME],
  ),
};

const { pose: SIDE } = STANCES.apunta;
const stood: Partial<Pose> = { ...SIDE, two: 0, az: 0, el: 0, hy: 0.02, rx: -0.15, rz: -0.14, fx: 0.13, fz: 0.17 };
const aloft: Partial<Pose> = { ...stood, hy: 0, hp: 4, rx: -0.12, ry: 0.28, rz: -0.14, fx: 0.12, fy: 0.42, fz: 0.12 };
/** Un tiro: el cuerpo encaja el retroceso y vuelve. El brazo lo mueve el rig. */
const shot = (from: Partial<Pose>, k: number, more: Partial<Pose> = {}): Clip => clip(
  [0, 'lin', { ...from, ...more }],
  [1, 'lin', {}],
  [1.6, 'out', { cp: (from.cp ?? 0) - 5 * k, cw: (from.cw ?? 0) - 6 * k, hz: -0.02 * k }],
  [2.3, 'io', { cp: from.cp ?? 0, cw: from.cw ?? 0, hz: 0 }],
  [3, 'lin', {}],
);

export const GUN_CLIPS: Record<string, Clip> = {
  r1: shot(stood, 1), r2: shot(stood, 1), r6: shot(stood, 2), rh1: shot(stood, 1.8),
  // El cañón va buscando a cada uno.
  rfan: clip(
    [0, 'lin', { ...stood, az: -20 }],
    ...[-20, 14, -7, 22, 0].map((az, i): [number, 'out', Partial<Pose>] => [1 + i * 0.2, 'out', { az, cw: (stood.cw ?? 0) + az * 0.35, kw: (stood.kw ?? 0) - az * 0.2 }]),
    [2.2, 'out', { az: 0, cp: -5 }],
    [3, 'io', { cp: stood.cp ?? 0 }],
  ),
  rlaunch: clip(
    [0, 'lin', { ...stood, el: 10, hy: -0.1, cp: 8 }],
    [1, 'in', { el: 58, hy: -0.12, cp: 6, hp: 4, fz: 0.3 }],
    [2, 'out', { el: 76, hy: 0, cp: -6, hp: 0 }],
    [3, 'io', { el: 60, cp: 0 }],
  ),
  rcontra: shot(stood, 3, { hy: -0.06, fz: 0.3, rz: -0.28 }),
  ra1: shot(aloft, 1), ra2: shot(aloft, 1), ra6: shot(aloft, 2), rah: shot(aloft, 1.8),
  rrelift: clip(
    [0, 'lin', { ...aloft, el: -40, cp: 8 }],
    [1, 'in', { el: -66, cp: 12, ry: 0.4, fy: 0.5 }],
    [2, 'out', { el: -40, cp: -4, ry: 0.2, fy: 0.24 }],
    [3, 'io', { el: -10, cp: 0 }],
  ),
};
/** Hasta qué fase sigue la hoja en la vaina: ahí nace el tajo. */
export const IAI: Readonly<Record<string, number>> = { k1: 0.2, kh1: 0.8, kcarga: 0.7, kdodge: 0.2, kcontra: 0.6 };
