import { BufferGeometry, CylinderGeometry, Float32BufferAttribute, SphereGeometry, Vector3, type Color } from 'three';
import { faceBones, flexFace, type FaceDef } from '../../anim/face';
import { handBones, pinHand } from '../../anim/fingers';
import type { Temper } from '../../anim/life';
import type { Give } from '../../anim/slack';
import { sculptPose, type Skeleton } from '../../bodyRig';
import { Clay, ball, cord, rows, smooth, trunk, type Lump, type Mass, type Skin, type Slice } from '../../clay';
import { Geo } from '../../geo';
import { looseHand } from '../mario/body';
import { handMasses } from '../tanedoraBody';
import { SEWN, baggy, drape, quilt, skull, tube, type P3 } from '../yugen/body';
import { TONE } from './tones';

/** Más ancho que nadie: espalda de oso, cuello hundido entre los hombros y brazos largos. */
export const SKELETON: Skeleton = { hip: 1.04, shoulder: 0.55, shoulderR: 0.362, shoulderL: 0.362, upper: 0.345, fore: 0.365, thigh: 0.52, shin: 0.522, hips: 0.152, neck: [0.095, 0.055] };
const { upper: UPPER, fore: FORE, thigh: THIGH } = SKELETON;
/** Del tobillo a la suela. */
export const SOLE = 0.066;
/** De dónde cuelgan los bajos de la toga. */
export const WAIST = [0.31, 0.262] as const;
/** Tamaño de las manos respecto a las de la Tañedora. */
export const HANDS = 1.6;
const RAD = Math.PI / 180;
const BOTH = [-1, 1] as const;

type Field = (x: number, y: number, z: number) => number;
const over = (lumps: readonly Lump[], k: number): Field => (x, y, z) => lumps.reduce((d, l) => smooth(d, l.d(x, y, z), l.k ?? k), 1);
const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

// --- Mono de trabajo.
const TORSO: readonly Slice[] = [
  { y: -0.13, rx: 0.25, rz: 0.205, z: 0.02 }, { y: 0, rx: 0.268, rz: 0.222, z: 0.026 }, { y: 0.13, rx: 0.288, rz: 0.225, z: 0.012 }, { y: 0.27, rx: 0.322, rz: 0.22, z: -0.008 },
  { y: 0.4, rx: 0.342, rz: 0.218, z: -0.034 }, { y: 0.49, rx: 0.302, rz: 0.19, z: -0.046 }, { y: 0.56, rx: 0.2, rz: 0.15, z: -0.044 }, { y: 0.62, rx: 0.12, rz: 0.108, z: -0.012 },
];
const crumple = (y: number, a: number): number => 0.005 * Math.sin(a * 6 + Math.sin(y * 15) * 1.6) + 0.003 * Math.sin(y * 40 + a * 4);
const torsoLumps: Lump[] = [
  trunk('chest', TORSO, TONE.cobalt, { square: 0.88, puff: crumple }),
  // Trapecios y joroba de oso.
  ...BOTH.map((s) => cord('chest', [[s * 0.05, 0.6, -0.03, 0.075], [s * 0.18, 0.572, -0.05, 0.098], [s * 0.315, 0.53, -0.02, 0.102]], TONE.cobalt, { k: 0.05 })),
  ball('chest', [0, 0.42, -0.17], [0.255, 0.17, 0.1], TONE.cobalt, { k: 0.08 }),
  ...BOTH.map((s) => ball('chest', [s * 0.125, 0.39, 0.13], [0.125, 0.09, 0.06], TONE.cobalt, { k: 0.06 })),
];
const torso = over(torsoLumps, 0.04);

const SLEEVE = [[0.125, 0.035], [0.1, 0.082], [0.05, 0.12], [0, 0.138], [-0.07, 0.142], [-0.15, 0.134], [-0.235, 0.12]] as const;
const sleeve = (bone: string): Lump => trunk(bone, rows(SLEEVE, 1.02), TONE.cobalt, {
  puff: (y, a) => 0.005 * Math.sin(a * 5 + y * 28) + 0.006 * Math.sin(y * 60 + a) * Math.exp(-(((y + 0.2) / 0.05) ** 2)), soft: baggy(0, -0.26),
});
const LEG = [[0.05, 0.115], [-0.03, 0.142], [-0.18, 0.152], [-0.38, 0.146], [-THIGH - 0.02, 0.134]] as const;
const CALF = [[0.09, 0.105], [0.03, 0.132], [-0.1, 0.136], [-0.22, 0.142], [-0.33, 0.138], [-0.385, 0.112]] as const;
const overallMass = (): Mass => ({
  cell: 0.0245, blend: 0.04, grip: 0.026,
  lumps: [
    ...torsoLumps, sleeve('uarmR'), sleeve('uarmL'),
    trunk('pelvis', [{ y: 0.12, rx: 0.252, rz: 0.208, z: 0.02 }, { y: 0.02, rx: 0.264, rz: 0.21, z: 0.014 }, { y: -0.08, rx: 0.262, rz: 0.196, z: 0.004 }, { y: -0.16, rx: 0.232, rz: 0.17 }, { y: -0.22, rx: 0.14, rz: 0.11 }], TONE.cobalt, { square: 0.88, puff: crumple }),
    ...['', ':1'].flatMap((t) => [
      trunk(`thigh${t}`, rows(LEG, 1.05), TONE.cobalt, { puff: (y, a) => 0.007 * Math.sin(a * 5 + Math.sin(y * 9) * 1.3) + 0.007 * Math.sin(y * 58 + a * 1.4) * Math.exp(-(((y + THIGH - 0.03) / 0.08) ** 2)), soft: baggy(-0.06, -THIGH - 0.03) }),
      trunk(`shin${t}`, rows(CALF, 1.03), TONE.cobalt, { puff: (y, a) => 0.006 * Math.sin(a * 5 + y * 11) + 0.009 * Math.sin(y * 66 + a * 1.3) * Math.exp(-(((y + 0.32) / 0.07) ** 2)), soft: baggy(0.03, -0.385) }),
    ]),
  ],
});

