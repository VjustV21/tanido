import { BufferAttribute, BufferGeometry, SphereGeometry, type Color } from 'three';
import type { Skeleton } from '../../bodyRig';
import { Geo, WROUGHT, type Finish, type Soft } from '../../geo';
import type { Give } from '../../anim/slack';
import { TONE } from './tones';

/** Lo cosido y lo atornillado: cantos finos y curvas suaves. */
export const SEWN: Finish = { ...WROUGHT, bevel: 0.004, wear: 0.15, crease: 0.95 };

const RAD = Math.PI / 180;
export type P3 = readonly [x: number, y: number, z: number];

/** Mismos huesos y misma altura que siempre; solo hombros y caderas algo más separados. */
export const SKELETON: Skeleton = { hip: 1.04, shoulder: 0.53, shoulderR: 0.262, shoulderL: 0.262, upper: 0.33, fore: 0.35, thigh: 0.52, shin: 0.525, hips: 0.122 };
const { thigh: THIGH } = SKELETON;
/** Del tobillo a la suela. */
export const SOLE = 0.062;
/** Contorno del que cuelga el bajo de la chaqueta. */
export const WAIST = [0.212, 0.168] as const;
/** Anilla de la correa de la que cuelga el saxofón, en el pecho. */
export const RING: P3 = [0.212, 0.06, 0.112];

function facets(quads: readonly (readonly P3[])[]): BufferGeometry {
  const pos: number[] = [];
  for (const q of quads) for (const i of [0, 1, 2, 0, 2, 3]) pos.push(...q[i]!);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(pos.length), 3));
  return g;
}

/** Un corte horizontal de tela o carne: altura, medio ancho, medio fondo y centro. */
export interface Cut {
  y: number;
  rx: number;
  rz: number;
  z?: number;
  /** Arco que cubre, en grados; 0 = delante, 90 = izquierda. Sin él, da la vuelta entera. */
  arc?: readonly [from: number, to: number];
  /** Baja por delante y sube por detrás. */
  dip?: number;
}
interface Cloth {
  seg: number;
  /** 1 = elipse; menos, más cuadrado. */
  square?: number;
  /** Alterna el radio de una faceta a otra: pelo y pliegues. */
  ruff?: number;
  /** Grueso de la tela: con él hay forro, cantos y bajos. */
  thick?: number;
  lining?: Color;
  vary?: number;
  glow?: number;
  /** Tapa los extremos: volumen macizo. */
  caps?: boolean;
  soft?: Soft;
}

/** Superficie que pasa por todos los cortes. Con grueso, es una prenda y no una lámina. */
export function drape(g: Geo, cuts: readonly Cut[], color: Color, o: Cloth): Geo {
  const s = { ...o, seg: o.seg < 4 ? o.seg : o.seg * 2 };
  const pow = s.square ?? 1;
  const ease = (v: number): number => Math.sign(v) * Math.abs(v) ** pow;
  const ring = (c: Cut, row: number, inset: number): P3[] => {
    const [a, b] = c.arc ?? [0, 360];
    return Array.from({ length: s.seg + 1 }, (_, i) => {
      const t = (a + ((b - a) * i) / s.seg) * RAD;
      const r = 1 + (s.ruff ?? 0) * (((i >> 1) + row) % 2 ? 1 : -1);
      return [ease(Math.sin(t)) * (c.rx * r - inset), c.y - (c.dip ?? 0) * Math.cos(t), (c.z ?? 0) + ease(Math.cos(t)) * (c.rz * r - inset)] as const;
    });
  };
  const weave = (rows: readonly P3[][]): P3[][] => {
    const q: P3[][] = [];
    for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < s.seg; k++) q.push([rows[i]![k]!, rows[i]![k + 1]!, rows[i + 1]![k + 1]!, rows[i + 1]![k]!]);
    return q;
  };
  const opts = { vary: s.vary ?? 0.05, glow: s.glow ?? 0, ...(s.soft ? { soft: s.soft } : {}) };
  const out = cuts.map((c, i) => ring(c, i, 0));
  g.add(facets(weave(out)), color, opts);
  if (s.caps) for (const i of [0, out.length - 1]) {
    const c = cuts[i]!;
    const mid: P3 = [0, c.y, c.z ?? 0];
    g.add(facets(out[i]!.slice(1).map((p, k) => [mid, out[i]![k]!, p, mid])), color, opts);
  }
  if (!s.thick) return g;
  const inner = cuts.map((c, i) => ring(c, i, s.thick!));
  g.add(facets(weave(inner)), s.lining ?? color, opts);
  const hem: P3[][] = [];
  for (const i of [0, cuts.length - 1]) for (let k = 0; k < s.seg; k++) hem.push([out[i]![k]!, out[i]![k + 1]!, inner[i]![k + 1]!, inner[i]![k]!]);
  if (cuts[0]!.arc) for (const k of [0, s.seg]) for (let i = 0; i < cuts.length - 1; i++) hem.push([out[i]![k]!, out[i + 1]![k]!, inner[i + 1]![k]!, inner[i]![k]!]);
  return g.add(facets(hem), color, opts);
}

