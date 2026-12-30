import { WIDE, clip, type Clip, type Pose } from '../../anim/pose';

/**
 * La Barra. Mario arranca cada golpe como quien se despereza, con el cuerpo suelto y tarde, y lo suelta de un
 * latigazo: la fase activa es lo único rápido. Una mano le basta; las dos, solo para lo gordo.
 * `WHEEL` son las vueltas que da la barra entre los dedos, aparte del brazo.
 */
const LAZY: Partial<Pose> = { ...WIDE, two: 0, lx: 0.34, ly: -0.44, lz: 0.02, rz: -0.32, fz: 0.32, cp: 18 };
const BOTH: Partial<Pose> = { ...WIDE, two: 1, rz: -0.4, fz: 0.36, cp: 14 };

export const BAR_CLIPS: Record<string, Clip> = {
  // Golpe seco, de arriba abajo y en diagonal: el brazo cae casi solo.
  b1: clip(
    [0, 'lin', { az: -96, el: 70, hw: -18, cw: -22, hy: -0.06, reach: 0.42, ...LAZY, kw: 14 }],
    [0.55, 'out', { az: -70, el: 112, hw: -26, cw: -36, cp: 6, hy: -0.03, hz: -0.05, kw: 24 }],
    [1, 'in', { az: -14, el: 26, hw: 8, cw: 6, cp: 26, hy: -0.16, hz: 0.06, reach: 0.6, kw: -4, fz: 0.46 }],
    [2, 'lin', { az: 52, el: -22, hw: 26, cw: 32, cp: 32, hy: -0.2, lx: 0.4, lz: -0.2, kw: -26 }],
    [2.35, 'out', { az: 78, el: -30, hw: 30, cw: 40 }],
    [3, 'io', { az: 104, el: -18, hw: 18, cw: 24, cp: 22, hy: -0.1, hz: 0, reach: 0.46 }],
  ),
  // Revés: vuelve por donde ha venido, plano, sin recolocarse.
  b2: clip(
    [0, 'lin', { az: 108, el: -8, hw: 26, cw: 34, hy: -0.12, reach: 0.46, ...LAZY, kw: -24 }],
    [0.5, 'out', { az: 136, el: 6, hw: 34, cw: 48, cp: 14, kw: -36 }],
    [1, 'in', { az: 42, el: 6, hw: 2, cw: 6, cp: 22, hy: -0.16, reach: 0.62, kw: -4, fz: 0.42 }],
    [2, 'lin', { az: -86, el: 12, hw: -28, cw: -38, cp: 16, lx: 0.44, ly: -0.3, lz: 0.1, kw: 24 }],
    [2.35, 'out', { az: -118, el: 20, hw: -34, cw: -48, hr: 4 }],
    [3, 'io', { az: -120, el: 22, hw: -20, cw: -26, hr: 0, cp: 18, hy: -0.08, reach: 0.44 }],
  ),
  // Molinete: brazo al frente y la barra dando vueltas entre los dedos.
  b3: clip(
    [0, 'lin', { az: -70, el: 40, hw: -14, cw: -20, hy: -0.08, ...LAZY }],
    [0.6, 'out', { az: -34, el: 64, reach: 0.4, hw: -24, cw: -30, cp: 10, hz: -0.04, kw: 18 }],
    [1, 'in', { az: 0, el: 50, reach: 0.62, hw: 6, cw: 14, cp: 18, hz: 0.08, hy: -0.14, kw: -10, lx: 0.4, ly: -0.2, lz: -0.2, fz: 0.44 }],
    [2, 'lin', { cw: 20, hz: 0.12, el: 46 }],
    [2.4, 'out', { az: -40, el: 40, cw: -8, hw: -10, reach: 0.5 }],
    [3, 'io', { az: -110, el: 24, cw: -24, hw: -18, hz: 0, hy: -0.08, reach: 0.4 }],
  ),
  // Batazo: postura de bateador. Pie delantero arriba, y todo el giro de una vez.
  b4: clip(
    [0, 'lin', { az: -120, el: 40, hw: -28, cw: -34, hy: -0.08, reach: 0.4, ...BOTH }],
    [0.5, 'out', { az: -142, el: 58, hw: -44, cw: -50, cp: 4, hy: -0.06, hz: -0.1, fy: 0.2, fz: 0.26, kw: 50, reach: 0.34, gy: 0.02 }],
    [0.76, 'io', { az: -144, el: 48, hw: -30, cw: -56, hz: 0.02, fy: 0.06, fz: 0.48, kw: 44 }],
    [1, 'in', { az: -34, el: 4, hw: 12, cw: 0, cp: 14, hy: -0.2, hz: 0.1, fy: 0, fz: 0.52, reach: 0.6, gy: -0.1, kw: -6 }],
    [2, 'lin', { az: 96, el: 22, hw: 42, cw: 48, cp: 4, hy: -0.12, kw: -34 }],
    // Se queda mirando cómo se va, con la barra al hombro contrario.
    [2.3, 'out', { az: 142, el: 48, hw: 46, cw: 56, cp: -4, hy: -0.06, kp: 6, kw: -46 }],
    [3, 'io', { az: 150, el: 44, hw: 24, cw: 30, cp: 12, hz: 0, kw: -24, kp: -4 }],
  ),

  // La punta va por el suelo desde el primer cuadro y acaba en el cielo.
  bh1: clip(
    [0, 'lin', { az: -150, el: -44, hw: -24, cw: -28, hy: -0.18, reach: 0.4, ...LAZY, cp: 30, kw: 26 }],
    [0.5, 'out', { az: -166, el: -52, hw: -40, cw: -46, cp: 40, hp: 14, hy: -0.34, hz: -0.08, gy: -0.3, kw: 44, kp: -20 }],
    [0.8, 'io', { az: -120, el: -50, hw: -10, cw: -40, hy: -0.36, hz: 0.06, fz: 0.52 }],
    [1, 'in', { az: -30, el: -16, hw: 8, cw: 0, cp: 14, hp: 4, hy: -0.2, gy: 0, reach: 0.6, kw: 0, kp: 0 }],
    [2, 'lin', { az: 6, el: 112, hw: 16, cw: 18, cp: -20, hp: -8, hy: 0.06, ry: 0.1, lx: 0.44, ly: -0.5, lz: -0.2 }],
    [2.35, 'out', { el: 138, cp: -26, hz: -0.04 }],
    [3, 'io', { az: -30, el: 110, cp: 8, hp: 2, hy: -0.06, ry: 0, hz: 0 }],
  ),
  bh2: clip(
    [0, 'lin', { az: -80, el: 10, hy: -0.14, ...LAZY }],
    [0.55, 'out', { az: -158, el: -6, hw: -44, cw: -46, cp: 20, hy: -0.28, spin: -24, reach: 0.5, kw: 40 }],
    [1, 'in', { az: -106, el: 0, spin: 70, cw: -26, hw: 0, cp: 6, hz: -0.06, reach: 0.64, rx: -0.08, rz: -0.02, fy: 0.12, kw: 10 }],
    [2, 'lin', { az: -76, el: 4, spin: 396, cw: -8, cr: -8, fy: 0.1, lx: 0.5, ly: -0.1 }],
    [2.35, 'out', { az: -40, el: 40, spin: 414, cr: 0, fy: 0, hz: 0 }],
    [3, 'io', { az: -40, el: 76, spin: 360, cw: -16, cp: 14, hy: -0.08, reach: 0.44 }],
  ),
  // A dos manos y de puntillas: lo deja caer entero.
  bh3: clip(
    [0, 'lin', { az: -20, el: 90, hy: -0.06, ...BOTH }],
    [0.35, 'out', { az: -10, el: 118, hy: -0.28, hp: 12, cp: 20, reach: 0.4, kp: -16 }],
    [0.7, 'io', { az: 0, el: 172, cp: -32, hp: -12, hy: 0.34, ry: 0.42, fy: 0.54, fz: 0.14, reach: 0.52, kp: 4 }],
    [1, 'in', { el: -22, cp: 40, hp: 28, hy: -0.36, hz: 0.12, ry: 0, fy: 0, rz: -0.5, fz: 0.58, gy: -0.26, kp: -34 }],
    [1.3, 'lin', { el: -30, cp: 46, hp: 32, hy: -0.44, gy: -0.3, kp: -40 }],
    [2.4, 'out', { el: -28, hy: -0.4 }],
    [3, 'io', { el: -30, az: -70, two: 0, cp: 20, hp: 10, hy: -0.14, hz: 0, gy: -0.1, kp: -10 }],
  ),
  // Empujón de punta, como quien aparta una silla.
  blh: clip(
    [0, 'lin', { az: 30, el: 4, ...BOTH }],
    [0.6, 'out', { az: -6, el: 4, reach: 0.14, hw: -36, cw: -30, hz: -0.2, hy: -0.2, gx: -0.16, cp: 12, kw: 40 }],
    [1, 'in', { az: 0, el: 2, reach: 0.62, hw: 12, cw: 22, hz: 0.24, hp: 24, cp: 16, gx: 0, kw: -20, rz: -0.7, fz: 0.54, hy: -0.26 }],
    [2, 'lin', { reach: 0.66, hz: 0.3 }],
    [3, 'io', { reach: 0.44, hz: 0, hp: 8, cw: -8, az: -40, el: 0, two: 0, hy: -0.1, kw: 0, cp: 18 }],
  ),
  bllh: clip(
    [0, 'lin', { az: -110, el: 6, hy: -0.14, ...LAZY }],
    [0.6, 'out', { az: -158, el: 0, cw: -46, hw: -30, spin: -36, reach: 0.5, hy: -0.24, kw: 30 }],
    [1, 'in', { az: -96, el: 0, spin: 50, cw: -20, hw: 0, cp: 6, reach: 0.64, hz: -0.06, fy: 0.1, kw: 0, lx: 0.52, ly: -0.05 }],
    [2, 'lin', { az: -84, el: 6, spin: 1490, cr: -6 }],
    [2.4, 'out', { az: -40, el: 34, spin: 1505, cr: 0, fy: 0, hz: 0 }],
    // Se marea un poco.
    [2.7, 'io', { az: -60, el: 10, spin: 1430, cr: 10, hr: -6, cp: 22, kw: -20 }],
    [3, 'io', { az: -100, el: 10, spin: 1440, cr: 0, hr: 0, cw: -14, cp: 18, hy: -0.08, kw: 0 }],
  ),

  blaunch: clip(
    [0, 'lin', { az: -60, el: -50, hy: -0.24, ...BOTH, cp: 28 }],
    [0.6, 'out', { az: -26, el: -84, cp: 36, hp: 18, hy: -0.38, cw: -22, reach: 0.4, kp: -30 }],
    [1, 'in', { az: -4, el: -18, cp: 12, hp: 4, hy: -0.18, cw: 0, reach: 0.56, kp: 0 }],
    [2, 'lin', { az: 4, el: 114, cp: -24, hp: -10, hy: 0.1, ry: 0.12, reach: 0.58, kp: 8 }],
    [2.4, 'out', { el: 138, cp: -28 }],
    [3, 'io', { el: 112, cp: 2, hp: 0, hy: -0.02, ry: 0, two: 0, kp: 0 }],
  ),
  bdodge: clip(
    [0, 'lin', { az: -150, el: -10, hy: -0.3, hp: 20, ...LAZY }],
    [1, 'in', { az: -52, el: -4, cw: -16, hw: -12, hp: 22, hy: -0.34, reach: 0.6, rz: -0.74, fz: 0.56 }],
    [2, 'lin', { az: 104, el: 10, cw: 44, hw: 32, cp: 12 }],
    [2.4, 'out', { az: 134, el: 22, cw: 52, hy: -0.22 }],
    [3, 'io', { az: 120, el: 0, cw: 30, hp: 8, cp: 18, hy: -0.1, rz: -0.3, fz: 0.3 }],
  ),
  bcontra: clip(
    [0, 'lin', { az: 70, el: 30, hy: -0.12, ...BOTH }],
    [0.6, 'out', { az: -150, el: 30, spin: -40, cw: -56, hw: -40, hy: -0.3, reach: 0.44, kw: 50 }],
    [1, 'in', { az: -96, el: 2, spin: 60, cw: -30, hw: 0, hy: -0.28, reach: 0.62, kw: 0 }],
    [2, 'lin', { az: 86, el: 20, spin: 360, cw: 48, hw: 28, hy: -0.1, cp: 6, rz: -0.56 }],
    [2.4, 'out', { az: 140, el: 44, cw: 58 }],
    [3, 'io', { az: 146, el: 30, cw: 30, hw: 10, cp: 16, two: 0, hy: -0.08 }],
  ),

  ba1: clip(
    [0, 'lin', { az: -110, el: 50, ...LAZY, hy: 0, cp: 10, ry: 0.36, rz: -0.3, fy: 0.46, fz: 0.2 }],
    [0.55, 'out', { az: -132, el: 66, hw: -30, cw: -44, hr: 10 }],
    [1, 'in', { az: -40, el: 14, hw: 4, cw: -4, cp: 18, hr: 0, reach: 0.6 }],
    [2, 'lin', { az: 90, el: -18, hw: 34, cw: 42, hr: -10, lx: 0.5, lz: -0.2 }],
    [3, 'io', { az: 124, el: -4, cw: 36, hw: 24, hr: -4 }],
  ),
  ba2: clip(
    [0, 'lin', { az: 126, el: 4, ...LAZY, hy: 0, cp: 10, hw: 24, cw: 36, ry: 0.5, rz: -0.1, fy: 0.32, fz: 0.1 }],
    [0.55, 'out', { az: 146, el: 16, hw: 32, cw: 48, hr: -12 }],
    [1, 'in', { az: 42, el: 6, hw: 0, cw: 8, cp: 18, hr: 0, reach: 0.62 }],
    [2, 'lin', { az: -96, el: 4, hw: -34, cw: -42, hr: 12, lx: 0.52, ly: -0.1 }],
    [3, 'io', { az: -126, el: 20, cw: -34, hw: -22, hr: 4 }],
  ),
  // La hélice: la barra gira y él, colgado de ella, flota.
  ba3: clip(
    [0, 'lin', { az: -60, el: 50, ...LAZY, hy: 0, ry: 0.5, rz: -0.24, fy: 0.5, fz: -0.06 }],
    [0.6, 'out', { az: -20, el: 70, reach: 0.44, cw: -26, hp: 14 }],
    [1, 'in', { az: 0, el: 34, reach: 0.64, cw: 16, hp: 34, cp: 22, kp: -30, rz: -0.54, fz: -0.44, lx: 0.42, ly: -0.1, lz: -0.36 }],
    [2, 'lin', { hp: 38, el: 26 }],
    [3, 'io', { az: -30, el: 70, hp: 10, cw: -10, reach: 0.46 }],
  ),
  ba4: clip(
    [0, 'lin', { az: -10, el: 100, ...BOTH, hy: 0, ry: 0.36, rz: -0.36, fy: 0.5, fz: 0.2 }],
    [0.68, 'out', { az: 0, el: 178, cp: -38, hp: -18, rz: -0.6, reach: 0.52, kp: 14 }],
    [1, 'in', { el: -10, cp: 38, hp: 30, kp: -24, reach: 0.6 }],
    [2, 'lin', { el: -66, cp: 54, hp: 40, ry: 0.5, fy: 0.36, fz: -0.1, kp: -40 }],
    [3, 'io', { el: -46, cp: 24, hp: 12, two: 0, kp: -10 }],
  ),
  brelift: clip(
    [0, 'lin', { az: -20, el: -70, ...BOTH, hy: 0, ry: 0.4, fy: 0.5 }],
    [0.6, 'out', { el: -96, cp: 34, hp: 20, hy: -0.08 }],
    [1, 'in', { az: 0, el: -4, cp: 6, hp: 0, reach: 0.6, flip: 0 }],
    [2, 'lin', { el: 116, cp: -28, hp: -10, flip: -220, ry: 0.56, fy: 0.56 }],
    [2.5, 'out', { el: 128, flip: -345 }],
    [3, 'io', { el: 100, flip: -360, cp: 6, hp: 0, two: 0 }],
  ),
  bplunge: clip(
    [0, 'lin', { az: 0, el: 90, ...BOTH, hy: 0, ry: 0.4, fy: 0.5 }],
    [0.8, 'out', { el: 174, cp: -32, hp: -14, ry: 0.66, rz: -0.3, fy: 0.7, fz: 0.1, reach: 0.5 }],
    [1, 'in', { el: 60, cp: 0 }],
    [1.012, 'out', { el: -58, cp: 40, hp: 34, ry: 0.72, rz: -0.44, fy: 0.62, fz: -0.16, kp: -40, gy: -0.16, reach: 0.6 }],
    [3, 'lin', {}],
  ),
  bland: clip(
    [0, 'lin', { az: 0, el: -34, cp: 46, hp: 34, hy: -0.5, gy: -0.28, hz: 0.1, kp: -42, ...BOTH, rz: -0.52 }],
    [2, 'lin', { hy: -0.52, cp: 46 }],
    [2.4, 'out', { hy: -0.44 }],
    [3, 'io', { az: -70, el: -26, two: 0, cp: 20, hp: 10, hy: -0.12, hz: 0, gy: -0.1, kp: -10, rz: -0.3 }],
  ),
};
/** Vueltas de la barra entre los dedos durante la fase activa. */
export const WHEEL: Readonly<Record<string, number>> = { b3: 2.6, ba3: 3.6 };

