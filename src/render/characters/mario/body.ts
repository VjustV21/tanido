import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Matrix4, TubeGeometry, Vector3, type Color } from 'three';
import { Rng } from '../../../core/rng';
import { faceBones, flexFace, type FaceDef } from '../../anim/face';
import { handBones, pinHand } from '../../anim/fingers';
import type { Temper } from '../../anim/life';
import type { Give } from '../../anim/slack';
import { sculptPose, type Skeleton } from '../../bodyRig';
import { Clay, ball, cord, rows, smooth, trunk, type Lump, type Mass, type Skin, type Slice } from '../../clay';
import { Geo, WROUGHT, type Finish, type Soft } from '../../geo';
import { handMasses } from '../tanedoraBody';
import { baggy, drape } from '../yugen/body';
import { TONE } from './tones';

/** Delgado y encorvado: hombros bajos y cabeza adelantada. Algo más bajo que Yugen. */
export const SKELETON: Skeleton = { hip: 0.985, shoulder: 0.45, shoulderR: 0.168, shoulderL: 0.168, upper: 0.315, fore: 0.325, thigh: 0.49, shin: 0.5, hips: 0.088, neck: [0.14, 0.108] };
const { upper: UPPER, fore: FORE, thigh: THIGH, shin: SHIN } = SKELETON;
/** Del tobillo a la suela. */
export const SOLE = 0.06;
const SEWN: Finish = { ...WROUGHT, bevel: 0.003, wear: 0.15, crease: 0.95 };
const HALF = Math.PI / 2;
const BOTH = [-1, 1] as const;

type Field = (x: number, y: number, z: number) => number;
/** Distancia a varios volúmenes de un mismo hueso ya fundidos. */
const over = (lumps: readonly Lump[], k: number, carve: readonly Omit<Lump, 'color'>[] = []): Field => (x, y, z) => {
  let d = 1;
  for (const l of lumps) d = smooth(d, l.d(x, y, z), l.k ?? k);
  for (const l of carve) d = -smooth(-d, l.d(x, y, z), l.k ?? k);
  return d;
};
/** Algo ceñido a una superficie: una correa, un desgarrón. `where` dice en qué parte. */
const worn = (bone: string, f: Field, lift: number, where: Field, min: Lump['min'], max: Lump['max'], color: Lump['color'], k = 0.004): Lump => ({
  bone, min, max, color, k, d: (x, y, z) => Math.max(f(x, y, z) - lift, where(x, y, z)),
});
const line = (pts: readonly (readonly [number, number])[], x: number): number => {
  let i = 0;
  while (i < pts.length - 2 && x > pts[i + 1]![0]) i++;
  const [a, b] = [pts[i]!, pts[i + 1]!];
  return a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0])));
};
const tube = (pts: readonly (readonly [number, number, number])[], r: number, sides = 6, steps = 5): BufferGeometry =>
  new TubeGeometry(new CatmullRomCurve3(pts.map((p) => new Vector3(...p))), (pts.length - 1) * steps, r, sides, false);

// --- Torso: la chepa está en los propios cortes.
const TEE: readonly Slice[] = [
  { y: -0.11, rx: 0.136, rz: 0.1, z: 0.008 }, { y: 0.02, rx: 0.138, rz: 0.104, z: 0.014 }, { y: 0.16, rx: 0.142, rz: 0.098, z: -0.006 }, { y: 0.29, rx: 0.136, rz: 0.104, z: -0.036 },
  { y: 0.385, rx: 0.114, rz: 0.1, z: -0.05 }, { y: 0.45, rx: 0.09, rz: 0.088, z: -0.036 }, { y: 0.505, rx: 0.076, rz: 0.068, z: -0.006 }, { y: 0.535, rx: 0.06, rz: 0.056, z: 0.02 },
];
const SHIRT: readonly Slice[] = [
  { y: -0.18, rx: 0.176, rz: 0.142, z: 0.002 }, { y: -0.05, rx: 0.165, rz: 0.13, z: 0.008 }, { y: 0.1, rx: 0.16, rz: 0.12, z: -0.002 }, { y: 0.26, rx: 0.166, rz: 0.124, z: -0.034 },
  { y: 0.38, rx: 0.16, rz: 0.122, z: -0.058 }, { y: 0.45, rx: 0.13, rz: 0.106, z: -0.048 }, { y: 0.505, rx: 0.092, rz: 0.082, z: -0.018 }, { y: 0.54, rx: 0.076, rz: 0.068, z: 0.006 },
];
const teeLumps = [
  trunk('chest', TEE, TONE.petrol, { square: 0.9, puff: (y, a) => 0.0035 * Math.sin(a * 5 + y * 31) + 0.003 * Math.sin(y * 44 - a * 3) }),
  // Un poco de tripa: la siesta no perdona.
  ball('chest', [0, 0, 0.082], [0.085, 0.075, 0.045], TONE.petrol, { k: 0.05 }),
];
const slope = (color: Color, r: number): Lump[] => BOTH.map((s) => cord('chest', [[s * 0.048, 0.508, -0.018, r], [s * 0.108, 0.452, -0.034, r * 0.92], [s * 0.158, 0.412, -0.02, r * 0.8]], color));
const shirtLumps = [
  trunk('chest', SHIRT, TONE.wheat, {
    square: 0.9, soft: (_x, y, z) => [Math.max(0, 0.12 - y) * 1.6, 0, Math.sign(z)],
    // Sin planchar: dobleces que cuelgan de los hombros y otras que cruzan la espalda.
    puff: (y, a) => 0.0055 * Math.sin(a * 6 + Math.sin(y * 13) * 1.7) * Math.min(1, (0.5 - y) * 2.2) + 0.003 * Math.sin(y * 39 + a * 4),
  }),
  ...slope(TONE.wheat, 0.047),
];
/** Abierta del todo: ni un botón abrochado. */
const gap: Omit<Lump, 'color'> = {
  bone: 'chest', min: [-0.2, -0.22, 0], max: [0.2, 0.58, 0.24], k: 0.012,
  d: (x, y, z) => Math.max(Math.abs(x + 0.006) - line([[-0.18, 0.112], [0, 0.088], [0.25, 0.078], [0.42, 0.062], [0.5, 0.045]], y) - 0.004 * Math.sin(y * 34 + Math.sign(x)), 0.024 - z),
};
const teeField = over(teeLumps, 0.03);
const shirtField = over(shirtLumps, 0.03, [gap]);