/** Acolchado: entre costura y costura la tela se hincha. */
export function quilt(cuts: readonly Cut[], puff: number): Cut[] {
  const out: Cut[] = [cuts[0]!];
  for (let i = 0; i < cuts.length - 1; i++) {
    const [a, b] = [cuts[i]!, cuts[i + 1]!];
    const mix = (u: number, v: number, k: number): number => u + (v - u) * k;
    for (const k of [0.24, 0.76]) {
      out.push({
        y: mix(a.y, b.y, k), rx: mix(a.rx, b.rx, k) + puff, rz: mix(a.rz, b.rz, k) + puff, z: mix(a.z ?? 0, b.z ?? 0, k), dip: mix(a.dip ?? 0, b.dip ?? 0, k),
        ...(a.arc && b.arc ? { arc: [mix(a.arc[0], b.arc[0], k), mix(a.arc[1], b.arc[1], k)] as const } : {}),
      });
    }
    out.push(b);
  }
  return out;
}
/** Abierta por delante: `a` grados a cada lado. */
const open = (a: number): readonly [number, number] => [a, 360 - a];
/** Tubo a lo largo de un hueso: [altura, radio]. */
export const tube = (rows: readonly (readonly [number, number])[], flat = 1): Cut[] => rows.map(([y, r]) => ({ y, rx: r, rz: r * flat }));

/** Suelta entre dos alturas, firme en los extremos: así sigue cosida a la pieza de al lado. */
export const baggy = (top: number, bottom: number): Soft => (x, y, z) => {
  const k = Math.min(1, Math.max(0, (top - y) / (top - bottom)));
  const r = Math.hypot(x, z) || 1;
  return [Math.sin(k * Math.PI) ** 0.8, x / r, z / r];
};
/** Delanteros de la chaqueta: abajo y junto a la abertura vuelan; la correa sujeta el resto. */
export const lapel: Soft = (x, y, z) => {
  const low = Math.min(1, Math.max(0, (0.3 - y) / 0.35));
  const front = Math.min(1, Math.max(0, (z - 0.05) / 0.09));
  return [low * low * front * (x > 0 ? 0.6 : 1), Math.sign(x) * 0.85, 0.5];
};
/** Lo que se retrasa y se hincha cada prenda. */
export const LOOSE: Readonly<Record<string, Give>> = {
  thigh: { at: -0.3, max: 0.03, puff: 0.03 }, shin: { at: -0.2, max: 0.045, puff: 0.04 }, chest: { at: 0, max: 0.03, puff: 0.06 },
  uarmL: { at: -0.15, max: 0.012, puff: 0.012 }, farmL: { at: -0.15, max: 0.014, puff: 0.012 }, uarmR: { at: -0.12, max: 0.012, puff: 0.012 },
};

/** Chaqueta, de la cintura al cuello. */
export const JACKET: readonly Cut[] = [
  { y: -0.05, rx: 0.208, rz: 0.166, arc: open(38) },
  { y: 0.1, rx: 0.212, rz: 0.166, arc: open(33), z: -0.001 },
  { y: 0.25, rx: 0.238, rz: 0.176, arc: open(28), z: -0.004 },
  { y: 0.4, rx: 0.268, rz: 0.184, arc: open(27), z: -0.012 },
  { y: 0.48, rx: 0.262, rz: 0.174, arc: open(31), z: -0.014 },
  { y: 0.545, rx: 0.215, rz: 0.152, arc: open(38), z: -0.014 },
  { y: 0.6, rx: 0.14, rz: 0.124, arc: open(46), z: -0.012 },
];
/** Punto sobre la chaqueta, a `lift` metros de la tela. */
function onJacket(deg: number, y: number, lift: number): P3 {
  let i = 0;
  while (i < JACKET.length - 2 && y > JACKET[i + 1]!.y) i++;
  const [a, b] = [JACKET[i]!, JACKET[i + 1]!];
  const k = Math.min(1, Math.max(0, (y - a.y) / (b.y - a.y)));
  const at = (u: number, v: number): number => u + (v - u) * k;
  const ease = (v: number): number => Math.sign(v) * Math.abs(v) ** 0.86;
  const [s, c] = [Math.sin(deg * RAD), Math.cos(deg * RAD)];
  return [ease(s) * (at(a.rx, b.rx) + lift), y, at(a.z ?? 0, b.z ?? 0) + ease(c) * (at(a.rz, b.rz) + lift)];
}