/**
 * El Trigo se agita, no se golpea con él: todo sale de la muñeca y el cuerpo apenas se entera. La espiga
 * va por detrás de la mano, así que los gestos acaban en seco para que dé el latigazo sola.
 */
const IDLE_HAND: Partial<Pose> = { lx: 0.2, ly: -0.6, lz: 0.1 };
const EASY: Partial<Pose> = { two: 0, ...IDLE_HAND, rx: -0.14, rz: -0.14, fx: 0.15, fz: 0.2, hy: -0.02, hp: 0, cp: 22, kp: 2, reach: 0.4 };

export const WHEAT_CLIPS: Record<string, Clip> = {
  // Un ovillo se echa a rodar como una bola de bolos: brazo atrás, rodilla al suelo y suelta.
  tovillo: clip(
    [0, 'lin', { az: -120, el: -40, hw: -16, cw: -20, ...EASY, cp: 26, hy: -0.14 }],
    [0.6, 'out', { az: -168, el: -30, hw: -26, cw: -34, cp: 34, hp: 12, hy: -0.32, hz: -0.06, reach: 0.56, kw: 14 }],
    [1, 'in', { az: -8, el: -44, hw: 10, cw: 14, cp: 40, hp: 20, hy: -0.36, hz: 0.14, reach: 0.64, fz: 0.56, rz: -0.44, kp: -26, kw: -4 }],
    [2, 'lin', { az: 4, el: 6, cw: 18, cp: 30, hy: -0.28 }],
    [2.4, 'out', { az: 10, el: 40, cp: 18, hp: 6, hy: -0.16 }],
    [3, 'io', { az: 0, el: 44, cw: 0, hw: 0, cp: 20, hp: 0, hy: -0.08, hz: 0, reach: 0.44, kp: 0, kw: 0 }],
  ),
  // Detrás de la oreja, sin prisa.
  tmimo: clip(
    [0, 'lin', { az: -20, el: 20, hw: 0, cw: 0, ...EASY }],
    [0.6, 'out', { az: -14, el: 54, cp: 6, reach: 0.44, kp: 6 }],
    [1, 'io', { az: 6, el: 38, cp: 16, hp: 6, hz: 0.06, reach: 0.64, fz: 0.3, kp: 4 }],
    ...Array.from({ length: 18 }, (_, i) => [1 + (i + 1) / 19, 'io', { az: i % 2 ? 2 : 17, el: i % 2 ? 33 : 45, hr: i % 2 ? -3 : 3, kw: i % 6 < 3 ? -8 : 6 }] as const),
    [2, 'io', { az: 4, el: 40 }],
    [3, 'io', { az: -6, el: 10, cp: 16, hp: 0, hz: 0, reach: 0.44, kp: 0, kw: 0 }],
  ),
  t1: clip(
    [0, 'lin', { az: -30, el: 60, hw: -8, cw: -10, ...EASY }],
    [0.55, 'out', { az: -44, el: 112, hw: -12, cw: -18, cp: 14, reach: 0.34, kw: 14 }],
    [1, 'in', { az: -8, el: 8, hw: 6, cw: 8, cp: 26, reach: 0.6, kw: -4, fz: 0.26 }],
    [2, 'lin', { az: 6, el: -4, cw: 14 }],
    [3, 'io', { az: -6, el: 34, cw: 4, hw: 0, cp: 22, reach: 0.44, kw: 0 }],
  ),
  t2: clip(
    [0, 'lin', { az: 30, el: 40, hw: 6, cw: 14, ...EASY }],
    [0.55, 'out', { az: 62, el: 74, hw: 12, cw: 26, cp: 16, reach: 0.36, kw: -14 }],
    [1, 'in', { az: 10, el: 6, hw: -2, cw: -6, cp: 26, reach: 0.6, kw: 2, fz: 0.26 }],
    [2, 'lin', { az: -26, el: 2, cw: -16 }],
    [3, 'io', { az: -30, el: 40, cw: -6, hw: 0, cp: 22, reach: 0.44, kw: 0 }],
  ),
  // Dos sacudidas, como quien llama a cenar.
  t3: clip(
    [0, 'lin', { az: -40, el: 50, cw: -10, ...EASY }],
    [0.3, 'out', { az: 20, el: 84, cw: 10, reach: 0.44 }],
    [0.62, 'io', { az: -46, el: 96, cw: -22, cp: 14, reach: 0.38, kw: 12 }],
    [1, 'in', { az: 0, el: 6, cw: 12, cp: 28, reach: 0.62, kw: -4, fz: 0.3 }],
    [2, 'lin', { az: 24, el: -6, cw: 18 }],
    [3, 'io', { az: 0, el: 40, cw: 0, cp: 22, reach: 0.44, kw: 0 }],
  ),
  // Molinete por encima de la cabeza y señala con todo el brazo.
  t4: clip(
    [0, 'lin', { az: -40, el: 80, cw: -10, ...EASY }],
    [0.4, 'out', { az: -150, el: 120, cw: -26, cp: 8, reach: 0.5, gy: 0.02 }],
    [0.7, 'io', { az: -30, el: 130, cw: -34, cp: 2, hy: 0.02, ry: 0.06, reach: 0.52, kw: 20 }],
    [1, 'in', { az: 0, el: 2, cw: 16, hp: 8, cp: 30, hy: -0.14, hz: 0.06, ry: 0, reach: 0.64, kw: -8, fz: 0.42, rz: -0.3 }],
    [2, 'lin', { el: -10, cw: 20 }],
    [3, 'io', { el: 36, cw: 0, hp: 0, cp: 22, hy: -0.02, hz: 0, reach: 0.44, kw: 0, fz: 0.2, rz: -0.14 }],
  ),
  // Silba con dos dedos y baja la espiga como una bandera de salida.
  th1: clip(
    [0, 'lin', { az: -20, el: 70, ...EASY }],
    [0.45, 'out', { az: -12, el: 128, cp: 4, hp: -6, reach: 0.52, lx: -0.12, ly: -0.02, lz: 0.26, kp: -4, ry: 0.05 }],
    [0.8, 'io', { el: 138, cp: 0 }],
    [1, 'in', { az: 0, el: 0, hp: 10, cp: 30, hy: -0.16, reach: 0.62, lx: 0.4, ly: -0.3, lz: -0.2, ry: 0, fz: 0.4, rz: -0.34 }],
    [2, 'lin', { el: -14 }],
    [3, 'io', { el: 30, hp: 0, cp: 22, hy: -0.02, reach: 0.44, ...IDLE_HAND, fz: 0.2, rz: -0.14, kp: 2 }],
  ),
  // Se lleva la espiga hacia el pecho: venid.
  th2: clip(
    [0, 'lin', { az: 0, el: 20, reach: 0.6, ...EASY }],
    [0.5, 'out', { az: 0, el: 4, reach: 0.64, cp: 30, hz: 0.06, fz: 0.36 }],
    [1, 'in', { az: -30, el: 96, reach: 0.3, cp: 10, hp: -6, hz: -0.08, cw: -14, rz: -0.32 }],
    [2, 'lin', { az: -50, el: 120, cp: 6 }],
    [3, 'io', { az: -20, el: 50, reach: 0.42, cp: 22, hp: 0, hz: 0, cw: 0, rz: -0.14 }],
  ),
  tagarra: clip(
    [0, 'lin', { az: -30, el: 80, ...EASY }],
    [0.55, 'out', { az: -60, el: 124, cw: -24, cp: 10, reach: 0.36, kw: 18 }],
    [1, 'in', { az: 0, el: 2, cw: 14, cp: 28, reach: 0.64, kw: -4, fz: 0.32 }],
    // Dibuja un corro con la punta: ese, ese.
    [1.5, 'lin', { az: 18, el: 14 }],
    [2, 'lin', { az: 0, el: 22 }],
    [2.5, 'lin', { az: -16, el: 6 }],
    [3, 'io', { az: -4, el: 34, cw: 0, cp: 22, reach: 0.44, kw: 0 }],
  ),
  // De lado a lado, uno por uno.
  tlh: clip(
    [0, 'lin', { az: -70, el: 40, cw: -20, ...EASY }],
    [0.6, 'out', { az: -100, el: 54, hw: -16, cw: -40, cp: 14, reach: 0.46, kw: 30 }],
    [1, 'in', { az: -44, el: 8, cw: -14, cp: 26, reach: 0.62, kw: 8, fz: 0.3 }],
    [2, 'lin', { az: 64, el: 4, hw: 14, cw: 34, kw: -18 }],
    [3, 'io', { az: 10, el: 36, hw: 0, cw: 4, cp: 22, reach: 0.44, kw: 0 }],
  ),
  // Mira al cielo y tira de él.
  tllh: clip(
    [0, 'lin', { az: 0, el: 70, ...EASY }],
    [0.6, 'out', { az: 0, el: 96, cp: -12, hp: -8, kp: 26, reach: 0.64, gy: 0.1, ry: 0.05 }],
    [1, 'in', { az: 0, el: -8, cp: 32, hp: 8, kp: -4, reach: 0.6, gy: -0.12, hy: -0.14, ry: 0, fz: 0.3 }],
    [2, 'lin', { el: -24 }],
    [3, 'io', { el: 34, cp: 22, hp: 0, kp: 2, hy: -0.02, reach: 0.44 }],
  ),
  tlaunch: clip(
    [0, 'lin', { az: -10, el: -10, ...EASY }],
    [0.6, 'out', { az: 0, el: -52, cp: 34, hp: 10, hy: -0.2, reach: 0.5, kp: -10 }],
    [1, 'in', { az: 0, el: 30, cp: 10, hp: 0, hy: -0.06, reach: 0.6, kp: 4 }],
    [2, 'lin', { el: 104, cp: -14, hp: -6, hy: 0.06, ry: 0.08, kp: 14, lx: 0.4, ly: -0.36 }],
    [3, 'io', { el: 70, cp: 16, hp: 0, hy: 0, ry: 0, kp: 4, reach: 0.44, ...IDLE_HAND }],
  ),
  tdodge: clip(
    [0, 'lin', { az: -120, el: 10, hy: -0.2, ...EASY, hp: 12 }],
    [1, 'in', { az: -20, el: 6, cw: 12, cp: 28, reach: 0.62, rz: -0.44, fz: 0.4, hy: -0.18 }],
    [2, 'lin', { az: 40, el: 4, cw: 26 }],
    [3, 'io', { az: 0, el: 36, cw: 0, hp: 0, cp: 22, hy: -0.02, reach: 0.44, rz: -0.14, fz: 0.2 }],
  ),
  tcontra: clip(
    [0, 'lin', { az: 0, el: 60, ...EASY }],
    [0.6, 'out', { az: 0, el: 40, reach: 0.24, cp: 36, hp: 12, hy: -0.24, spin: -30, lx: 0.12, ly: -0.3, lz: 0.2 }],
    [1, 'in', { az: -60, el: 14, reach: 0.64, cp: -4, hp: -4, hy: -0.04, spin: 60, lx: 0.58, ly: 0, lz: 0, rz: -0.24, fz: 0.24 }],
    [2, 'lin', { spin: 360, az: -70, el: 30, cp: -8 }],
    [3, 'io', { spin: 360, az: 0, el: 40, cp: 22, hp: 0, hy: -0.02, reach: 0.44, ...IDLE_HAND }],
  ),

  ta1: clip(
    [0, 'lin', { az: -20, el: 100, ...EASY, hy: 0, cp: 12, ry: 0.36, rz: -0.24, fy: 0.42, fz: 0.18 }],
    [0.55, 'out', { az: -20, el: 124, cp: 0, kp: 16, reach: 0.54 }],
    [1, 'in', { az: 0, el: -10, cp: 28, kp: -10, reach: 0.6, lx: 0.44, ly: -0.2 }],
    [2, 'lin', { el: -30 }],
    [3, 'io', { el: 30, cp: 14, kp: 0, reach: 0.46 }],
  ),
  ta2: clip(
    [0, 'lin', { az: 30, el: 80, ...EASY, hy: 0, cp: 12, ry: 0.46, rz: -0.1, fy: 0.34, fz: 0.12 }],
    [0.55, 'out', { az: 40, el: 120, cw: 18, cp: 0, kp: 16, reach: 0.54 }],
    [1, 'in', { az: 4, el: -10, cw: -6, cp: 28, kp: -10, reach: 0.6, lx: 0.44, ly: -0.2 }],
    [2, 'lin', { az: -14, el: -30, cw: -12 }],
    [3, 'io', { az: 0, el: 30, cw: 0, cp: 14, kp: 0, reach: 0.46 }],
  ),
  ta3: clip(
    [0, 'lin', { az: 0, el: 90, ...EASY, hy: 0, cp: 12, ry: 0.4, rz: -0.3, fy: 0.46, fz: 0.16 }],
    [0.65, 'out', { el: 150, cp: -20, hp: -10, kp: 20, reach: 0.6, ry: 0.56, fy: 0.6 }],
    [1, 'in', { el: -30, cp: 38, hp: 18, kp: -20, reach: 0.62, lx: 0.5, ly: 0 }],
    [2, 'lin', { el: -60, cp: 44 }],
    [3, 'io', { el: 20, cp: 14, hp: 0, kp: 0, reach: 0.46 }],
  ),
  // Los gatos lo botan hacia arriba.
  trelift: clip(
    [0, 'lin', { az: 0, el: -30, ...EASY, hy: 0, ry: 0.5, fy: 0.56, cp: 30 }],
    [0.6, 'out', { el: -60, cp: 40, hp: 14, ry: 0.62, fy: 0.68 }],
    [1, 'in', { el: 20, cp: 6, hp: 0, reach: 0.6, flip: 0, ry: 0.1, fy: 0.16 }],
    [2, 'lin', { el: 100, cp: -20, flip: 200, ry: 0.5, fy: 0.5, lx: 0.5, ly: 0 }],
    [2.5, 'out', { flip: 350 }],
    [3, 'io', { el: 70, flip: 360, cp: 10, ...IDLE_HAND }],
  ),
  // Tumbado en el aire, dirige el chaparrón.
  tllueve: clip(
    [0, 'lin', { az: 0, el: 90, ...EASY, hy: 0, ry: 0.4, fy: 0.44 }],
    [0.6, 'out', { el: 140, cp: -16, hp: -10, kp: 22, reach: 0.62, ry: 0.6, rz: -0.2, fy: 0.62, fz: 0.2 }],
    [1, 'in', { el: -40, cp: 30, hp: 34, kp: -26, reach: 0.62, ry: 0.36, rz: -0.6, fy: 0.3, fz: -0.4, lx: 0.52, ly: 0.05, lz: -0.1 }],
    [1.5, 'lin', { az: -24, el: -34 }],
    [2, 'lin', { az: 24, el: -34 }],
    [2.4, 'io', { az: -10, el: -30 }],
    [3, 'io', { az: 0, el: 30, cp: 14, hp: 4, kp: 0, reach: 0.46 }],
  ),
};
