import { WIDE, clip, type Clip, type Pose } from '../../anim/pose';

/**
 * Meridiana. Cada tajo se lee en este orden: pie, cadera, torso y, la última, la hoja, que tira del cuerpo
 * cuando ya ha pasado. Al final el pie de atrás da un paso para no caerse; en el mismo tramo la simulación
 * adelanta el cuerpo (`carry`), así que el de delante se queda donde estaba.
 * Desde la pulsación algo se mueve en cada tick: lo largo es levantar la hoja, no esperar.
 */
const LOW: Partial<Pose> = { ...WIDE, rx: -0.32, rz: -0.44, fx: 0.25, fz: 0.34 };
/** Mitad del paso con que recupera el equilibrio, y cómo acaba. */
const CATCH: Partial<Pose> = { rz: -0.24, rx: -0.24, ry: 0.13, fz: 0.32 };
const CAUGHT: Partial<Pose> = { rz: -0.22, rx: -0.21, ry: 0, fz: 0.21, fy: 0, fx: 0.2, hx: 0, hz: 0, hr: 0, cr: 0 };
export const SWORD_CLIPS: Record<string, Clip> = {
  // Tajo ascendente: la hoja se arrastra por detrás mientras la cadera ya ha girado, y sube de golpe.
  m1: clip(
    [0, 'lin', { az: -150, el: -28, hw: -20, cw: -22, hy: -0.16, cp: 16, hp: 10, reach: 0.4, gy: -0.3, ...LOW, kw: 30 }],
    [0.42, 'out', { az: -164, el: -36, hw: -40, cw: -44, hy: -0.31, cp: 28, cr: 9, fz: 0.5, fy: 0.08, hz: -0.05, kw: 52 }],
    [0.74, 'io', { az: -150, el: -37, hw: 0, cw: -50, hy: -0.34, fy: 0, fz: 0.58, hz: 0.07, kw: 34 }],
    [1, 'in', { az: -36, el: -8, hw: 16, cw: -10, hy: -0.24, cp: 16, cr: 0, gy: -0.16, reach: 0.56, kw: 2 }],
    [1.3, 'lin', { az: 8, el: 18, hw: 24, cw: 10, hy: -0.16, cp: 6 }],
    [2, 'lin', { az: 60, el: 58, hw: 34, cw: 34, cp: -8, hp: -1, hy: -0.01, gy: 0, rz: -0.42, ry: 0.04, kw: -24, kp: -4 }],
    [2.28, 'out', { az: 94, el: 76, hw: 40, cw: 50, cp: -14, hy: 0.02, hz: 0.05, hx: 0.05, hr: -5 }],
    [2.6, 'io', { az: 118, el: 50, hw: 30, cw: 42, cp: 2, hp: 6, hy: -0.12, ...CATCH }],
    [3, 'io', { az: 128, el: 20, hw: 16, cw: 24, cp: 8, hp: 8, hy: -0.12, ...CAUGHT }],
  ),
  // Barrido: recoge la hoja donde quedó, la deja caer por detrás del hombro y siega con todo el cuerpo.
  m2: clip(
    [0, 'lin', { az: 84, el: 62, hw: 32, cw: 38, cp: -4, hy: -0.04, ...LOW, kw: -36 }],
    [0.42, 'out', { az: 142, el: 34, hw: 50, cw: 50, cp: 4, hy: -0.2, hx: 0.05, reach: 0.44, rz: -0.36, hz: -0.05, kw: -56 }],
    [0.74, 'io', { az: 146, el: 14, hw: 14, cw: 56, cp: 12, hy: -0.3, hx: -0.02, fz: 0.5, kw: -36 }],
    [1, 'in', { az: 54, el: 1, hw: -4, cw: 18, cp: 18, hy: -0.28, hz: 0.06, reach: 0.58, kw: -8, hx: 0 }],
    [1.3, 'lin', { az: -4, hw: -18, cw: -4 }],
    [2, 'lin', { az: -98, el: -4, hw: -38, cw: -42, cp: 18, hy: -0.28, reach: 0.6, kw: 34, fz: 0.52, hx: -0.04 }],
    [2.28, 'out', { az: -140, el: -12, hw: -48, cw: -58, hy: -0.25, hx: -0.08, hr: 6, kw: 48 }],
    [2.6, 'io', { az: -154, el: -20, hw: -38, cw: -46, cp: 14, hy: -0.22, ...CATCH, hx: -0.03 }],
    [3, 'io', { az: -156, el: -24, hw: -24, cw: -22, cp: 10, hy: -0.14, kw: 28, ...CAUGHT }],
  ),
  // Giro completo sobre el pie derecho, con el cuerpo colgado hacia atrás para sujetar la hoja.
  m3: clip(
    [0, 'lin', { az: -152, el: -18, hw: -36, cw: -38, cp: 12, hy: -0.2, ...LOW, kw: 36 }],
    [0.4, 'out', { az: -168, el: -24, hw: -56, cw: -48, hy: -0.33, spin: -24, cr: 8, cp: 20, fz: 0.44, fy: 0.05, hz: 0.04 }],
    [0.72, 'io', { az: -160, el: -18, spin: 4, hw: -18, cw: -54, hy: -0.32, rx: -0.1, rz: -0.12, fx: 0.24, fz: 0.42, fy: 0.02 }],
    [1, 'in', { az: -110, el: -5, spin: 68, cw: -32, hw: -4, hy: -0.24, reach: 0.62, hz: -0.1, cp: -4, cr: 0, rx: -0.05, rz: 0, fy: 0.16, fz: 0.36, kw: 12 }],
    [2, 'lin', { az: -84, el: 8, spin: 352, cw: -14, hw: 0, cp: -9, cr: -8, hz: -0.14, hy: -0.12, fy: 0.14 }],
    [2.3, 'out', { az: -20, el: 50, spin: 380, cw: 6, cp: -2, hz: 0.02, fy: 0.02, fz: 0.52, hy: -0.1, cr: -4 }],
    [2.62, 'io', { az: 2, el: 92, spin: 366, cp: -6, hy: -0.06, ...CATCH }],
    [3, 'io', { az: 3, el: 104, spin: 360, cw: 0, cp: -6, hy: -0.04, ...CAUGHT }],
  ),
  // Remate: se agacha, levanta el mundo y lo deja caer. La hoja se clava y cuesta sacarla.
  m4: clip(
    [0, 'lin', { az: 3, el: 104, hy: -0.04, ...WIDE, cp: -6 }],
    [0.32, 'out', { az: -4, el: 128, hy: -0.26, hz: -0.16, cp: 8, hp: 6, reach: 0.44, rz: -0.48, kp: -14 }],
    [0.66, 'io', { az: 0, el: 160, cp: -28, hp: -11, hy: 0.15, hz: -0.06, fy: 0.3, fz: 0.44, reach: 0.56, kp: 4 }],
    [0.82, 'lin', { el: 170, cp: -34, hp: -4, hy: 0.08, hz: 0.1, fy: 0.16, fz: 0.62 }],
    [1, 'in', { az: 0, el: -18, cp: 38, hp: 27, hy: -0.38, hz: 0.15, fy: 0, fz: 0.66, rz: -0.5, gy: -0.32, kp: -30 }],
    [1.35, 'lin', { el: -27, cp: 46, hp: 31, hy: -0.46, hz: 0.2, gy: -0.36, kp: -36 }],
    [2.2, 'out', { el: -26, cp: 43, hy: -0.43 }],
    // Tira hacia atrás para arrancarla, y el tirón le obliga a dar el paso.
    [2.5, 'io', { el: -20, cp: 20, hp: 14, hy: -0.32, hz: -0.05, gy: -0.24, kp: -20 }],
    [2.75, 'io', { el: -14, az: -26, cp: 14, hp: 10, hy: -0.22, cw: -14, ...CATCH }],
    [3, 'io', { el: -22, az: -84, cp: 12, hp: 9, hy: -0.15, cw: -20, hw: -14, kp: -10, ...CAUGHT }],
  ),

  // La carga se sostiene en 0.5: hoja en alto y atrás, cuerpo enroscado.
  mh1: clip(
    [0, 'lin', { az: -96, el: 26, hw: -24, cw: -26, hy: -0.14, ...LOW }],
    [0.24, 'out', { az: -74, el: 70, hw: -36, cw: -40, hy: -0.32, hz: -0.1, cp: 10, hp: 8, reach: 0.4, kw: 44 }],
    [0.5, 'io', { az: -24, el: 146, cp: -20, hp: -8, hw: -34, cw: -30, hy: -0.18, hz: -0.18, reach: 0.44, rz: -0.56, fz: 0.4, kw: 34 }],
    [0.74, 'io', { az: -10, el: 166, cp: -32, cw: -18, hw: 4, hp: -3, hy: 0.04, hz: 0.04, fy: 0.22, fz: 0.6, kw: 10 }],
    [1, 'in', { az: 0, el: -20, cp: 38, hp: 27, cw: 0, hw: 0, hy: -0.38, hz: 0.16, fy: 0, fz: 0.66, gy: -0.3, reach: 0.54, kp: -30, kw: 0 }],
    [1.35, 'lin', { el: -28, cp: 45, hp: 31, hy: -0.47, hz: 0.2, gy: -0.36, kp: -36 }],
    [2.18, 'out', { el: -26, hy: -0.43 }],
    [2.55, 'io', { el: -18, az: -20, cp: 20, hp: 14, hy: -0.28, hz: -0.03, gy: -0.24, ...CATCH }],
    [3, 'io', { el: -24, az: -90, cp: 13, hp: 9, hy: -0.15, cw: -18, hw: -14, kp: -10, ...CAUGHT }],
  ),
  // Coda: tajo bajo al salir de la esquiva; se queda de espaldas, quieto, y la segunda vuelta llega sola.
  mcoda: clip(
    [0, 'lin', { az: -96, el: 10, hw: -24, cw: -26, hy: -0.2, ...LOW }],
    [0.45, 'out', { az: -140, el: -8, hw: -44, cw: -46, hy: -0.36, hz: -0.1, cp: 14, hp: 8, reach: 0.46, kw: 40 }],
    [1, 'in', { az: -40, el: -4, hw: 10, cw: 16, hy: -0.42, hz: 0.16, cp: 22, hp: 14, reach: 0.6, fz: 0.66, rz: -0.5, kw: -10 }],
    [1.16, 'lin', { az: 96, el: -2, hw: 34, cw: 40, hy: -0.44, hz: 0.18, reach: 0.6 }],
    [1.3, 'out', { az: 124, el: -10, hw: 40, cw: 46, hy: -0.36, cp: 12, hp: 8 }],
    [1.8, 'io', { az: 132, el: -14, hw: 42, cw: 50, hy: -0.3, cp: 8, hp: 6, kp: 14, kw: -20 }],
    [1.87, 'in', { az: 40, el: 6, hw: 0, cw: 0, hy: -0.4, cp: 22, hp: 12, reach: 0.62, kp: -10, kw: 0 }],
    [2, 'lin', { az: -120, el: 2, hw: -40, cw: -44, hy: -0.42, reach: 0.6 }],
    [2.4, 'io', { az: -110, el: -14, cp: 16, hp: 10, hy: -0.26, hw: -20, cw: -26, ...CATCH }],
    [3, 'io', { el: -24, az: -90, cp: 13, hp: 9, hy: -0.15, cw: -18, hw: -14, kp: -10, ...CAUGHT }],
  ),
  mh2: clip(
    [0, 'lin', { az: -60, el: -24, hy: -0.28, cp: 22, ...LOW }],
    [0.4, 'out', { az: -146, el: -20, hw: -52, cw: -46, cp: 18, hy: -0.38, spin: -26, reach: 0.5, fz: 0.46, fy: 0.05, kw: 46 }],
    [0.74, 'io', { az: -168, el: -10, hw: -14, cw: -58, cp: 10, hy: -0.35, spin: 2, reach: 0.58, rx: -0.1, rz: -0.12, fy: 0.02, fz: 0.42 }],
    [1, 'in', { az: -110, el: -2, spin: 78, cw: -34, hw: -4, cp: -4, hz: -0.12, hy: -0.28, rx: -0.05, rz: 0, fy: 0.18, fz: 0.38, kw: 14 }],
    [2, 'lin', { az: -82, el: 0, spin: 405, cw: -12, hw: 0, cp: -9, cr: -8, hz: -0.17, fy: 0.14 }],
    [2.25, 'out', { az: -46, spin: 432, el: 20, hz: 0, cr: -4, fy: 0, fz: 0.5, hy: -0.24, cp: 4 }],
    [2.6, 'io', { az: -30, el: 58, spin: 380, cw: -16, cp: 2, hy: -0.16, ...CATCH }],
    [3, 'io', { az: -26, el: 78, spin: 360, cw: -16, cp: 0, hy: -0.08, ...CAUGHT }],
  ),
  // Salto con toda la hoja detrás. El suelo es lo único que la para.
  mh3: clip(
    [0, 'lin', { az: -24, el: 84, hy: -0.1, ...WIDE }],
    [0.26, 'out', { az: -16, el: 112, hy: -0.42, hp: 16, cp: 18, hz: -0.12, reach: 0.44, rz: -0.48, kp: -26 }],
    [0.6, 'io', { az: 0, el: 168, cp: -34, hp: -14, hy: 0.5, hz: 0, ry: 0.6, rz: -0.46, fy: 0.72, fz: 0.1, reach: 0.56, kp: 6 }],
    [0.78, 'lin', { el: 179, cp: -40, hy: 0.5 }],
    [1, 'in', { el: -22, cp: 42, hp: 32, hy: -0.44, ry: 0, fy: 0, rz: -0.56, fz: 0.66, gy: -0.34, kp: -36 }],
    [1.3, 'lin', { el: -30, cp: 50, hp: 37, hy: -0.54, hz: 0.2, gy: -0.38, kp: -42 }],
    [2.36, 'out', { el: -28, hy: -0.52 }],
    [2.66, 'io', { el: -20, az: -10, cp: 22, hp: 16, hy: -0.36, hz: -0.08, gy: -0.26, kp: -24 }],
    [3, 'io', { el: -22, az: -84, cp: 14, hp: 9, hy: -0.16, cw: -18, hw: -14, kp: -10, ...CAUGHT }],
  ),
  // Estocada: la cadera arranca, el cuerpo entero va detrás de la punta.
  mlh: clip(
    [0, 'lin', { az: 62, el: 34, ...LOW }],
    [0.4, 'out', { az: 20, el: 14, reach: 0.18, hw: -36, cw: -22, hz: -0.2, hy: -0.26, gx: -0.16, cp: 4, kw: 40, rz: -0.56 }],
    [0.76, 'io', { az: -8, el: 1, reach: 0.12, hw: -20, cw: -44, hz: -0.1, hy: -0.34, gx: -0.2, cp: 10, fz: 0.5, fy: 0.06, kw: 50, rz: -0.66 }],
    [1, 'in', { az: 0, el: 0, reach: 0.62, hw: 16, cw: 24, hz: 0.24, hp: 28, cp: 14, gx: 0, kw: -24, rz: -0.76, fz: 0.6, fy: 0, hy: -0.33 }],
    [2, 'lin', { reach: 0.68, hz: 0.33, hy: -0.38, el: -4 }],
    [2.3, 'out', { reach: 0.62, hz: 0.28, el: -12 }],
    [2.65, 'io', { reach: 0.5, az: -26, el: -18, hp: 14, cw: -6, hw: 0, hy: -0.24, kw: 0, ...CATCH, hz: 0.06 }],
    [3, 'io', { reach: 0.44, hp: 9, cw: -14, az: -70, el: -20, hy: -0.15, ...CAUGHT }],
  ),
  mllh: clip(
    [0, 'lin', { az: -124, el: -10, hy: -0.22, ...LOW }],
    [0.4, 'out', { az: -160, el: -16, cw: -46, hw: -50, spin: -34, reach: 0.52, hy: -0.38, cp: 16, fy: 0.05, kw: 44 }],
    [0.74, 'io', { az: -166, el: -8, cw: -54, hw: -14, spin: -4, reach: 0.6, hy: -0.34, rx: -0.1, rz: -0.1, fy: 0.02 }],
    [1, 'in', { az: -98, el: -2, spin: 62, cw: -22, hw: 0, cr: -8, cp: -6, hz: -0.12, hy: -0.28, rx: -0.05, rz: 0, fy: 0.16, fz: 0.36, kw: 10 }],
    [2, 'lin', { az: -84, el: 6, spin: 1090, cw: -14, cp: -10, hz: -0.17 }],
    [2.24, 'out', { az: -30, el: 30, spin: 1118, cr: 0, hz: 0.02, fy: 0, fz: 0.5, cp: 4, hy: -0.26 }],
    [2.6, 'io', { az: -12, el: 66, spin: 1092, cp: 2, hy: -0.18, ...CATCH }],
    [3, 'io', { az: -10, el: 84, spin: 1080, cw: 0, cp: 0, hy: -0.08, ...CAUGHT }],
  ),

  // Alza con las piernas: se hunde bajo la hoja y la levanta estirándose entero.
  mlaunch: clip(
    [0, 'lin', { az: -70, el: -30, hy: -0.28, cp: 26, ...LOW }],
    [0.5, 'out', { az: -36, el: -42, hw: -32, cw: -30, hy: -0.46, cp: 36, hp: 20, gy: -0.36, reach: 0.44, kp: -36, rz: -0.36 }],
    [0.76, 'io', { az: -22, el: -36, hw: -4, cw: -26, hy: -0.36, hp: 12, hz: 0.05 }],
    [1, 'in', { az: -5, el: 20, hw: 4, cw: 0, cp: 2, hp: 2, hy: -0.06, gy: 0, reach: 0.56, kp: 0 }],
    [2, 'lin', { az: 4, el: 112, cp: -20, hp: -8, hy: 0.12, ry: 0.1, reach: 0.6, kp: 12, hz: -0.06 }],
    [2.35, 'out', { el: 136, cp: -26, hz: -0.1, hy: 0.06, ry: 0 }],
    [2.65, 'io', { el: 126, cp: -14, hz: -0.02, hy: -0.12, rz: -0.52, ry: 0.06 }],
    [3, 'io', { el: 102, cp: -4, hp: 0, hy: -0.06, ry: 0, hz: 0, kp: 0 }],
  ),
  mdodge: clip(
    [0, 'lin', { az: 146, el: -10, hw: 40, cw: 44, hy: -0.32, cp: 22, ...LOW, kw: -40 }],
    [0.5, 'out', { az: 166, el: -8, hw: 34, cw: 60, hy: -0.36, fz: 0.5, fy: 0.05 }],
    [1, 'in', { az: 60, el: 0, hw: 4, cw: 22, hp: 20, hz: 0.12, reach: 0.58, kw: -8, fy: 0 }],
    [1.3, 'lin', { az: 0, hw: -10, cw: 2 }],
    [2, 'lin', { az: -104, el: 6, hw: -40, cw: -44, hy: -0.26, fz: 0.62, kw: 38 }],
    [2.28, 'out', { az: -142, el: 0, hx: -0.07, hr: 5 }],
    [2.62, 'io', { az: -154, el: -16, hw: -34, cw: -36, cp: 14, hp: 12, hy: -0.22, ...CATCH }],
    [3, 'io', { az: -155, el: -22, hw: -22, cw: -22, cp: 10, hp: 8, hy: -0.13, kw: 28, ...CAUGHT }],
  ),
  mcontra: clip(
    [0, 'lin', { az: 96, el: 24, reach: 0.36, hw: 26, cw: 32, hy: -0.18, ...LOW }],
    [0.45, 'out', { az: 158, el: 34, hw: 54, cw: 52, hy: -0.36, spin: 22, reach: 0.44, cp: 6, hz: -0.06, kw: -60 }],
    [0.75, 'io', { az: 156, el: 18, hw: 10, cw: 62, spin: 10, hy: -0.36, fz: 0.56, fy: 0.05, hz: 0.06 }],
    [1, 'in', { az: 62, el: 4, spin: -20, hw: -4, cw: 24, cp: 18, hz: 0.16, reach: 0.62, fy: 0, kw: -10 }],
    [1.3, 'lin', { az: 6, spin: -30, hw: -16, cw: 0 }],
    [2, 'lin', { az: -110, el: 8, spin: -60, hw: -40, cw: -50, cp: 10, hy: -0.32, fz: 0.64 }],
    [2.35, 'out', { az: -152, el: 18, spin: -48, hx: -0.08, hr: 6 }],
    [2.66, 'io', { az: -156, el: -4, spin: -16, hw: -30, cw: -34, hy: -0.22, ...CATCH }],
    [3, 'io', { az: -155, el: -18, spin: 0, hw: -20, cw: -20, hy: -0.13, ...CAUGHT }],
  ),
  // Relevo desde el saxofón: la hoja sale de la espalda por encima del hombro y cae en diagonal.
  mrel: clip(
    [0, 'lin', { az: -150, el: 118, hw: -26, cw: -32, cp: -8, hy: -0.04, reach: 0.42, ...WIDE }],
    [0.36, 'out', { az: -138, el: 128, hw: -42, cw: -44, cp: 2, hy: -0.24, hz: -0.08, kw: 40 }],
    [0.7, 'io', { az: -118, el: 146, hw: -18, cw: -50, cp: -20, hy: 0.12, fy: 0.28, fz: 0.52, hz: 0.06 }],
    [1, 'in', { az: -28, el: 14, hw: 10, cw: 2, cp: 24, hp: 20, hy: -0.27, fy: 0, fz: 0.6, hz: 0.17, reach: 0.6, gy: -0.2, kw: 0 }],
    [1.3, 'lin', { az: 6, el: 4, hw: 18, cw: 14 }],
    [2, 'lin', { az: 74, el: -18, hw: 34, cw: 42, cp: 28, hy: -0.38, fz: 0.62, kw: -30 }],
    [2.3, 'out', { az: 108, el: -14, hw: 42, cw: 54, hx: 0.07, hr: -5 }],
    [2.64, 'io', { az: 126, el: -8, hw: 36, cw: 44, cp: 16, hp: 12, hy: -0.24, ...CATCH }],
    [3, 'io', { az: 134, el: -6, hw: 24, cw: 30, cp: 10, hp: 8, hy: -0.14, ...CAUGHT }],
  ),

  // En el aire no hay suelo del que tirar: las piernas hacen de contrapeso.
  ma1: clip(
    [0, 'lin', { az: -134, el: 32, hw: -30, cw: -34, hy: 0, ry: 0.4, rz: -0.36, fy: 0.5, fz: 0.2 }],
    [0.45, 'out', { az: -156, el: 40, hw: -46, cw: -50, ry: 0.5, rz: -0.52, fz: 0.34 }],
    [0.75, 'io', { az: -146, el: 30, hw: -8, cw: -54, fz: 0.04, rz: -0.2 }],
    [1, 'in', { az: -44, el: 4, hw: 6, cw: -8, cp: 16, hp: 14, reach: 0.56 }],
    [1.3, 'lin', { az: 6, el: -2, hw: 16, cw: 12 }],
    [2, 'lin', { az: 92, el: -14, hw: 34, cw: 42, cr: -8, ry: 0.5, rz: 0.04, fz: -0.16 }],
    [2.4, 'out', { az: 132, el: -10, hw: 40, cw: 50 }],
    [3, 'io', { az: 148, el: -4, hw: 34, cw: 38, cp: 8, cr: 0 }],
  ),
  ma2: clip(
    [0, 'lin', { az: 146, el: -4, hw: 38, cw: 42, ry: 0.5, rz: -0.24, fy: 0.42, fz: 0.24 }],
    [0.45, 'out', { az: 168, el: -12, hw: 52, cw: 50, spin: 30, cp: 14, ry: 0.6, rz: -0.1 }],
    [0.75, 'io', { az: 160, el: -8, hw: 16, cw: 58, spin: 8 }],
    [1, 'in', { az: 104, el: -4, spin: -64, cw: 26, hw: 0, hp: 26, reach: 0.62, rz: -0.5, fz: 0.4 }],
    [2, 'lin', { az: 80, el: 8, spin: -350, cw: 10, hp: 20, cp: 0 }],
    [2.4, 'out', { az: 40, el: 50, spin: -372 }],
    [3, 'io', { az: 10, el: 96, spin: -360, cw: 0, hp: 6, cp: -6 }],
  ),
  ma3: clip(
    [0, 'lin', { az: 6, el: 104, ry: 0.42, rz: -0.36, fy: 0.5, fz: 0.2 }],
    [0.34, 'out', { az: 4, el: 126, cp: 10, hp: 10, ry: 0.62, rz: -0.1, fy: 0.72, fz: 0.3, reach: 0.44 }],
    [0.72, 'io', { az: 0, el: 174, cp: -40, hp: -20, hy: 0.08, ry: 0.6, rz: -0.66, fy: 0.66, reach: 0.56 }],
    [1, 'in', { el: -26, cp: 44, hp: 34, ry: 0.24, rz: -0.36, fy: 0.3, fz: 0.44, kp: -30 }],
    [2, 'lin', { el: -66, cp: 56, hp: 42 }],
    [2.4, 'out', { el: -72, cp: 58 }],
    [3, 'io', { el: -40, cp: 20, hp: 14, az: -30, kp: -8 }],
  ),
  mrelift: clip(
    [0, 'lin', { az: -40, el: -46, cp: 28, hp: 16, ry: 0.5, fy: 0.6 }],
    [0.55, 'out', { az: -20, el: -72, cp: 40, hp: 24, ry: 0.66, fy: 0.74 }],
    [1, 'in', { az: 0, el: 16, cp: -4, hp: 0, reach: 0.58, ry: 0.4 }],
    [2, 'lin', { el: 124, cp: -26, hp: -14, ry: 0.2, rz: -0.44, fy: 0.3, kp: 14, flip: -40 }],
    [2.4, 'out', { el: 138, flip: -46 }],
    [3, 'io', { el: 96, cp: -6, hp: 4, kp: 0, flip: 0 }],
  ),
  marel: clip(
    [0, 'lin', { az: -150, el: 108, cp: -10, ry: 0.5, rz: -0.4, fy: 0.5, fz: 0.2, hw: -26, cw: -34 }],
    [0.5, 'out', { az: -126, el: 144, cp: -26, hw: -44, cw: -46, ry: 0.62 }],
    [0.76, 'io', { az: -112, el: 134, hw: -8, cw: -52 }],
    [1, 'in', { az: -40, el: 18, cp: 22, hp: 20, hw: 8, cw: -4, reach: 0.6 }],
    [1.3, 'lin', { az: 4, el: 0, hw: 16, cw: 12 }],
    [2, 'lin', { az: 96, el: -40, cp: 30, hw: 34, cw: 44, cr: -10 }],
    [2.4, 'out', { az: 126, el: -34, cw: 52 }],
    [3, 'io', { az: 140, el: -10, cp: 8, hp: 8, hw: 34, cw: 34, cr: 0 }],
  ),
  // En vertical, con los pies sobre la guarda: la aguja cae sola.
  mplunge: clip(
    [0, 'lin', { az: 0, el: 60, cp: -10, ry: 0.5, fy: 0.6 }],
    [0.8, 'out', { az: 0, el: -60, cp: 26, hp: 10, hy: 0.1, ry: 0.5, rz: -0.3, fy: 0.62, fz: 0.1, reach: 0.5, gy: 0.02 }],
    [1, 'in', { el: -84, cp: 36, hp: 16, gy: -0.02, gz: 0.02 }],
    [2, 'lin', { el: -86 }],
  ),
  mland: clip(
    [0, 'lin', { az: 0, el: -76, cp: 50, hp: 32, hy: -0.52, hz: 0, gy: -0.22, rx: -0.3, rz: -0.36, fx: 0.3, fz: 0.32, kp: -40 }],
    [1, 'lin', {}],
    [2, 'lin', { cp: 54, hy: -0.56 }],
    [2.36, 'out', { cp: 52, hy: -0.54 }],
    [2.62, 'io', { el: -48, cp: 30, hy: -0.4, hz: -0.05, hp: 20 }],
    [3, 'io', { el: -24, az: -64, cp: 14, hp: 10, hy: -0.17, cw: -16, kp: -10, ...CAUGHT }],
  ),
};