const teeMass = (): Mass => ({ cell: 0.018, blend: 0.03, lumps: teeLumps });
const SLEEVE = [[0.05, 0.018], [0.034, 0.04], [0, 0.054], [-0.06, 0.061], [-0.14, 0.069], [-0.178, 0.074]] as const;
const sleeve = (bone: string): Lump => trunk(bone, rows(SLEEVE), TONE.wheat, { puff: (y, a) => 0.005 * Math.sin(a * 4 + y * 30) * Math.min(1, Math.max(0, -y * 9)), soft: baggy(0, -0.25) });
const shirtMass = (): Mass => ({
  cell: 0.0165, blend: 0.03, grip: 0.018,
  lumps: [...shirtLumps, ...['uarmR', 'uarmL'].map(sleeve)],
  carve: [
    gap,
    ...['uarmR', 'uarmL'].map((bone): Omit<Lump, 'color'> => ({ bone, min: [-0.06, -0.2, -0.06], max: [0.06, -0.15, 0.06], k: 0.006, d: (x, y, z) => Math.max(Math.hypot(x, z) - 0.052, y + 0.162) })),
  ],
});

/** Zarpazo: tres desgarrones paralelos por los que asoma lo de debajo, con el borde deshilachado. */
function claw(bone: string, f: Field, face: 1 | -1, at: readonly [number, number], turn: number, l: number, under: Color, cuts = 3): Mass {
  const lumps: Lump[] = [];
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  for (let i = 0; i < cuts; i++) {
    const [off, len] = [(i - (cuts - 1) / 2) * 0.021, l * [0.82, 1, 0.7, 0.6][i]!];
    // A lo largo de la uña (u) y a través (v), con una curva leve.
    const tear = (w: number): Field => (x, y, z) => {
      if (z * face < 0) return 1;
      const [px, py] = [x - at[0], y - at[1]];
      const [u, v] = [px * s + py * c, px * c - py * s - off + 0.006 * Math.sin((px * s + py * c) * 14)];
      return Math.abs(v) - w * Math.sqrt(Math.max(0, 1 - (u / (len / 2)) ** 2)) + Math.max(0, Math.abs(u) - len / 2);
    };
    const r = len / 2 + 0.03;
    const box = [[at[0] - r, at[1] - r, face > 0 ? 0 : -0.24], [at[0] + r, at[1] + r, face > 0 ? 0.24 : 0]] as const;
    lumps.push(worn(bone, f, 0.0022, tear(0.0078), ...box, TONE.fray, 0.001), worn(bone, f, 0.004, tear(0.0046), ...box, under, 0.001));
  }
  return { cell: 0.0052, blend: 0.001, lumps };
}

/** Vaquero cortado por encima de la rodilla. */
const shortsMass = (): Mass => ({
  cell: 0.0175, blend: 0.028, grip: 0.024,
  lumps: [
    trunk('pelvis', [{ y: 0.075, rx: 0.144, rz: 0.114, z: 0.012 }, { y: 0.01, rx: 0.15, rz: 0.12, z: 0.006 }, { y: -0.07, rx: 0.157, rz: 0.127, z: -0.004 }, { y: -0.13, rx: 0.15, rz: 0.115 }, { y: -0.18, rx: 0.09, rz: 0.08 }], TONE.denim, { square: 0.92 }),
    ...['thigh', 'thigh:1'].map((b) => trunk(b, rows([[0.02, 0.078], [-0.08, 0.086], [-0.2, 0.088], [-0.31, 0.093], [-0.355, 0.095]], 1.06), TONE.denim, {
      puff: (y, a) => 0.005 * Math.sin(a * 5 + y * 17) * Math.min(1, -y * 5) + 0.003 * Math.sin(y * 52 + a), soft: baggy(-0.1, -0.5),
    })),
  ],
  carve: ['thigh', 'thigh:1'].map((bone) => ({ bone, min: [-0.08, -0.38, -0.08], max: [0.08, -0.33, 0.08], k: 0.006, d: (x: number, y: number, z: number) => Math.max(Math.hypot(x, z / 1.06) - 0.07, y + 0.338) })),
});