/** Correa de cuero que rodea el torso por los puntos dados: [grados, altura]. */
function strap(g: Geo, path: readonly (readonly [number, number])[], width: number, color: Color): void {
  // Tres tramos por cada uno dado: la correa se ciñe en vez de quebrarse.
  const mid = path.flatMap(([d, y], i) => {
    const [e, v] = path[(i + 1) % path.length]!;
    const turn = e < d ? e + 360 : e;
    return [0, 1 / 3, 2 / 3].map((k) => onJacket(d + (turn - d) * k, y + (v - y) * k, 0.026));
  });
  const n = mid.length;
  const face: P3[][] = [];
  const side = (i: number): P3 => {
    const [p, q] = [mid[(i + n - 1) % n]!, mid[(i + 1) % n]!];
    const m = mid[i]!;
    // Perpendicular a la marcha y a la tela.
    const t = [q[0] - p[0], q[1] - p[1], q[2] - p[2]] as const;
    const o = [m[0], 0.0001 + Math.max(0, m[1] - 0.5) * 1.6, m[2]] as const;
    const c = [t[1] * o[2] - t[2] * o[1], t[2] * o[0] - t[0] * o[2], t[0] * o[1] - t[1] * o[0]] as const;
    const l = Math.hypot(...c) || 1;
    return [(c[0] / l) * width * 0.5, (c[1] / l) * width * 0.5, (c[2] / l) * width * 0.5];
  };
  const shift = (m: P3, s: P3, k: number, deep: number): P3 => [(m[0] + s[0] * k) * (1 - deep), m[1] + s[1] * k, (m[2] + s[2] * k) * (1 - deep)];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [a, b, sa, sb] = [mid[i]!, mid[j]!, side(i), side(j)];
    face.push([shift(a, sa, -1, 0), shift(a, sa, 1, 0), shift(b, sb, 1, 0), shift(b, sb, -1, 0)]);
    for (const k of [-1, 1]) face.push([shift(a, sa, k, 0), shift(a, sa, k, 0.1), shift(b, sb, k, 0.1), shift(b, sb, k, 0)]);
  }
  g.add(facets(face), color, { vary: 0.08 });
}