// --- Toga: del hombro izquierdo a la cintura derecha, por delante y por detrás.
const LIFT = 0.024;
/** Metros bajo el borde de la toga; negativo, donde no llega. */
const under = (x: number, y: number): number => 0.8 * (x - 0.09) - 0.6 * (y - 0.6);
/** Los pliegues nacen del broche del hombro y se abren hacia la cintura. */
const folds = (x: number, y: number, z: number): number => {
  const [dx, dy] = [x - 0.25, 0.64 - y];
  const a = Math.atan2(dx, dy + 0.05);
  const far = clamp01(Math.hypot(dx, dy) * 3.2 - 0.25);
  const side = z < 0 ? 1.7 : 0;
  return far * clamp01((y + 0.06) * 7) * (0.012 + 0.021 * Math.sin(a * 13 + side + Math.sin(dy * 6) * 0.9) + 0.007 * Math.sin(a * 29 + dy * 9 + side));
};
const wrap: Field = (x, y, z) => Math.max((torso(x, y, z) - LIFT - folds(x, y, z)) * 0.8, -under(x, y), -0.055 - y);
/** La luz apenas marca el blanco: el fondo de cada pliegue lleva su sombra. */
const shaded = (deep: number): Color => (deep < -0.45 ? TONE.marbleShade : deep < 0.05 ? TONE.marbleMid : TONE.marble);
/** Superficie del torso vista desde delante (`1`) o desde detrás (`-1`), a `lift` metros de la ropa. */
function skinAt(x: number, y: number, face: 1 | -1, lift: number): number {
  let z = face * 0.5;
  for (let i = 0; i < 50; i++) z -= face * Math.max(0, torso(x, y, z) - lift) * 0.8;
  return z;
}
/** El borde, enrollado: tres vueltas de tela que se cruzan. */
function roll(face: 1 | -1): Lump[] {
  return [-1, 0, 1].map((n) => {
    const pts = Array.from({ length: 11 }, (_, i): readonly [number, number, number, number] => {
      const t = i / 10;
      const off = n * 0.024 + 0.012 * Math.sin(t * 7 + n * 2.1);
      const [x, y] = [0.135 - 0.45 * t + off * 0.8, 0.66 - 0.57 * t - off * 0.6];
      // En el costado el torso se acaba: el rollo se queda donde aún hay ropa debajo.
      let inside = x;
      for (let n = 0; n < 12 && y < 0.5 && torso(inside, y, 0) > -0.045; n++) inside *= 0.97;
      return [inside, y, skinAt(inside, y, face, 0.018 + (n === 0 ? 0.014 : 0)), 0.024 + 0.005 * Math.sin(t * 9 + n)];
    });
    return cord('chest', pts, n ? TONE.marble : TONE.marbleMid, { k: 0.008 });
  });
}
const shawl = trunk('uarmL', rows([[0.135, 0.05], [0.11, 0.098], [0.055, 0.145], [0, 0.162], [-0.09, 0.17], [-0.2, 0.18], [-0.34, 0.192]].map(([y, w]) => [y!, w!] as const), 1.03), (x, y, z) => shaded(Math.sin(Math.atan2(x, z) * 7 + Math.sin(y * 9)) + (y > 0 ? 0.8 + y * 6 : 0.1)), {
  puff: (y, a) => clamp01(0.5 - y * 3.4) * (0.017 * Math.sin(a * 7 + Math.sin(y * 9)) + 0.006 * Math.sin(a * 15 - y * 12)), soft: baggy(0.02, -0.66),
});
const togaMass = (): Mass => ({
  cell: 0.0165, blend: 0.022, grip: 0.022,
  lumps: [
    { bone: 'chest', d: wrap, min: [-0.4, -0.13, -0.38], max: [0.44, 0.72, 0.34], color: (x, y, z) => shaded((folds(x, y, z) - 0.012) / 0.021 + (y > 0.5 ? 0.6 : 0)), soft: (x, y, z) => [clamp01((0.18 - y) / 0.4), Math.sign(x), Math.sign(z)] },
    ...roll(1), ...roll(-1), shawl,
  ],
  // Hueco por abajo: es una tela sobre el brazo, no una manga maciza.
  carve: [{ bone: 'uarmL', min: [-0.22, -0.42, -0.22], max: [0.22, -0.17, 0.22], k: 0.006, color: TONE.marbleShade, d: (x, y, z) => Math.max(shawl.d(x, Math.max(y, -0.33), z) + 0.034, y + 0.2) }],
});
/** Cenefa cobalto junto al borde de la toga. */
const trimMass = (): Mass => ({
  cell: 0.0105, blend: 0.002,
  lumps: [{
    bone: 'chest', min: [-0.4, -0.1, -0.38], max: [0.44, 0.66, 0.34], color: TONE.cobalt,
    d: (x, y, z) => {
      const w = wrap(x, y, z);
      return Math.max(w - 0.004, -w - 0.014, Math.abs(under(x, y) - 0.092) - 0.0125, y - 0.56);
    },
  }],
});