/** Toca: saxofón en la boca y las dos manos en las llaves. */
const PLAY: Partial<Pose> = { horn: 2, gripR: 1, gripL: 1, two: 0, rx: -0.16, rz: -0.2, fx: 0.16, fz: 0.2, hy: -0.06, kw: 0, kp: 0, hw: 0, cw: 0, hp: 2, cp: 2 };
/** Inspira: el pecho sube y los hombros van atrás. */
const BREATH: Partial<Pose> = { cp: -9, hy: 0.0, kp: 4 };

/**
 * Vigilia. El cuerpo toca la nota: inspira, y en el contacto suelta el aire. Arqueado en las agudas,
 * encogido sobre el instrumento en las graves. La boquilla siempre está en la boca: solo se decide
 * cómo se inclina el saxofón.
 */
export const HORN_CLIPS: Record<string, Clip> = {
  v1: clip(
    [0, 'lin', { ...PLAY, cw: -8 }],
    [0.55, 'out', { ...BREATH, cw: -16, hpit: -6, hrol: 4 }],
    [1, 'in', { cp: 11, hp: 7, cw: 10, hw: 6, hy: -0.12, hpit: 10, hrol: -4, fz: 0.32, kp: -4 }],
    [2, 'lin', { cp: 9, hpit: 14 }],
    [3, 'io', { cp: 3, hp: 3, cw: 4, hpit: 4, hrol: 0, hy: -0.07 }],
  ),
  v2: clip(
    [0, 'lin', { ...PLAY, cw: 8, hpit: 4 }],
    [0.55, 'out', { ...BREATH, cw: 18, hw: 6, hpit: -4, hrol: -5 }],
    [1, 'in', { cp: 7, hp: 5, cw: -12, hw: -8, hy: -0.08, hpit: 16, hrol: 5, rz: -0.28, kp: 0 }],
    [2, 'lin', { cp: 4, hpit: 20 }],
    [3, 'io', { cp: 2, hp: 2, cw: -4, hpit: 8, hrol: 0 }],
  ),
  // La aguda: se arquea hacia atrás y levanta la campana.
  v3: clip(
    [0, 'lin', { ...PLAY, cw: -4, hpit: 8 }],
    [0.5, 'out', { cp: 10, hp: 6, hy: -0.12, hpit: -6, kp: -4 }],
    [1, 'in', { cp: -17, hp: -9, hy: 0.03, hz: 0.09, hpit: 34, kp: 8, ry: 0.07, fz: 0.3, cw: 4 }],
    [2, 'lin', { cp: -21, hp: -11, hpit: 42, hrol: 4 }],
    [3, 'io', { cp: -2, hp: 0, hz: 0, hpit: 12, ry: 0, hrol: 0, hy: -0.05, kp: 0 }],
  ),
  // La grave: carga atrás y se dobla entero sobre el instrumento.
  v4: clip(
    [0, 'lin', { ...PLAY, hpit: 10 }],
    [0.6, 'out', { cp: -14, hp: -6, hy: 0.05, hz: -0.06, hpit: 20, kp: 6, cw: -14, hw: -8 }],
    [1, 'in', { cp: 25, hp: 16, hy: -0.27, hz: 0.06, hpit: -2, kp: -8, cw: 10, hw: 8, fz: 0.46, rz: -0.36, rx: -0.24, fx: 0.24 }],
    [2, 'lin', { cp: 30, hp: 19, hy: -0.32, hpit: 0, cw: 0, hw: 0 }],
    [2.3, 'out', { cp: 28 }],
    [3, 'io', { cp: 5, hp: 4, hy: -0.08, hz: 0, hpit: 0, kp: 0, cw: 0, hw: 0 }],
  ),
  vsoplo: clip(
    [0, 'lin', { ...PLAY, hw: -14, cw: -14, hz: -0.06, ...BREATH }],
    [0.55, 'out', { cp: -14, hz: -0.1, hpit: 6, hw: -20, cw: -18 }],
    [1, 'in', { cp: 19, hp: 13, hz: 0.18, hy: -0.18, hpit: 22, hw: 10, cw: 12, fz: 0.52, rz: -0.32, kp: -4 }],
    [2, 'lin', { cp: 22, hz: 0.2, hpit: 26 }],
    [3, 'io', { cp: 4, hp: 4, hz: 0, hy: -0.08, hpit: 6, hw: 0, cw: 0, kp: 0 }],
  ),

  vh1: clip(
    [0, 'lin', { ...PLAY }],
    [0.6, 'out', { cp: -17, hp: -8, hy: 0.07, hpit: 24, kp: 8, ry: 0.05, fy: 0.05 }],
    [1, 'in', { cp: 27, hp: 18, hy: -0.35, hpit: -10, kp: -8, rx: -0.3, fx: 0.3, rz: -0.24, fz: 0.3, ry: 0, fy: 0 }],
    [2, 'lin', { cp: 32, hp: 20, hy: -0.39, hrol: 5, cr: 4 }],
    [2.4, 'out', { cp: 28, hrol: -3, cr: -3 }],
    [3, 'io', { cp: 5, hp: 4, hy: -0.08, hpit: 0, kp: 0, hrol: 0, cr: 0 }],
  ),
  vh2: clip(
    [0, 'lin', { ...PLAY, cp: 20, hy: -0.26 }],
    [0.6, 'out', { cp: -26, hp: -13, hy: 0.12, hpit: 46, kp: 12, ry: 0.2, rz: -0.4, fz: 0.24, spin: -30 }],
    [1, 'in', { cp: 32, hp: 22, hy: -0.42, hpit: -10, kp: -10, ry: 0, rx: -0.34, fx: 0.34, rz: -0.34, fz: 0.36, spin: 360 }],
    [2, 'lin', { cp: 36, hp: 25, hy: -0.46, cr: 5, hrol: 6 }],
    [2.45, 'out', { cp: 33, cr: -4, hrol: -4 }],
    [3, 'io', { cp: 5, hp: 4, hy: -0.08, hpit: 0, kp: 0, cr: 0, hrol: 0 }],
  ),
  // Sostenida: el cuerpo oscila por encima de esta postura (lo pone `YugenRig`).
  vlarga: clip(
    [0, 'lin', { ...PLAY, cp: 8, hy: -0.12 }],
    [0.6, 'out', { ...BREATH, hpit: 8 }],
    [1, 'out', { cp: 3, hp: 5, hy: -0.15, hpit: 26, hz: 0.04, rx: -0.22, fx: 0.22, rz: -0.36, fz: 0.4, kp: -2 }],
    [2, 'lin', {}],
    [2.4, 'out', { cp: 14, hp: 9, hpit: 10, hy: -0.18 }],
    [3, 'io', { cp: 3, hp: 3, hpit: 0, hz: 0, hy: -0.07 }],
  ),
  // El último compás: respira, toca despacio, y sostiene la nota que faltaba mirando a quien escucha.
  vultimo: clip(
    [0, 'lin', { ...PLAY, cp: 6, hy: -0.06 }],
    [0.7, 'io', { ...BREATH, cp: -8, hp: -3, hpit: -4, hy: -0.02 }],
    [1, 'io', { cp: 8, hp: 6, hpit: 8, hy: -0.12, rx: -0.2, fx: 0.18 }],
    [1.18, 'io', { cp: 2, hp: 2, hpit: 16, hy: -0.08, cw: 9, hw: 5 }],
    [1.36, 'io', { cp: 10, hp: 6, hpit: 6, hy: -0.14, cw: -8, hw: -5 }],
    [1.52, 'io', { cp: 0, hp: 1, hpit: 20, hy: -0.06, cw: 6, hw: 3 }],
    [1.62, 'io', { ...BREATH, cp: -10, hp: -4, hpit: 0, hy: 0, cw: 0, hw: 0 }],
    [1.7, 'io', { cp: -4, hp: 0, hpit: 26, hy: -0.04, kp: -14 }],
    [2, 'lin', { cp: -7, hpit: 30, hy: -0.02, kp: -18 }],
    [3, 'io', { cp: 3, hp: 3, hpit: 0, hz: 0, hy: -0.07, kp: 0 }],
  ),
  // Glosa: una sola frase recta, a fondo.
  vlh: clip(
    [0, 'lin', { ...PLAY, hw: -20, cw: -20 }],
    [0.6, 'out', { ...BREATH, cp: -13, hw: -34, cw: -30, hz: -0.1, kw: 30, hpit: 6 }],
    [1, 'in', { cp: 13, hp: 12, hw: 14, cw: 14, hz: 0.2, hy: -0.22, hpit: 24, kw: -6, kp: -4, fz: 0.62, rz: -0.44 }],
    [2, 'lin', { hz: 0.24, hpit: 27 }],
    [3, 'io', { cp: 4, hp: 4, hw: 0, cw: 0, hz: 0, hy: -0.08, hpit: 4, kw: 0, kp: 0 }],
  ),
  // Trémolo: tres golpes de fuelle, de lado a lado.
  vllh: clip(
    [0, 'lin', { ...PLAY }],
    [0.6, 'out', { ...BREATH, cw: -22, hpit: 4 }],
    [1, 'in', { cp: 14, hp: 8, cw: -14, hpit: 14, hy: -0.14, kp: -4 }],
    [1.18, 'out', { cp: -4, cw: 12, hpit: 12 }],
    [1.36, 'in', { cp: 14, cw: 18, hpit: 18 }],
    [1.6, 'out', { cp: -16, hp: -6, cw: 0, hpit: 34, hy: 0.04, ry: 0.06, kp: 6 }],
    [1.76, 'in', { cp: 22, hp: 14, hpit: 6, hy: -0.28, ry: 0, fz: 0.44, rz: -0.34, kp: -6 }],
    [2.2, 'lin', { cp: 26 }],
    [3, 'io', { cp: 4, hp: 4, hpit: 2, hy: -0.08, cw: 0, kp: 0 }],
  ),

  // Escala: empieza encogido y sube con ella hasta quedar de puntillas.
  vlaunch: clip(
    [0, 'lin', { ...PLAY, cp: 24, hp: 14, hy: -0.32, hpit: -10, kp: -8 }],
    [0.45, 'out', { cp: 30, hp: 18, hy: -0.42, hpit: -14 }],
    [1, 'in', { cp: -4, hp: -2, hy: -0.04, hpit: 26, kp: 6, spin: 110 }],
    [2, 'lin', { cp: -25, hp: -12, hy: 0.13, hz: 0.08, hpit: 56, kp: 12, ry: 0.14, fy: 0.1, spin: 350 }],
    [2.3, 'out', { cp: -27, hpit: 60, spin: 360 }],
    [3, 'io', { cp: 0, hp: 0, hy: -0.05, hz: 0, hpit: 10, kp: 0, ry: 0, fy: 0 }],
  ),
  vdodge: clip(
    [0, 'lin', { ...PLAY, spin: -160, hy: -0.22, cp: 14 }],
    [0.6, 'out', { spin: -40, ...BREATH, hy: -0.12 }],
    [1, 'in', { spin: 0, cp: 9, hp: 8, hpit: 18, hy: -0.18, hz: -0.06, rz: -0.44, fz: 0.36 }],
    [2, 'lin', { cp: 6, hpit: 22, cw: -8 }],
    [3, 'io', { cp: 3, hp: 3, hpit: 4, hz: 0, hy: -0.07, cw: 0 }],
  ),
  vcontra: clip(
    [0, 'lin', { ...PLAY, hw: -30, cw: -30, hy: -0.12 }],
    [0.6, 'out', { cp: -22, hp: -12, hy: 0.08, hpit: 40, hw: -40, cw: -36, kp: 10 }],
    [1, 'in', { cp: -14, hp: -8, hy: -0.08, hpit: 46, hw: 0, cw: 0, spin: 360, rx: -0.32, fx: 0.32, kp: 10, hz: 0.06 }],
    [2, 'lin', { cp: -23, hp: -13, hpit: 58, ry: 0.06 }],
    [2.4, 'out', { cp: -21 }],
    [3, 'io', { cp: 2, hp: 2, hy: -0.07, hz: 0, hpit: 6, kp: 0, ry: 0 }],
  ),
  // Relevo desde el espadón: el giro que lo guarda es el que levanta el saxofón.
  vrel: clip(
    [0, 'lin', { ...PLAY, horn: 1, spin: -230, hy: -0.16, hw: 20, cw: 20 }],
    [0.6, 'out', { horn: 2, spin: -60, ...BREATH, hw: 8, cw: 14 }],
    [1, 'in', { spin: 0, cp: 14, hp: 10, hw: -4, cw: -8, hy: -0.2, hpit: 16, hz: -0.04, rz: -0.44, fz: 0.36, kp: -4 }],
    [2, 'lin', { cp: 6, cw: 14, hpit: 24 }],
    [3, 'io', { cp: 3, hp: 3, hw: 0, cw: 0, hz: 0, hpit: 4, hy: -0.07, kp: 0 }],
  ),

  va1: clip(
    [0, 'lin', { ...PLAY, ry: 0.42, rz: -0.34, fy: 0.54, fz: 0.18, hp: 10 }],
    [0.5, 'out', { cp: -13, hp: 2, hpit: 26, kp: 6 }],
    [1, 'in', { cp: 19, hp: 20, hpit: -4, cw: 10, kp: -10, ry: 0.5, rz: -0.5 }],
    [2, 'lin', { cp: 22, hpit: -8, cw: 14 }],
    [3, 'io', { cp: 6, hp: 10, hpit: 4, cw: 0, kp: 0 }],
  ),
  va2: clip(
    [0, 'lin', { ...PLAY, ry: 0.5, rz: -0.36, fy: 0.42, fz: 0.24, hp: 12 }],
    [0.6, 'out', { cp: -8, hp: 4, cw: -20, hpit: 22, kp: 4 }],
    [1, 'in', { cp: 17, hp: 18, cw: -14, hpit: 0, kp: -8 }],
    [1.45, 'io', { cp: -6, hp: 6, cw: 16, hpit: 20, spin: 90 }],
    [1.7, 'in', { cp: 19, hp: 20, cw: 12, hpit: 0, spin: 250 }],
    [2.2, 'lin', { spin: 350, cp: 12, cw: 0 }],
    [3, 'io', { spin: 360, cp: 6, hp: 10, hpit: 4, kp: 0 }],
  ),
  va3: clip(
    [0, 'lin', { ...PLAY, ry: 0.42, rz: -0.4, fy: 0.5, fz: 0.2 }],
    [0.65, 'out', { cp: -32, hp: -18, hpit: 58, kp: 14, ry: 0.5, rz: -0.62, fy: 0.62, fz: -0.1 }],
    [1, 'in', { cp: 32, hp: 32, hpit: -12, kp: -16, ry: 0.42, rz: -0.36, fy: 0.42, fz: 0.36 }],
    [2, 'lin', { cp: 36, hp: 36, hpit: -16 }],
    [3, 'io', { cp: 8, hp: 10, hpit: 2, kp: 0 }],
  ),
  vrelift: clip(
    [0, 'lin', { ...PLAY, cp: 26, hp: 20, ry: 0.5, fy: 0.6, hpit: -10 }],
    [0.5, 'out', { cp: 32, hp: 24, hpit: -14 }],
    [1, 'in', { cp: -6, hp: -2, hpit: 34, kp: 8, spin: 90 }],
    [2, 'lin', { cp: -25, hp: -14, hpit: 54, kp: 12, ry: 0.2, rz: -0.4, fy: 0.3, spin: 340 }],
    [3, 'io', { cp: 0, hp: 4, hpit: 10, kp: 0, spin: 360 }],
  ),
  vpica: clip(
    [0, 'lin', { ...PLAY, ry: 0.42, fy: 0.5, hp: 4 }],
    [0.65, 'out', { cp: -27, hp: -12, hpit: 42, kp: 10, ry: 0.62, rz: -0.5, fy: 0.7, fz: 0 }],
    [1, 'in', { cp: 34, hp: 30, hpit: -22, kp: -16, ry: 0.36, rz: -0.26, fy: 0.4, fz: 0.3 }],
    [2, 'lin', { cp: 38, hp: 33, hrol: 6 }],
    [3, 'io', { cp: 8, hp: 10, hpit: 0, kp: 0, hrol: 0 }],
  ),
  varel: clip(
    [0, 'lin', { ...PLAY, horn: 1.2, spin: -200, ry: 0.5, rz: -0.3, fy: 0.5, fz: 0.2 }],
    [0.5, 'out', { horn: 2, spin: -40, cp: -13, hpit: 26 }],
    [1, 'in', { spin: 120, cp: 13, hp: 18, hpit: 6, kp: -6 }],
    [2, 'lin', { spin: 350, cp: 8, hpit: 18 }],
    [3, 'io', { spin: 360, cp: 6, hp: 10, hpit: 4, kp: 0 }],
  ),
};

