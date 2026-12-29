import type { Color } from 'three';
import { faceBones, flexFace, type FaceDef } from '../anim/face';
import { digits, handBones } from '../anim/fingers';
import type { Temper } from '../anim/life';
import type { Give } from '../anim/slack';
import { sculptPose, type Skeleton } from '../bodyRig';
import { Clay, ball, cord, rows, slab, trunk, type Lump, type Mass, type Skin, type Slice } from '../clay';
import { Geo, WROUGHT, madeOf, type Finish } from '../geo';
import { PAL } from '../palette';
import { baggy, drape, tube } from './yugen/body';

/** El cuerpo de la Tañedora: abrigo índigo, brazo de campana, melena blanca y sombrero. */
export const SKELETON: Skeleton = { hip: 0.94, shoulder: 0.5, shoulderR: 0.215, shoulderL: 0.2, upper: 0.31, fore: 0.33, thigh: 0.47, shin: 0.48 };
const { upper: UPPER, fore: FORE, thigh: THIGH, shin: SHIN } = SKELETON;
/** Del tobillo a la suela. */
export const SOLE = 0.055;
const SEWN: Finish = { ...WROUGHT, bevel: 0.004, wear: 0.15, crease: 0.95 };
const HALF = Math.PI / 2;

// Los mismos tonos de siempre, con su material: el azul de la piedra es aquí paño, y el abismo, cuero.
const [TROUSER, LEATHER, BAND] = [PAL.stoneDark.clone(), PAL.abyss.clone().lerp(PAL.stoneDark, 0.22), PAL.stoneDark.clone().multiplyScalar(0.8)];
const LIP = PAL.skin.clone().lerp(PAL.coralDeep, 0.3);
madeOf('cloth', TROUSER, BAND);
madeOf('leather', LEATHER);
madeOf('skin', PAL.skin, LIP);
madeOf('hair', PAL.hair);

/** Lo que se queda atrás: puntas de la melena, vuelo del abrigo y manga. El brazo de bronce, no. */
export const LOOSE: Readonly<Record<string, Give>> = {
  head: { at: 0, max: 0.05, puff: 0.018, stiff: 150, brake: 8 }, pelvis: { at: -0.05, max: 0.032, puff: 0.02 },
  uarmL: { at: -0.15, max: 0.012, puff: 0.008 }, farmL: { at: -0.2, max: 0.014, puff: 0.008 },
};
const COAT: readonly Slice[] = [
  { y: -0.05, rx: 0.138, rz: 0.106 }, { y: 0.07, rx: 0.136, rz: 0.1 }, { y: 0.19, rx: 0.15, rz: 0.108 }, { y: 0.32, rx: 0.172, rz: 0.122 },
  { y: 0.43, rx: 0.182, rz: 0.122 }, { y: 0.5, rx: 0.162, rz: 0.105, z: -0.004 }, { y: 0.55, rx: 0.104, rz: 0.084, z: -0.006 }, { y: 0.585, rx: 0.07, rz: 0.066, z: -0.004 },
];

/** Abrigo entallado, su vuelo hasta la cadera y la manga izquierda. */
const coatMass = (): Mass => ({
  cell: 0.0165, blend: 0.03, grip: 0.018,
  lumps: [
    trunk('chest', COAT, PAL.coat, { square: 0.94, puff: (y, a) => 0.0035 * Math.sin(a * 6 + y * 26) * Math.max(0, 1 - Math.abs(y - 0.1) / 0.2) }),
    ...[-1, 1].map((s) => ball('chest', [s * 0.068, 0.345, 0.082], [0.07, 0.066, 0.05], PAL.coat, { k: 0.04 })),
    trunk('pelvis', [{ y: 0.15, rx: 0.134, rz: 0.104 }, { y: 0.07, rx: 0.15, rz: 0.12 }, { y: -0.01, rx: 0.184, rz: 0.15 }, { y: -0.085, rx: 0.208, rz: 0.178 }], PAL.coat, {
      puff: (y, a) => 0.009 * Math.sin(a * 9 + 0.6) * Math.min(1, Math.max(0, (0.12 - y) / 0.17)),
      soft: (x, y, z) => [Math.min(1, Math.max(0, (0.06 - y) / 0.14)) ** 1.5, x / 0.2, z / 0.18],
    }),
    trunk('uarmL', rows([[0.062, 0.02], [0.045, 0.044], [0.015, 0.062], [-0.05, 0.066], [-0.17, 0.058], [-UPPER, 0.052], [-UPPER - 0.03, 0.045]]), PAL.coatLight, {
      puff: (y, a) => 0.0035 * Math.sin(y * 58 + Math.sin(a) * 1.6) * Math.min(1, Math.max(0, (-y - 0.03) * 7)),
      soft: baggy(0, -UPPER),
    }),
    trunk('farmL', rows([[0.04, 0.04], [0, 0.054], [-0.09, 0.054], [-0.2, 0.06], [-FORE * 0.8, 0.064]]), PAL.coat, {
      puff: (y, a) => 0.0035 * Math.sin(y * 66 - Math.sin(a) * 1.8) * Math.min(1, Math.max(0, (y + 0.27) * 9)),
      soft: baggy(-0.02, -0.26),
    }),
  ],
  // El vuelo y la manga están huecos por abajo.
  carve: [
    { bone: 'pelvis', min: [-0.17, -0.1, -0.14], max: [0.17, -0.03, 0.14], k: 0.012, d: (x, y, z) => Math.max((Math.hypot(x / 0.165, z / 0.135) - 1) * 0.13, y + 0.062) },
    { bone: 'farmL', min: [-0.06, -0.3, -0.06], max: [0.06, -0.22, 0.06], k: 0.006, d: (x, y, z) => Math.max(Math.hypot(x, z) - 0.05, y + 0.235) },
  ],
});

