import { clip, WIDE, type Clip, type Pose } from './pose';

/**
 * Clips de las Cuerdas. `az/el/ext` mandan la derecha y `laz/lel/lext` la izquierda: rumbo, elevación
 * y longitud soltada (1 = el alcance real del ataque). La punta va con retraso, así que el brazo
 * ya apunta al blanco en la fase 1.0.
 */
const HOLD: Partial<Pose> = { two: 0, reach: 0.5, gy: -0.06, gz: 0.04, laz: 120, lel: -50, lext: 0, ext: 0 };
const AIR: Partial<Pose> = { ry: 0.44, rz: -0.34, fy: 0.3, fz: 0.2 };
/** Las dos a la vez, una a cada lado. */
const pair = (az: number, el: number, ext: number): Partial<Pose> => ({ az: -az, laz: az, el, lel: el, ext, lext: ext });

export const WHIP_CLIPS: Record<string, Clip> = {
  c1: clip(
    [0, 'lin', { ...HOLD, az: -120, el: 34, ext: 0.25, hw: -26, cw: -30, hy: -0.1, ...WIDE }],
    [0.6, 'out', { az: -165, el: 42, ext: 0.45, hw: -36, cw: -48, kw: 38 }],
    [1, 'in', { az: -14, el: 3, ext: 1, hw: 4, cw: 6, cp: 12, kw: 0 }],
    [2, 'lin', { az: 92, el: -6, hw: 26, cw: 38, cp: 14, kw: -26, hy: -0.16, rz: -0.44 }],
    [2.4, 'out', { az: 128, el: -14, ext: 0.55, cw: 46 }],
    [3, 'io', { az: 60, el: -50, ext: 0.05, cw: 12, hw: 4, cp: 8, kw: 0 }],
  ),
  c2: clip(
    [0, 'lin', { ...HOLD, az: -110, el: -50, laz: 120, lel: 34, lext: 0.25, hw: 26, cw: 30, hy: -0.1, ...WIDE }],
    [0.5, 'out', { laz: 165, lel: 42, lext: 0.45, hw: 36, cw: 48, kw: -38 }],
    [1, 'in', { laz: 14, lel: 3, lext: 1, hw: -4, cw: -6, cp: 12, kw: 0 }],
    [2, 'lin', { laz: -92, lel: -6, hw: -26, cw: -38, cp: 14, kw: 26, hy: -0.16, fz: 0.46 }],
    [2.4, 'out', { laz: -128, lel: -14, lext: 0.55, cw: -46 }],
    [3, 'io', { laz: -60, lel: -50, lext: 0.05, cw: -12, hw: -4, cp: 8, kw: 0 }],
  ),
  c3: clip(
    [0, 'lin', { ...HOLD, ...pair(70, -20, 0.2), hy: -0.14, ...WIDE }],
    [0.6, 'out', { ...pair(110, 10, 0.5), spin: -50, cw: -20, hy: -0.24 }],
    [1, 'in', { ...pair(90, 0, 1), spin: 70, cw: 0, hy: -0.2 }],
    [2, 'lin', { ...pair(90, 8, 1), spin: 700, hy: -0.06, fy: 0.12 }],
    [2.4, 'out', { ...pair(100, 20, 0.6), spin: 724, fy: 0 }],
    [3, 'io', { ...pair(60, -40, 0.1), spin: 720, hy: -0.08 }],
  ),
  c4: clip(
    [0, 'lin', { ...HOLD, ...pair(40, 60, 0.2), ...WIDE }],
    [0.65, 'out', { ...pair(14, 150, 0.7), cp: -22, hp: -8, hy: 0.08, hz: -0.1, fy: 0.14, fz: 0.5 }],
    [1, 'in', { ...pair(5, 0, 1), cp: 26, hp: 20, hy: -0.24, hz: 0.1, fy: 0, fz: 0.56, reach: 0.6, kp: -20 }],
    [1.4, 'out', { ...pair(6, -6, 1), cp: 30 }],
    [2.4, 'out', { ...pair(20, -20, 0.6), cp: 22 }],
    [3, 'io', { ...pair(60, -50, 0.05), cp: 8, hp: 8, hy: -0.1, hz: 0, reach: 0.5, kp: -8 }],
  ),
  ch1: clip(
    [0, 'lin', { ...HOLD, az: -60, el: 30, ext: 0.2, ...WIDE }],
    [0.6, 'out', { az: -30, el: 140, ext: 0.4, cp: -14, cw: -34, hw: -24, hz: -0.12, laz: 40, lel: 10 }],
    [1, 'in', { az: 0, el: 0, ext: 1, cp: 18, cw: 16, hw: 10, hz: 0.14, hy: -0.2, reach: 0.62, fz: 0.56 }],
    [1.35, 'lin', {}],
    // El tirón: todo el cuerpo hacia atrás.
    [2.1, 'out', { az: -28, el: 14, ext: 0.3, reach: 0.26, cp: -16, cw: -44, hw: -34, hz: -0.22, hy: -0.26, rz: -0.6, kw: 40 }],
    [3, 'io', { az: -80, el: -45, ext: 0.05, reach: 0.5, cp: 6, cw: -12, hw: -10, hz: 0, hy: -0.1, rz: -0.24, kw: 10 }],
  ),
  ch2: clip(
    [0, 'lin', { ...HOLD, ...pair(80, -10, 0.2), hy: -0.16, ...WIDE }],
    [0.65, 'out', { ...pair(120, 20, 0.4), spin: -70, cw: -20, hy: -0.28 }],
    [1, 'in', { ...pair(90, -2, 1), spin: 60, cw: 0 }],
    [1.7, 'lin', { ...pair(80, 0, 1), spin: 370, hy: -0.2 }],
    [2.2, 'out', { ...pair(30, 20, 0.25), spin: 360, cp: -12, hz: -0.12, reach: 0.28 }],
    [3, 'io', { ...pair(60, -45, 0.05), cp: 6, hz: 0, reach: 0.5, hy: -0.1 }],
  ),
  ch3: clip(
    [0, 'lin', { ...HOLD, ...pair(60, 30, 0.2), ...WIDE }],
    [0.7, 'out', { ...pair(30, 120, 0.6), spin: -60, cp: -16, hy: 0.06, fy: 0.24 }],
    [1, 'in', { ...pair(90, -4, 1), spin: 80, cp: 18, hy: -0.34, fy: 0 }],
    [2, 'lin', { ...pair(90, 6, 1), spin: 520, hy: -0.28, cp: 12 }],
    [2.5, 'out', { ...pair(110, 24, 0.8), spin: 540, cp: -8, hy: -0.16 }],
    [3, 'io', { ...pair(70, -45, 0.05), spin: 540, cp: 6, hy: -0.1 }],
  ),
  clh: clip(
    [0, 'lin', { ...HOLD, laz: 60, lel: 30, lext: 0.2, ...WIDE }],
    [0.6, 'out', { laz: 30, lel: 130, lext: 0.4, cp: -12, cw: 34, hw: 24, hz: -0.1, az: -40, el: 0 }],
    [1, 'in', { laz: 0, lel: 0, lext: 1, cp: 18, cw: -16, hw: -10, hz: 0.14, hy: -0.2, reach: 0.62 }],
    [1.4, 'lin', {}],
    [2.1, 'out', { laz: 30, lel: 12, lext: 0.3, reach: 0.26, cp: -14, cw: 44, hw: 34, hz: -0.2, hy: -0.24, kw: -40 }],
    [3, 'io', { laz: 80, lel: -45, lext: 0.05, reach: 0.5, cp: 6, cw: 10, hw: 8, hz: 0, hy: -0.1, kw: -10 }],
  ),
  cllh: clip(
    [0, 'lin', { ...HOLD, ...pair(80, 0, 0.3), hy: -0.16, ...WIDE }],
    [0.6, 'out', { ...pair(110, 10, 0.6), spin: -50 }],
    [1, 'in', { ...pair(90, 0, 1), spin: 80, cr: -8 }],
    [1.75, 'lin', { ...pair(90, 6, 1), spin: 1010 }],
    [2, 'lin', { ...pair(60, 64, 1), spin: 1430, hy: 0.02, cp: -10, cr: 0 }],
    [2.4, 'out', { ...pair(40, 90, 0.6), spin: 1446 }],
    [3, 'io', { ...pair(60, -40, 0.05), spin: 1440, cp: 6, hy: -0.08 }],
  ),
  claunch: clip(
    [0, 'lin', { ...HOLD, ...pair(40, -50, 0.2), hy: -0.2, ...WIDE }],
    [0.6, 'out', { ...pair(20, -96, 0.5), cp: 32, hp: 20, hy: -0.42, kp: -36 }],
    [1, 'in', { ...pair(6, -12, 1), cp: 12, hy: -0.22, reach: 0.6 }],
    [2, 'lin', { ...pair(10, 104, 1), cp: -26, hp: -10, hy: 0.08, ry: 0.12, kp: -16 }],
    [2.4, 'out', { ...pair(20, 130, 0.6), cp: -28 }],
    [3, 'io', { ...pair(50, 20, 0.1), cp: -4, hp: 0, hy: -0.04, ry: 0, kp: 0 }],
  ),
  cestela: clip(
    [0, 'lin', { ...HOLD, az: -140, el: 10, ext: 0.4, hy: -0.32, hp: 26, ...WIDE }],
    [1, 'in', { az: 0, el: 1, ext: 1, reach: 0.64, cw: 18, hw: 12, hp: 24, hy: -0.36, rz: -0.8, fz: 0.6 }],
    [1.5, 'lin', {}],
    [2.2, 'out', { az: -36, el: 14, ext: 0.3, reach: 0.3, cw: -36, hw: -26, hp: 4, hy: -0.28 }],
    [3, 'io', { az: -80, el: -45, ext: 0.05, reach: 0.5, cw: -8, hw: -8, hp: 8, hy: -0.1, rz: -0.24, fz: 0.24 }],
  ),
  ccontra: clip(
    [0, 'lin', { ...HOLD, ...pair(100, 30, 0.4), hy: -0.2, ...WIDE }],
    [0.7, 'out', { ...pair(160, 40, 0.7), cp: -20, hy: -0.3, spin: -30 }],
    // Tijera: las dos cruzan por delante y salen cada una por el lado contrario.
    [1, 'in', { ...pair(18, 4, 1), cp: 22, hy: -0.34, spin: 0, reach: 0.6 }],
    [2, 'lin', { ...pair(-110, 0, 1), cp: 14, spin: 360, hy: -0.2 }],
    [2.5, 'out', { ...pair(-140, 14, 0.7), cp: 4 }],
    [3, 'io', { ...pair(60, -45, 0.05), cp: 6, hy: -0.1, reach: 0.5 }],
  ),

  ca1: clip(
    [0, 'lin', { ...HOLD, ...AIR, az: -130, el: 34, ext: 0.3, hr: 12 }],
    [0.6, 'out', { az: -165, el: 40, ext: 0.5, cw: -48, hw: -28, hr: 18 }],
    [1, 'in', { az: -12, el: 2, ext: 1, cw: 4, hw: 4, hr: 0 }],
    [2, 'lin', { az: 100, el: -14, cw: 44, hw: 30, hr: -14 }],
    [3, 'io', { az: 120, el: -30, ext: 0.2, cw: 30, hr: -6 }],
  ),
  ca2: clip(
    [0, 'lin', { ...HOLD, ...AIR, az: -110, el: -40, laz: 130, lel: 34, lext: 0.3, hr: -12, ry: 0.26, fy: 0.46 }],
    [0.6, 'out', { laz: 165, lel: 40, lext: 0.5, cw: 48, hw: 28, hr: -18 }],
    [1, 'in', { laz: 12, lel: 2, lext: 1, cw: -4, hw: -4, hr: 0 }],
    [2, 'lin', { laz: -100, lel: -14, cw: -44, hw: -30, hr: 14 }],
    [3, 'io', { laz: -120, lel: -30, lext: 0.2, cw: -30, hr: 6 }],
  ),
  ca3: clip(
    [0, 'lin', { ...HOLD, ...AIR, ...pair(90, 10, 0.4), ry: 0.5, fy: 0.54 }],
    [0.6, 'out', { ...pair(110, 16, 0.7), spin: -50 }],
    [1, 'in', { ...pair(90, 0, 1), spin: 60, hr: -12 }],
    [2, 'lin', { ...pair(90, -6, 1), spin: 1080, hr: 12 }],
    [2.4, 'out', { ...pair(110, 10, 0.6), spin: 1090, hr: 0 }],
    [3, 'io', { ...pair(80, -30, 0.2), spin: 1080 }],
  ),
  ca4: clip(
    [0, 'lin', { ...HOLD, ...AIR, ...pair(30, 80, 0.3) }],
    [0.7, 'out', { ...pair(16, 160, 0.8), cp: -36, hp: -18, rz: -0.5, kp: 18 }],
    [1, 'in', { ...pair(6, 10, 1), cp: 30, hp: 24, kp: -20, reach: 0.6 }],
    [2, 'lin', { ...pair(10, -74, 1), cp: 48, hp: 36, ry: 0.5, rz: -0.6, kp: -40 }],
    [3, 'io', { ...pair(40, -50, 0.2), cp: 20, hp: 10, kp: -10, reach: 0.5 }],
  ),
  crelift: clip(
    [0, 'lin', { ...HOLD, ...AIR, ...pair(80, -50, 0.4) }],
    [0.6, 'out', { ...pair(70, -76, 0.7), cp: 26, hp: 16, hy: -0.1, spin: -60 }],
    [1, 'in', { ...pair(90, -20, 1), cp: 6, spin: 80 }],
    [2, 'lin', { ...pair(50, 66, 1), cp: -20, hp: -8, spin: 720, ry: 0.5, fy: 0.54 }],
    [3, 'io', { ...pair(60, 0, 0.2), cp: 0, hp: 0, spin: 720 }],
  ),
  pesca: clip(
    [0, 'lin', { ...HOLD, ...AIR, ...pair(40, 50, 0.3), ry: 0.5, fy: 0.5 }],
    [0.6, 'out', { ...pair(24, 120, 0.6), cp: -20, hp: -8 }],
    [1, 'in', { ...pair(14, -66, 1), cp: 44, hp: 34, kp: -36, reach: 0.6 }],
    [1.5, 'lin', {}],
    [2.2, 'out', { ...pair(50, 30, 0.35), cp: -22, hp: -12, kp: 0, reach: 0.4 }],
    [3, 'io', { ...pair(80, -30, 0.15), cp: 4, hp: 6, reach: 0.5 }],
  ),
};
