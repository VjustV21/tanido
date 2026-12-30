import { WIDE, clip, type Clip, type Pose } from '../../anim/pose';

/**
 * La Pala. Pano trabaja, no esgrime: dobla las rodillas, mete la hoja y la saca con la espalda. Todo a dos
 * manos y con los pies abiertos, para que la toga no se tense. Medidas a talla 1, como en todos.
 */
const DUG: Partial<Pose> = { ...WIDE, rx: -0.34, fx: 0.32, rz: -0.3, fz: 0.36, two: 1 };
const DONE: Partial<Pose> = { rx: -0.3, rz: -0.24, fx: 0.28, fz: 0.26 };

export const PALA_CLIPS: Record<string, Clip> = {
  // Palazo plano: la cadera va delante y la hoja llega de canto, a la altura del pecho.
  p1: clip(
    [0, 'lin', { az: -112, el: 4, hw: -22, cw: -26, hy: -0.12, cp: 8, reach: 0.4, ...DUG, kw: 26 }],
    [0.45, 'out', { az: -146, el: 16, hw: -38, cw: -44, hy: -0.24, cp: 4, hz: -0.06, kw: 46 }],
    [0.76, 'io', { az: -140, el: 8, hw: -4, cw: -50, hy: -0.26, fz: 0.5, kw: 34 }],
    [1, 'in', { az: -40, el: 0, hw: 10, cw: -6, hy: -0.24, cp: 14, hz: 0.06, reach: 0.58, kw: 4 }],
    [2, 'lin', { az: 78, el: -2, hw: 32, cw: 38, cp: 12, hy: -0.22, kw: -28 }],
    [2.3, 'out', { az: 112, el: 6, hw: 40, cw: 50, hx: 0.05, hy: -0.18, kw: -40 }],
    [3, 'io', { az: 124, el: 8, hw: 22, cw: 28, hx: 0, cp: 8, hy: -0.12, ...DONE }],
  ),
  p2: clip(
    [0, 'lin', { az: 118, el: 6, hw: 34, cw: 38, hy: -0.12, cp: 6, ...DUG, kw: -36 }],
    [0.45, 'out', { az: 144, el: 22, hw: 48, cw: 48, hy: -0.22, hz: -0.05, reach: 0.42, kw: -52 }],
    [0.76, 'io', { az: 138, el: 12, hw: 10, cw: 54, hy: -0.26, fz: 0.48, kw: -34 }],
    [1, 'in', { az: 42, el: 2, hw: -6, cw: 12, cp: 14, hy: -0.26, hz: 0.06, reach: 0.58, kw: -6 }],
    [2, 'lin', { az: -88, el: -2, hw: -34, cw: -40, cp: 14, hy: -0.24, kw: 32 }],
    [2.3, 'out', { az: -124, el: -4, hw: -44, cw: -54, hx: -0.06, kw: 44 }],
    [3, 'io', { az: -140, el: -10, hw: -20, cw: -22, hx: 0, cp: 10, hy: -0.13, kw: 26, ...DONE }],
  ),
  // Estocada: como quien clava la pala en un talud.
  p3: clip(
    [0, 'lin', { az: -60, el: 6, hy: -0.16, ...DUG, kw: 20 }],
    [0.5, 'out', { az: -10, el: 6, reach: 0.18, hw: -34, cw: -28, hz: -0.2, hy: -0.26, gx: -0.16, cp: 6, kw: 44, rz: -0.52 }],
    [0.76, 'io', { az: -4, el: 2, reach: 0.12, hw: -22, cw: -42, hz: -0.12, hy: -0.32, gx: -0.2, fy: 0.08, fz: 0.44 }],
    [1, 'in', { az: 0, el: 0, reach: 0.6, hw: 12, cw: 22, hz: 0.2, hp: 22, cp: 14, gx: 0, kw: -22, rz: -0.66, fz: 0.54, fy: 0, hy: -0.32 }],
    [2, 'lin', { reach: 0.66, hz: 0.28, hy: -0.35 }],
    [2.4, 'out', { reach: 0.58, hz: 0.2, el: -6 }],
    [3, 'io', { reach: 0.44, hz: 0, hp: 9, cw: -14, hw: -10, az: -60, el: -8, hy: -0.15, kw: 0, ...DONE }],
  ),
  // Golpe al suelo: la hoja entra plana y se queda.
  p4: clip(
    [0, 'lin', { az: -10, el: 84, hy: -0.06, ...DUG, cp: -2 }],
    [0.32, 'out', { az: -6, el: 116, hy: -0.28, hz: -0.14, cp: 10, hp: 6, reach: 0.42, kp: -14 }],
    [0.68, 'io', { az: 0, el: 158, cp: -28, hp: -10, hy: 0.1, hz: -0.04, fy: 0.24, fz: 0.42, reach: 0.54, kp: 4 }],
    [0.84, 'lin', { el: 166, cp: -34, hp: -4, hz: 0.08, fy: 0.12, fz: 0.56 }],
    [1, 'in', { az: 0, el: -14, cp: 34, hp: 25, hy: -0.36, hz: 0.14, fy: 0, fz: 0.6, rz: -0.46, gy: -0.36, kp: -28 }],
    [1.35, 'lin', { el: -22, cp: 42, hp: 30, hy: -0.44, hz: 0.18, gy: -0.4, kp: -34 }],
    [2.25, 'out', { el: -21, cp: 40, hy: -0.42 }],
    [2.6, 'io', { el: -14, cp: 18, hp: 12, hy: -0.28, hz: -0.04, gy: -0.22, kp: -14 }],
    [3, 'io', { el: -16, az: -70, cp: 11, hp: 8, hy: -0.14, cw: -16, hw: -12, gy: -0.12, kp: -8, ...DONE }],
  ),

  // Pedrada: clava, hace palanca con el muslo y lanza por encima del hombro contrario.
  ph1: clip(
    [0, 'lin', { az: -30, el: -34, hy: -0.2, cp: 24, ...DUG }],
    [0.3, 'out', { az: -14, el: -46, cp: 40, hp: 24, hy: -0.42, hz: 0.12, gy: -0.38, reach: 0.5, kp: -34, fz: 0.52 }],
    [0.5, 'io', { az: -22, el: -40, cp: 36, hp: 18, hw: -14, cw: -20, hy: -0.44, hz: -0.04, gy: -0.34 }],
    [0.78, 'io', { az: -58, el: -16, cp: 20, hp: 8, hw: -34, cw: -40, hy: -0.32, hz: -0.12, gy: -0.24, reach: 0.44, kw: 34, kp: -10 }],
    [1, 'in', { az: -4, el: 22, cp: 0, hp: 2, hw: 6, cw: 6, hy: -0.1, hz: 0.1, gy: -0.02, reach: 0.6, kw: 0, kp: 0 }],
    [1.5, 'lin', { az: 24, el: 66, cp: -14, hp: -6, hw: 22, cw: 28, hy: -0.02, hz: 0.12 }],
    [2.2, 'out', { az: 50, el: 92, cp: -18, hw: 30, cw: 40, kw: -26 }],
    [2.6, 'io', { az: 60, el: 66, cp: 0, hp: 4, hw: 20, cw: 24, hy: -0.12, hz: 0, kw: -10 }],
    [3, 'io', { az: 80, el: 34, cp: 8, hp: 8, hw: 12, cw: 16, hy: -0.12, ...DONE }],
  ),
  // Barreno: tres pasos hundiendo la hoja a pisotones; la grieta corre por delante.
  pbarreno: clip(
    [0, 'lin', { az: -14, el: 70, hy: -0.12, ...DUG }],
    [0.4, 'out', { az: -6, el: 128, hy: -0.2, cp: -16, hp: -6, hz: -0.1, reach: 0.5, kp: -4 }],
    [0.72, 'io', { az: 0, el: 162, cp: -32, hp: -10, hy: 0.14, ry: 0.2, rz: -0.36, fy: 0.3, fz: 0.4, reach: 0.56 }],
    [1, 'in', { az: 0, el: -40, cp: 38, hp: 28, hy: -0.44, hz: 0.16, ry: 0, fy: 0, fz: 0.62, rz: -0.48, gy: -0.38, kp: -26 }],
    [1.3, 'lin', { el: -46, cp: 44, hy: -0.5, hz: 0.2 }],
    [1.45, 'out', { el: -38, cp: 38, hy: -0.44, rz: -0.3, ry: 0.22, hz: 0.26 }],
    [1.6, 'in', { el: -50, cp: 48, hy: -0.54, rz: -0.1, ry: 0, hz: 0.3 }],
    [2, 'lin', { el: -50, cp: 46, hy: -0.52 }],
    [2.5, 'io', { el: -30, cp: 26, hp: 16, hy: -0.32, hz: 0, gy: -0.2, kp: -12 }],
    [3, 'io', { el: -18, az: -70, cp: 11, hp: 8, hy: -0.14, cw: -16, hw: -12, gy: -0.12, kp: -8, ...DONE }],
  ),
  // El corazón de la piedra: respira, levanta despacio y deja caer todo el peso una sola vez.
  pcorazon: clip(
    [0, 'lin', { az: -30, el: -10, hy: -0.1, cp: 10, ...DUG }],
    [0.3, 'io', { az: -8, el: -24, hy: -0.16, cp: 24, hp: 10, gy: -0.1, kp: 14 }],
    [0.55, 'io', { az: -4, el: 88, hy: -0.08, cp: 0, hp: 0, gy: 0, reach: 0.46, kp: -6 }],
    [0.86, 'io', { az: 0, el: 160, hy: 0.08, cp: -30, hp: -10, hz: -0.06, reach: 0.56, fz: 0.4, fy: 0.12, kp: -10 }],
    [0.96, 'lin', { el: 168, cp: -34, hy: 0.1 }],
    [1, 'in', { az: 0, el: -24, cp: 40, hp: 30, hy: -0.42, hz: 0.18, fy: 0, fz: 0.62, rz: -0.5, gy: -0.36, kp: -30 }],
    [1.1, 'lin', { el: -32, cp: 48, hp: 34, hy: -0.52, gy: -0.4 }],
    [1.7, 'out', { el: -30, cp: 44, hy: -0.48, kp: 10 }],
    [2, 'io', { el: -30, cp: 40, hy: -0.44 }],
    [3, 'io', { el: -18, az: -40, cp: 12, hp: 8, hy: -0.14, hz: 0, gy: -0.12, kp: 0, ...DONE }],
  ),
  // Zanja: una vuelta entera con la hoja a media altura.
  plh: clip(
    [0, 'lin', { az: -70, el: -14, hy: -0.22, cp: 18, ...DUG }],
    [0.42, 'out', { az: -146, el: -8, hw: -48, cw: -44, cp: 14, hy: -0.34, spin: -24, reach: 0.48, fz: 0.44, kw: 44 }],
    [0.76, 'io', { az: -160, el: -4, hw: -14, cw: -54, hy: -0.32, spin: 2, reach: 0.56, rx: -0.14, rz: -0.12, fz: 0.42 }],
    [1, 'in', { az: -106, el: 0, spin: 74, cw: -30, hw: -4, cp: -2, hz: -0.1, hy: -0.26, rx: -0.08, rz: 0, fy: 0.16, fz: 0.36, kw: 12 }],
    [2, 'lin', { az: -80, el: 4, spin: 400, cw: -12, hw: 0, cp: -7, cr: -6, hz: -0.14, fy: 0.12 }],
    [2.28, 'out', { az: -46, spin: 426, el: 20, hz: 0, cr: -2, fy: 0, fz: 0.46, hy: -0.22, cp: 4 }],
    [2.65, 'io', { az: -36, el: 50, spin: 378, cw: -16, cp: 2, hy: -0.16 }],
    [3, 'io', { az: -34, el: 60, spin: 360, cw: -16, cp: 2, hy: -0.1, ...DONE }],
  ),
  // Sepultura: salta con la Pala detrás y la clava hasta el mango.
  ph3: clip(
    [0, 'lin', { az: -20, el: 78, hy: -0.1, ...DUG }],
    [0.28, 'out', { az: -10, el: 108, hy: -0.4, hp: 14, cp: 16, hz: -0.1, reach: 0.42, kp: -24 }],
    [0.6, 'io', { az: 0, el: 162, cp: -32, hp: -12, hy: 0.42, hz: 0, ry: 0.5, rz: -0.4, fy: 0.58, fz: 0.14, reach: 0.54, kp: 6 }],
    [0.78, 'lin', { el: 172, cp: -38, hy: 0.42 }],
    [1, 'in', { el: -20, cp: 40, hp: 30, hy: -0.42, hz: 0.12, ry: 0, fy: 0, rz: -0.5, fz: 0.6, gy: -0.36, kp: -34 }],
    [1.3, 'lin', { el: -30, cp: 48, hp: 35, hy: -0.52, hz: 0.16, gy: -0.4, kp: -40 }],
    [2.36, 'out', { el: -28, hy: -0.5 }],
    [2.66, 'io', { el: -16, az: -10, cp: 20, hp: 14, hy: -0.32, hz: -0.06, gy: -0.24, kp: -20 }],
    [3, 'io', { el: -18, az: -74, cp: 12, hp: 8, hy: -0.15, cw: -16, hw: -12, gy: -0.14, kp: -8, ...DONE }],
  ),
  // Palada: se hunde y levanta estirándose entero, como quien saca tierra de un pozo.
  plaunch: clip(
    [0, 'lin', { az: -40, el: -34, hy: -0.26, cp: 26, ...DUG }],
    [0.5, 'out', { az: -20, el: -44, hw: -20, cw: -22, hy: -0.44, cp: 38, hp: 20, gy: -0.36, reach: 0.44, kp: -34 }],
    [0.76, 'io', { az: -10, el: -34, hw: 0, cw: -14, hy: -0.34, hp: 12, hz: 0.06 }],
    [1, 'in', { az: 0, el: 14, hw: 4, cw: 0, cp: 2, hp: 2, hy: -0.08, gy: -0.02, reach: 0.58, kp: 0 }],
    [2, 'lin', { az: 6, el: 104, cp: -18, hp: -8, hy: 0.1, ry: 0.08, reach: 0.6, kp: 12, hz: -0.06 }],
    [2.4, 'out', { el: 124, cp: -24, hz: -0.1, hy: 0.04, ry: 0 }],
    [3, 'io', { el: 84, cp: -2, hp: 0, hy: -0.08, hz: 0, kp: 0, ...DONE }],
  ),
  pdodge: clip(
    [0, 'lin', { az: 130, el: -6, hw: 36, cw: 42, hy: -0.3, cp: 20, ...DUG, kw: -36 }],
    [0.5, 'out', { az: 146, el: -2, hw: 32, cw: 54, hy: -0.32, fz: 0.48 }],
    [1, 'in', { az: 48, el: 0, hw: 4, cw: 16, hp: 18, hz: 0.1, reach: 0.58, kw: -8 }],
    [2, 'lin', { az: -94, el: 4, hw: -36, cw: -42, hy: -0.24, fz: 0.56, kw: 34 }],
    [2.3, 'out', { az: -128, el: 0, hx: -0.06, hr: 4 }],
    [3, 'io', { az: -142, el: -8, hw: -20, cw: -22, hx: 0, hr: 0, hz: 0, cp: 10, hp: 8, hy: -0.13, kw: 24, ...DONE }],
  ),
  pcontra: clip(
    [0, 'lin', { az: 70, el: 40, reach: 0.34, hw: 24, cw: 30, hy: -0.18, ...DUG }],
    [0.45, 'out', { az: 140, el: 30, hw: 50, cw: 50, hy: -0.34, spin: 20, reach: 0.44, cp: 6, hz: -0.06, kw: -54 }],
    [0.76, 'io', { az: 140, el: 16, hw: 10, cw: 58, spin: 10, hy: -0.34, fz: 0.52, fy: 0.05, hz: 0.06 }],
    [1, 'in', { az: 50, el: 4, spin: -16, hw: -4, cw: 20, cp: 16, hz: 0.14, reach: 0.6, fy: 0, kw: -8 }],
    [2, 'lin', { az: -104, el: 6, spin: -52, hw: -38, cw: -46, cp: 10, hy: -0.3, fz: 0.58 }],
    [2.35, 'out', { az: -140, el: 14, spin: -40, hx: -0.06, hr: 5 }],
    [3, 'io', { az: -145, el: -8, spin: 0, hw: -20, cw: -20, hx: 0, hr: 0, hz: 0, hy: -0.13, ...DONE }],
  ),

  pa1: clip(
    [0, 'lin', { az: -120, el: 26, hw: -28, cw: -32, hy: 0, two: 1, rx: -0.24, ry: 0.4, rz: -0.32, fx: 0.24, fy: 0.46, fz: 0.2 }],
    [0.5, 'out', { az: -146, el: 34, hw: -44, cw: -48, ry: 0.48, rz: -0.44, fz: 0.32 }],
    [1, 'in', { az: -40, el: 2, hw: 6, cw: -6, cp: 16, hp: 12, reach: 0.58 }],
    [2, 'lin', { az: 84, el: -12, hw: 32, cw: 40, cr: -6, ry: 0.46, rz: 0.02, fz: -0.12 }],
    [2.4, 'out', { az: 118, el: -8, hw: 38, cw: 48 }],
    [3, 'io', { az: 126, el: 20, hw: 26, cw: 30, cp: 6, cr: 0 }],
  ),
  // Tapa: de arriba abajo, con todo el peso encima.
  pa2: clip(
    [0, 'lin', { az: 6, el: 92, two: 1, rx: -0.24, ry: 0.42, rz: -0.34, fx: 0.24, fy: 0.5, fz: 0.2 }],
    [0.36, 'out', { az: 4, el: 118, cp: 8, hp: 8, ry: 0.56, rz: -0.12, fy: 0.62, fz: 0.28, reach: 0.44 }],
    [0.74, 'io', { az: 0, el: 166, cp: -36, hp: -18, hy: 0.08, ry: 0.52, rz: -0.56, fy: 0.58, reach: 0.56 }],
    [1, 'in', { el: -16, cp: 40, hp: 30, ry: 0.26, rz: -0.34, fy: 0.3, fz: 0.4, kp: -28 }],
    [2, 'lin', { el: -60, cp: 52, hp: 38 }],
    [2.4, 'out', { el: -66, cp: 54 }],
    [3, 'io', { el: -30, cp: 18, hp: 12, az: -26, kp: -8 }],
  ),
  prelift: clip(
    [0, 'lin', { az: -30, el: -40, cp: 28, hp: 16, two: 1, rx: -0.24, ry: 0.48, fx: 0.24, fy: 0.54 }],
    [0.55, 'out', { az: -14, el: -62, cp: 38, hp: 22, ry: 0.58, fy: 0.64 }],
    [1, 'in', { az: 0, el: 12, cp: -2, hp: 0, reach: 0.58, ry: 0.4 }],
    [2, 'lin', { el: 112, cp: -24, hp: -12, ry: 0.24, rz: -0.4, fy: 0.32, kp: 14, flip: -30 }],
    [2.4, 'out', { el: 124, flip: -36 }],
    [3, 'io', { el: 84, cp: -4, hp: 4, kp: 0, flip: 0 }],
  ),
  // Clavada: de pie sobre la hoja, como quien hunde la pala con la bota.
  pplunge: clip(
    [0, 'lin', { az: 0, el: 50, cp: -8, two: 1, rx: -0.2, ry: 0.46, fx: 0.2, fy: 0.54 }],
    [0.8, 'out', { az: 0, el: -62, cp: 24, hp: 8, hy: 0.1, ry: 0.42, rz: -0.24, fy: 0.5, fz: 0.18, reach: 0.5, gy: -0.02 }],
    [1, 'in', { el: -82, cp: 32, hp: 14, gy: -0.3, gz: 0.04 }],
    [2, 'lin', { el: -84 }],
  ),
  pland: clip(
    [0, 'lin', { az: 0, el: -74, cp: 44, hp: 28, hy: -0.46, gy: -0.24, ...DUG, kp: -34 }],
    [1, 'lin', {}],
    [2, 'lin', { cp: 48, hy: -0.5 }],
    [2.36, 'out', { cp: 46, hy: -0.48 }],
    [2.65, 'io', { el: -42, cp: 26, hy: -0.34, hz: -0.04, hp: 18, gy: -0.22 }],
    [3, 'io', { el: -18, az: -60, cp: 12, hp: 9, hy: -0.15, hz: 0, cw: -14, gy: -0.14, kp: -8, ...DONE }],
  ),
};
/** Cuánto corre la Pala entre las manos en cada golpe, para llegar más lejos: metros a talla 1. */
export const SLIDE: Readonly<Record<string, number>> = { p1: 0.3, p2: 0.3, p3: 0.36, p4: 0.26, ph1: 0.1, plh: 0.34, ph3: 0.3, plaunch: 0.3, pdodge: 0.3, pcontra: 0.42, pa1: 0.3, pa2: 0.3, prelift: 0.3 };