/** Pantalón ceñido, que se mete en la bota. */
const trouserMass = (): Mass => ({
  cell: 0.018, blend: 0.03, grip: 0.024,
  lumps: [
    trunk('pelvis', [{ y: 0.03, rx: 0.13, rz: 0.102 }, { y: -0.06, rx: 0.155, rz: 0.118 }, { y: -0.12, rx: 0.145, rz: 0.108 }, { y: -0.17, rx: 0.08, rz: 0.07 }], TROUSER),
    ...['', ':1'].flatMap((t) => [
      trunk(`thigh${t}`, rows([[0.02, 0.075], [-0.06, 0.09], [-0.2, 0.087], [-0.36, 0.07], [-THIGH, 0.063], [-THIGH - 0.03, 0.05]], 1.06), TROUSER, {
        puff: (y, a) => 0.0035 * Math.sin(y * 48 + Math.cos(a) * 2) * Math.exp(-(((y + THIGH - 0.04) / 0.1) ** 2)),
      }),
      trunk(`shin${t}`, rows([[0.03, 0.055], [-0.02, 0.063], [-0.11, 0.06]]), TROUSER),
    ]),
  ],
});

/** Botas altas: caña con pliegues en el tobillo, empeine y puntera. */
const bootMass = (): Mass => ({
  cell: 0.0135, blend: 0.024, grip: 0.018,
  lumps: ['', ':1'].flatMap((t): Lump[] => [
    trunk(`shin${t}`, [
      { y: -0.045, rx: 0.076, rz: 0.077 }, { y: -0.075, rx: 0.073, rz: 0.076 }, { y: -0.17, rx: 0.069, rz: 0.077, z: -0.008 }, { y: -0.3, rx: 0.056, rz: 0.06, z: -0.004 },
      { y: -0.41, rx: 0.049, rz: 0.053 }, { y: -SHIN, rx: 0.047, rz: 0.05 },
    ], LEATHER, { puff: (y, a) => 0.004 * Math.sin(y * 78 + Math.cos(a) * 1.6) * Math.exp(-(((y + 0.42) / 0.06) ** 2)) }),
    cord(`boot${t}`, [[0, -0.004, -0.03, 0.043], [0, 0, 0.03, 0.046], [0, -0.014, 0.09, 0.041], [0, -0.021, 0.14, 0.033]], LEATHER),
    ...[-1, 1].map((s) => cord(`boot${t}`, [[s * 0.012, -0.018, 0.06, 0.036], [s * 0.012, -0.024, 0.125, 0.031]], LEATHER)),
  ]),
  carve: ['', ':1'].map((t) => ({ bone: `boot${t}`, min: [-0.1, -0.1, -0.12], max: [0.1, 0, 0.22], k: 0.004, d: (_x: number, y: number) => y + SOLE - 0.016 })),
});