// --- Carne.
const dirty = (bone: number) => (x: number, y: number, z: number): Color => (Math.sin(x * 37 + bone) + Math.sin(y * 29 + z * 41) + Math.sin(z * 53 - y * 17 + bone * 2) > 1.35 ? TONE.grime : TONE.skin);
const armMass = (): Mass => ({
  cell: 0.0165, blend: 0.026, grip: 0.014,
  lumps: BOTH.flatMap((s) => {
    const n = s < 0 ? 'R' : 'L';
    return [
      trunk(`uarm${n}`, rows([[-0.2, 0.102], [-0.27, 0.101], [-UPPER, 0.086], [-UPPER - 0.035, 0.066]]), TONE.skin),
      trunk(`farm${n}`, rows([[0.055, 0.052], [0.02, 0.084], [-0.05, 0.109], [-0.12, 0.109], [-0.2, 0.094], [-0.29, 0.073], [-0.36, 0.061]], 1.05), dirty(s)),
    ];
  }),
});
function headMass(): Mass {
  return {
    cell: 0.0074, blend: 0.015, grip: 0.022,
    lumps: [
      trunk('head', [-0.05, -0.028, 0.004, 0.036, 0.074, 0.112, 0.15, 0.186, 0.2].map((y) => skull(y, 0.007)), TONE.skin, { square: 0.92 }),
      trunk('chest', [{ y: 0.53, rx: 0.15, rz: 0.12, z: -0.02 }, { y: 0.6, rx: 0.104, rz: 0.1, z: 0.01 }, { y: 0.68, rx: 0.088, rz: 0.088, z: 0.042 }], TONE.skin, { k: 0.03 }),
      // Ceño que pesa, pómulos llenos y nariz de patata.
      cord('head', [[-0.076, 0.103, 0.083, 0.011], [-0.036, 0.107, 0.107, 0.0135], [0, 0.104, 0.112, 0.0105], [0.036, 0.107, 0.107, 0.0135], [0.076, 0.103, 0.083, 0.011]], TONE.skin),
      ...BOTH.map((k) => ball('head', [k * 0.06, 0.05, 0.088], [0.034, 0.024, 0.027], TONE.skin, { k: 0.022, turn: k * 0.3 })),
      cord('head', [[0, 0.1, 0.112, 0.0115], [0, 0.078, 0.13, 0.0155], [0, 0.057, 0.142, 0.022]], TONE.skin, { k: 0.012 }),
      ...BOTH.map((k) => ball('head', [k * 0.021, 0.0535, 0.128], [0.0145, 0.0125, 0.0165], TONE.skin, { k: 0.008 })),
      cord('head', [[-0.02, -0.005, 0.127, 0.006], [0, -0.008, 0.132, 0.0078], [0.02, -0.005, 0.127, 0.006]], TONE.lip, { k: 0.004 }),
      ...BOTH.map((k) => ball('head', [k * 0.115, 0.066, -0.008], [0.0125, 0.033, 0.022], TONE.skin, { k: 0.008, turn: k * 0.2 })),
    ],
    carve: BOTH.map((k) => ({ ...ball('head', [k * 0.041, 0.0855, 0.123], [0.0235, 0.0125, 0.018], TONE.skin, { k: 0.012 }), color: undefined as never })),
  };
}

/**
 * Barba hasta medio pecho. La raíz va con la cabeza y las puntas con el pecho: al mirar abajo se dobla
 * en vez de clavarse en la toga.
 */