export function chest(): Geo {
  const g = new Geo(SEWN);
  drape(g, [{ y: 0.566, rx: 0.12, rz: 0.108, z: -0.006, dip: 0.014 }, { y: 0.592, rx: 0.098, rz: 0.093, z: -0.006, dip: 0.014 }], TONE.leadDark, { seg: 12 });
  // Vista de jade a los lados de la abertura, con sus broches de bronce.
  for (const k of [-1, 1]) {
    drape(g, Array.from({ length: 23 }, (_, i) => {
      const y = -0.05 + (i / 22) * 0.655;
      const n = Math.max(0, JACKET.findIndex((_, j) => j === JACKET.length - 1 || y <= JACKET[j + 1]!.y));
      const [a, b] = [JACKET[Math.min(n, JACKET.length - 2)]!, JACKET[Math.min(n + 1, JACKET.length - 1)]!];
      const t = Math.min(1, (y - a.y) / (b.y - a.y));
      const at = (u: number, v: number): number => u + (v - u) * t;
      const o = at(a.arc![0], b.arc![0]);
      return { y, rx: at(a.rx, b.rx) + 0.017, rz: at(a.rz, b.rz) + 0.017, z: at(a.z ?? 0, b.z ?? 0), arc: k > 0 ? [o - 2.5, o + 4.5] as const : [-o - 4.5, 2.5 - o] as const };
    }), TONE.jadeDeep, { seg: 3, square: 0.86, thick: 0.045, vary: 0.02, soft: lapel });
    for (const y of [0.02, 0.17, 0.32]) g.cyl(0.0105, 0.0105, 0.01, 6, TONE.brass, { at: onJacket(k * (43 - y * 16), y, 0.02), rot: [Math.PI / 2, 0, -k * 0.5], vary: 0.1, soft: lapel });
  }
  // Cuello alto: dos canales y el borde de punto. Abierto, enmarca la barba.
  drape(g, quilt([
    { y: 0.57, rx: 0.142, rz: 0.13, z: -0.016, arc: open(50), dip: 0.03 }, { y: 0.632, rx: 0.138, rz: 0.132, z: -0.022, arc: open(54), dip: 0.036 }, { y: 0.692, rx: 0.142, rz: 0.138, z: -0.03, arc: open(60), dip: 0.045 },
  ], 0.016), TONE.ivory, { seg: 12, thick: 0.026, lining: TONE.jadeDeep, vary: 0.045 });
  drape(g, [{ y: 0.688, rx: 0.145, rz: 0.141, z: -0.03, arc: open(60), dip: 0.045 }, { y: 0.708, rx: 0.142, rz: 0.139, z: -0.032, arc: open(61), dip: 0.047 }], TONE.jadeDeep, { seg: 12, thick: 0.026 });
  // Correa del saxofón, del hombro derecho a la cadera izquierda, y sus chapas.
  strap(g, [[-66, 0.49], [-48, 0.41], [-26, 0.32], [-4, 0.235], [18, 0.165], [42, 0.1], [68, 0.045], [96, 0.015], [124, 0.04], [150, 0.13], [172, 0.235], [194, 0.345], [214, 0.43], [236, 0.495], [262, 0.53]], 0.05, TONE.leather);
  g.torus(0.026, 0.008, 8, TONE.brass, { at: RING, rot: [0, 0.5, 0], vary: 0.1 });
  for (const [d, y, c] of [[-40, 0.39, TONE.porcelain], [-30, 0.34, TONE.brass]] as const) g.cyl(0.0165, 0.0165, 0.012, 8, c, { at: onJacket(d, y, 0.03), rot: [Math.PI / 2, 0, d * RAD], vary: 0.05 });
  // Remate de fundición en la espalda: una campana cosida, con la grieta reparada en oro.
  g.lathe([[0.012, 0.07], [0.034, 0.06], [0.042, 0.02], [0.052, -0.03], [0.075, -0.06], [0.07, -0.068], [0, -0.068]], 9, TONE.brass, { at: [0, 0.33, -0.216], scale: [1.15, 1.15, 0.22], vary: 0.12 });
  g.box(0.007, 0.07, 0.006, TONE.crack, { at: [0.016, 0.32, -0.229], rot: [0, 0, 0.5], glow: 1.4 });
  return g;
}

/** Cortes de la cabeza, de la barbilla a la coronilla: altura, medio ancho, frente y nuca. */
export const SKULL = [
  [-0.052, 0.05, 0.088, 0.006], [-0.028, 0.072, 0.103, -0.03], [0.004, 0.086, 0.109, -0.062], [0.036, 0.093, 0.11, -0.088], [0.074, 0.098, 0.108, -0.102],
  [0.112, 0.1, 0.108, -0.108], [0.15, 0.095, 0.096, -0.102], [0.186, 0.076, 0.066, -0.082], [0.204, 0.036, 0.022, -0.045],
] as const;
/** Corte de la cabeza a esa altura, `lift` metros por fuera de la piel. */
export function skull(y: number, lift = 0, arc?: readonly [number, number]): Cut {
  let i = 0;
  while (i < SKULL.length - 2 && y > SKULL[i + 1]![0]) i++;
  const [a, b] = [SKULL[i]!, SKULL[i + 1]!];
  const k = (y - a[0]) / (b[0] - a[0]);
  const at = (n: 1 | 2 | 3): number => a[n] + (b[n] - a[n]) * k;
  const [f, r] = [at(2), at(3)];
  return { y, rx: at(1) + lift, rz: (f - r) / 2 + lift, z: (f + r) / 2, ...(arc ? { arc } : {}) };
}