/** Guardia de manos: puños a la altura de la barba, codos abiertos. Las manos salen de sus hombros. */
const FISTS: Partial<Pose> = {
  two: 0, hy: -0.1, rx: -0.26, rz: -0.26, fx: 0.26, fz: 0.28,
  rhx: 0.1, rhy: -0.1, rhz: 0.32, lhx: -0.1, lhy: -0.08, lhz: 0.38,
};
const AWAY: Partial<Pose> = { rhx: 0.02, rhy: -0.3, rhz: 0.28, lhx: -0.02, lhy: -0.3, lhz: 0.28, hz: 0, hx: 0 };

export const MANOS_CLIPS: Record<string, Clip> = {
  n1: clip(
    [0, 'lin', { ...FISTS, hw: -14, cw: -14, cp: 8, kw: 18 }],
    [0.5, 'out', { hw: -30, cw: -34, hz: -0.06, rhx: -0.06, rhy: -0.14, rhz: 0.04, lhz: 0.42, kw: 44 }],
    [1, 'in', { hw: 18, cw: 30, cp: 12, hz: 0.14, hy: -0.16, rhx: 0.24, rhy: -0.02, rhz: 0.64, lhx: 0, lhy: -0.12, lhz: 0.12, fz: 0.42, rz: -0.4, kw: -34 }],
    [2, 'lin', { hw: 22, cw: 36, hz: 0.17, rhz: 0.66 }],
    [2.5, 'io', { hw: 6, cw: 10, hz: 0.06, rhx: 0.12, rhz: 0.36, kw: -10 }],
    [3, 'io', { ...AWAY, hw: -4, cw: -6, hy: -0.08, kw: 6 }],
  ),
  n2: clip(
    [0, 'lin', { ...FISTS, hw: 16, cw: 18, cp: 8, kw: -20 }],
    [0.5, 'out', { hw: 32, cw: 38, hz: -0.04, lhx: 0.16, lhy: -0.12, lhz: 0.02, rhz: 0.4, kw: -46 }],
    [1, 'in', { hw: -18, cw: -32, cp: 14, hz: 0.14, hy: -0.18, lhx: -0.26, lhy: -0.02, lhz: 0.62, rhx: 0, rhy: -0.14, rhz: 0.12, fz: 0.4, rz: -0.42, kw: 34 }],
    [2, 'lin', { hw: -26, cw: -44, lhx: -0.36, lhz: 0.58, hz: 0.16 }],
    [2.5, 'io', { hw: -8, cw: -12, hz: 0.06, lhx: -0.12, lhz: 0.36, kw: 10 }],
    [3, 'io', { ...AWAY, hw: 4, cw: 6, hy: -0.08, kw: -6 }],
  ),
  // Gancho: el puño da la vuelta por fuera y entra de lado, con la cadera debajo.
  n3: clip(
    [0, 'lin', { ...FISTS, hw: -18, cw: -20, cp: 10, kw: 22 }],
    [0.5, 'out', { hw: -40, cw: -46, hy: -0.2, hz: -0.05, rhx: -0.4, rhy: -0.12, rhz: 0.1, kw: 52, cr: 4 }],
    [1, 'in', { hw: 20, cw: 26, cp: 10, hz: 0.14, hy: -0.18, rhx: 0.12, rhy: 0.02, rhz: 0.62, lhx: 0.02, lhy: -0.16, lhz: 0.1, fz: 0.44, kw: -28, cr: 0 }],
    [2, 'lin', { hw: 42, cw: 56, rhx: 0.46, rhz: 0.4, kw: -50 }],
    [2.4, 'out', { hw: 46, cw: 62, hx: 0.05 }],
    [3, 'io', { ...AWAY, hw: 8, cw: 10, hy: -0.09, kw: -8 }],
  ),
  // Palmada: abre los brazos como quien va a abrazar y junta las manos delante.
  n4: clip(
    [0, 'lin', { ...FISTS, hw: 0, cw: 0, cp: 6 }],
    [0.55, 'out', { cp: -20, hp: -6, hy: -0.04, hz: -0.1, rhx: -0.58, rhy: 0.12, rhz: 0.06, lhx: 0.58, lhy: 0.12, lhz: 0.06, kp: 8, rz: -0.4 }],
    [0.8, 'io', { cp: -24, hz: 0, rhx: -0.6, rhz: 0, lhx: 0.6, lhz: 0, fz: 0.46, fy: 0.06 }],
    [1, 'in', { cp: 20, hp: 16, hy: -0.24, hz: 0.16, rhx: 0.33, rhy: -0.02, rhz: 0.6, lhx: -0.33, lhy: -0.02, lhz: 0.6, fy: 0, fz: 0.52, kp: -16 }],
    [2, 'lin', { cp: 26, hp: 18, hy: -0.28 }],
    [2.4, 'out', { rhx: 0.1, rhz: 0.56, lhx: -0.1, lhz: 0.56, cp: 20 }],
    [3, 'io', { ...AWAY, cp: 8, hp: 7, hy: -0.1, kp: -8 }],
  ),

  nh1: clip(
    [0, 'lin', { ...FISTS, cp: 8 }],
    [0.55, 'out', { cp: -6, hy: -0.2, hz: -0.14, rhx: -0.2, rhy: -0.2, rhz: 0.16, lhx: 0.2, lhy: -0.2, lhz: 0.16 }],
    [1, 'in', { cp: 24, hp: 18, hy: -0.26, hz: 0.18, rhx: 0.08, rhy: -0.12, rhz: 0.64, lhx: -0.08, lhy: -0.12, lhz: 0.64, fz: 0.54, rz: -0.5, kp: -22 }],
    [2, 'lin', { rhx: 0.22, lhx: -0.22, hz: 0.22 }],
    [2.4, 'out', { rhx: 0.28, rhz: 0.52, lhx: -0.28, lhz: 0.52 }],
    [3, 'io', { ...AWAY, cp: 8, hp: 7, hy: -0.1, kp: -8 }],
  ),
  // Lo sube por encima del casco mientras se gira y lo tira con los dos brazos.
  nlanza: clip(
    [0, 'lin', { ...FISTS, cp: 24, hp: 16, hy: -0.28, hz: 0.12, rhx: 0.08, rhy: -0.14, rhz: 0.6, lhx: -0.08, lhy: -0.14, lhz: 0.6, kp: -18 }],
    [0.6, 'io', { cp: -4, hp: -2, hy: 0, hz: -0.02, rhx: 0.02, rhy: 0.54, rhz: 0.2, lhx: -0.02, lhy: 0.54, lhz: 0.2, kp: 0 }],
    [0.84, 'out', { cp: -14, hp: -5, hz: -0.08, rhy: 0.53, rhz: 0.16, lhy: 0.53, lhz: 0.16, rz: -0.44, fy: 0.12, fz: 0.4 }],
    [1, 'in', { cp: 4, hp: 6, hz: 0.1, hy: -0.12, rhy: 0.44, rhz: 0.44, lhy: 0.44, lhz: 0.44, fy: 0, fz: 0.52, kp: -8 }],
    [2, 'lin', { cp: 30, hp: 22, hz: 0.2, hy: -0.26, rhx: 0.08, rhy: 0, rhz: 0.66, lhx: -0.08, lhy: 0, lhz: 0.66, kp: -26 }],
    [2.3, 'out', { cp: 36, rhy: -0.2, lhy: -0.2 }],
    [3, 'io', { ...AWAY, cp: 8, hp: 7, hy: -0.1, kp: -8 }],
  ),
  // Cabezazo: lo sujeta, se echa atrás y le da con la lámpara.
  ncabeza: clip(
    [0, 'lin', { ...FISTS, cp: 16, hp: 12, hy: -0.2, hz: 0.12, rhx: 0.06, rhy: -0.04, rhz: 0.6, lhx: -0.06, lhy: -0.04, lhz: 0.6 }],
    [0.6, 'out', { cp: -28, hp: -10, hz: -0.1, hy: -0.06, kp: 20, rz: -0.42 }],
    [1, 'in', { cp: 34, hp: 24, hz: 0.3, hy: -0.16, kp: 26, rhx: -0.1, rhy: -0.12, rhz: 0.44, lhx: 0.1, lhy: -0.12, lhz: 0.44, fz: 0.56 }],
    [2, 'lin', { cp: 40, hp: 26, hz: 0.33 }],
    [2.4, 'out', { cp: 34 }],
    [3, 'io', { ...AWAY, cp: 8, hp: 7, hy: -0.1, kp: -8 }],
  ),
  nlaunch: clip(
    [0, 'lin', { ...FISTS, cp: 18, hy: -0.2, hw: -14, cw: -18 }],
    [0.55, 'out', { cp: 34, hp: 18, hy: -0.44, hw: -30, cw: -34, rhx: -0.04, rhy: -0.6, rhz: 0.06, lhz: 0.4, kw: 36, kp: -24 }],
    [1, 'in', { cp: 0, hp: 2, hy: -0.12, hz: 0.12, hw: 10, cw: 14, rhx: 0.18, rhy: 0.02, rhz: 0.54, lhx: 0.04, lhy: -0.24, lhz: 0.1, kw: -10, kp: 0 }],
    [2, 'lin', { cp: -20, hp: -8, hy: 0.12, hz: 0.04, hw: 22, cw: 28, ry: 0.1, rhx: 0.16, rhy: 0.62, rhz: 0.26, kp: 14 }],
    [2.4, 'out', { cp: -24, rhy: 0.66, rhz: 0.16 }],
    [3, 'io', { ...AWAY, cp: 4, hp: 4, hw: 0, cw: 0, hy: -0.08, ry: 0, kp: 0 }],
  ),
  // Hombrazo: sale de la carga sin parar.
  ndodge: clip(
    [0, 'lin', { ...FISTS, hw: 44, cw: 30, hp: 22, cp: 14, hy: -0.3, rhx: 0.2, rhy: -0.34, rhz: 0.2, kw: -60 }],
    [1, 'in', { hw: 52, cw: 34, hp: 20, hz: 0.24, hy: -0.28, rz: -0.62, fz: 0.5 }],
    [2, 'lin', { hz: 0.3, cr: 6 }],
    [2.4, 'out', { hw: 36, cw: 24, hy: -0.22, hz: 0.18 }],
    [3, 'io', { ...AWAY, hw: 4, cw: 4, cp: 8, cr: 0, hp: 7, hy: -0.1, kw: -6 }],
  ),
  // Conclusión: las dos palmas a la vez.
  ncontra: clip(
    [0, 'lin', { ...FISTS, cp: 6, hy: -0.18 }],
    [0.6, 'out', { cp: -14, hy: -0.3, hz: -0.16, rhx: -0.04, rhy: -0.22, rhz: 0.02, lhx: 0.04, lhy: -0.22, lhz: 0.02, rz: -0.5, kp: 6 }],
    [1, 'in', { cp: 22, hp: 20, hy: -0.28, hz: 0.26, rhx: 0.16, rhy: 0, rhz: 0.68, lhx: -0.16, lhy: 0, lhz: 0.68, fz: 0.6, rz: -0.62, kp: -22 }],
    [2, 'lin', { hz: 0.32, cp: 26 }],
    [2.4, 'out', { hz: 0.26 }],
    [3, 'io', { ...AWAY, cp: 8, hp: 7, hy: -0.1, rz: -0.24, fz: 0.26, kp: -8 }],
  ),

  na1: clip(
    [0, 'lin', { ...FISTS, hy: 0, ry: 0.4, rz: -0.3, fy: 0.46, fz: 0.2, hw: -14, cw: -16 }],
    [0.5, 'out', { hw: -32, cw: -38, rhx: -0.06, rhy: -0.1, rhz: 0.04, kw: 44 }],
    [1, 'in', { hw: 18, cw: 32, cp: 14, hp: 12, rhx: 0.24, rhy: -0.02, rhz: 0.64, lhx: 0.02, lhy: -0.12, lhz: 0.12, kw: -34 }],
    [2, 'lin', { hw: 24, cw: 38 }],
    [3, 'io', { rhx: 0.1, rhy: -0.2, rhz: 0.32, lhx: -0.08, lhy: -0.14, lhz: 0.32, hw: 6, cw: 8, kw: -8 }],
  ),
  na2: clip(
    [0, 'lin', { ...FISTS, hy: 0, ry: 0.44, rz: -0.12, fy: 0.42, fz: 0.24, hw: 16, cw: 18 }],
    [0.5, 'out', { hw: 34, cw: 40, lhx: 0.16, lhy: -0.1, lhz: 0.02, kw: -46 }],
    [1, 'in', { hw: -18, cw: -34, cp: 14, hp: 12, lhx: -0.26, lhy: -0.02, lhz: 0.62, rhx: 0, rhy: -0.14, rhz: 0.12, kw: 34 }],
    [2, 'lin', { hw: -26, cw: -42 }],
    [3, 'io', { rhx: 0.1, rhy: -0.14, rhz: 0.32, lhx: -0.08, lhy: -0.2, lhz: 0.32, hw: -6, cw: -8, kw: 8 }],
  ),
  na3: clip(
    [0, 'lin', { ...FISTS, hy: 0, ry: 0.42, rz: -0.3, fy: 0.5, fz: 0.2 }],
    [0.7, 'out', { cp: -34, hp: -16, rhx: 0.2, rhy: 0.62, rhz: 0, lhx: -0.2, lhy: 0.62, lhz: 0, rz: -0.5, kp: 10 }],
    [1, 'in', { cp: 32, hp: 24, rhx: 0.3, rhy: 0.04, rhz: 0.62, lhx: -0.3, lhy: 0.04, lhz: 0.62, kp: -22 }],
    [2, 'lin', { cp: 50, hp: 36, rhy: -0.3, rhz: 0.5, lhy: -0.3, lhz: 0.5 }],
    [3, 'io', { cp: 16, hp: 12, rhx: 0.1, rhy: -0.2, rhz: 0.32, lhx: -0.1, lhy: -0.2, lhz: 0.32, kp: -8 }],
  ),
  nrelift: clip(
    [0, 'lin', { ...FISTS, hy: 0, ry: 0.46, fy: 0.54, cp: 24, hp: 12 }],
    [0.55, 'out', { cp: 34, hp: 18, rhx: 0.1, rhy: -0.56, rhz: 0.14, lhx: -0.1, lhy: -0.56, lhz: 0.14 }],
    [1, 'in', { cp: 0, hp: 0, rhx: 0.26, rhy: 0, rhz: 0.58, lhx: -0.26, lhy: 0, lhz: 0.58 }],
    [2, 'lin', { cp: -24, hp: -12, rhy: 0.6, rhz: 0.22, lhy: 0.6, lhz: 0.22, ry: 0.26, fy: 0.34, kp: 14 }],
    [3, 'io', { cp: 0, hp: 2, rhx: 0.08, rhy: -0.1, rhz: 0.34, lhx: -0.08, lhy: -0.1, lhz: 0.34, kp: 0 }],
  ),
  // Martillazo: los puños juntos por encima del casco hasta el suelo.
  nplunge: clip(
    [0, 'lin', { ...FISTS, hy: 0, ry: 0.44, fy: 0.52 }],
    [0.8, 'out', { cp: -30, hp: -12, rhx: 0.28, rhy: 0.62, rhz: 0, lhx: -0.28, lhy: 0.62, lhz: 0, ry: 0.56, rz: -0.26, fy: 0.62, fz: 0.12 }],
    [1, 'in', { cp: 50, hp: 40, rhy: -0.42, rhz: 0.54, lhy: -0.42, lhz: 0.54, kp: -36 }],
    [3, 'lin', {}],
  ),
  nland: clip(
    [0, 'lin', { ...FISTS, cp: 46, hp: 34, hy: -0.5, hz: 0.06, rhx: 0.28, rhy: -0.3, rhz: 0.56, lhx: -0.28, lhy: -0.3, lhz: 0.56, rz: -0.44, fz: 0.46, kp: -40 }],
    [2, 'lin', { hy: -0.53 }],
    [2.4, 'out', { hy: -0.48 }],
    [3, 'io', { ...AWAY, cp: 10, hp: 8, hy: -0.12, rz: -0.26, fz: 0.28, kp: -8 }],
  ),
};