function beardMass(): Mass {
  const lock = (bone: string, pts: readonly (readonly [number, number, number, number])[], k = 0.012, tone: Color = TONE.beard): Lump => cord(bone, pts, tone, { k });
  const shell = trunk('head', [skull(0.1, 0.012), skull(0.074, 0.018), skull(0.036, 0.026), skull(0.004, 0.032), skull(-0.028, 0.038), { y: -0.07, rx: 0.103, rz: 0.075, z: 0.068 }, { y: -0.12, rx: 0.092, rz: 0.058, z: 0.095 }], TONE.beard, { square: 0.92, puff: (y, a) => 0.004 * Math.sin(a * 19 + y * 34) });
  const jaw: Lump = {
    ...shell,
    d(x, y, z) {
      const deg = Math.abs(Math.atan2(x, z)) / RAD;
      // Bajo el labio, por el carrillo y hasta la patilla.
      const top = deg < 18 ? 0.002 : deg < 80 ? 0.002 + ((deg - 18) / 62) * 0.09 : 0.1;
      return Math.max(shell.d(x, y, z), (y - top) * 0.8, (deg - 104) * 0.0018);
    },
  };
  const long = [-0.105, -0.078, -0.052, -0.026, 0, 0.026, 0.052, 0.078, 0.105].map((x, i) => {
    const tip = 0.215 + Math.abs(x) * 1.15 + (i % 2) * 0.026;
    const w = Math.sin(i * 1.9) * 0.012;
    return lock('chest', [[x * 0.95, 0.625, 0.135 - Math.abs(x) * 0.5, 0.036], [x * 1.12 + w, 0.52, 0.19 - Math.abs(x) * 0.42, 0.04], [x * 1.02 - w, 0.41, 0.232 - Math.abs(x) * 0.3, 0.034], [x * 0.78 + w, tip + 0.055, 0.254 - Math.abs(x) * 0.25, 0.021], [x * 0.6 - w * 0.6, tip, 0.256 - Math.abs(x) * 0.2, 0.004]]);
  });
  // Mechones por delante, más finos, que dan el dibujo.
  const front = [-0.066, -0.035, -0.008, 0.02, 0.047, 0.07].map((x, i) => {
    const w = Math.sin(i * 2.7 + 1) * 0.014;
    return lock('chest', [[x, 0.6, 0.176 - Math.abs(x) * 0.6, 0.017], [x * 1.1 + w, 0.51, 0.232 - Math.abs(x) * 0.5, 0.02], [x - w, 0.41, 0.264 - Math.abs(x) * 0.36, 0.017], [x * 0.7 + w * 0.7, 0.315 + (i % 3) * 0.02, 0.27 - Math.abs(x) * 0.25, 0.004]], 0.007, i % 2 ? TONE.beard : TONE.beardLight);
  });
  const mustache = [lock('head', [[-0.016, 0.022, 0.139, 0.0135], [0.016, 0.022, 0.139, 0.0135]], 0.008), lock('head', [[-0.012, 0.007, 0.137, 0.0105], [0.012, 0.007, 0.137, 0.0105]], 0.006), ...BOTH.flatMap((s) => [
    lock('head', [[s * 0.004, 0.034, 0.138, 0.0125], [s * 0.032, 0.026, 0.135, 0.0165], [s * 0.062, 0.002, 0.118, 0.0145], [s * 0.082, -0.034, 0.1, 0.004]], 0.006, TONE.beardLight),
    lock('head', [[s * 0.008, 0.022, 0.138, 0.01], [s * 0.034, 0.01, 0.137, 0.0145], [s * 0.056, -0.018, 0.124, 0.012], [s * 0.066, -0.056, 0.115, 0.004]], 0.006),
  ])];
  const brows = BOTH.flatMap((s) => [
    lock('head', [[s * 0.012, 0.1, 0.124, 0.0085], [s * 0.042, 0.109, 0.121, 0.0118], [s * 0.078, 0.108, 0.092, 0.0048]], 0.004),
    lock('head', [[s * 0.028, 0.104, 0.128, 0.006], [s * 0.058, 0.112, 0.113, 0.0072], [s * 0.084, 0.102, 0.09, 0.003]], 0.004),
  ]);
  // Melena que asoma bajo el casco.
  const mane = Array.from({ length: 11 }, (_, i) => {
    const a = (84 + (i / 10) * 192) * RAD;
    const [s, c] = [Math.sin(a), Math.cos(a)];
    const out = 0.004 + 0.012 * (i % 2);
    return lock('head', [[s * 0.106, 0.135, c * 0.108, 0.018], [s * (0.115 + out), 0.07, c * (0.117 + out), 0.023], [s * (0.118 + out), 0.005, c * (0.125 + out), 0.021], [s * (0.124 + out * 1.4), -0.04 - (i % 3) * 0.012, c * (0.13 + out), 0.005]]);
  });
  return { cell: 0.0112, blend: 0.01, grip: 0.034, lumps: [jaw, ...long, ...front, ...mustache, ...brows, ...mane] };
}

const knee = trunk('shin', rows(CALF, 1.03), TONE.leather);
const pad = (bone: string, w: number, h: number, lift: number, color: Color): Lump => ({
  bone, color, k: 0.003, min: [-0.13, -0.16, 0], max: [0.13, 0.13, 0.26],
  d: (x, y, z) => Math.max(knee.d(x, Math.min(y, 0.03), z) - lift, (Math.hypot(x / w, (y - 0.005) / h) - 1) * w, 0.02 - z),
});
/** Rodilleras: una placa de cuero abombada sobre cada rodilla. */
const padMass = (): Mass => ({
  cell: 0.0125, blend: 0.012, grip: 0.02,
  lumps: ['', ':1'].flatMap((t) => [
    pad(`shin${t}`, 0.092, 0.118, 0.026, TONE.leather), pad(`shin${t}`, 0.058, 0.074, 0.038, TONE.leatherDark),
  ]),
});