// --- Piernas al aire y sandalias.
const footLumps = (b: string, s: number): Lump[] => [
  cord(b, [[0, 0.03, -0.022, 0.034], [0, -0.012, -0.036, 0.029], [0, -0.002, 0.018, 0.034], [s * 0.002, -0.012, 0.07, 0.0275], [s * 0.004, -0.021, 0.112, 0.019]], TONE.skin),
  cord(b, [[s * -0.013, -0.016, 0.07, 0.022], [s * -0.016, -0.022, 0.118, 0.0165]], TONE.skin),
  cord(b, [[s * 0.016, -0.018, 0.055, 0.0205], [s * 0.021, -0.024, 0.1, 0.0145]], TONE.skin),
];
const legMass = (): Mass => ({
  cell: 0.0125, blend: 0.02, grip: 0.018,
  lumps: BOTH.flatMap((s): Lump[] => {
    const t = s < 0 ? '' : ':1';
    return [
      trunk(`thigh${t}`, rows([[-0.26, 0.066], [-0.36, 0.06], [-0.43, 0.052], [-THIGH, 0.046], [-THIGH - 0.05, 0.034]]), TONE.skin),
      ball(`shin${t}`, [0, 0.004, 0.03], [0.033, 0.042, 0.028], TONE.skin),
      trunk(`shin${t}`, [
        { y: 0.06, rx: 0.034, rz: 0.034 }, { y: 0.01, rx: 0.045, rz: 0.046 }, { y: -0.05, rx: 0.045, rz: 0.049 }, { y: -0.14, rx: 0.049, rz: 0.055, z: -0.012 }, { y: -0.24, rx: 0.042, rz: 0.047, z: -0.009 },
        { y: -0.36, rx: 0.031, rz: 0.035 }, { y: -0.45, rx: 0.028, rz: 0.033 }, { y: -SHIN, rx: 0.031, rz: 0.036 },
      ], TONE.skin),
      ...BOTH.map((k) => ball(`shin${t}`, [k * 0.029, -SHIN + 0.012, 0], [0.011, 0.016, 0.014], TONE.skin, { k: 0.012 })),
      ...footLumps(`boot${t}`, s),
    ];
  }),
});
const toeMass = (): Mass => ({
  cell: 0.0068, blend: 0.004,
  lumps: BOTH.flatMap((s) => [0, 1, 2, 3, 4].map((i) => {
    const [x, z, r] = [s * (-0.024 + i * 0.0142), 0.158 - i * i * 0.0022 - i * 0.003, [0.0125, 0.0094, 0.009, 0.0085, 0.008][i]!];
    return cord(`boot${s < 0 ? '' : ':1'}`, [[x * 0.92, -0.02, z - 0.052, r], [x, -0.021, z - 0.018, r * 0.98], [x * 1.02, -0.0275, z, r]], TONE.skin);
  })),
});
/** Correas ceñidas al pie. */
const sandalMass = (): Mass => ({
  cell: 0.0088, blend: 0.003,
  lumps: BOTH.flatMap((s): Lump[] => {
    const b = `boot${s < 0 ? '' : ':1'}`;
    const foot = over(footLumps(b, s), 0.02);
    const strap = (w: Field): Lump => worn(b, foot, 0.0075, w, [-0.08, -0.05, -0.09], [0.08, 0.06, 0.15], TONE.leather);
    return [
      strap((x, y, z) => Math.abs(z - 0.1 + y * 0.4 + x * s * 0.25) - 0.0125),
      strap((x, y, z) => Math.abs(z - 0.045 + y * 0.6 - x * s * 0.3) - 0.0115),
      strap((_x, y, z) => Math.max(Math.abs(y - 0.012 - z * 0.25) - 0.009, z - 0.05)),
    ];
  }),
});
/** Suela con la forma del pie, en dos capas: plantilla y goma. */
function sole(s: number): Geo {
  const plan: readonly (readonly [number, number, number])[] = [[0, -0.045, 0.036], [0, 0.03, 0.036], [s * 0.004, 0.1, 0.046], [s * 0.001, 0.142, 0.041]];
  const flat = (x: number, z: number): number => {
    let d = 1;
    for (let i = 0; i < plan.length - 1; i++) {
      const [p, q] = [plan[i]!, plan[i + 1]!];
      const [bx, bz] = [q[0] - p[0], q[1] - p[1]];
      const t = Math.min(1, Math.max(0, ((x - p[0]) * bx + (z - p[1]) * bz) / (bx * bx + bz * bz)));
      d = Math.min(d, Math.hypot(x - p[0] - bx * t, z - p[1] - bz * t) - p[2] - (q[2] - p[2]) * t);
    }
    return d;
  };
  const N = 32;
  const edge = Array.from({ length: N + 1 }, (_, i) => {
    const a = (i / N) * Math.PI * 2;
    let r = 0;
    for (let n = 0; n < 40; n++) r += Math.max(0, -flat(Math.sin(a) * r, 0.055 + Math.cos(a) * r)) * 0.9;
    return [Math.sin(a) * r, Math.cos(a) * r] as const;
  });
  const g = new Geo(SEWN);
  for (const [y0, y1, k, c] of [[-SOLE, -0.045, 1, TONE.sole], [-0.045, -0.036, 0.97, TONE.leather]] as const) {
    const v: number[] = [];
    const at = (i: number, y: number, m: number): [number, number, number] => [edge[i]![0] * k * m, y, 0.055 + edge[i]![1] * k * m];
    for (let i = 0; i < N; i++) {
      const [a, b, c1, d] = [at(i, y0, 0.97), at(i + 1, y0, 0.97), at(i + 1, y1, 1), at(i, y1, 1)];
      v.push(...a, ...b, ...c1, ...a, ...c1, ...d, 0, y1, 0.055, ...d, ...c1, 0, y0, 0.055, ...b, ...a);
    }
    const q = new BufferGeometry();
    q.setAttribute('position', new Float32BufferAttribute(v, 3));
    g.add(q, c, { vary: 0.03 });
  }
  return g;
}
const armMass = (): Mass => ({
  cell: 0.0115, blend: 0.018, grip: 0.012,
  lumps: ['R', 'L'].flatMap((n) => [
    trunk(`uarm${n}`, rows([[-0.06, 0.044], [-0.15, 0.043], [-0.24, 0.038], [-UPPER - 0.02, 0.034]]), TONE.skin),
    trunk(`farm${n}`, rows([[0.035, 0.03], [0, 0.037], [-0.06, 0.042], [-0.13, 0.039], [-0.22, 0.031], [-FORE + 0.02, 0.027]], 0.94), TONE.skin),
  ]),
});

