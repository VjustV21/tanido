import { ticks } from '../../core/time';
import type { AttackDef } from '../../sim/combat/types';
import { attackPhase, clip, sampleKey, type Clip, type Pose } from '../anim/pose';

/**
 * Clips de las Cuerdas. La fuerza sube del suelo: primero pies y cadera, luego pecho, hombro y mano;
 * la cuerda llega la última. Por eso la mano termina su gesto `lag` ticks antes del contacto: lo que
 * tarda la onda en recorrer la cuerda. El golpe se dibuja en la fase 1 más un tick.
 *
 * `R`/`L`: mano respecto a su hombro (x izquierda, y arriba, z delante), en el giro del pecho.
 * `ropeR`/`ropeL`: rumbo y elevación hacia donde tira la mano, y qué parte del alcance hay suelta.
 */
const R = (rhx: number, rhy: number, rhz: number): Partial<Pose> => ({ rhx, rhy, rhz });
const L = (lhx: number, lhy: number, lhz: number): Partial<Pose> => ({ lhx, lhy, lhz });
const ropeR = (az: number, el: number, ext: number): Partial<Pose> => ({ az, el, ext });
const ropeL = (laz: number, lel: number, lext: number): Partial<Pose> => ({ laz, lel, lext });
/** Pies: derecho e izquierdo (x, z, alto). */
const feet = (rx: number, rz: number, fx: number, fz: number, ry = 0, fy = 0): Partial<Pose> => ({ rx, rz, fx, fz, ry, fy });
/** Cadera y pecho: giro de cada uno, cabeceo y alabeo. */
const turn = (hw: number, cw: number, cp: number, hp = 6, cr = 0): Partial<Pose> => ({ hw, cw, cp, hp, cr });
const sink = (hy: number, hz = 0, hx = 0): Partial<Pose> => ({ hy, hz, hx });
const both = (...[x, y, z]: [number, number, number]): Partial<Pose> => ({ ...R(-x, y, z), ...L(x, y, z) });
const ropes = (az: number, el: number, ext: number): Partial<Pose> => ({ ...ropeR(-az, el, ext), ...ropeL(az, el, ext) });

const HOLD: Partial<Pose> = { two: 0, kp: -4, kw: 0, ...ropes(150, -60, 0) };