const bootMass = (): Mass[] => ['', ':1'].flatMap((t) => {
  const b = `boot${t}`;
  const foot = (k: number, color: Color): Lump[] => [
    cord(b, [[0, -0.004, -0.04, 0.058 * k], [0, 0, 0.03, 0.061 * k], [0, -0.01, 0.1, 0.058 * k], [0, -0.014, 0.165, 0.055 * k], [0, -0.018, 0.188, 0.048 * k]], color),
    ...BOTH.map((s) => cord(b, [[s * 0.017, -0.02, 0.075, 0.051 * k], [s * 0.021, -0.023, 0.16, 0.049 * k]], color)),
  ];
  const floor = { bone: b, min: [-0.2, -0.2, -0.2], max: [0.2, 0, 0.3], k: 0.004, d: (_x: number, y: number) => y + SOLE - 0.022 } as const;
  return [
    { cell: 0.0125, blend: 0.032, lumps: [trunk(b, rows([[0.19, 0.1], [0.12, 0.098], [0.04, 0.078], [-0.02, 0.066]]), TONE.boot, { puff: (y, a) => 0.004 * Math.sin(y * 90 + Math.cos(a) * 2) }), ...foot(1, TONE.boot)], carve: [floor] },
    { cell: 0.012, blend: 0.02, lumps: foot(1.06, TONE.ironDark), carve: [floor, { bone: b, min: [-0.2, -0.2, -0.2], max: [0.2, 0.2, 0.18], k: 0.006, d: (_x, _y, z) => z - 0.148 }] },
  ];
});