// --- Cabeza.
const HEAD: readonly Slice[] = [
  { y: -0.06, rx: 0.028, rz: 0.028, z: 0.064 }, { y: -0.04, rx: 0.052, rz: 0.05, z: 0.046 }, { y: -0.005, rx: 0.069, rz: 0.076, z: 0.027 }, { y: 0.035, rx: 0.08, rz: 0.092, z: 0.014 },
  { y: 0.08, rx: 0.087, rz: 0.102, z: 0.006 }, { y: 0.13, rx: 0.089, rz: 0.104 }, { y: 0.17, rx: 0.079, rz: 0.093, z: -0.004 }, { y: 0.204, rx: 0.048, rz: 0.06, z: -0.008 },
];
const skull = (y: number, more = 0): Slice => {
  const at = (k: 'rx' | 'rz' | 'z'): number => line(HEAD.map((c) => [c.y, c[k] ?? 0] as const), y);
  return { y, rx: at('rx') + more, rz: at('rz') + more, z: at('z') };
};
const headMass = (): Mass => ({
  cell: 0.0066, blend: 0.013, grip: 0.02,
  lumps: [
    trunk('head', HEAD, TONE.skin, { square: 0.94 }),
    // El cuello va hacia delante, como de mirar mucho la tele.
    cord('chest', [[0, 0.46, -0.02, 0.05], [0, 0.52, 0.018, 0.049], [0, 0.585, 0.062, 0.047], [0, 0.62, 0.08, 0.047]], TONE.skin, { k: 0.03 }),
    ball('chest', [0, 0.572, 0.104], [0.012, 0.017, 0.012], TONE.skin, { k: 0.014 }),
    ...BOTH.map((s) => ball('head', [s * 0.054, 0.05, 0.072], [0.026, 0.018, 0.024], TONE.skin, { k: 0.02, turn: s * 0.4 })),
    cord('head', [[-0.062, 0.113, 0.076, 0.011], [0, 0.112, 0.101, 0.0105], [0.062, 0.113, 0.076, 0.011]], TONE.skin),
    // Nariz larga, con su caballete.
    cord('head', [[0, 0.104, 0.102, 0.0085], [0.001, 0.08, 0.119, 0.0112], [0, 0.0555, 0.1335, 0.014]], TONE.skin, { k: 0.01 }),
    ...BOTH.map((s) => ball('head', [s * 0.0145, 0.0515, 0.119], [0.0098, 0.0088, 0.012], TONE.skin, { k: 0.007 })),
    cord('head', [[-0.026, 0.0165, 0.099, 0.004], [0, 0.0195, 0.109, 0.0052], [0.027, 0.0205, 0.0985, 0.004]], TONE.lip, { k: 0.004 }),
    cord('head', [[-0.023, 0.0105, 0.0995, 0.0045], [0.002, 0.007, 0.1085, 0.0068], [0.024, 0.014, 0.0995, 0.0045]], TONE.lip, { k: 0.004 }),
    ...BOTH.map((s) => ball('head', [s * 0.091, 0.064, -0.006], [0.0095, 0.029, 0.0185], TONE.skin, { k: 0.008, turn: s * 0.22 })),
  ],
});
/** El pelo cede más cuanto más se separa del cráneo. */
const tuft: Soft = (x, y, z) => [Math.min(1, Math.max(0, (Math.hypot(x, y - 0.1, z) - 0.1) / 0.055)), x * 8, z * 8];
/** Pelo de recién levantado: cada mechón a su aire, aplastado del lado de la almohada. */
const hairMass = (): Mass => {
  const rng = new Rng(29);
  const locks: Lump[] = [];
  const N = 74;
  for (let i = 0; i < N; i++) {
    const [h, a] = [1 - (i / N) * 1.12, i * 2.39996];
    const flat = Math.sqrt(Math.max(0, 1 - h * h));
    const n = new Vector3(Math.sin(a) * flat, h, Math.cos(a) * flat);
    // La cara, las orejas y la frente quedan libres.
    if (n.z > 0.1 && h < 0.5) continue;
    if (Math.abs(n.x) > 0.6 && h < 0.2 && n.z > -0.35) continue;
    const root = new Vector3(n.x * 0.084, 0.112 + n.y * 0.088, n.z * 0.094 - 0.004);
    const pillow = n.x < -0.45 ? 0.3 : 1;
    // Rumbo del mechón: tumbado sobre el cráneo, con remolinos que cambian de zona en zona.
    const swirl = Math.sin(n.x * 5 + 1) * 1.3 + Math.sin(n.z * 4 - n.x * 3) * 1.1 + rng.range(-0.5, 0.5);
    const east = new Vector3(n.z, 0, -n.x).normalize();
    const south = new Vector3().crossVectors(east, n).normalize();
    const lay = (turn: number): Vector3 => east.clone().multiplyScalar(Math.sin(turn)).addScaledVector(south, (h > 0.5 ? 0.35 : 1) * Math.cos(turn));
    const len = rng.range(0.05, 0.085) * (0.6 + pillow * 0.4);
    // Unos pocos, de punta: los que no hay forma de peinar.
    const rebel = rng.next() < 0.2 ? 0.036 : 0.012;
    const mid = root.clone().addScaledVector(n, 0.013 * pillow + 0.006).addScaledVector(lay(swirl), len * 0.45);
    const far = mid.clone().addScaledVector(n, rebel * 0.6 * pillow).addScaledVector(lay(swirl + 0.7), len * 0.36);
    const tip = far.clone().addScaledVector(n, rebel * 0.5 * pillow).addScaledVector(lay(swirl + 1.5), len * 0.3);
    if (h < 0.35) tip.y -= 0.012;
    const w = rng.range(0.0165, 0.022);
    locks.push(cord('head', [[root.x, root.y, root.z, w], [mid.x, mid.y, mid.z, w * 0.95], [far.x, far.y, far.z, w * 0.68], [tip.x, tip.y, tip.z, 0.0035]], TONE.hair, { k: 0.007, soft: tuft }));
  }
  // Flequillo que cae a su aire, y tapa la raya donde empieza el pelo.
  for (const [x, y, dx, l] of [[-0.066, 0.158, -0.012, 0.05], [-0.046, 0.17, 0.014, 0.042], [-0.024, 0.178, -0.016, 0.05], [0, 0.18, 0.02, 0.046], [0.02, 0.177, 0.026, 0.055], [0.042, 0.17, 0.004, 0.04], [0.062, 0.16, 0.016, 0.052]] as const) {
    const z = 0.092 - Math.abs(x) * 0.42;
    locks.push(cord('head', [[x * 0.9, y + 0.012, z - 0.03, 0.017], [x + dx * 0.3, y, z + 0.004, 0.0155], [x + dx, y - l * 0.55, z + 0.016, 0.0105], [x + dx * 1.7, y - l, z + 0.013, 0.0028]], TONE.hair, { k: 0.007, soft: tuft }));
  }
  const cap = trunk('head', [skull(0.02, 0.008), skull(0.07, 0.012), skull(0.13, 0.013), skull(0.17, 0.014), { y: 0.212, rx: 0.058, rz: 0.07, z: -0.008 }], TONE.hair, { square: 0.94, puff: (y, a) => 0.003 * Math.sin(a * 17 + y * 50) });
  const mane: Lump = {
    ...cap,
    d(x, y, z) {
      const deg = (Math.abs(Math.atan2(x, z)) * 180) / Math.PI;
      const low = line([[0, 0.152], [35, 0.146], [62, 0.128], [84, 0.096], [104, 0.088], [120, 0.045], [180, 0.022]], deg);
      return Math.max(cap.d(x, y, z), (low - y) * 0.8);
    },
  };
  return { cell: 0.0076, blend: 0.006, lumps: [mane, ...locks] };
};
const beardMass = (): Mass => {
  const rng = new Rng(8);
  const shell = trunk('head', [skull(0.1, 0.005), skull(0.06, 0.01), skull(0.02, 0.014), skull(-0.02, 0.018), { y: -0.055, rx: 0.062, rz: 0.054, z: 0.056 }, { y: -0.078, rx: 0.036, rz: 0.034, z: 0.066 }], TONE.beard, {
    square: 0.94, puff: (y, a) => 0.0026 * Math.sin(a * 19 + y * 44) + 0.002 * Math.sin(a * 11 - y * 66),
  });
  const beard: Lump = {
    ...shell,
    d(x, y, z) {
      const deg = (Math.abs(Math.atan2(x, z)) * 180) / Math.PI;
      const top = line([[0, -0.002], [14, 0], [26, 0.022], [48, 0.036], [74, 0.07], [88, 0.1], [180, 0.1]], deg);
      return Math.max(shell.d(x, y, z), (y - top) * 0.8, y < -0.025 ? -z - 0.008 : (deg - 100) * 0.0016);
    },
  };
  const lock = (p: Parameters<typeof cord>[1]): Lump => cord('head', p, TONE.beard, { k: 0.005 });
  return {
    cell: 0.0074, blend: 0.006,
    lumps: [
      beard,
      ...Array.from({ length: 11 }, (_, i) => {
        const a = (i - 5) * 0.27;
        const [x, z] = [Math.sin(a) * 0.066, 0.05 + Math.cos(a) * 0.052];
        return lock([[x, -0.03, z, 0.013], [x * 0.96, -0.062, z * 0.98, 0.0105], [x * 0.85 + rng.range(-0.009, 0.009), -0.088 - rng.range(0, 0.016) + Math.abs(a) * 0.012, z * 0.93 + rng.range(-0.004, 0.008), 0.0025]]);
      }),
      ...BOTH.flatMap((s) => [
        lock([[s * 0.003, 0.037, 0.121, 0.0072], [s * 0.026, 0.033, 0.115, 0.0088], [s * 0.046, 0.017, 0.1, 0.0072], [s * 0.056, -0.004, 0.09, 0.003]]),
        // Cejas por encima de la montura, levantadas con desgana.
        lock([[s * 0.016, 0.1185, 0.1115, 0.0052], [s * 0.042, 0.1265 + s * 0.003, 0.1045, 0.0068], [s * 0.068, 0.118, 0.083, 0.0032]]),
      ]),
    ],
  };
};
/** Gafas de sol. No se las quita ni para dormir. */
function shades(): Geo {
  const g = new Geo({ ...WROUGHT, bevel: 0.0025, wear: 0.05, crease: 0.9 });
  for (const s of BOTH) {
    const [x, y, z, ry] = [s * 0.0375, 0.0815, 0.1135, s * 0.24];
    g.add(rim(0.0345, 0.0265, 0.013, true), TONE.frame, { at: [x, y, z], rot: [0.06, ry, 0] });
    g.add(rim(0.0288, 0.0212, 0.016, false), TONE.lens, { at: [x, y - 0.0005, z], rot: [0.06, ry, 0] });
    // Un brillo de medio lado.
    g.box(0.0032, 0.021, 0.001, TONE.awn, { at: [x - 0.009, y + 0.003, z + 0.0092 - s * 0.0022], rot: [0.06, ry, -0.55], glow: 0.35 });
    g.box(0.007, 0.011, 0.105, TONE.frame, { at: [s * 0.0855, 0.0885, 0.054], rot: [0, s * -0.2, 0] });
  }
  g.box(0.022, 0.009, 0.01, TONE.frame, { at: [0, 0.0895, 0.1255] });
  return g;
}
/** Placa de esquinas redondas, algo más ancha por arriba. Mira a +Z. */
function rim(w: number, h: number, d: number, brow: boolean): BufferGeometry {
  const g = new TubeGeometry(new CatmullRomCurve3([new Vector3(0, 0, -d / 2), new Vector3(0, 0, 0), new Vector3(0, 0, d / 2)]), 2, 1, 28, false).toNonIndexed();
  const p = g.getAttribute('position');
  const v = new Vector3();
  const shape = (x: number, y: number): [number, number] => {
    const a = Math.atan2(y, x);
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const k = (Math.abs(c) ** 3.4 + Math.abs(s) ** 3.4) ** (-1 / 3.4);
    return [c * k * w * (1 + s * 0.09), s * k * h * (brow && s > 0 ? 1.08 : 1)];
  };
  const pts: number[] = [];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const [x, y] = shape(v.x, v.y);
    pts.push(x, y, v.z);
  }
  // Tapa delantera, abombada.
  for (let i = 0; i < 28; i++) {
    const [a, b] = [(i / 28) * Math.PI * 2, ((i + 1) / 28) * Math.PI * 2];
    const [p0, p1] = [shape(Math.cos(a), Math.sin(a)), shape(Math.cos(b), Math.sin(b))];
    pts.push(p0[0], p0[1], d / 2, p1[0], p1[1], d / 2, 0, 0, d / 2 + 0.0025);
  }
  const out = g.clone();
  for (const n of Object.keys(out.attributes)) out.deleteAttribute(n);
  out.setAttribute('position', new Float32BufferAttribute(pts, 3));
  out.computeVertexNormals();
  return out;
}