/** Centro de cada ojo. */
export const EYES: P3 = [0.04, 0.0862, 0.0905];
const eyeAt = (s: number): P3 => [s * EYES[0], EYES[1], EYES[2]];
const orb = (r: number, from: number, to: number): BufferGeometry => new SphereGeometry(r, 18, 10, 0, Math.PI * 2, from, to - from);
/** Iris de jade y pupila. */
export function irises(): Geo {
  const g = new Geo(SEWN);
  for (const s of [-1, 1]) {
    const place = { at: eyeAt(s), rot: [Math.PI / 2, s * 0.12, 0] as P3, vary: 0 };
    g.add(orb(0.0172, 0, 0.44), TONE.jadeDeep, { ...place, glow: 0.25 });
    g.add(orb(0.0175, 0, 0.33), TONE.jade, { ...place, glow: 0.55 });
    g.add(orb(0.0178, 0, 0.17), TONE.under, place);
  }
  return g;
}
/** Párpados de arriba, con su línea. */
export function lids(): Geo {
  const g = new Geo(SEWN);
  for (const s of [-1, 1]) {
    const c = eyeAt(s);
    g.add(orb(0.0188, 0, 1.36), TONE.skin, { at: c, rot: [0.02, 0, s * -0.1], vary: 0 });
    g.torus(0.0184, 0.0013, 18, TONE.under, { at: [c[0], c[1] + 0.0038, c[2]], rot: [Math.PI / 2 + 0.02, s * -0.1, 0] });
  }
  return g;
}

export function head(): Geo {
  const g = new Geo(SEWN);
  for (const s of [-1, 1]) {
    // Ojos tranquilos, a medio cerrar. El iris y el párpado de arriba van en sus huesos.
    const c = eyeAt(s);
    g.add(orb(0.0168, 0, Math.PI), TONE.ivoryShade, { at: c, vary: 0 });
    g.add(orb(0.0186, 2.02, Math.PI), TONE.skin, { at: c, vary: 0 });
  }
  // El cuero que ata el nudo.
  g.cyl(0.03, 0.036, 0.024, 7, TONE.leather, { at: [0, 0.213, -0.094], rot: [-0.9, 0, 0] });

  goggles(g);
  // Aro de bronce en la oreja izquierda.
  g.torus(0.012, 0.0034, 7, TONE.crack, { at: [0.108, 0.036, -0.004], rot: [0, 1.2, 0] });
  return g;
}

/** Gafas de fundición, subidas en la frente. */
function goggles(g: Geo): void {
  const tilt = -0.42;
  const [cy, cz] = [0.158, 0.108];
  // En el plano de las gafas: x a lo ancho, y a lo alto, z hacia fuera.
  const at = (x: number, y: number, z: number): P3 => [x, cy + y * Math.cos(tilt) - z * Math.sin(tilt), cz + y * Math.sin(tilt) + z * Math.cos(tilt)];
  // Correa de cuero alrededor de la cabeza, con hebilla.
  drape(g, [{ y: 0.13, rx: 0.109, rz: 0.116, z: -0.004, dip: -0.012, arc: [40, 320] }, { y: 0.162, rx: 0.106, rz: 0.113, z: -0.006, dip: -0.012, arc: [40, 320] }], TONE.leather, { seg: 12, square: 0.9, thick: 0.01, vary: 0.08 });
  g.box(0.01, 0.036, 0.03, TONE.brass, { at: [-0.111, 0.146, -0.03], vary: 0.1 });
  for (const s of [-1, 1]) {
    const x = s * 0.0465;
    const yaw = s * 0.2;
    const face = { rot: [tilt, yaw, 0] as P3 };
    // Copa de bronce, aro grueso de porcelana y cristal jade abombado.
    g.cyl(0.034, 0.041, 0.034, 10, TONE.brassDark, { at: at(x, 0, -0.006), rot: [Math.PI / 2 + tilt, 0, -yaw], vary: 0.12 });
    g.torus(0.0355, 0.0105, 12, TONE.porcelain, { at: at(x, 0, 0.012), ...face, vary: 0.03, glow: 0.05 });
    g.ico(0.031, 3, TONE.jade, { at: at(x, 0, 0.011), rot: [tilt, yaw, 0], scale: [1, 1, 0.42], glow: 0.22, vary: 0.14 });
    g.box(0.018, 0.005, 0.004, TONE.jadeHot, { at: at(x - 0.01, 0.012, 0.0245), rot: [tilt, yaw, 0.7], glow: 1.1 });
    // Bisagra.
    g.box(0.022, 0.024, 0.024, TONE.brass, { at: at(s * 0.0945, 0, -0.012), rot: [tilt, s * 0.7, 0], vary: 0.1 });
    // Grietas de la porcelana, rellenas de oro.
    for (const a of s > 0 ? [0.5, 2.2, 4.4] : [1.2, 3.5, 5.6]) {
      g.box(0.0045, 0.0125, 0.0225, TONE.crack, { at: at(x + Math.sin(a) * 0.0315, Math.cos(a) * 0.0315, 0.0125), rot: [tilt, yaw, -a + 0.2], glow: 0.9 });
    }
  }
  g.box(0.026, 0.013, 0.016, TONE.brass, { at: at(0, 0.002, 0.014), rot: [tilt, 0, 0], vary: 0.1 });
}