/** Brazo derecho: bronce de campana, más ancho hacia la boca. */
const bellArmMass = (): Mass => {
  const dent = (y: number, a: number): number => 0.0026 * Math.sin(a * 5 + y * 41) + 0.002 * Math.sin(a * 9 - y * 27);
  return {
    cell: 0.0125, blend: 0.018, grip: 0.012,
    lumps: [
      trunk('uarmR', rows([[0.07, 0.03], [0.045, 0.062], [0, 0.079], [-0.12, 0.078], [-0.24, 0.072], [-UPPER, 0.062], [-UPPER - 0.03, 0.05]]), PAL.bronzeDark, { puff: dent }),
      trunk('farmR', rows([[0.045, 0.045], [0.02, 0.066], [-0.05, 0.075], [-0.14, 0.083], [-0.22, 0.096], [-0.265, 0.108], [-0.285, 0.115]]), PAL.bronze, { puff: dent }),
    ],
    carve: [{ ...ball('farmR', [0, -0.31, 0], [0.095, 0.075, 0.095], PAL.bronzeDark, { k: 0.006 }), color: PAL.bronzeDark }],
  };
};

/** Cabeza menuda; la venda le tapa los ojos. */
const headMass = (): Mass => ({
  cell: 0.0062, blend: 0.012, grip: 0.02,
  lumps: [
    trunk('head', [
      { y: -0.047, rx: 0.026, rz: 0.024, z: 0.066 }, { y: -0.032, rx: 0.05, rz: 0.05, z: 0.046 }, { y: 0, rx: 0.069, rz: 0.076, z: 0.026 }, { y: 0.04, rx: 0.084, rz: 0.096, z: 0.012 },
      { y: 0.085, rx: 0.092, rz: 0.105, z: 0.006 }, { y: 0.135, rx: 0.093, rz: 0.105, z: 0.002 }, { y: 0.17, rx: 0.08, rz: 0.09 },
    ], PAL.skin, { square: 0.97 }),
    trunk('chest', rows([[0.52, 0.068], [0.57, 0.052], [0.63, 0.047], [0.68, 0.047]]), PAL.skin, { k: 0.024 }),
    ...[-1, 1].map((s) => ball('head', [s * 0.05, 0.034, 0.066], [0.03, 0.03, 0.026], PAL.skin, { k: 0.02, turn: s * 0.4 })),
    ball('head', [0, -0.029, 0.08], [0.02, 0.015, 0.017], PAL.skin, { k: 0.016 }),
    cord('head', [[0, 0.1, 0.102, 0.008], [0, 0.072, 0.1125, 0.0085], [0, 0.0525, 0.1205, 0.0098]], PAL.skin, { k: 0.01 }),
    ...[-1, 1].map((s) => ball('head', [s * 0.0105, 0.0495, 0.1125], [0.0075, 0.0065, 0.009], PAL.skin, { k: 0.006 })),
    // Boca pequeña y seria.
    cord('head', [[-0.026, 0.0125, 0.095, 0.0034], [-0.007, 0.0165, 0.1015, 0.0043], [0.007, 0.0165, 0.1015, 0.0043], [0.026, 0.0125, 0.095, 0.0034]], LIP, { k: 0.004 }),
    cord('head', [[-0.022, 0.009, 0.0955, 0.0036], [0, 0.006, 0.1, 0.0056], [0.022, 0.009, 0.0955, 0.0036]], LIP, { k: 0.004 }),
  ],
});

/** Melena corta: mechones que salen de debajo del sombrero y se abren hacia fuera en las puntas. */
const hairMass = (): Mass => {
  const locks: Lump[] = [];
  for (let i = 0; i < 17; i++) {
    const a = 0.98 + (i / 16) * (Math.PI * 2 - 1.96);
    const [s, c] = [Math.sin(a), Math.cos(a)];
    const front = i < 2 || i > 14;
    const end = (front ? -0.075 : -0.095) + ((i * 7) % 5) * 0.009;
    const at = (r: number, y: number, w: number) => [s * r, y, c * r * 1.04 - 0.012, w] as const;
    locks.push(cord('head', [at(0.092, 0.16, 0.022), at(0.106, 0.09, 0.0225), at(0.107, 0.02, 0.0205), at(0.098, end + 0.045, 0.0165), at(0.108, end, 0.004)], PAL.hair, { soft: (x, y, z) => [Math.min(1, Math.max(0, (0.1 - y) / 0.18)) ** 1.6, x * 8, z * 8] }));
  }
  return {
    cell: 0.0085, blend: 0.006,
    lumps: [trunk('head', [{ y: 0.03, rx: 0.088, rz: 0.066, z: -0.044 }, { y: 0.1, rx: 0.1, rz: 0.09, z: -0.022 }, { y: 0.17, rx: 0.1, rz: 0.1, z: -0.008 }], PAL.hair), ...locks],
  };
};