function shirtTrim(): Geo {
  const g = new Geo(SEWN);
  // Cuello de solapa, caído hacia los lados.
  drape(g, [{ y: 0.522, rx: 0.09, rz: 0.078, z: -0.004, arc: [38, 322], dip: 0.012 }, { y: 0.557, rx: 0.077, rz: 0.069, z: 0.006, arc: [36, 324], dip: 0.014 }, { y: 0.548, rx: 0.092, rz: 0.08, z: 0, arc: [30, 330], dip: 0.016 }, { y: 0.497, rx: 0.122, rz: 0.1, z: -0.012, arc: [25, 335], dip: 0.03 }], TONE.wheat, { seg: 13, thick: 0.006, vary: 0.04 });
  // Cuello de la camiseta.
  drape(g, [{ y: 0.488, rx: 0.074, rz: 0.072, z: 0.004, dip: 0.02 }, { y: 0.507, rx: 0.066, rz: 0.066, z: 0.012, dip: 0.022 }], TONE.petrolDark, { seg: 14, thick: 0.009, vary: 0.03 });
  // Botones que nadie abrocha.
  for (let i = 0; i < 5; i++) {
    const y = 0.33 - i * 0.105;
    const x = line([[-0.18, 0.112], [0, 0.088], [0.25, 0.078], [0.42, 0.062]], y) + 0.01;
    let z = 0.2;
    for (let n = 0; n < 40; n++) z -= Math.max(0, shirtField(x, y, z)) * 0.8;
    g.cyl(0.0075, 0.0075, 0.005, 10, TONE.fray, { at: [x, y, z + 0.001], rot: [HALF, 0, 0] });
  }
  return g;
}
function shortsTrim(): Geo {
  const g = new Geo(SEWN);
  drape(g, [{ y: 0.056, rx: 0.152, rz: 0.122, z: 0.01 }, { y: 0.088, rx: 0.149, rz: 0.119, z: 0.012 }], TONE.denim, { seg: 16, thick: 0.01, square: 0.92 });
  g.cyl(0.0105, 0.0105, 0.008, 12, TONE.thread, { at: [0, 0.072, 0.135], rot: [HALF, 0, 0] });
  // Bragueta y bolsillos, pespunteados en naranja.
  g.add(tube([[0.004, 0.054, 0.133], [0.007, 0.02, 0.1305], [0.006, -0.012, 0.13], [-0.002, -0.04, 0.128]], 0.0017, 4), TONE.thread);
  for (const s of BOTH) {
    g.add(tube([[s * 0.075, 0.055, 0.121], [s * 0.09, 0.02, 0.115], [s * 0.122, -0.004, 0.09], [s * 0.15, -0.01, 0.052]], 0.0018, 4), TONE.thread);
    drape(g, [0.02, -0.03, -0.075, -0.1].map((y, i) => ({ y, rx: 0.163 + i * 0.0035, rz: 0.132 + i * 0.0035, arc: [180 + s * 31 - [16, 16, 15, 7][i]!, 180 + s * 31 + [16, 16, 15, 7][i]!] as const })), TONE.denim, { seg: 3, square: 0.92, thick: 0.006 });
  }
  return g;
}
/** Bajo cortado a tijera: vuelta clara e hilos sueltos. */
function hem(seed: number): Geo {
  const g = new Geo(SEWN);
  const rng = new Rng(seed);
  drape(g, [{ y: -0.326, rx: 0.099, rz: 0.1045 }, { y: -0.344, rx: 0.1035, rz: 0.109 }, { y: -0.362, rx: 0.102, rz: 0.1075 }], TONE.denimPale, { seg: 13, thick: 0.009, vary: 0.1 });
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2 + rng.range(-0.08, 0.08);
    const l = rng.range(0.012, 0.034);
    g.box(0.0032, l, 0.0022, TONE.denimPale, { at: [Math.sin(a) * 0.094, -0.361 - l / 2, Math.cos(a) * 0.099], rot: [rng.range(-0.2, 0.2), a, rng.range(-0.35, 0.35)], vary: 0.2 });
  }
  return g;
}
/** Mano suelta, a medio cerrar: la de quien no lleva nada y tiene sueño. El pulgar y los cuatro dedos, en el espacio del antebrazo. */
export function looseHand(s: -1 | 1, fore = FORE, k = 1, tone: Color = TONE.skin): BufferGeometry[] {
  const at = (x: number, y: number, z: number, r: number): readonly [number, number, number, number] => [s * x * k, y * k - fore, z * k, r * k];
  return [
    cord('mano', [at(0.018, 0.04, 0.03, 0.0118), at(0.004, 0.016, 0.047, 0.0108), at(-0.005, -0.012, 0.05, 0.0092)], tone),
    ...[0.0094, 0.0098, 0.0094, 0.0083].map((r, i) => {
      const z = 0.028 - i * 0.0186;
      const l = [0.94, 1, 0.95, 0.78][i]!;
      return cord('mano', [at(0.029, -0.022, z, r * 1.05), at(0.026, -0.022 - 0.031 * l, z * 1.04, r), at(0.012, -0.022 - 0.053 * l, z * 1.04, r * 0.95), at(-0.007, -0.022 - 0.066 * l, z, r * 0.85)], tone);
    }),
  ].map((l) => new Clay(new Map([['mano', new Matrix4()]])).add({ cell: 0.0066 * k, blend: 0.004, lumps: [l] }).build().geometry);
}
/** Cordel del que cuelga la Barra: del hombro derecho a la cadera izquierda. */
const slingMass = (): Mass => {
  const body: Field = (x, y, z) => Math.min(teeField(x, y, z), shirtField(x, y, z));
  return { cell: 0.0085, blend: 0.003, lumps: [worn('chest', body, 0.009, (x, y, z) => Math.abs((y - 0.255) * 0.78 + x * 0.63 - z * 0.05) - 0.0115, [-0.24, -0.02, -0.2], [0.24, 0.56, 0.17], TONE.leather)] };
};