export function pelvis(): Geo {
  const g = new Geo(SEWN);
  drape(g, [{ y: 0.05, rx: 0.188, rz: 0.147 }, { y: 0.095, rx: 0.182, rz: 0.142 }], TONE.leather, { seg: 12, square: 0.88, thick: 0.014, vary: 0.08 });
  // Hebilla: la boca de una campana vista de frente.
  g.torus(0.032, 0.0095, 10, TONE.brass, { at: [0, 0.072, 0.152], vary: 0.12 });
  g.cyl(0.012, 0.012, 0.014, 6, TONE.crack, { at: [0, 0.06, 0.152], rot: [Math.PI / 2, 0, 0] });
  return g;
}

/** Un trozo del bajo de la chaqueta: canales y borde de punto. Cuelga de la cintura; por detrás, más largo. */
function hem(width: number, channels: 1 | 2): Geo {
  const g = new Geo(SEWN);
  const all = [[0.045, 0.5, 0], [0.02, 0.51, 0.024], [-0.045, 0.52, 0.028], [-0.075, 0.525, 0.008], [-0.1, 0.53, 0.027], [-0.165, 0.54, 0.027], [-0.19, 0.53, 0.008]] as const;
  const rows = channels === 2 ? all : all.slice(0, 4);
  const end = rows.at(-1)![0];
  const sheet = (list: readonly (readonly [number, number, number])[], deep: number): P3[][] => list.map(([y, w, z]) => [-1, -0.36, 0.36, 1].map((k) => [k * width * w, y, z - deep - (Math.abs(k) === 1 ? 0.012 : 0)] as const));
  const sew = (a: P3[][]): P3[][] => a.slice(1).flatMap((r, i) => r.slice(1).map((p, k) => [a[i]![k]!, a[i]![k + 1]!, p, r[k]!]));
  const cloth = (list: readonly (readonly [number, number, number])[], c: Color, thick: number): void => {
    const [out, back] = [sheet(list, 0), sheet(list.map(([y, w]) => [y, w, 0]), thick)];
    g.add(facets(sew(out)), c, { vary: 0.045 });
    g.add(facets(sew(back)), TONE.jadeDeep, { vary: 0.05 });
    const edge: P3[][] = [];
    for (const k of [0, 3]) for (let i = 0; i < out.length - 1; i++) edge.push([out[i]![k]!, out[i + 1]![k]!, back[i + 1]![k]!, back[i]![k]!]);
    const [o, b] = [out.at(-1)!, back.at(-1)!];
    for (let k = 0; k < 3; k++) edge.push([o[k]!, o[k + 1]!, b[k + 1]!, b[k]!]);
    g.add(facets(edge), c, { vary: 0.045 });
  };
  cloth(rows, TONE.ivory, 0.014);
  cloth([[end + 0.004, 0.515, 0.01], [end - 0.036, 0.485, 0.004]], TONE.jadeDeep, 0.012);
  return g;
}