/** Mano cerrada alrededor del +Z de la muñeca: la palma y, aparte, los dedos. */
export function handMasses(s: -1 | 1, tone: Color, wrist: number, k: number, y = -FORE): Mass[] {
  const [palm, fist] = s < 0 ? ['palmR', 'fistR'] : ['palmL', 'fistL'];
  const z = (i: number): number => (0.03 - i * 0.0198) * k;
  return [
    {
      cell: 0.0085, blend: 0.014,
      lumps: [
        trunk(palm, rows([[y + 0.13, wrist], [y + 0.07, wrist * 0.94], [y + 0.04, 0.031 * k]]), tone),
        slab(palm, [s * 0.03 * k, y + 0.008, 0], [0.0135 * k, 0.042 * k, 0.04 * k], 0.012, tone),
        ball(palm, [s * 0.016 * k, y + 0.04 * k, 0.026 * k], [0.018 * k, 0.022 * k, 0.017 * k], tone),
      ],
    },
    {
      cell: 0.0066, blend: 0.003, grip: 0.004,
      lumps: [
        ...[0.0098, 0.0102, 0.0098, 0.0087].map((r, i) => cord(digits(fist)[i]!, [[s * 0.034 * k, y - 0.028 * k, z(i), r * k], [s * 0.004, y - 0.0445 * k, z(i), r * k], [s * -0.03 * k, y - 0.03 * k, z(i), r * k], [s * -0.034 * k, y + 0.004, z(i), r * k * 0.88]], tone)),
        cord(fist, [[s * 0.014, y + 0.043 * k, 0.034 * k, 0.012 * k], [s * -0.016 * k, y + 0.041 * k, 0.041 * k, 0.0112 * k], [s * -0.034 * k, y + 0.014, 0.036 * k, 0.0095 * k]], tone),
      ],
    },
  ];
}

/** Grieta encendida: tres quiebros, no una raya. */
function crack(g: Geo, at: readonly [number, number, number], turn: number, lean: number, l: number, glow: number): void {
  for (const [k, more] of [[-0.32, 0.38], [0, -0.32], [0.32, 0.3]] as const) {
    const [u, v] = [-Math.sin(lean) * l * k, Math.cos(lean) * l * k];
    g.box(0.016 - Math.abs(k) * 0.014, l * 0.42, 0.018, PAL.coral, { at: [at[0] + Math.cos(turn) * u, at[1] + v, at[2] - Math.sin(turn) * u], rot: [0, turn, lean + more], glow });
  }
}

/** Dónde está la superficie vista de frente, para coser algo encima. */
const seen = (list: readonly Lump[]) => (x: number, y: number): number => {
  let z = 0.3;
  for (let i = 0, d = 1; i < 60 && d > 5e-4; i++) z -= (d = Math.min(...list.map((l) => l.d(x, y, z)))) * 0.8;
  return z;
};

function chestTrim(coat: Mass): Geo {
  const g = new Geo(SEWN);
  const front = seen(coat.lumps.filter((l) => l.bone === 'chest'));
  // Bandolera de bronce: placas que siguen el pecho, con un remache en cada una.
  for (let i = 0; i < 9; i++) {
    const y = 0.115 + i * 0.045;
    const x = 0.098 - i * 0.0166;
    const [z, up] = [front(x, y), front(x - 0.008, y + 0.022)];
    const side = Math.atan2(front(x - 0.02, y) - front(x + 0.02, y), 0.04);
    const tilt = Math.atan2(z - up, 0.022);
    g.box(0.05, 0.043, 0.014, i % 2 ? PAL.bronzeDark : PAL.bronze, { at: [x, y, z + 0.013], rot: [-tilt, side, 0.35], vary: 0.1 });
    g.ico(0.0065, 1, PAL.gold, { at: [x, y, z + 0.021] });
  }
  // Cuello alto, abierto por delante.
  drape(g, [{ y: 0.535, rx: 0.108, rz: 0.092, z: -0.006, arc: [24, 336], dip: 0.012 }, { y: 0.575, rx: 0.088, rz: 0.082, z: -0.006, arc: [22, 338], dip: 0.016 }, { y: 0.625, rx: 0.098, rz: 0.09, z: -0.01, arc: [30, 330], dip: 0.03 }], PAL.coatLight, { seg: 14, thick: 0.012, lining: PAL.coat, vary: 0.04 });
  for (const s of [-1, 1]) g.ico(0.011, 1, PAL.bronze, { at: [s * 0.042, 0.553, front(s * 0.042, 0.545) + 0.014] });
  // Esquirla de campana fundida en el hombro derecho.
  const shard = [-0.24, 0.5, 0] as const;
  g.shell([[0.012, 0.15], [0.07, 0.137], [0.108, 0.1], [0.14, 0.03], [0.158, -0.03], [0.19, -0.1], [0.176, -0.104], [0.142, -0.03], [0.1, 0.07]], 16, PAL.bronze, { dent: 0.05 }, { at: [...shard], rot: [0.1, 0, 0.5], vary: 0.14 });
  g.shell([[0.176, -0.078], [0.191, -0.084], [0.2, -0.098], [0.194, -0.112], [0.178, -0.112]], 18, PAL.patina, {}, { at: [...shard], rot: [0.1, 0, 0.5] });
  crack(g, [-0.315, 0.475, 0.115], -0.75, 0.5, 0.17, 2.6);
  crack(g, [-0.245, 0.535, 0.13], -0.15, -0.35, 0.11, 2.6);
  return g;
}