// --- Lo duro.
/** Casco de minero: bronce abollado, cresta, ala corta y la lámpara encendida. */
function helmet(g: Geo): void {
  const tilt = -0.13;
  const [y0, z0] = [0.128, -0.006];
  const [c, s] = [Math.cos(tilt), Math.sin(tilt)];
  const at = (x: number, y: number, z: number): P3 => [x, y0 + y * c - z * s, z0 + y * s + z * c];
  const rot: P3 = [tilt, 0, 0];
  g.shell([[0, 0.158], [0.045, 0.153], [0.088, 0.13], [0.118, 0.086], [0.13, 0.035], [0.132, 0]], 22, TONE.bronze, { dent: 0.034 }, { at: at(0, 0, 0), rot, scale: [1, 1, 1.09], vary: 0.06 });
  g.shell([[0.128, 0.014], [0.146, 0.006], [0.172, -0.008], [0.184, -0.018], [0.178, -0.024], [0.146, -0.006], [0.126, -0.002]], 26, TONE.bronze, { dent: 0.016 }, { at: at(0, 0, 0.01), rot, scale: [0.96, 1, 1.12], vary: 0.06 });
  g.torus(0.1335, 0.0075, 22, TONE.bronzeDark, { at: at(0, 0.014, 0), rot: [Math.PI / 2 + tilt, 0, 0], scale: [1, 1.09, 1] });
  // Cresta: un disco que asoma de la cúpula.
  g.add(new CylinderGeometry(1, 1, 0.026, 26, 1, false, 0, Math.PI), TONE.bronzeDark, { at: at(0, 0.002, 0), rot: [tilt, 0, Math.PI / 2], scale: [0.17, 1, 0.152], vary: 0.05 });
  for (let i = 0; i < 10; i++) {
    const a = ((i + 0.5) / 10) * Math.PI * 2;
    g.ico(0.0072, 1, TONE.bronzeDark, { at: at(Math.sin(a) * 0.133, 0.032, Math.cos(a) * 0.145) });
  }
  // Remiendo: una chapa clavada sobre el peor golpe.
  g.box(0.062, 0.05, 0.006, TONE.bronzeDark, { at: at(-0.09, 0.094, 0.066), rot: [-0.62, -0.86, 0.35], vary: 0.1 });
  // Lámpara: soporte, cazo, aro y cristal.
  g.box(0.046, 0.06, 0.03, TONE.bronzeDark, { at: at(0, 0.058, 0.142), rot: [tilt - 0.25, 0, 0], vary: 0.08 });
  g.cyl(0.044, 0.03, 0.052, 14, TONE.bronze, { at: at(0, 0.07, 0.174), rot: [Math.PI / 2 + tilt, 0, 0], vary: 0.06 });
  g.torus(0.0425, 0.0075, 16, TONE.bronzeDark, { at: at(0, 0.07, 0.202), rot });
  g.ico(0.036, 3, TONE.lamp, { at: at(0, 0.07, 0.2), rot, scale: [1, 1, 0.45], glow: 2.3, vary: 0 });
  g.cyl(0.009, 0.009, 0.026, 8, TONE.bronzeDark, { at: at(0, 0.119, 0.172), rot });
  // Correa que se pierde en la barba.
  for (const k of BOTH) g.box(0.01, 0.12, 0.022, TONE.leatherDark, { at: [k * 0.119, 0.068, 0.034], rot: [0.12, 0, k * 0.05], vary: 0.08 });
}
const EYES: P3 = [0.041, 0.0855, 0.0965];
const eyeAt = (s: number): P3 => [s * EYES[0], EYES[1], EYES[2]];
const orb = (r: number, from: number, to: number): BufferGeometry => new SphereGeometry(r, 18, 10, 0, Math.PI * 2, from, to - from);
function irises(): Geo {
  const g = new Geo({ ...SEWN, seed: 5 });
  for (const s of BOTH) {
    const place = { at: eyeAt(s), rot: [Math.PI / 2, s * 0.1, 0] as P3, vary: 0 };
    g.add(orb(0.0169, 0, 0.44), TONE.pupil, place);
    g.add(orb(0.0172, 0, 0.37), TONE.cobalt, { ...place, glow: 0.12 });
    g.add(orb(0.0175, 0, 0.19), TONE.pupil, place);
  }
  return g;
}
/** Párpados de quien lleva razón y no tiene prisa por demostrarlo. */
function lids(): Geo {
  const g = new Geo({ ...SEWN, seed: 5 });
  for (const s of BOTH) g.add(orb(0.0188, 0, 1.36), TONE.skin, { at: eyeAt(s), rot: [0.14, 0, s * -0.12], vary: 0 });
  return g;
}
function head(): Geo {
  const g = new Geo({ ...SEWN, seed: 5 });
  for (const s of BOTH) {
    const c = eyeAt(s);
    g.add(orb(0.0165, 0, Math.PI), TONE.eye, { at: c, vary: 0 });
    g.add(orb(0.0186, 1.93, Math.PI), TONE.skin, { at: c, vary: 0 });
  }
  helmet(g);
  return g;
}
/** Bolsillo, botones y el broche de la toga: una tuerca de mina. */
function chestTrim(): Geo {
  const g = new Geo({ ...SEWN, seed: 8 });
  const front = (x: number, y: number, lift: number): P3 => [x, y, skinAt(x, y, 1, lift)];
  const lean = 0.1;
  g.box(0.105, 0.115, 0.014, TONE.cobaltDark, { at: front(-0.185, 0.355, 0.006), rot: [-lean, -0.42, 0], vary: 0.05 });
  g.box(0.113, 0.034, 0.02, TONE.cobaltDark, { at: front(-0.185, 0.41, 0.009), rot: [-lean, -0.42, 0], vary: 0.05 });
  g.cyl(0.0095, 0.0095, 0.012, 8, TONE.bronze, { at: front(-0.187, 0.402, 0.021), rot: [Math.PI / 2 - lean, 0, 0.42] });
  // Tiza y puntero en el bolsillo.
  g.cyl(0.0085, 0.0085, 0.07, 7, TONE.marble, { at: front(-0.158, 0.442, 0.012), rot: [0, 0, 0.16] });
  g.cyl(0.0065, 0.0065, 0.09, 7, TONE.iron, { at: front(-0.212, 0.447, 0.012), rot: [0, 0, -0.1] });
  // Cuello del mono, vuelto.
  drape(g, [{ y: 0.575, rx: 0.165, rz: 0.142, z: -0.012, arc: [36, 324], dip: 0.04 }, { y: 0.625, rx: 0.132, rz: 0.126, z: 0.012, arc: [32, 328], dip: 0.03 }, { y: 0.6, rx: 0.172, rz: 0.158, z: 0.004, arc: [34, 326], dip: 0.04 }], TONE.cobaltDark, { seg: 14, thick: 0.012 });
  const pin: P3 = [0.215, 0.6, skinAt(0.215, 0.56, 1, 0.04) * 0.62];
  g.cyl(0.048, 0.048, 0.024, 6, TONE.bronze, { at: pin, rot: [0.95, 0.25, 0], vary: 0.08 });
  g.cyl(0.024, 0.024, 0.03, 12, TONE.cobalt, { at: pin, rot: [0.95, 0.25, 0], glow: 0.5 });
  return g;
}
/** Cinturón de herramientas por encima de la toga. */
function belt(): Geo {
  const g = new Geo({ ...SEWN, seed: 3 });
  drape(g, [{ y: 0.03, rx: 0.324, rz: 0.284, z: 0.002 }, { y: 0.105, rx: 0.32, rz: 0.28, z: 0.006 }], TONE.leather, { seg: 16, square: 0.9, thick: 0.02, vary: 0.07 });
  g.box(0.1, 0.092, 0.018, TONE.bronze, { at: [-0.05, 0.067, 0.287], rot: [0, -0.1, 0], vary: 0.08 });
  g.box(0.058, 0.05, 0.022, TONE.leatherDark, { at: [-0.05, 0.067, 0.289], rot: [0, -0.1, 0] });
  g.box(0.012, 0.07, 0.024, TONE.bronzeDark, { at: [-0.05, 0.067, 0.292], rot: [0, -0.1, 0] });
  // Zurrón de cuero con cuñas y un pergamino.
  const r: P3 = [0, -1.25, 0];
  g.box(0.13, 0.15, 0.06, TONE.leather, { at: [-0.305, -0.03, 0.07], rot: r, vary: 0.07 });
  g.box(0.138, 0.062, 0.07, TONE.leatherDark, { at: [-0.308, 0.022, 0.071], rot: r, vary: 0.07 });
  g.cyl(0.011, 0.011, 0.014, 8, TONE.bronze, { at: [-0.344, 0.002, 0.083], rot: [0, 0, Math.PI / 2] });
  g.cyl(0.02, 0.02, 0.17, 10, TONE.marble, { at: [-0.3, 0.09, 0.03], rot: [0.3, 0, 0.1], vary: 0.03 });
  g.torus(0.0205, 0.004, 10, TONE.cobalt, { at: [-0.3, 0.1, 0.033], rot: [Math.PI / 2 + 0.3, 0, 0.1] });
  return g;
}
function bootTrim(): Geo {
  const g = new Geo({ ...SEWN, seed: 6 });
  const sole = (z0: number, z1: number, w: number, h: number): void => void g.box(w, h, z1 - z0, TONE.sole, { at: [0, -SOLE + h / 2, (z0 + z1) / 2], vary: 0.1 });
  sole(-0.102, 0, 0.142, 0.038);
  sole(-0.02, 0.212, 0.166, 0.028);
  g.torus(0.102, 0.012, 14, TONE.leather, { at: [0, 0.186, -0.004], rot: [Math.PI / 2, 0, 0] });
  for (const y of [0.05, 0.085, 0.12]) g.box(0.085, 0.011, 0.014, TONE.marbleShade, { at: [0, y, 0.076 + (y - 0.05) * 0.2], vary: 0.08 });
  return g;
}