export const WHIP_CLIPS: Record<string, Clip> = {
  // 1. Diagonal de la derecha: de detrás del hombro a la cadera contraria, con paso al frente.
  c1: clip(
    [0, 'lin', { ...HOLD, ...R(-0.2, -0.36, -0.16), ...L(0.12, -0.14, 0.34), ...ropeR(-150, -20, 0.12), ...turn(-24, -26, 2), ...sink(-0.16, -0.06), ...feet(-0.26, -0.34, 0.2, 0.14) }],
    [0.32, 'out', { ...R(-0.26, 0.36, -0.3), ...L(0.0, 0.02, 0.5), ...ropeR(-158, 46, 0.5), ...turn(-34, -44, -6, 2, 10), ...sink(-0.1, -0.13), kw: 46, ...feet(-0.26, -0.36, 0.2, 0.3, 0, 0.14) }],
    [0.6, 'in', { ...R(0.02, 0.14, 0.56), ...L(0.26, -0.16, 0.12), ...ropeR(-8, 8, 0.86), ...turn(18, 0, 12, 8, 0), ...sink(-0.2, 0.1), kw: 0, ...feet(-0.26, -0.4, 0.22, 0.5) }],
    [1.2, 'lin', { ...R(0.28, -0.14, 0.46), ...L(0.32, -0.1, -0.2), ...ropeR(14, -4, 1), ...turn(28, 22, 18, 10, -6), ...sink(-0.25, 0.13), kw: -24 }],
    [2, 'out', { ...R(0.46, -0.42, 0.14), ...L(0.34, 0.02, -0.3), ...ropeR(84, -30, 0.9), ...turn(34, 40, 22, 12, -12), ...sink(-0.27, 0.12), kw: -44, ...feet(-0.2, -0.5, 0.22, 0.5, 0.1) }],
    [3, 'io', { ...R(0.2, -0.44, 0.2), ...L(-0.1, -0.12, 0.36), ...ropeR(40, -70, 0.5), ...turn(6, -4, 10), ...sink(-0.14, 0), kw: 0, ...feet(-0.2, -0.22, 0.2, 0.26) }],
  ),
  // 2. Revés de la izquierda: sale cruzado de las costillas y abre el cuerpo entero hacia fuera.
  c2: clip(
    [0, 'lin', { ...HOLD, ...R(0.2, -0.44, 0.2), ...L(-0.28, -0.12, 0.3), ...ropeR(60, -50, 0.5), ...ropeL(-110, -10, 0.25), ...turn(8, -10, 12), ...sink(-0.2, 0.04), ...feet(-0.24, -0.34, 0.22, 0.4) }],
    [0.32, 'out', { ...R(-0.1, -0.34, 0.3), ...L(-0.46, 0.06, 0.2), ...ropeL(-150, 10, 0.55), ...turn(-16, -42, 14, 10, 6), ...sink(-0.3, 0), kw: 40, ...feet(-0.28, -0.2, 0.24, 0.36) }],
    [0.6, 'in', { ...R(-0.3, -0.26, 0.06), ...L(-0.02, 0.08, 0.58), ...ropeR(-60, -50, 0.4), ...ropeL(6, 3, 0.88), ...turn(16, -4, 8, 6, 0), ...sink(-0.22, 0.08), kw: -4, ...feet(-0.3, 0.02, 0.26, 0.42, 0.1) }],
    [1.2, 'lin', { ...R(-0.38, -0.16, -0.14), ...L(0.3, 0.06, 0.46), ...ropeL(14, 0, 1), ...turn(26, 24, 4, 4, -4), ...sink(-0.18, 0.1), kw: -30, ...feet(-0.26, 0.26, 0.26, 0.3) }],
    [2, 'out', { ...R(-0.42, -0.02, -0.26), ...L(0.54, 0.1, -0.06), ...ropeR(-140, -40, 0.4), ...ropeL(108, 8, 0.92), ...turn(38, 44, -4, 2, -10), ...sink(-0.12, 0.06), kw: -56, ...feet(-0.2, 0.34, 0.28, -0.1) }],
    [3, 'io', { ...R(-0.46, 0.02, -0.16), ...L(0.48, 0, -0.14), ...ropeR(-140, -20, 0.5), ...ropeL(140, -20, 0.6), ...turn(12, 10, -2), ...sink(-0.1, 0), kw: -10, ...feet(-0.24, 0.3, 0.26, -0.1) }],
  ),
  // 3. Aspa: el pecho se abre, las dos cruzan por delante y vuelven a abrir de un latigazo.
  c3: clip(
    [0, 'lin', { ...HOLD, ...both(0.44, 0.02, -0.14), ...ropes(130, -10, 0.5), ...turn(4, 4, -6), ...sink(-0.14, -0.02), ...feet(-0.24, 0.2, 0.24, -0.16) }],
    [0.32, 'out', { ...both(0.42, 0.3, -0.3), ...ropes(174, 12, 0.8), ...turn(0, 0, -22, -4), ...sink(0, -0.08), kp: 14, ...feet(-0.22, 0.18, 0.24, -0.24, 0.1) }],
    [0.6, 'in', { ...R(0.04, 0.1, 0.54), ...L(-0.04, 0.02, 0.54), ...ropeR(-6, 8, 0.9), ...ropeL(6, 8, 0.9), ...turn(0, 0, 16, 12), ...sink(-0.24, 0.12), kp: -14, ...feet(-0.26, 0.5, 0.24, -0.34) }],
    [1.06, 'lin', { ...R(0.34, -0.12, 0.42), ...L(-0.34, -0.2, 0.44), ...ropeR(12, -4, 1), ...ropeL(-12, -4, 1), ...turn(0, 0, 28, 18), ...sink(-0.32, 0.16), kp: -26 }],
    [1.26, 'out', { ...R(0.46, -0.24, 0.16), ...L(-0.46, -0.32, 0.2), ...ropeR(84, -10, 1), ...ropeL(-84, -10, 1), ...turn(0, 0, 32, 18), ...sink(-0.34, 0.14) }],
    [1.5, 'in', { ...R(-0.02, 0.06, 0.52), ...L(0.02, 0, 0.52), ...ropeR(4, 6, 1), ...ropeL(-4, 6, 1), ...turn(0, 0, 10, 8), ...sink(-0.18, 0.1), kp: -8 }],
    [2, 'lin', { ...both(0.54, 0.18, 0.02), ...ropes(156, 6, 1), ...turn(0, 0, -16, -4), ...sink(-0.04, 0.02), kp: 10, ...feet(-0.26, 0.42, 0.24, -0.34, 0, 0.08) }],
    [3, 'io', { ...both(0.42, 0.06, 0), ...ropes(110, 14, 0.7), ...turn(-18, -14, 4), ...sink(-0.14, 0), kp: -4, ...feet(-0.26, 0.24, 0.24, -0.2) }],
  ),
  // 4. Vuelta entera con las dos altas, por encima de las cabezas, y remate contra el suelo.
  c4: clip(
    [0, 'lin', { ...HOLD, ...both(0.46, 0.02, 0.04), ...ropes(100, 16, 0.6), spin: -24, ...turn(-14, -12, 8), ...sink(-0.26, 0), ...feet(-0.24, 0.1, 0.24, -0.1) }],
    [0.34, 'in', { ...both(0.54, 0.2, 0), ...ropes(96, 34, 0.9), spin: 130, ...turn(-10, -10, 2), ...sink(-0.1, 0), ...feet(-0.14, 0.06, 0.2, -0.16, 0.06, 0.22) }],
    [0.6, 'lin', { ...both(0.34, 0.5, -0.06), ...ropes(70, 62, 1), spin: 330, ...turn(0, 0, -16, -8), ...sink(0.1, -0.04), kp: 8, ...feet(-0.14, 0, 0.18, 0.2, 0.12, 0.34) }],
    [0.68, 'lin', { ...both(0.12, 0.56, -0.16), ...ropes(30, 112, 1), spin: 360, ...turn(0, 0, -24, -10), ...sink(0.12, -0.02) }],
    [0.84, 'in', { ...both(-0.1, 0.1, 0.56), ...ropes(3, 8, 1), ...turn(0, 0, 22, 20), ...sink(-0.22, 0.12), kp: -20, ...feet(-0.26, -0.5, 0.24, 0.52, 0.06, 0) }],
    [1.2, 'out', { ...both(-0.08, -0.34, 0.5), ...ropes(3, -22, 1), ...turn(0, 0, 40, 30), ...sink(-0.44, 0.16), kp: -36, ...feet(-0.26, -0.56, 0.24, 0.56, 0.1, 0) }],
    [2.3, 'out', { ...both(-0.04, -0.4, 0.44), ...ropes(8, -24, 0.95), ...sink(-0.46, 0.15) }],
    [3, 'io', { ...both(0.14, -0.4, 0.2), ...ropes(40, -60, 0.4), ...turn(-8, -6, 12, 10), ...sink(-0.16, 0), kp: -8, ...feet(-0.22, -0.24, 0.2, 0.24) }],
  ),

  // Pesado: lanza por encima, la lazada muerde y tira con las dos manos y todo el peso.
  ch1: clip(
    [0, 'lin', { ...HOLD, ...R(-0.24, -0.2, -0.24), ...L(0.08, -0.1, 0.4), ...ropeR(-150, 0, 0.2), ...turn(-26, -28, 4), ...sink(-0.18, -0.08), ...feet(-0.28, -0.4, 0.22, 0.12) }],
    [0.4, 'out', { ...R(-0.12, 0.5, -0.32), ...L(-0.04, 0.12, 0.54), ...ropeR(-172, 62, 0.7), ...turn(-32, -46, -14, -4, 8), ...sink(-0.12, -0.2), kw: 52, ...feet(-0.28, -0.42, 0.2, 0.3, 0, 0.2) }],
    [0.64, 'in', { ...R(0.04, 0.2, 0.6), ...L(0.24, -0.1, 0.16), ...ropeR(0, 8, 0.92), ...turn(22, 14, 14, 10), ...sink(-0.22, 0.16), kw: -10, ...feet(-0.28, -0.46, 0.22, 0.58) }],
    [1.2, 'lin', { ...R(0.06, 0.08, 0.6), ...L(-0.2, 0.04, 0.44), ...ropeR(0, 0, 1), ...turn(20, 18, 18, 12), ...sink(-0.26, 0.18) }],
    [1.42, 'io', { ...sink(-0.32, 0.12), ...L(-0.36, 0.06, 0.4) }],
    // El tirón: la cadera se clava atrás y las dos manos traen la cuerda al costado.
    [2.05, 'out', { ...R(-0.3, -0.24, -0.02), ...L(-0.3, -0.12, 0.26), ...ropeR(-8, 10, 0.5), ...turn(-34, -40, -18, -14, 8), ...sink(-0.4, -0.3), kw: 58, kp: 8, ...feet(-0.3, -0.52, 0.22, 0.5) }],
    [2.5, 'lin', { ...sink(-0.36, -0.26) }],
    [3, 'io', { ...R(-0.3, -0.36, 0.02), ...L(0, -0.24, 0.32), ...ropeR(-60, -50, 0.3), ...turn(-14, -14, 4), ...sink(-0.16, -0.04), kw: 22, kp: -4, ...feet(-0.26, -0.3, 0.2, 0.24) }],
  ),
  // Corro: una vuelta lanzándolas altas; al bajar muerden y se cruzan contra el pecho.
  ch2: clip(
    [0, 'lin', { ...HOLD, ...both(0.4, -0.16, -0.1), ...ropes(120, 6, 0.3), spin: -40, ...turn(-20, -20, 10), ...sink(-0.3, 0), ...feet(-0.28, -0.14, 0.28, 0.14) }],
    [0.4, 'in', { ...both(0.54, 0.16, -0.02), ...ropes(100, 10, 0.9), spin: 150, ...turn(-8, -8, 0), ...sink(-0.14, 0), ...feet(-0.18, -0.06, 0.24, 0.12, 0, 0.18) }],
    [0.68, 'lin', { ...both(0.48, 0.24, 0.24), ...ropes(48, 4, 1), spin: 360, ...turn(0, 0, 12, 10), ...sink(-0.2, 0.08), ...feet(-0.36, -0.04, 0.36, 0.2) }],
    [1.11, 'lin', { ...both(0.42, 0.1, 0.36), ...ropes(40, 0, 1), ...turn(0, 0, 20, 14), ...sink(-0.3, 0.12), kp: -18 }],
    [1.35, 'io', { ...sink(-0.34, 0.08) }],
    [2, 'out', { ...R(0.26, -0.06, 0.24), ...L(-0.26, -0.14, 0.3), ...ropes(30, 6, 0.6), ...turn(0, 0, -16, -16), ...sink(-0.44, -0.24), kp: 10, ...feet(-0.36, 0.14, 0.36, 0.32) }],
    [2.4, 'lin', { ...sink(-0.4, -0.2) }],
    [3, 'io', { ...both(0.16, -0.36, 0.16), ...ropes(70, -50, 0.3), ...turn(-10, -8, 6), ...sink(-0.16, 0), kp: -4, ...feet(-0.24, -0.2, 0.22, 0.22) }],
  ),
  // Suelta: se enrosca abajo, contiene el giro y lo libera de golpe a ras de pecho.
  ch3: clip(
    [0, 'lin', { ...HOLD, ...R(0.2, -0.16, 0.26), ...L(-0.2, -0.22, 0.3), ...ropes(60, -20, 0.4), spin: 0, ...turn(-10, -20, 14), ...sink(-0.3, 0), ...feet(-0.28, -0.2, 0.28, 0.2) }],
    [0.5, 'out', { ...R(0.36, -0.1, 0.22), ...L(-0.44, 0, 0.2), ...ropeR(-120, 10, 0.7), ...ropeL(-60, 14, 0.7), spin: -80, ...turn(-24, -44, 26, 14), ...sink(-0.5, 0), kw: 40, ...feet(-0.34, -0.22, 0.34, 0.22) }],
    [0.78, 'in', { ...both(0.5, 0.14, 0.1), ...ropes(88, 4, 1), spin: 50, ...turn(10, 4, 4), ...sink(-0.22, 0), kw: 0, ...feet(-0.34, -0.12, 0.34, 0.22, 0.04) }],
    [1.11, 'lin', { ...both(0.56, 0.14, 0.04), spin: 125 }],
    [2, 'out', { ...both(0.56, 0.22, -0.02), ...ropes(92, 14, 1), spin: 700, ...turn(8, 8, -8, -2), ...sink(-0.06, 0), ...feet(-0.2, -0.1, 0.26, 0.2, 0, 0.16) }],
    [2.4, 'out', { ...both(0.52, 0.26, -0.08), ...ropes(100, 26, 0.9), spin: 724, ...turn(4, 4, -14, -4), ...sink(-0.02, 0), ...feet(-0.26, -0.24, 0.26, 0.24) }],
    [3, 'io', { ...both(0.24, -0.34, 0.08), ...ropes(80, -50, 0.4), spin: 720, ...turn(-10, -8, 6), ...sink(-0.12, 0), ...feet(-0.22, -0.22, 0.2, 0.2) }],
  ),
  // Lazada: la izquierda lanza de costado, casi a ras, y arrastra girando la cadera.
  clh: clip(
    [0, 'lin', { ...HOLD, ...L(0.3, -0.3, -0.1), ...R(-0.1, -0.2, 0.34), ...ropeL(140, -10, 0.25), ...ropeR(-20, -60, 0.4), ...turn(20, 26, 10), ...sink(-0.26, -0.04), ...feet(-0.22, 0.2, 0.28, -0.3) }],
    [0.36, 'out', { ...L(0.46, 0.04, -0.26), ...R(0, 0, 0.5), ...ropeL(158, 4, 0.7), ...turn(30, 46, 14, 8, -10), ...sink(-0.38, -0.1), kw: -50, ...feet(-0.22, 0.34, 0.3, -0.36) }],
    [0.58, 'in', { ...L(0.04, -0.02, 0.58), ...R(-0.26, -0.16, 0.1), ...ropeL(2, 4, 0.92), ...turn(-16, -8, 16, 10), ...sink(-0.3, 0.12), kw: 6, ...feet(-0.24, 0.54, 0.28, -0.42) }],
    [1.2, 'lin', { ...L(0, 0, 0.6), ...R(0.1, 0, 0.44), ...ropeL(0, 0, 1), ...turn(-18, -14, 18, 12), ...sink(-0.32, 0.14) }],
    [1.4, 'io', { ...sink(-0.36, 0.1) }],
    [2.1, 'out', { ...L(0.34, -0.18, 0), ...R(0.24, -0.06, 0.3), ...ropeL(20, 8, 0.5), ...turn(38, 44, -14, -10, -8), ...sink(-0.36, -0.26), kw: -62, kp: 6, ...feet(-0.22, 0.44, 0.3, -0.5) }],
    [3, 'io', { ...L(0.42, 0, -0.04), ...R(-0.3, -0.1, -0.02), ...ropeL(110, -20, 0.5), ...ropeR(-110, -30, 0.4), ...turn(12, 10, 0), ...sink(-0.14, -0.02), kw: -14, ...feet(-0.24, 0.24, 0.26, -0.2) }],
  ),
  // Molinillo: tres medias vueltas y las dos suben juntas.
  cllh: clip(
    [0, 'lin', { ...HOLD, ...both(0.44, 0, -0.06), ...ropes(110, 0, 0.5), spin: -30, ...turn(-14, -14, 10), ...sink(-0.24, 0), ...feet(-0.24, 0.1, 0.26, -0.1) }],
    [0.5, 'in', { ...both(0.56, 0.12, 0.02), ...ropes(90, 6, 0.95), spin: 40, ...turn(-6, -6, 6), ...sink(-0.16, 0), ...feet(-0.14, 0, 0.26, 0.04, 0, 0.18) }],
    [1.034, 'lin', { ...ropes(90, 0, 1), spin: 120, cr: -6 }],
    [1.55, 'lin', { spin: 478, cr: 6, ...feet(-0.26, 0.04, 0.14, 0, 0.18, 0) }],
    [1.68, 'io', { ...both(0.42, -0.4, 0.14), ...ropes(76, -26, 1), spin: 620, ...turn(0, 0, 26, 18), ...sink(-0.44, 0), cr: 0, ...feet(-0.28, -0.1, 0.28, 0.12) }],
    [1.79, 'lin', { ...both(0.2, 0.24, 0.5), ...ropes(24, 0, 1), spin: 720, ...turn(0, 0, 2, 4), ...sink(-0.2, 0.06), kp: 0 }],
    [2, 'out', { ...both(0.24, 0.6, 0.06), ...ropes(20, 86, 1), ...turn(0, 0, -26, -10), ...sink(0.1, 0.02), kp: 16, ...feet(-0.2, -0.14, 0.2, 0.14, 0.14, 0.1) }],
    [2.4, 'out', { ...both(0.32, 0.5, -0.14), ...ropes(40, 110, 0.9), ...sink(0.02, 0), ...feet(-0.24, -0.2, 0.22, 0.2) }],
    [3, 'io', { ...both(0.36, -0.1, 0.04), ...ropes(90, 0, 0.6), ...turn(-8, -6, 4, 6), ...sink(-0.12, 0), kp: -4 }],
  ),
  // Lanzador: de cuclillas, con las dos a rastras por detrás, y estira el cuerpo entero hacia arriba.
  claunch: clip(
    [0, 'lin', { ...HOLD, ...both(0.2, -0.46, -0.2), ...ropes(170, -20, 0.3), ...turn(-10, -10, 20, 14), ...sink(-0.34, 0), ...feet(-0.26, -0.3, 0.24, 0.26) }],
    [0.34, 'out', { ...both(0.22, -0.4, -0.36), ...ropes(172, -8, 0.7), ...turn(0, 0, 40, 26), ...sink(-0.54, 0.02), kp: -44, ...feet(-0.26, -0.36, 0.24, 0.3) }],
    [0.6, 'in', { ...both(0.02, -0.4, 0.44), ...ropes(6, -22, 0.95), ...turn(0, 0, 24, 14), ...sink(-0.36, 0.1), kp: -24, ...feet(-0.26, -0.44, 0.24, 0.46, 0.04) }],
    [0.92, 'lin', { ...both(0.02, 0, 0.58), ...ropes(4, 2, 1), ...turn(0, 0, 6, 4), ...sink(-0.18, 0.12) }],
    [1.17, 'lin', { ...both(0.04, 0.34, 0.5), ...ropes(4, 30, 1), ...turn(0, 0, -10, -4), ...sink(0, 0.1), kp: 6 }],
    [2, 'out', { ...both(0.12, 0.62, -0.06), ...ropes(8, 104, 1), ...turn(0, 0, -30, -14), ...sink(0.16, 0.04), kp: 22, ...feet(-0.2, -0.3, 0.2, 0.22, 0.2, 0.12) }],
    [2.4, 'out', { ...both(0.22, 0.54, -0.22), ...ropes(20, 130, 0.9) }],
    [3, 'io', { ...both(0.34, 0.06, 0.06), ...ropes(70, 20, 0.5), ...turn(-6, -6, 0, 4), ...sink(-0.06, 0), kp: -2, ...feet(-0.22, -0.22, 0.2, 0.22) }],
  ),
  // Fleco: sale de la esquiva como una estocada, con el cuerpo en línea con la cuerda.
  cestela: clip(
    [0, 'lin', { ...HOLD, ...R(-0.16, -0.24, -0.3), ...L(0.1, 0, 0.46), ...ropeR(-164, 4, 0.4), ...turn(-28, -34, 20, 20), ...sink(-0.42, -0.08), kw: 46, ...feet(-0.24, -0.5, 0.2, 0.2) }],
    [0.25, 'out', { ...R(-0.18, 0.02, -0.42), ...ropeR(-172, 14, 0.6), ...turn(-32, -48, 22, 20) }],
    [0.6, 'in', { ...R(0.14, 0.16, 0.6), ...L(0.28, -0.12, -0.24), ...ropeR(0, 3, 0.95), ...turn(24, 26, 22, 26), ...sink(-0.42, 0.22), kw: -30, kp: -26, ...feet(-0.22, -0.78, 0.22, 0.58, 0.08) }],
    [1.4, 'lin', { ...ropeR(0, 0, 1), ...sink(-0.44, 0.24) }],
    [2.1, 'out', { ...R(-0.28, -0.14, 0), ...L(-0.16, -0.06, 0.34), ...ropeR(-10, 10, 0.5), ...turn(-28, -36, -10, -6, 6), ...sink(-0.38, -0.22), kw: 50, kp: 4, ...feet(-0.28, -0.56, 0.22, 0.46) }],
    [3, 'io', { ...R(-0.3, -0.3, 0), ...L(-0.06, -0.14, 0.36), ...ropeR(-70, -40, 0.4), ...turn(-6, -8, 6), ...sink(-0.16, -0.02), kw: 14, kp: -4, ...feet(-0.24, -0.28, 0.2, 0.26) }],
  ),
  // Réplica: cruzada sobre el pecho y estallido con vuelta entera.
  ccontra: clip(
    [0, 'lin', { ...HOLD, ...R(0.22, 0, 0.3), ...L(-0.22, -0.08, 0.34), ...ropes(-60, 10, 0.3), spin: -20, ...turn(-10, -14, 20, 10), ...sink(-0.34, 0), ...feet(-0.3, -0.24, 0.28, 0.24) }],
    [0.42, 'out', { ...R(0.44, 0.08, 0.16), ...L(-0.44, -0.02, 0.2), ...ropes(-120, 14, 0.7), spin: -70, ...turn(-20, -34, 30, 16), ...sink(-0.52, 0), kp: -24 }],
    [0.7, 'in', { ...both(0.46, 0.14, 0.3), ...ropes(64, 8, 1), spin: 60, ...turn(0, 0, 0, 2), ...sink(-0.18, 0.04), kp: 0, ...feet(-0.34, -0.2, 0.34, 0.26) }],
    [1.143, 'lin', { ...both(0.58, 0.2, 0.02), ...ropes(90, 6, 1), spin: 110, ...turn(0, 0, -10, -4), ...sink(-0.08, 0) }],
    [2, 'out', { ...both(0.56, 0.32, -0.12), ...ropes(96, 24, 1), spin: 360, ...turn(0, 0, -22, -8), ...sink(0.04, 0), kp: 14, ...feet(-0.28, -0.24, 0.28, 0.24) }],
    [2.45, 'lin', { ...ropes(104, 30, 0.95) }],
    [3, 'io', { ...both(0.26, -0.3, 0.08), ...ropes(80, -40, 0.4), ...turn(-10, -8, 6), ...sink(-0.12, 0), kp: -4, ...feet(-0.22, -0.22, 0.2, 0.22) }],
  ),

  // En el aire las piernas hacen de contrapeso: tijera contraria al brazo.
  ca1: clip(
    [0, 'lin', { ...HOLD, ...R(-0.26, -0.1, -0.2), ...L(0.1, -0.04, 0.42), ...ropeR(-150, 0, 0.3), ...turn(-24, -28, 0, 8, 8), ...sink(0), ...feet(-0.16, -0.3, 0.16, 0.24, 0.36, 0.5) }],
    [0.32, 'out', { ...R(-0.26, 0.38, -0.3), ...L(0, 0.08, 0.52), ...ropeR(-160, 44, 0.6), ...turn(-30, -48, -12, 2, 14), kw: 46, ...feet(-0.16, 0.16, 0.18, 0.36, 0.5, 0.62) }],
    [0.6, 'in', { ...R(0.02, 0.12, 0.58), ...L(0.3, -0.1, 0.06), ...ropeR(-8, 6, 0.9), ...turn(20, 0, 14, 12), kw: 0, ...feet(-0.16, -0.24, 0.18, 0.3, 0.34, 0.6) }],
    [1.2, 'lin', { ...R(0.3, -0.14, 0.46), ...L(0.4, -0.02, -0.2), ...ropeR(14, -6, 1), ...turn(30, 24, 20, 14, -10), kw: -24, ...feet(-0.16, -0.46, 0.16, 0.22, 0.3, 0.54) }],
    [2, 'out', { ...R(0.46, -0.4, 0.14), ...L(0.44, 0.1, -0.26), ...ropeR(90, -34, 0.9), ...turn(36, 42, 22, 14, -16), kw: -46, ...feet(-0.16, -0.56, 0.18, 0.1, 0.36, 0.44) }],
    [3, 'io', { ...R(0.24, -0.4, 0.2), ...L(-0.12, -0.08, 0.36), ...ropeR(60, -60, 0.5), ...turn(8, -2, 10, 10, 0), kw: 0, ...feet(-0.16, -0.36, 0.16, 0.16, 0.36, 0.42) }],
  ),
  ca2: clip(
    [0, 'lin', { ...HOLD, ...R(0.1, -0.36, 0.24), ...L(-0.3, -0.06, 0.3), ...ropeR(40, -60, 0.4), ...ropeL(-120, 0, 0.3), ...turn(4, -12, 12, 10), ...sink(0), ...feet(-0.16, -0.36, 0.16, 0.16, 0.36, 0.42) }],
    [0.32, 'out', { ...R(-0.16, -0.3, 0.26), ...L(-0.46, 0.12, 0.18), ...ropeL(-152, 16, 0.6), ...turn(-20, -44, 14, 12, -10), kw: 42, ...feet(-0.16, 0.24, 0.16, -0.1, 0.56, 0.5) }],
    [0.6, 'in', { ...R(-0.36, -0.14, 0), ...L(0, 0.1, 0.58), ...ropeL(6, 3, 0.9), ...turn(16, 0, 8, 8), kw: 0, ...feet(-0.18, 0.36, 0.16, -0.3, 0.6, 0.34) }],
    [1.2, 'lin', { ...R(-0.42, 0, -0.18), ...L(0.32, 0.08, 0.46), ...ropeL(14, -2, 1), ...turn(26, 26, 2, 6, 8), kw: -30, ...feet(-0.18, 0.3, 0.16, -0.46, 0.56, 0.34) }],
    [2, 'out', { ...R(-0.44, 0.14, -0.24), ...L(0.54, 0.14, -0.08), ...ropeR(-130, -30, 0.4), ...ropeL(112, 10, 0.92), ...turn(38, 46, -8, 2, 16), kw: -56, ...feet(-0.18, 0.16, 0.18, -0.5, 0.48, 0.42) }],
    [3, 'io', { ...R(-0.46, 0.1, -0.06), ...L(0.5, 0.06, -0.06), ...ropeR(-110, 0, 0.5), ...ropeL(110, 0, 0.6), ...turn(10, 10, 4, 8, 0), kw: -8, ...feet(-0.16, 0, 0.16, -0.2, 0.46, 0.46) }],
  ),
  // Girándula: rodillas al pecho, brazos en cruz.
  ca3: clip(
    [0, 'lin', { ...HOLD, ...both(0.46, 0.04, -0.02), ...ropes(110, 6, 0.5), spin: -30, ...turn(-10, -12, 8, 12), ...sink(0), ...feet(-0.14, -0.04, 0.14, 0.02, 0.5, 0.52) }],
    [0.55, 'in', { ...both(0.56, 0.12, 0.04), ...ropes(92, 2, 0.95), spin: 40, ...turn(0, 0, 12, 16), ...feet(-0.13, 0.1, 0.13, 0.12, 0.62, 0.66) }],
    [1.05, 'lin', { ...ropes(90, 0, 1), spin: 120, cr: -10 }],
    [1.75, 'lin', { spin: 480, cr: 10 }],
    [2, 'lin', { ...both(0.56, 0.2, 0), ...ropes(94, 10, 1), spin: 610, cr: 0, ...turn(0, 0, -4, 6) }],
    [2.4, 'out', { ...both(0.5, 0.3, -0.1), ...ropes(100, 30, 0.9), spin: 716, ...turn(0, 0, -14, 0), ...feet(-0.16, -0.2, 0.16, 0.1, 0.4, 0.5) }],
    [3, 'io', { ...both(0.34, 0.2, 0.02), ...ropes(90, 40, 0.6), spin: 720, ...turn(-6, -6, 0, 6) }],
  ),
  // Plomada: arco del cuerpo hacia atrás y cierre como una navaja.
  ca4: clip(
    [0, 'lin', { ...HOLD, ...both(0.28, 0.3, -0.06), ...ropes(60, 60, 0.6), ...turn(0, 0, -10, 0), ...sink(0), ...feet(-0.14, -0.24, 0.14, 0, 0.4, 0.5) }],
    [0.4, 'out', { ...both(0.14, 0.54, -0.28), ...ropes(20, 140, 0.95), ...turn(0, 0, -38, -20), kp: 24, ...feet(-0.14, -0.6, 0.14, -0.46, 0.5, 0.56) }],
    [0.64, 'in', { ...both(-0.06, 0.2, 0.56), ...ropes(4, 24, 1), ...turn(0, 0, 20, 20), kp: -14, ...feet(-0.14, 0.1, 0.14, 0.24, 0.62, 0.66) }],
    [1.2, 'lin', { ...both(-0.08, -0.24, 0.54), ...ropes(5, -16, 1), ...turn(0, 0, 44, 34), kp: -36, ...feet(-0.14, 0.3, 0.14, 0.4, 0.7, 0.74) }],
    [2, 'out', { ...both(0, -0.5, 0.3), ...ropes(10, -74, 1), ...turn(0, 0, 54, 42), kp: -44 }],
    [3, 'io', { ...both(0.24, -0.34, 0.16), ...ropes(50, -60, 0.6), ...turn(0, 0, 18, 12), kp: -10, ...feet(-0.16, -0.24, 0.16, 0.16, 0.36, 0.42) }],
  ),
  // Tirabuzón: de encogida a estirada, subiendo en espiral.
  crelift: clip(
    [0, 'lin', { ...HOLD, ...both(0.3, -0.4, 0.04), ...ropes(110, -50, 0.4), spin: -30, ...turn(0, 0, 24, 20), ...sink(0), ...feet(-0.13, 0.06, 0.13, 0.1, 0.62, 0.68) }],
    [0.4, 'in', { ...both(0.46, -0.28, 0.04), ...ropes(92, -40, 0.9), spin: 40, ...turn(0, 0, 26, 20) }],
    [1.14, 'lin', { ...both(0.54, 0.06, 0.02), ...ropes(90, -4, 1), spin: 130, ...turn(0, 0, 4, 6), ...feet(-0.14, -0.04, 0.14, 0.06, 0.4, 0.56) }],
    [1.55, 'lin', { ...ropes(88, 6, 1), spin: 330 }],
    [2, 'out', { ...both(0.3, 0.58, -0.02), ...ropes(60, 58, 1), spin: 560, ...turn(0, 0, -16, -8), kp: 16, ...feet(-0.1, -0.12, 0.12, 0.04, 0.04, 0.3) }],
    [3, 'io', { ...both(0.36, 0.2, 0), ...ropes(80, 20, 0.5), spin: 720, ...turn(-6, -6, 0, 6), kp: 0, ...feet(-0.16, -0.24, 0.16, 0.14, 0.34, 0.42) }],
  ),
  // Pesca: se dobla hacia abajo, lanza en vertical y sube la presa echando el cuerpo atrás.
  pesca: clip(
    [0, 'lin', { ...HOLD, ...both(0.26, 0.24, 0.02), ...ropes(80, 60, 0.4), ...turn(0, 0, -4, 4), ...sink(0), ...feet(-0.14, -0.2, 0.14, 0.04, 0.42, 0.5) }],
    [0.36, 'out', { ...both(0.16, 0.56, -0.12), ...ropes(30, 118, 0.8), ...turn(0, 0, -24, -10), kp: 0, ...feet(-0.14, -0.44, 0.14, -0.3, 0.5, 0.56) }],
    [0.62, 'in', { ...both(-0.02, -0.12, 0.56), ...ropes(8, -56, 1), ...turn(0, 0, 40, 36), kp: -26, ...feet(-0.14, -0.6, 0.14, -0.5, 0.62, 0.76) }],
    [1.14, 'lin', { ...both(-0.02, -0.36, 0.48), ...ropes(8, -66, 1), ...turn(0, 0, 46, 40), kp: -30 }],
    [1.35, 'lin', {}],
    [2.1, 'out', { ...both(0.24, 0.3, 0.02), ...ropes(20, -20, 0.6), ...turn(0, 0, -26, -22), kp: 6, ...feet(-0.16, 0.3, 0.16, 0.46, 0.5, 0.64) }],
    [3, 'io', { ...both(0.32, 0, 0.04), ...ropes(80, 0, 0.5), ...turn(-6, -6, 0, 6), kp: -4, ...feet(-0.16, -0.24, 0.16, 0.14, 0.36, 0.42) }],
  ),
};