/** Sombrero en forma de campana, su cinta y la venda. */
function headTrim(): Geo {
  const g = new Geo(SEWN);
  g.shell([[0.004, 0.445], [0.05, 0.42], [0.1, 0.33], [0.13, 0.22], [0.17, 0.15], [0.23, 0.115], [0.29, 0.1], [0.287, 0.086], [0.22, 0.1], [0.132, 0.132]], 28, PAL.coat, { dent: 0.03 }, { vary: 0.06 });
  g.torus(0.288, 0.0115, 32, PAL.bronze, { at: [0, 0.093, 0], rot: [HALF, 0, 0] });
  g.torus(0.132, 0.014, 24, PAL.coral, { at: [0, 0.222, 0], rot: [HALF, 0, 0], glow: 0.7 });
  g.shell([[0.139, 0.012], [0.146, 0], [0.142, -0.02]], 24, BAND, { dent: 0.02 }, { at: [0, 0.206, 0] });
  g.shell([[0, 0.032], [0.02, 0.026], [0.03, 0.004], [0.022, -0.02], [0.034, -0.032]], 12, PAL.bronze, {}, { at: [0, 0.462, 0] });
  const wrap = (y: number, h: number, r: number): void => void drape(g, [{ y: y - h, rx: 0.09 + r, rz: 0.103 + r, z: 0.006 }, { y, rx: 0.0935 + r, rz: 0.107 + r, z: 0.006 }, { y: y + h, rx: 0.0935 + r, rz: 0.1055 + r, z: 0.005 }], BAND, { seg: 14, thick: 0.007, vary: 0.06 });
  wrap(0.081, 0.0145, 0.0035);
  wrap(0.103, 0.014, 0.0055);
  return g;
}

function beltTrim(): Geo {
  const g = new Geo(WROUGHT);
  drape(g, [{ y: 0.103, rx: 0.15, rz: 0.12 }, { y: 0.112, rx: 0.157, rz: 0.127 }, { y: 0.148, rx: 0.157, rz: 0.127 }, { y: 0.157, rx: 0.15, rz: 0.12 }], PAL.bronze, { seg: 16, thick: 0.02, vary: 0.12 });
  g.box(0.075, 0.075, 0.024, PAL.bronze, { at: [0, 0.13, 0.13], rot: [0, 0, Math.PI / 4] });
  g.box(0.04, 0.04, 0.016, PAL.patina, { at: [0, 0.13, 0.142], rot: [0, 0, Math.PI / 4] });
  for (let i = 1; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    g.ico(0.009, 1, PAL.gold, { at: [Math.sin(a) * 0.157, 0.13, Math.cos(a) * 0.127], vary: 0.2 });
  }
  return g;
}

/** Faldón del abrigo: paño curvo con pliegues, galón claro y remate de bronce. */
export function panel(): Geo {
  const g = new Geo(SEWN);
  const R = 0.08;
  const cut = (y: number, w: number, more = 0) => ({ y, rx: w * 2 + more * 2, rz: R + more, z: -R * 0.97, arc: [-30, 30] as const });
  drape(g, [cut(0.01, 0.05), cut(-0.12, 0.072), cut(-0.24, 0.096), cut(-0.42, 0.102), cut(-0.6, 0.106)], PAL.coat, { seg: 7, ruff: 0.028, thick: 0.008, vary: 0.05 });
  drape(g, [cut(-0.487, 0.073, 0.007), cut(-0.513, 0.074, 0.007)], PAL.coatLight, { seg: 5, thick: 0.01 });
  drape(g, [cut(-0.574, 0.108, 0.007), cut(-0.6, 0.111, 0.009), cut(-0.624, 0.109, 0.006)], PAL.bronze, { seg: 6, thick: 0.026, vary: 0.12 });
  for (const x of [-0.07, 0, 0.07]) g.ico(0.008, 1, PAL.gold, { at: [x, -0.6, 0.012 - x * x * 1.6] });
  return g;
}

