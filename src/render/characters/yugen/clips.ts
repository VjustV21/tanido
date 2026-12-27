import { WIDE, clip, type Clip, type Pose } from '../../anim/pose';

/**
 * Meridiana. La cadera y los pies salen antes que la hoja y la hoja sigue después del golpe: el peso
 * se lee ahí. Los tiempos los marcan los datos de combate, y ninguno espera a la animación.
 */
const LOW: Partial<Pose> = { ...WIDE, rx: -0.32, rz: -0.46, fx: 0.24, fz: 0.4 };
export const SWORD_CLIPS: Record<string, Clip> = {
  // Tajo ascendente: de rozar el suelo atrás a la derecha, hasta arriba a la izquierda.
  m1: clip(
    [0, 'lin', { az: -140, el: -34, hw: -34, cw: -26, hy: -0.2, cp: 20, hp: 12, reach: 0.4, gy: -0.3, ...LOW, kw: 34 }],
    [0.55, 'out', { az: -152, el: -38, hw: -48, cw: -42, hy: -0.3, cp: 26, cr: 8, rz: -0.52 }],
    [1, 'in', { az: -34, el: -4, hw: 4, cw: 0, hy: -0.2, cp: 14, cr: 0, gy: -0.16, reach: 0.54, kw: 4 }],
    [2, 'lin', { az: 52, el: 52, hw: 30, cw: 34, cp: -6, hp: 0, hy: 0.02, gy: 0, reach: 0.56, rz: -0.36, ry: 0.06, kw: -24, kp: -4 }],
    [2.4, 'out', { az: 84, el: 78, hw: 36, cw: 44, cp: -10, hy: 0.05, ry: 0.1 }],
    [3, 'io', { az: 118, el: 52, hw: 30, cw: 34, cp: 0, hy: -0.06, ry: 0 }],
  ),
  // Barrido horizontal: baja de donde quedó y siega a la altura de la cintura.
  m2: clip(
    [0, 'lin', { az: 118, el: 46, hw: 34, cw: 40, cp: 0, hy: -0.06, ...LOW, kw: -40 }],
    [0.55, 'out', { az: 152, el: 20, hw: 46, cw: 54, cp: 6, hy: -0.16, hx: -0.04, reach: 0.42 }],
    [1, 'in', { az: 52, el: 1, hw: 10, cw: 10, cp: 16, hy: -0.24, reach: 0.56, kw: -8, hx: 0 }],
    [2, 'lin', { az: -96, el: -3, hw: -36, cw: -42, cp: 18, hy: -0.26, reach: 0.6, kw: 34, fz: 0.52, rz: -0.36, hx: 0.05 }],
    [2.4, 'out', { az: -138, el: -10, hw: -46, cw: -56, hy: -0.24, kw: 46 }],
    [3, 'io', { az: -154, el: -20, hw: -36, cw: -34, cp: 12, hy: -0.18, hx: 0, kw: 34 }],
  ),
  // Giro completo, con el cuerpo colgado hacia atrás para sujetar la hoja.
  m3: clip(
    [0, 'lin', { az: -150, el: -18, hw: -40, cw: -36, cp: 12, hy: -0.2, ...LOW }],
    [0.6, 'out', { az: -166, el: -22, hw: -52, cw: -46, hy: -0.3, spin: -28, cr: 8 }],
    [1, 'in', { az: -108, el: -4, spin: 66, cw: -28, hw: -12, hy: -0.24, reach: 0.62, hz: -0.08, cp: -4 }],
    [2, 'lin', { az: -84, el: 10, spin: 352, cw: -14, hw: 0, cp: -8, cr: -10, hz: -0.12, hy: -0.1, fy: 0.1 }],
    [2.4, 'out', { az: -10, el: 62, spin: 378, cw: 4, cp: -4, hz: -0.04, fy: 0, hy: 0 }],
    [3, 'io', { az: 2, el: 112, spin: 360, cw: 0, cp: -8, cr: 0, hz: 0, hy: 0 }],
  ),
  // Caída vertical: todo el cuerpo detrás. La hoja se clava y cuesta sacarla.
  m4: clip(
    [0, 'lin', { az: 4, el: 108, hy: 0, ...WIDE, cp: -8 }],
    [0.6, 'out', { az: 0, el: 158, cp: -26, hp: -10, hy: 0.16, hz: -0.12, ry: 0.12, fy: 0.3, fz: 0.44, reach: 0.54 }],
    [0.72, 'lin', { el: 164, cp: -30, hy: 0.18 }],
    [1, 'in', { az: 0, el: -20, cp: 38, hp: 27, hy: -0.38, hz: 0.12, ry: 0, fy: 0, fz: 0.62, rz: -0.52, gy: -0.32, kp: -30 }],
    [1.3, 'lin', { el: -27, cp: 44, hp: 30, hy: -0.44, hz: 0.18, gy: -0.36, kp: -36 }],
    [2.35, 'out', { el: -26, cp: 42, hy: -0.42 }],
    [2.7, 'io', { el: -16, cp: 24, hp: 18, hy: -0.3, hz: 0.02, gy: -0.24 }],
    [3, 'io', { el: -20, az: -36, cp: 14, hp: 10, hy: -0.18, hz: 0, kp: -10 }],
  ),

  // La carga se sostiene en 0.5: hoja en alto y atrás, cuerpo enroscado.
  mh1: clip(
    [0, 'lin', { az: -80, el: 40, hw: -26, cw: -26, ...LOW }],
    [0.5, 'out', { az: -26, el: 146, cp: -20, hp: -8, hw: -34, cw: -30, hy: -0.18, hz: -0.18, reach: 0.44, rz: -0.56, fz: 0.44, kw: 34 }],
    [0.72, 'io', { az: -10, el: 164, cp: -28, cw: -14, hw: -10, hy: 0.04, hz: -0.1, fy: 0.24, kw: 10 }],
    [1, 'in', { az: 0, el: -22, cp: 38, hp: 26, cw: 0, hw: 0, hy: -0.38, hz: 0.14, fy: 0, fz: 0.62, gy: -0.3, reach: 0.54, kp: -30, kw: 0 }],
    [1.3, 'lin', { el: -28, cp: 44, hp: 30, hy: -0.46, hz: 0.18, gy: -0.36, kp: -36 }],
    [2.4, 'out', { el: -26, hy: -0.42 }],
    [3, 'io', { el: -24, az: -40, cp: 16, hp: 10, hy: -0.2, hz: 0, kp: -10 }],
  ),
  mh2: clip(
    [0, 'lin', { az: -50, el: -24, hy: -0.28, cp: 22, ...LOW }],
    [0.6, 'out', { az: -160, el: -12, hw: -46, cw: -52, cp: 8, hy: -0.3, spin: -34, reach: 0.58 }],
    [1, 'in', { az: -108, el: -2, spin: 78, cw: -30, hw: -10, cp: -4, hz: -0.1 }],
    [2, 'lin', { az: -82, el: 0, spin: 405, cw: -12, hw: 0, cp: -8, cr: -8, hz: -0.14 }],
    [2.4, 'out', { az: -40, spin: 425, el: 24, hz: -0.04, cr: 0 }],
    [3, 'io', { az: -26, el: 78, spin: 360, cw: -16, cp: 0, hy: -0.08, hz: 0 }],
  ),
  mh3: clip(
    [0, 'lin', { az: -20, el: 92, ...WIDE }],
    [0.55, 'out', { az: 0, el: 170, cp: -34, hp: -14, hy: 0.5, ry: 0.6, rz: -0.46, fy: 0.72, fz: 0.1, reach: 0.56 }],
    [0.74, 'lin', { el: 178, cp: -38, hy: 0.54 }],
    [1, 'in', { el: -24, cp: 42, hp: 32, hy: -0.44, ry: 0, fy: 0, rz: -0.56, fz: 0.64, gy: -0.34, kp: -36 }],
    [1.25, 'lin', { el: -30, cp: 48, hp: 36, hy: -0.52, hz: 0.2, gy: -0.38, kp: -42 }],
    [2.55, 'out', { el: -28 }],
    [3, 'io', { el: -22, az: -40, cp: 18, hp: 10, hy: -0.18, hz: 0, kp: -10 }],
  ),
  mlh: clip(
    [0, 'lin', { az: 60, el: 30, ...LOW }],
    [0.7, 'out', { az: -8, el: 2, reach: 0.12, hw: -54, cw: -36, hz: -0.26, hy: -0.28, gx: -0.22, cp: 8, kw: 60, rz: -0.6 }],
    [1, 'in', { az: 0, el: 0, reach: 0.62, hw: 14, cw: 24, hz: 0.24, hp: 28, cp: 14, gx: 0, kw: -24, rz: -0.8, fz: 0.56, hy: -0.32 }],
    [2, 'lin', { reach: 0.68, hz: 0.32, hy: -0.36 }],
    [2.4, 'out', { reach: 0.62, hz: 0.24 }],
    [3, 'io', { reach: 0.46, hz: 0, hp: 10, cw: -10, az: -40, el: -14, hy: -0.14, kw: 0, rz: -0.4 }],
  ),
  mllh: clip(
    [0, 'lin', { az: -120, el: -10, hy: -0.22, ...LOW }],
    [0.6, 'out', { az: -164, el: -8, cw: -52, hw: -34, spin: -44, reach: 0.6, hy: -0.3 }],
    [1, 'in', { az: -98, el: -2, spin: 62, cw: -22, hw: 0, cr: -8, cp: -6, hz: -0.12 }],
    [2, 'lin', { az: -84, el: 6, spin: 1090, cw: -14, cp: -8, hz: -0.14 }],
    [2.4, 'out', { az: -20, el: 36, spin: 1112, cr: 0, hz: -0.04 }],
    [3, 'io', { az: -10, el: 88, spin: 1080, cw: 0, cp: 0, hz: 0, hy: -0.08 }],
  ),

  mlaunch: clip(
    [0, 'lin', { az: -60, el: -30, hy: -0.28, cp: 26, ...LOW }],
    [0.55, 'out', { az: -34, el: -42, hw: -30, cw: -30, hy: -0.42, cp: 34, hp: 18, gy: -0.36, reach: 0.44, kp: -34 }],
    [1, 'in', { az: -6, el: 22, hw: 0, cw: 0, cp: 0, hp: 2, hy: -0.06, gy: 0, reach: 0.56, kp: 0 }],
    [2, 'lin', { az: 4, el: 112, cp: -20, hp: -8, hy: 0.12, ry: 0.1, reach: 0.6, kp: 12, hz: -0.06 }],
    [2.4, 'out', { el: 132, cp: -24 }],
    [3, 'io', { el: 104, cp: -6, hp: 0, hy: -0.04, ry: 0, hz: 0, kp: 0 }],
  ),
  mdodge: clip(
    [0, 'lin', { az: 150, el: -10, hw: 44, cw: 46, hy: -0.3, cp: 22, ...LOW, kw: -40 }],
    [0.5, 'out', { az: 164, el: -8, hw: 52, cw: 56 }],
    [1, 'in', { az: 60, el: 0, hw: 14, cw: 14, hp: 20, hz: 0.12, reach: 0.58, kw: -8 }],
    [2, 'lin', { az: -104, el: 6, hw: -40, cw: -44, hy: -0.24, fz: 0.62, kw: 38 }],
    [2.4, 'out', { az: -140, el: 0 }],
    [3, 'io', { az: -152, el: -18, hw: -26, cw: -24, cp: 10, hp: 8, hz: 0, hy: -0.12, kw: 28 }],
  ),
  mcontra: clip(
    [0, 'lin', { az: 100, el: 20, reach: 0.36, hw: 30, cw: 34, hy: -0.16, ...LOW }],
    [0.6, 'out', { az: 160, el: 30, hw: 50, cw: 56, hy: -0.28, spin: 24, reach: 0.44 }],
    [1, 'in', { az: 62, el: 4, spin: -20, hw: 12, cw: 14, cp: 18, hz: 0.14, reach: 0.62 }],
    [2, 'lin', { az: -110, el: 8, spin: -60, hw: -40, cw: -50, cp: 10, hy: -0.3, fz: 0.64 }],
    [2.5, 'out', { az: -150, el: 20, spin: -40 }],
    [3, 'io', { az: -152, el: -14, spin: 0, hw: -20, cw: -20, hz: 0, hy: -0.12 }],
  ),
  // Relevo desde el saxofón: la hoja sale de la espalda por encima del hombro y cae en diagonal.
  mrel: clip(
    [0, 'lin', { az: -150, el: 120, hw: -30, cw: -34, cp: -12, hy: 0.04, reach: 0.42, ...WIDE }],
    [0.55, 'out', { az: -120, el: 142, hw: -42, cw: -48, cp: -18, hy: 0.14, fy: 0.3, fz: 0.5, hz: 0.04 }],
    [1, 'in', { az: -28, el: 14, hw: 4, cw: 6, cp: 24, hp: 20, hy: -0.26, fy: 0, hz: 0.16, reach: 0.6, gy: -0.2, kw: 0 }],
    [2, 'lin', { az: 74, el: -18, hw: 34, cw: 42, cp: 28, hy: -0.36, fz: 0.62, kw: -30 }],
    [2.4, 'out', { az: 104, el: -14, hw: 42, cw: 52 }],
    [3, 'io', { az: 130, el: -4, hw: 34, cw: 36, cp: 12, hp: 8, hy: -0.16, hz: 0 }],
  ),

  ma1: clip(
    [0, 'lin', { az: -130, el: 34, hw: -34, cw: -36, hy: 0, ry: 0.4, rz: -0.36, fy: 0.5, fz: 0.2 }],
    [0.5, 'out', { az: -150, el: 40, hw: -44, cw: -50 }],
    [1, 'in', { az: -44, el: 4, hw: -4, cw: -4, cp: 16, hp: 14, reach: 0.56 }],
    [2, 'lin', { az: 92, el: -14, hw: 34, cw: 42, cr: -8, ry: 0.5 }],
    [3, 'io', { az: 148, el: -4, hw: 36, cw: 40, cp: 8, cr: 0 }],
  ),
  ma2: clip(
    [0, 'lin', { az: 150, el: -4, hw: 40, cw: 42, ry: 0.5, rz: -0.24, fy: 0.42, fz: 0.24 }],
    [0.5, 'out', { az: 166, el: -10, hw: 48, cw: 50, spin: 30 }],
    [1, 'in', { az: 104, el: -4, spin: -64, cw: 22, hw: 4, hp: 26, reach: 0.62 }],
    [2, 'lin', { az: 80, el: 8, spin: -350, cw: 10, hp: 20, cp: 0 }],
    [3, 'io', { az: 10, el: 96, spin: -360, cw: 0, hp: 6, cp: -6 }],
  ),
  ma3: clip(
    [0, 'lin', { az: 6, el: 110, ry: 0.42, rz: -0.36, fy: 0.5, fz: 0.2 }],
    [0.6, 'out', { az: 0, el: 172, cp: -36, hp: -18, hy: 0.06, ry: 0.6, rz: -0.6, fy: 0.66, reach: 0.56 }],
    [1, 'in', { el: -30, cp: 44, hp: 34, ry: 0.24, rz: -0.36, fy: 0.3, fz: 0.44, kp: -30 }],
    [2, 'lin', { el: -66, cp: 54, hp: 40 }],
    [3, 'io', { el: -40, cp: 20, hp: 14, az: -30, kp: -8 }],
  ),
  mrelift: clip(
    [0, 'lin', { az: -40, el: -50, cp: 30, hp: 16, ry: 0.5, fy: 0.6 }],
    [0.5, 'out', { az: -20, el: -70, cp: 38, hp: 22 }],
    [1, 'in', { az: 0, el: 20, cp: -4, hp: 0, reach: 0.58 }],
    [2, 'lin', { el: 124, cp: -26, hp: -14, ry: 0.2, rz: -0.44, fy: 0.3, kp: 14, flip: -40 }],
    [3, 'io', { el: 96, cp: -6, hp: 4, kp: 0, flip: 0 }],
  ),
  marel: clip(
    [0, 'lin', { az: -150, el: 110, cp: -14, ry: 0.5, rz: -0.4, fy: 0.5, fz: 0.2, hw: -30, cw: -36 }],
    [0.5, 'out', { az: -120, el: 140, cp: -24, hw: -40, cw: -46 }],
    [1, 'in', { az: -40, el: 20, cp: 22, hp: 20, hw: 0, cw: 0, reach: 0.6 }],
    [2, 'lin', { az: 96, el: -40, cp: 30, hw: 34, cw: 44, cr: -10 }],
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
    [0, 'lin', { az: 0, el: -76, cp: 48, hp: 30, hy: -0.46, hz: 0, gy: -0.22, rx: -0.3, rz: -0.36, fx: 0.3, fz: 0.32, kp: -40 }],
    [1, 'lin', {}],
    [2, 'lin', { cp: 52, hy: -0.5 }],
    [2.5, 'out', { el: -56, cp: 40, hy: -0.4 }],
    [3, 'io', { el: -26, az: -50, cp: 16, hp: 10, hy: -0.18, kp: -10 }],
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