/**
 * `lag`: ticks que tarda la onda de la mano a la punta. `side`: hacia dónde barre el golpe, en grados
 * desde el frente (positivo = izquierda): chispas y víctima salen por ahí.
 */
export const WHIP_FEEL: Record<string, { lag: number; side: number }> = {
  c1: { lag: 3, side: 62 }, c2: { lag: 3, side: 68 }, c3: { lag: 3, side: 0 }, c4: { lag: 3, side: 0 },
  ch1: { lag: 4.5, side: 0 }, ch2: { lag: 3.5, side: 0 }, ch3: { lag: 2.5, side: 60 }, clh: { lag: 3.5, side: 0 },
  cllh: { lag: 2.5, side: 60 }, claunch: { lag: 2.5, side: 0 }, cestela: { lag: 2.5, side: 0 }, ccontra: { lag: 2.5, side: 60 },
  ca1: { lag: 3, side: 62 }, ca2: { lag: 3, side: 68 }, ca3: { lag: 2.5, side: 60 }, ca4: { lag: 3.5, side: 0 },
  crelift: { lag: 2.5, side: 40 }, pesca: { lag: 3.5, side: 0 },
};

const RATE = 40;
/** Rumbo (con el giro del cuerpo), elevación y longitud de cada mano, muestreados una vez por clip. */
export interface AimTrack {
  az: Float32Array;
  el: Float32Array;
  ext: Float32Array;
  /** Esta mano pega en este ataque. */
  used: boolean;
}
export const AIM: Record<string, readonly [AimTrack, AimTrack]> = Object.fromEntries(
  Object.entries(WHIP_CLIPS).map(([id, c]) => {
    const track = (az: 'az' | 'laz', el: 'el' | 'lel', ext: 'ext' | 'lext'): AimTrack => {
      const n = RATE * 3 + 1;
      const t: AimTrack = { az: new Float32Array(n), el: new Float32Array(n), ext: new Float32Array(n), used: false };
      for (let i = 0; i < n; i++) {
        const p = i / RATE;
        t.az[i] = sampleKey(c, p, az) + sampleKey(c, p, 'spin');
        t.el[i] = sampleKey(c, p, el);
        t.ext[i] = sampleKey(c, p, ext);
      }
      t.used = Math.max(...t.ext) >= 1;
      return t;
    };
    return [id, [track('az', 'el', 'ext'), track('laz', 'lel', 'lext')] as const];
  }),
);

export function aimAt(track: Float32Array, phase: number): number {
  const x = Math.min(track.length - 1.001, Math.max(0, phase * RATE));
  const i = Math.floor(x);
  return track[i]! + (track[i + 1]! - track[i]!) * (x - i);
}

/** Tick en el que el primer golpe del ataque alcanza a alguien. */
export const contactTick = (d: AttackDef): number => ticks(d.hits[0]!.from ?? d.startup) + 1;
export const phaseOf = attackPhase;