/** Fluida: el cuerpo llega en cadena, de la cadera a la mano, sin golpes ni parones. */
export const TEMPER: Temper = { lean: 1.05, follow: 11.5, firm: 0.68, drag: 1.45, breath: 1, shift: 1.1, tire: 0.85 };
/** La venda no deja ver más que la boca. */
export const FACE: FaceDef = {
  eye: [0.036, 0.08, 0.09],
  jaw: { at: [0, -0.03, 0.08], r: 0.056, hinge: [0.03, 0.01], mouth: 0.0118, open: 0.12 },
};

export function buildSkin(): Skin {
  const bind = sculptPose(SKELETON);
  faceBones(bind);
  handBones(bind, 'fistR', 'fistL');
  const clay = new Clay(bind);
  const coat = coatMass();
  for (const m of [coat, trouserMass(), bootMass(), bellArmMass(), headMass(), hairMass(), ...handMasses(1, PAL.skin, 0.03, 0.95), ...handMasses(-1, PAL.bronzeDark, 0.05, 1.14)]) clay.add(m);
  flexFace(clay, FACE);

  const upper = new Geo(WROUGHT);
  for (const [y, r] of [[-0.075, 0.08], [-0.262, 0.071]] as const) upper.torus(r, 0.0085, 16, PAL.patina, { at: [0, y, 0], rot: [HALF, 0, 0], vary: 0.1 });
  crack(upper, [0, -0.165, 0.076], 0, 0.25, 0.17, 2.4);
  const bell = new Geo(WROUGHT);
  bell.torus(0.114, 0.0135, 20, PAL.patina, { at: [0, -FORE * 0.86, 0], rot: [HALF, 0, 0] });
  bell.torus(0.0985, 0.007, 18, PAL.bronzeDark, { at: [0, -0.225, 0], rot: [HALF, 0, 0] });
  bell.torus(0.075, 0.0095, 16, PAL.patina, { at: [0, -0.03, 0], rot: [HALF, 0, 0] });
  crack(bell, [-0.045, -0.135, 0.07], -0.55, 0.3, 0.17, 2.8);
  crack(bell, [0.05, -0.17, 0.074], 0.55, -0.5, 0.13, 2.8);
  const cuff = drape(new Geo(SEWN), tube([[-0.222, 0.066], [-0.236, 0.071], [-0.262, 0.071], [-0.272, 0.066]]), PAL.coatLight, { seg: 10, thick: 0.012, vary: 0.04 });
  const knee = new Geo(WROUGHT);
  knee.torus(0.078, 0.0115, 16, PAL.bronze, { at: [0, -0.052, 0], rot: [HALF, 0, 0] });
  knee.box(0.05, 0.075, 0.018, PAL.bronze, { at: [0, -0.075, 0.08], rot: [0.05, 0, 0] });
  // Suela con tacón, ceñida a la bota.
  const sole = new Geo(WROUGHT);
  sole.box(0.086, 0.018, 0.12, PAL.bronzeDark, { at: [0, -SOLE + 0.009, 0.066] });
  sole.box(0.064, 0.018, 0.05, PAL.bronzeDark, { at: [0, -SOLE + 0.009, 0.138] });
  sole.box(0.082, 0.032, 0.075, PAL.bronzeDark, { at: [0, -SOLE + 0.016, -0.03] });
  sole.torus(0.051, 0.0065, 14, PAL.bronze, { at: [0, 0.035, 0.002], rot: [HALF + 0.12, 0, 0] });

  clay.pin('chest', chestTrim(coat).build(true)).pin('head', headTrim().build(true)).pin('pelvis', beltTrim().build(true)).pin('uarmR', upper.build(true)).pin('farmR', bell.build(true)).pin('farmL', cuff.build(true));
  for (const t of ['', ':1']) clay.pin(`shin${t}`, knee.build(true)).pin(`boot${t}`, sole.build(true));
  return clay.build();
}