/** Frase de presentación, en segundos: tres respiraciones con el cuerpo detrás de cada una. */
export const GREETING: readonly (readonly [number, Partial<Pose>])[] = [
  [0, { ...PLAY, horn: 1 }],
  [0.42, { ...PLAY, ...BREATH, horn: 2, cw: -10, hpit: 0 }],
  [0.66, { ...PLAY, horn: 2, cp: 9, hp: 6, cw: 8, hy: -0.12, hpit: 10, kp: -3 }],
  [1.35, { ...PLAY, horn: 2, cp: 2, hp: 3, cw: -8, hw: -5, hy: -0.07, hpit: 18, hrol: 4 }],
  [2.1, { ...PLAY, horn: 2, cp: -17, hp: -8, cw: 3, hy: 0.02, hz: 0.07, hpit: 40, ry: 0.05, kp: 7 }],
  [2.75, { ...PLAY, horn: 2, cp: -12, hp: -6, cw: 7, hy: 0, hz: 0.05, hpit: 33, kp: 5 }],
  [3.3, { ...PLAY, horn: 2, cp: 15, hp: 9, hy: -0.17, hpit: 2, kp: -6 }],
  [4.2, { ...PLAY, horn: 2, cp: 11, hp: 7, hy: -0.13, hpit: 2, kp: -5 }],
];

/** La frase que abre el cielo: coge aire, se hunde en la primera nota y acaba con la campana apuntando arriba. */
export const SOLO: typeof GREETING = [
  [0, { ...PLAY, ...BREATH, horn: 2, cw: -8, hpit: 4 }],
  [0.16, { ...PLAY, ...BREATH, horn: 2, cw: -12, hw: -6, hpit: 2, hy: 0.01 }],
  [0.34, { ...PLAY, horn: 2, cp: 14, hp: 8, cw: 9, hw: 6, hy: -0.17, hpit: 6, kp: -5 }],
  [0.62, { ...PLAY, horn: 2, cp: 3, hp: 2, cw: -7, hw: -4, hy: -0.08, hpit: 22, hrol: 4 }],
  [0.86, { ...PLAY, horn: 2, cp: -19, hp: -9, cw: 4, hy: 0.02, hz: 0.08, hpit: 44, ry: 0.05, kp: 9 }],
  [1.2, { ...PLAY, horn: 2, cp: -22, hp: -10, cw: 7, hy: 0.03, hz: 0.08, hpit: 50, ry: 0.06, kp: 11 }],
];
