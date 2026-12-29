import type { BufferGeometry } from 'three';
import type { Give } from '../../anim/slack';
import { faceBones, flexFace, type FaceDef } from '../../anim/face';
import { handBones, pinHand } from '../../anim/fingers';
import type { Temper } from '../../anim/life';
import { sculptPose, type Skeleton } from '../../bodyRig';
import { Clay, cord, rows, trunk, type Lump, type Mass, type Skin } from '../../clay';
import { Geo } from '../../geo';
import { SEWN, drape, tube, type P3 } from '../yugen/body';
import { FLOW, coatMasses, collarPiping, cuff, elbow } from './coat';
import { buildHands, palms } from './hands';
import { EYES, headMasses, headTrim, lids, sheet } from './head';
import { TONE } from './tones';

/** Delgada y recta. De alto, entre la Tañedora y Yugen. */
export const SKELETON: Skeleton = { hip: 0.945, shoulder: 0.51, shoulderR: 0.198, shoulderL: 0.198, upper: 0.325, fore: 0.335, thigh: 0.468, shin: 0.472, hips: 0.092, neck: [0.122, 0.006] };
const { fore: FORE, thigh: THIGH, shin: SHIN } = SKELETON;
/** Del tobillo a la suela. */
export const SOLE = 0.058;

const HIPS = [{ y: 0.12, rx: 0.13, rz: 0.102 }, { y: 0.03, rx: 0.138, rz: 0.108 }, { y: -0.06, rx: 0.156, rz: 0.118 }, { y: -0.12, rx: 0.145, rz: 0.108 }, { y: -0.17, rx: 0.08, rz: 0.07 }] as const;
const hips = trunk('pelvis', HIPS, TONE.black);
/** Aire que hay hasta la ropa negra a la altura de la cintura, en la pelvis. */
export const waistAir = (x: number, y: number, z: number): number => hips.d(x, y, z);
/** Ropa negra, ceñida: es lo que dice lo delgada que es bajo la chaqueta. */
const shirtMass = (): Mass => ({
  cell: 0.018, blend: 0.026, grip: 0.018,
  lumps: [
    trunk('chest', [
      { y: -0.08, rx: 0.128, rz: 0.1 }, { y: 0.08, rx: 0.124, rz: 0.096 }, { y: 0.24, rx: 0.142, rz: 0.106 }, { y: 0.37, rx: 0.158, rz: 0.115 },
      { y: 0.47, rx: 0.15, rz: 0.104 }, { y: 0.53, rx: 0.095, rz: 0.078 }, { y: 0.575, rx: 0.062, rz: 0.061 }, { y: 0.612, rx: 0.057, rz: 0.058, z: 0.004 },
    ], TONE.black, { puff: (y, a) => 0.0024 * Math.sin(a * 6 + y * 24) }),
    hips,
    ...['', ':1'].flatMap((t) => [
      trunk(`thigh${t}`, rows([[0.02, 0.072], [-0.06, 0.089], [-0.2, 0.085], [-0.36, 0.073], [-THIGH, 0.066], [-THIGH - 0.03, 0.055]], 1.06), TONE.black, {
        puff: (y, a) => 0.0036 * Math.sin(y * 46 + Math.cos(a) * 2) * Math.exp(-(((y + THIGH - 0.04) / 0.1) ** 2)) + 0.002 * Math.sin(a * 4 + y * 9),
      }),
      // Recto hasta el tobillo, donde la tela se asienta en la bota.
      trunk(`shin${t}`, rows([[0.03, 0.058], [-0.02, 0.066], [-0.13, 0.069], [-0.26, 0.065], [-0.35, 0.062], [-0.407, 0.064], [-0.429, 0.058]], 1.04), TONE.black, {
        puff: (y, a) => 0.0045 * Math.sin(y * 74 + Math.cos(a) * 1.8) * Math.exp(-(((y + 0.377) / 0.055) ** 2)),
      }),
    ]),
  ],
});