export const FACE: FaceDef = {
  eye: EYES, lid: 0.62, look: 0.0024,
  brow: { at: [0.048, 0.107, 0.116], r: 0.042 },
  // La boca se la tapa el bigote: lo que se ve es la barba, que sube y baja entera.
  jaw: { at: [0, -0.055, 0.1], r: 0.092, hinge: [0.03, 0.01], mouth: -0.004, open: 0.12 },
};

export function buildSkin(): Skin {
  const bind = sculptPose(SKELETON);
  faceBones(bind);
  handBones(bind, 'fistR', 'fistL', 'manoR', 'manoL');
  const clay = new Clay(bind);
  for (const m of [overallMass(), togaMass(), trimMass(), armMass(), headMass(), beardMass(), padMass(), ...handMasses(-1, TONE.skin, 0.061, HANDS, -FORE), ...handMasses(1, TONE.skin, 0.061, HANDS, -FORE), ...bootMass()]) clay.add(m);
  flexFace(clay, FACE);
  pinHand(clay, 'manoR', looseHand(-1, FORE, HANDS, TONE.skin));
  pinHand(clay, 'manoL', looseHand(1, FORE, HANDS, TONE.skin));
  const cuff = (): Geo => drape(new Geo(SEWN), quilt(tube([[-0.205, 0.128], [-0.262, 0.13]]), 0.012), TONE.cobaltDark, { seg: 11, thick: 0.028, vary: 0.05 });
  clay.pin('head', head().build(true)).pin('mirada', irises().build(true)).pin('parpado', lids().build(true)).pin('chest', chestTrim().build(true)).pin('pelvis', belt().build(true)).pin('uarmR', cuff().build(true)).pin('uarmL', cuff().build(true));
  for (const t of ['', ':1']) {
    const straps = new Geo({ ...SEWN, seed: 9 });
    for (const [y, r] of [[0.072, 0.128], [-0.075, 0.144]] as const) drape(straps, tube([[y - 0.014, r], [y + 0.014, r]], 1.03), TONE.leatherDark, { seg: 11, thick: 0.012, vary: 0.06 });
    for (const s of BOTH) straps.ico(0.0125, 1, TONE.bronze, { at: [s * 0.083, 0.012, 0.128], scale: [1, 1, 0.6] });
    clay.pin(`shin${t}`, straps.build(true)).pin(`boot${t}`, bootTrim().build(true));
  }
  return clay.build();
}

/** Macizo: arranca y para de una pieza, y el pecho se le llena entero. Apenas cambia de pierna: la toga le va justa a los muslos. */
export const TEMPER: Temper = { lean: 0.75, follow: 10, firm: 0.95, drag: 0.55, breath: 1.35, shift: 0.3, tire: 1 };
/** Lo que se mueve cada prenda. Quien toca tela sin ser suelto lo dice con ceros. */
const FIRM: Give = { at: 0, max: 0, puff: 0 };
export const LOOSE: Readonly<Record<string, Give>> = {
  chest: { at: 0, max: 0.022, puff: 0.02 }, uarmL: { at: -0.2, max: 0.03, puff: 0.02 }, uarmR: { at: -0.15, max: 0.01, puff: 0.01 },
  thigh: { at: -0.3, max: 0.02, puff: 0.016 }, shin: { at: -0.2, max: 0.024, puff: 0.018 }, pelvis: FIRM, farmL: FIRM, farmR: FIRM, head: FIRM,
};