/** Bota pesada: suela gruesa, empeine, caña y puntera de acero. El tobillo, en el origen. */
export function boot(): Geo {
  const g = new Geo(SEWN);
  const sole = (z0: number, z1: number, w: number, h: number): void => void g.box(w, h, z1 - z0, TONE.under, { at: [0, -SOLE + h / 2, (z0 + z1) / 2], vary: 0.1 });
  sole(-0.09, 0.0, 0.122, 0.034);
  sole(-0.02, 0.19, 0.142, 0.026);
  g.torus(0.073, 0.009, 12, TONE.leather, { at: [0, 0.162, -0.008], rot: [Math.PI / 2, 0, 0] });
  for (const y of [0.052, 0.082, 0.112]) g.box(0.07, 0.009, 0.012, TONE.brass, { at: [0, y, 0.062 - (y - 0.05) * 0.12], vary: 0.1 });
  g.box(0.146, 0.022, 0.03, TONE.leather, { at: [0, 0.028, 0.03], rot: [0.4, 0, 0] });
  g.box(0.01, 0.026, 0.028, TONE.brass, { at: [0.072, 0.03, 0.03] });
  return g;
}

/** Pantalón: ancho de arriba abajo y recogido en el tobillo. */
export const THIGH_CUTS: readonly Cut[] = [{ y: 0.05, rx: 0.085, rz: 0.1 }, { y: -0.03, rx: 0.108, rz: 0.128 }, { y: -0.18, rx: 0.13, rz: 0.146, z: 0.004 }, { y: -0.38, rx: 0.146, rz: 0.156, z: 0.008 }, { y: -THIGH - 0.02, rx: 0.14, rz: 0.146, z: 0.008 }];
export const SHIN_CUTS: readonly Cut[] = [
    { y: 0.09, rx: 0.1, rz: 0.104, z: 0.004 }, { y: 0.03, rx: 0.14, rz: 0.148, z: 0.006 }, { y: -0.1, rx: 0.15, rz: 0.156, z: 0 }, { y: -0.24, rx: 0.152, rz: 0.156, z: -0.004 },
    { y: -0.335, rx: 0.134, rz: 0.138, z: -0.004 }, { y: -0.385, rx: 0.086, rz: 0.09 },
  ];
/** Lo que ocupa cada pieza, para medir si algo la atraviesa. */
export const VOLUME = { chest: JACKET, thigh: THIGH_CUTS, shin: SHIN_CUTS } as const;

/** Cuánto se mete un punto en una pieza (negativo: está fuera), en metros. */
export function sunk(cuts: readonly Cut[], x: number, y: number, z: number): number {
  const up = cuts[0]!.y < cuts.at(-1)!.y;
  const [lo, hi] = up ? [cuts[0]!, cuts.at(-1)!] : [cuts.at(-1)!, cuts[0]!];
  if (y < lo.y || y > hi.y) return -1;
  let i = 0;
  while (i < cuts.length - 2 && (up ? y > cuts[i + 1]!.y : y < cuts[i + 1]!.y)) i++;
  const [a, b] = [cuts[i]!, cuts[i + 1]!];
  const k = (y - a.y) / (b.y - a.y);
  const at = (u: number, v: number): number => u + (v - u) * k;
  const dz = z - at(a.z ?? 0, b.z ?? 0);
  const d = Math.hypot(x, dz) || 1e-6;
  return 1 / Math.hypot(x / d / at(a.rx, b.rx), dz / d / at(a.rz, b.rz)) - d;
}

/** Lo que va suelto del cuerpo: el bajo de la chaqueta y las marcas del brazo, que se encienden. */
export function buildExtras() {
  const marks = new Geo(SEWN);
  drape(marks, tube([[-0.062, 0.0705], [-0.08, 0.0715]], 1.08), TONE.scar, { seg: 12, vary: 0.12 });
  drape(marks, tube([[-0.232, 0.0545], [-0.25, 0.0515]], 1.08), TONE.scar, { seg: 12, vary: 0.12 });
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    const drop = i % 2 ? 0.05 : 0.085;
    marks.box(0.015, drop, 0.01, TONE.scar, { at: [Math.sin(a) * 0.066, -0.078 - drop / 2, Math.cos(a) * 0.072], rot: [0, a, 0], vary: 0.12 });
    marks.box(0.022, 0.022, 0.01, TONE.scar, { at: [Math.sin(a) * (i % 2 ? 0.0655 : 0.0615), -0.09 - drop, Math.cos(a) * (i % 2 ? 0.071 : 0.067)], rot: [0, a, Math.PI / 4], vary: 0.12 });
    if (i % 2) marks.box(0.014, 0.05, 0.01, TONE.scar, { at: [Math.sin(a) * 0.057, -0.212, Math.cos(a) * 0.0615], rot: [0.12, a, 0], vary: 0.12 });
  }
  return { marks, hem: hem(0.2, 2), flap: hem(0.165, 1) };
}