/** Suelto y encorvado: nada lo sujeta del todo, así que todo se balancea, se pasa y vuelve. */
export const TEMPER: Temper = { lean: 1.15, follow: 9.5, firm: 0.42, drag: 1.7, breath: 1.15, shift: 1.6, tire: 1.35, slouch: 6 };
/** Con las gafas puestas no se le ven los ojos: todo lo dice la boca. */
export const FACE: FaceDef = {
  eye: [0.04, 0.085, 0.09],
  jaw: { at: [0, -0.045, 0.084], r: 0.076, hinge: [0.03, 0.008], mouth: 0.0145, open: 0.19 },
};

export function buildSkin(): Skin {
  const bind = sculptPose(SKELETON);
  faceBones(bind);
  handBones(bind, 'fistR', 'fistL', 'manoR', 'manoL');
  const clay = new Clay(bind);
  const cuff = sleeve('uarmL').d;
  const masses = [
    teeMass(), shirtMass(), shortsMass(), legMass(), toeMass(), sandalMass(), armMass(), headMass(), hairMass(), beardMass(), slingMass(),
    ...handMasses(1, TONE.skin, 0.026, 0.94, -FORE), ...handMasses(-1, TONE.skin, 0.026, 0.94, -FORE),
    claw('chest', shirtField, 1, [-0.118, 0.13], 0.4, 0.135, TONE.petrolDark), claw('chest', shirtField, -1, [-0.055, 0.12], 0.5, 0.17, TONE.petrolDark, 4),
    claw('uarmL', cuff, 1, [0.006, -0.09], 0.35, 0.09, TONE.wheatShade),
  ];
  for (const m of masses) clay.add(m);
  flexFace(clay, FACE);
  pinHand(clay, 'manoR', looseHand(-1));
  pinHand(clay, 'manoL', looseHand(1));
  clay.pin('chest', shirtTrim().build(true)).pin('pelvis', shortsTrim().build(true)).pin('head', shades().build(true));
  clay.pin('boot', sole(-1).build(true)).pin('boot:1', sole(1).build(true));
  clay.pin('thigh', hem(3).build(true)).pin('thigh:1', hem(11).build(true));
  return clay.build();
}
/** Lo que se mueve cada prenda. Quien toca tela sin ser suelto lo dice con ceros. */
const FIRM = { at: 0, max: 0, puff: 0 };
export const LOOSE: Readonly<Record<string, Give>> = {
  chest: { at: -0.1, max: 0.03, puff: 0.035 }, uarmL: { at: -0.15, max: 0.014, puff: 0.012 }, uarmR: { at: -0.15, max: 0.014, puff: 0.012 }, thigh: { at: -0.3, max: 0.02, puff: 0.014 },
  pelvis: FIRM, shin: FIRM, farmL: FIRM, farmR: FIRM, head: { at: 0.15, max: 0.026, puff: 0.008, stiff: 230, brake: 9 },
};
/** Hasta dónde llega la espalda, para llevar algo encima. Hacia -Z, en el pecho. */
export function backAt(x: number, y: number): number {
  let z = -0.3;
  for (let i = 0; i < 40; i++) z += Math.max(0, Math.min(shirtField(x, y, z), slope(TONE.wheat, 0.047).reduce((d, l) => Math.min(d, l.d(x, y, z)), 1))) * 0.8;
  return z;
}