/** Bajos de la toga: rumbo en grados, largo y ancho. Por la derecha de delante se abre y enseña el mono. */
export const HEM = [
  { phi: -14, l: 0.4, w: 0.2 }, { phi: 24, l: 0.56, w: 0.25 }, { phi: 66, l: 0.63, w: 0.26 }, { phi: 110, l: 0.64, w: 0.26 }, { phi: 152, l: 0.62, w: 0.26 }, { phi: 194, l: 0.58, w: 0.26 }, { phi: 234, l: 0.47, w: 0.24 },
] as const;
/** Punto de un paño: `u` de -1 a 1 a lo ancho y `v` de 0 a 1 hacia la orilla. */
export function hang(i: number, u: number, v: number): readonly [x: number, y: number, z: number] {
  const { l, w } = HEM[i]!;
  const x = u * (w / 2) * (1 + 0.3 * v);
  const fold = (0.004 + 0.019 * v) * Math.sin(u * 5.2 + i * 1.7) + 0.006 * v * Math.sin(u * 11 + i);
  return [x, 0.05 - l * v * (1 + 0.035 * Math.sin(u * 2.3 + i * 2)), 0.004 + (i % 2) * 0.006 - (x * x) / 0.52 + fold];
}
/** Un paño de los bajos: pliegues que se abren hacia la orilla, cenefa cobalto y barro. */
export function panel(i: number): BufferGeometry {
  const { l } = HEM[i]!;
  const g = new Geo({ ...SEWN, seed: 20 + i });
  const at = (u: number, v: number, deep: number): Vector3 => {
    const [x, y, z] = hang(i, u, v);
    return new Vector3(x, y, z - deep);
  };
  const sheet = (from: number, to: number, rows: number, color: Color, deep: number, back: boolean): void => {
    const [pos, N] = [[] as number[], 12];
    const quad = (...q: Vector3[]): void => void [0, 1, 2, 0, 2, 3].forEach((k) => pos.push(q[k]!.x, q[k]!.y, q[k]!.z));
    const v = (r: number): number => from + ((to - from) * r) / rows;
    const u = (c: number): number => (c / N) * 2 - 1;
    for (let r = 0; r < rows; r++) for (let c = 0; c < N; c++) {
      const q = [at(u(c), v(r), deep), at(u(c), v(r + 1), deep), at(u(c + 1), v(r + 1), deep), at(u(c + 1), v(r), deep)];
      quad(...(back ? q.reverse() : q));
    }
    // Canto: la tela tiene grueso.
    if (!back) {
      for (let r = 0; r < rows; r++) for (const c of [-1, 1]) {
        const q = [at(c, v(r), 0), at(c, v(r), DEEP), at(c, v(r + 1), DEEP), at(c, v(r + 1), 0)];
        quad(...(c > 0 ? q.reverse() : q));
      }
      if (to === 1) for (let c = 0; c < N; c++) quad(at(u(c), 1, 0), at(u(c), 1, DEEP), at(u(c + 1), 1, DEEP), at(u(c + 1), 1, 0));
    }
    const sheet = new BufferGeometry();
    sheet.setAttribute('position', new Float32BufferAttribute(pos, 3));
    sheet.setAttribute('normal', new Float32BufferAttribute(new Array(pos.length).fill(0), 3));
    g.add(sheet, color, { vary: 0.015 });
  };
  const DEEP = 0.011;
  sheet(0, 0.8, 8, TONE.marble, 0, false);
  sheet(0.8, 0.85, 1, TONE.cobalt, 0, false);
  sheet(0.85, 1, 3, TONE.marble, 0, false);
  sheet(0, 1, 7, TONE.marbleShade, DEEP, true);
  const geo = g.build(true);
  const [p, c] = [geo.getAttribute('position'), geo.getAttribute('color')];
  for (let n = 0; n < p.count; n++) {
    const [x, y] = [p.getX(n), p.getY(n)];
    const v = (0.05 - y) / l;
    const k = 0.92 * clamp01((v - 0.7 + 0.07 * Math.sin(x * 31 + i * 2.3) + 0.04 * Math.sin(x * 73 + i)) * 3.6);
    c.setXYZ(n, c.getX(n) + (TONE.earth.r - c.getX(n)) * k, c.getY(n) + (TONE.earth.g - c.getY(n)) * k, c.getZ(n) + (TONE.earth.b - c.getZ(n)) * k);
  }
  return geo;
}
/** Hasta dónde llega la espalda, con la toga puesta. Hacia -Z, en el pecho. */
export function backAt(x: number, y: number): number {
  // Arriba está el casco; abajo cuelgan los bajos.
  if (y > 0.62) return Math.abs(x) < 0.2 ? -0.2 : -0.1;
  if (y < -0.04) return -0.285 - 0.07 * clamp01((-0.04 - y) / 0.6);
  let z = -0.6;
  for (let i = 0; i < 50; i++) z += Math.max(0, torso(x, y, z) - LIFT - 0.034) * 0.8;
  return z;
}