// --- Botas: el corte y la suela comparten la misma huella.
const PRINT = [[-0.035, 0.0375], [0.018, 0.0345], [0.082, 0.0425], [0.132, 0.0385]] as const;
/** Distancia a la huella, vista desde arriba. */
function print(x: number, z: number): number {
  let best = 9;
  for (let i = 0; i < PRINT.length - 1; i++) {
    const [[a, r], [b, q]] = [PRINT[i]!, PRINT[i + 1]!];
    const t = Math.min(1, Math.max(0, (z - a) / (b - a)));
    best = Math.min(best, Math.hypot(x, z - a - (b - a) * t) - r - (q - r) * t);
  }
  return best;
}
/** Altura a la que el corte se cose a la suela. */
const WELT = -SOLE + 0.02;
const bootMass = (): Mass => ({
  cell: 0.0115, blend: 0.024, grip: 0.018,
  lumps: ['', ':1'].flatMap((t): Lump[] => [
    trunk(`shin${t}`, rows([[-0.37, 0.05], [-0.427, 0.05], [-SHIN, 0.047]], 1.05), TONE.leather),
    cord(`boot${t}`, [[0, -0.002, -0.03, 0.043], [0, 0, 0.03, 0.045], [0, -0.012, 0.09, 0.041], [0, -0.02, 0.136, 0.033]], TONE.leather),
    { bone: `boot${t}`, color: TONE.leather, k: 0.022, min: [-0.06, -0.07, -0.09], max: [0.06, 0, 0.19], d: (x, y, z) => Math.max(print(x, z), y + 0.022, -0.07 - y) },
  ]),
  carve: ['', ':1'].map((t) => ({ bone: `boot${t}`, min: [-0.1, -0.1, -0.12], max: [0.1, 0, 0.22], k: 0.002, d: (_x: number, y: number) => y - WELT + 0.004 })),
});
/** Suela de una pieza, pegada al corte por todo el borde. */
function sole(): Geo {
  const g = new Geo({ ...SEWN, seed: 3 });
  const N = 56;
  const ring = (out: number, y: number): P3[] => Array.from({ length: N + 1 }, (_, i) => {
    const a = (i / N) * Math.PI * 2;
    const [s, c, z0] = [Math.sin(a), Math.cos(a), 0.048];
    let [lo, hi] = [0, 0.2];
    for (let n = 0; n < 22; n++) {
      const m = (lo + hi) / 2;
      if (print(s * m, z0 + c * m) < out) lo = m;
      else hi = m;
    }
    return [s * lo, y, z0 + c * lo] as const;
  });
  const dot = (y: number): P3[] => Array.from({ length: N + 1 }, () => [0, y, 0.048] as const);
  g.add(sheet([dot(WELT + 0.003), ring(-0.006, WELT + 0.003), ring(0.0035, WELT), ring(0.0045, WELT - 0.005), ring(0.0035, -SOLE + 0.003), ring(0, -SOLE), dot(-SOLE)]), TONE.sole, { vary: 0 });
  return g;
}

/** Cinturón de cuero y hebilla de plata; a la izquierda, el tahalí que sale por un ojal de la chaqueta y sujeta la vaina. */
function beltTrim(): Geo {
  const g = new Geo({ ...SEWN, seed: 6 });
  drape(g, [{ y: 0.012, rx: 0.147, rz: 0.118 }, { y: 0.056, rx: 0.145, rz: 0.116 }], TONE.leather, { seg: 18, thick: 0.01, vary: 0 });
  g.box(0.046, 0.04, 0.01, TONE.silver, { at: [0, 0.034, 0.121], vary: 0.02 });
  g.box(0.03, 0.024, 0.012, TONE.leather, { at: [0, 0.034, 0.122] });
  return g;
}

/** Precisa: llega y se queda, sin pasarse. Se cansa poco y casi no se le nota. */
export const TEMPER: Temper = { lean: 0.8, follow: 19, firm: 0.92, drag: 0.7, breath: 0.8, shift: 0.8, tire: 0.7 };
export const FACE: FaceDef = {
  eye: EYES, lid: 0.66, look: 0.0024,
  brow: { at: [0.036, 0.1065, 0.104], r: 0.034 },
  jaw: { at: [0, -0.034, 0.082], r: 0.062, hinge: [0.03, 0.01], mouth: 0.0062, open: 0.13 },
};

export function buildSkin(): Skin {
  const bind = sculptPose(SKELETON);
  FLOW.forEach((_, i) => bind.set(`vuelo${i}`, bind.get('pelvis')!.clone()));
  faceBones(bind);
  const hands = buildHands(FORE);
  handBones(bind, ...Object.keys(hands));
  const clay = new Clay(bind);
  for (const m of [shirtMass(), ...coatMasses(), bootMass(), ...headMasses(), ...palms(1, FORE), ...palms(-1, FORE)]) clay.add(m);
  for (const [name, hand] of Object.entries(hands)) pinHand(clay, name, hand);
  const neck = drape(new Geo(SEWN), tube([[0.592, 0.058], [0.618, 0.0555], [0.634, 0.0555]]), TONE.blackSoft, { seg: 14, thick: 0.007, vary: 0 });
  flexFace(clay, FACE);
  clay.pin('head', headTrim().build(true)).pin('parpado', lids().build(true)).pin('chest', neck.build(true)).pin('chest', collarPiping()).pin('pelvis', beltTrim().build(true)).pin('farmR', cuff()).pin('farmL', cuff()).pin('farmR', elbow()).pin('farmL', elbow());
  const base: BufferGeometry = sole().build(true);
  for (const t of ['', ':1']) clay.pin(`boot${t}`, base);
  return clay.build();
}

/** Lo que se queda atrás: las mangas y, muy poco, el cuerpo de la chaqueta. */
const FIRM: Give = { at: 0, max: 0, puff: 0 };
export const LOOSE: Readonly<Record<string, Give>> = {
  uarmL: { at: -0.15, max: 0.014, puff: 0.01 }, uarmR: { at: -0.15, max: 0.014, puff: 0.01 }, farmL: { at: -0.12, max: 0.012, puff: 0.008 }, farmR: { at: -0.12, max: 0.012, puff: 0.008 },
  chest: FIRM, pelvis: FIRM,
};
