import { BufferAttribute, BufferGeometry, type Color } from 'three';
import type { Skeleton } from '../../bodyRig';
import { Geo, PLAIN, type Soft } from '../../geo';
import type { Give } from '../../anim/slack';
import { TONE } from './tones';

const RAD = Math.PI / 180;
type P3 = readonly [x: number, y: number, z: number];

/** Mismos huesos y misma altura que siempre; solo hombros y caderas algo más separados. */
export const SKELETON: Skeleton = { hip: 1.04, shoulder: 0.53, shoulderR: 0.262, shoulderL: 0.262, upper: 0.33, fore: 0.35, thigh: 0.52, shin: 0.525, hips: 0.122 };
const { upper: UPPER, fore: FORE, thigh: THIGH, shin: SHIN } = SKELETON;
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
interface Skin {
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
function drape(g: Geo, cuts: readonly Cut[], color: Color, s: Skin): Geo {
  const pow = s.square ?? 1;
  const ease = (v: number): number => Math.sign(v) * Math.abs(v) ** pow;
  const ring = (c: Cut, row: number, inset: number): P3[] => {
    const [a, b] = c.arc ?? [0, 360];
    return Array.from({ length: s.seg + 1 }, (_, i) => {
      const t = (a + ((b - a) * i) / s.seg) * RAD;
      const r = 1 + (s.ruff ?? 0) * ((i + row) % 2 ? 1 : -1);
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
function quilt(cuts: readonly Cut[], puff: number): Cut[] {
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
const tube = (rows: readonly (readonly [number, number])[], flat = 1): Cut[] => rows.map(([y, r]) => ({ y, rx: r, rz: r * flat }));

/** Suelta entre dos alturas, firme en los extremos: así sigue cosida a la pieza de al lado. */
const baggy = (top: number, bottom: number): Soft => (x, y, z) => {
  const k = Math.min(1, Math.max(0, (top - y) / (top - bottom)));
  const r = Math.hypot(x, z) || 1;
  return [Math.sin(k * Math.PI) ** 0.8, x / r, z / r];
};
/** Delanteros de la chaqueta: abajo y junto a la abertura vuelan; la correa sujeta el resto. */
const lapel: Soft = (x, y, z) => {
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
const JACKET: readonly Cut[] = [
  { y: -0.05, rx: 0.208, rz: 0.166, arc: open(38) },
  { y: 0.1, rx: 0.212, rz: 0.166, arc: open(33), z: -0.001 },
  { y: 0.25, rx: 0.238, rz: 0.176, arc: open(28), z: -0.004 },
  { y: 0.4, rx: 0.268, rz: 0.184, arc: open(27), z: -0.012 },
  { y: 0.48, rx: 0.262, rz: 0.174, arc: open(31), z: -0.014 },
  { y: 0.545, rx: 0.215, rz: 0.152, arc: open(38), z: -0.014 },
  { y: 0.6, rx: 0.14, rz: 0.124, arc: open(46), z: -0.012 },
];
/** Hasta aquí va acolchada; por encima, el canesú es liso. */
const YOKE = 4;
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
  const mid = path.map(([d, y]) => onJacket(d, y, 0.024));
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

function chest(): Geo {
  const g = new Geo(PLAIN);
  // Camiseta gris plomo: pecho ancho y cintura firme.
  drape(g, [
    { y: -0.07, rx: 0.165, rz: 0.13 }, { y: 0.1, rx: 0.168, rz: 0.134 }, { y: 0.27, rx: 0.198, rz: 0.15, z: 0.002 }, { y: 0.39, rx: 0.215, rz: 0.158, z: 0 },
    { y: 0.48, rx: 0.2, rz: 0.142, z: -0.004 }, { y: 0.548, rx: 0.115, rz: 0.1, z: -0.006, dip: 0.012 },
  ], TONE.lead, { seg: 14, square: 0.86, ruff: 0.014, vary: 0.06 });
  drape(g, [{ y: 0.54, rx: 0.118, rz: 0.104, z: -0.006, dip: 0.014 }, { y: 0.562, rx: 0.1, rz: 0.09, z: -0.006, dip: 0.014 }], TONE.leadDark, { seg: 12 });
  // Cuello y trapecio.
  drape(g, [{ y: 0.52, rx: 0.115, rz: 0.088, z: -0.012 }, { y: 0.575, rx: 0.078, rz: 0.074, z: -0.006 }, { y: 0.67, rx: 0.068, rz: 0.068, z: 0 }], TONE.skin, { seg: 9, vary: 0.03 });
  // Chaqueta: canales hinchados, uno encima de otro, como los anillos de una campana.
  drape(g, [...quilt(JACKET.slice(0, YOKE), 0.021), ...JACKET.slice(YOKE).map((c) => ({ ...c, rx: c.rx + 0.008, rz: c.rz + 0.008 }))], TONE.ivory, { seg: 18, square: 0.86, thick: 0.03, lining: TONE.jadeDeep, vary: 0.045, soft: lapel });
  // Vista de jade a los lados de la abertura, con sus broches de bronce.
  for (const k of [-1, 1]) {
    drape(g, JACKET.map((c) => {
      const o = c.arc![0];
      return { ...c, rx: c.rx + 0.026, rz: c.rz + 0.026, arc: k > 0 ? [o - 2, o + 2.5] as const : [-o - 2.5, 2 - o] as const };
    }), TONE.jadeDeep, { seg: 1, square: 0.86, thick: 0.05, vary: 0.08, soft: lapel });
    for (const y of [0.02, 0.17, 0.32]) g.cyl(0.0105, 0.0105, 0.01, 6, TONE.brass, { at: onJacket(k * (43 - y * 16), y, 0.026), rot: [Math.PI / 2, 0, -k * 0.5], vary: 0.1, soft: lapel });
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
const SKULL = [
  [-0.052, 0.05, 0.088, 0.006], [-0.028, 0.072, 0.103, -0.03], [0.004, 0.086, 0.109, -0.062], [0.036, 0.093, 0.11, -0.088], [0.074, 0.098, 0.108, -0.102],
  [0.112, 0.1, 0.108, -0.108], [0.15, 0.095, 0.096, -0.102], [0.186, 0.076, 0.066, -0.082], [0.204, 0.036, 0.022, -0.045],
] as const;
/** Corte de la cabeza a esa altura, `lift` metros por fuera de la piel. */
function skull(y: number, lift = 0, arc?: readonly [number, number]): Cut {
  let i = 0;
  while (i < SKULL.length - 2 && y > SKULL[i + 1]![0]) i++;
  const [a, b] = [SKULL[i]!, SKULL[i + 1]!];
  const k = (y - a[0]) / (b[0] - a[0]);
  const at = (n: 1 | 2 | 3): number => a[n] + (b[n] - a[n]) * k;
  const [f, r] = [at(2), at(3)];
  return { y, rx: at(1) + lift, rz: (f - r) / 2 + lift, z: (f + r) / 2, ...(arc ? { arc } : {}) };
}

function head(): Geo {
  const g = new Geo(PLAIN);
  drape(g, SKULL.map(([y]) => skull(y)), TONE.skin, { seg: 12, square: 0.9, vary: 0.025, caps: true });
  // Nariz ancha y rota de lado, orejas.
  for (const s of [-1, 1]) {
    g.box(0.017, 0.05, 0.03, TONE.skin, { at: [s * 0.102, 0.07, -0.004], rot: [0, s * 0.35, s * -0.12], vary: 0.03 });
    // Ojos tranquilos, a medio cerrar: cuenca, iris jade y párpado.
    g.box(0.034, 0.012, 0.012, TONE.under, { at: [s * 0.04, 0.0865, 0.1035], rot: [0, s * 0.34, 0] });
    g.box(0.0115, 0.0095, 0.012, TONE.jade, { at: [s * 0.0385, 0.0855, 0.1055], rot: [0, s * 0.34, 0], glow: 0.5 });
    g.box(0.039, 0.012, 0.017, TONE.skinShade, { at: [s * 0.04, 0.0955, 0.104], rot: [0.2, s * 0.34, s * -0.06] });
    g.box(0.034, 0.006, 0.014, TONE.skinShade, { at: [s * 0.041, 0.079, 0.1025], rot: [0, s * 0.36, s * 0.08] });
  }
  g.box(0.13, 0.016, 0.02, TONE.skin, { at: [0, 0.113, 0.101], rot: [0.2, 0, 0], vary: 0.02 });
  g.add(facets([
    [[-0.009, 0.102, 0.108], [0.009, 0.102, 0.108], [0.012, 0.056, 0.143], [-0.01, 0.056, 0.143]],
    [[0.009, 0.102, 0.108], [0.022, 0.048, 0.106], [0.019, 0.046, 0.128], [0.012, 0.056, 0.143]],
    [[-0.009, 0.102, 0.108], [-0.01, 0.056, 0.143], [-0.017, 0.046, 0.128], [-0.022, 0.048, 0.106]],
    [[-0.01, 0.056, 0.143], [0.012, 0.056, 0.143], [0.019, 0.046, 0.128], [-0.017, 0.046, 0.128]],
    [[-0.017, 0.046, 0.128], [0.019, 0.046, 0.128], [0.022, 0.048, 0.106], [-0.022, 0.048, 0.106]],
  ]), TONE.skin, { vary: 0.03 });
  // Cejas espesas; la izquierda, levantada: algo le hace gracia.
  g.box(0.05, 0.015, 0.02, TONE.silver, { at: [-0.041, 0.1085, 0.111], rot: [0.1, -0.32, -0.02], vary: 0.1 });
  g.box(0.05, 0.015, 0.02, TONE.silver, { at: [0.043, 0.123, 0.109], rot: [0.1, 0.32, 0.24], vary: 0.1 });
  // Boca torcida hacia arriba por el mismo lado.
  g.box(0.04, 0.0085, 0.014, TONE.lip, { at: [0.001, 0.0175, 0.1105], rot: [0, 0, 0.1] });
  g.box(0.024, 0.008, 0.014, TONE.lip, { at: [0.0315, 0.0265, 0.107], rot: [0, 0.3, 0.8] });
  // La media sonrisa le marca el carrillo.
  g.box(0.005, 0.03, 0.012, TONE.skinShade, { at: [0.053, 0.052, 0.094], rot: [0, 0.6, 0.3] });
  g.box(0.016, 0.004, 0.012, TONE.skinShade, { at: [0.0655, 0.083, 0.087], rot: [0, 0.8, 0.35] });

  // Barba: mandíbula maciza, patillas que suben hasta el pelo, bigote y mosca. La boca queda libre.
  const hair = { ruff: 0.022, vary: 0.13 };
  drape(g, [
    skull(0.008, 0.012, [-104, 104]), { ...skull(-0.02, 0.022, [-106, 106]), dip: 0.004 }, { y: -0.05, rx: 0.079, rz: 0.066, z: 0.062, arc: [-112, 112] },
    { y: -0.079, rx: 0.056, rz: 0.05, z: 0.072, arc: [-120, 120] }, { y: -0.092, rx: 0.02, rz: 0.02, z: 0.078, arc: [-120, 120] },
  ], TONE.silver, { seg: 14, square: 0.9, thick: 0.018, ...hair });
  for (const s of [-1, 1]) {
    const arc = (a: number, b: number): readonly [number, number] => (s > 0 ? [a, b] : [-b, -a]);
    drape(g, [skull(0.112, 0.004, arc(86, 102)), skull(0.078, 0.009, arc(76, 104)), skull(0.044, 0.014, arc(52, 105)), skull(0.008, 0.016, arc(27, 104))], TONE.silver, { seg: 5, square: 0.9, thick: 0.016, ...hair });
    // Bigote: dos mechones peinados hacia fuera; el izquierdo se levanta con la sonrisa.
    const up = s > 0 ? 0.015 : 0.002;
    const row = ([[0, 0.05, 0.034, 0.124], [0.026, 0.047, 0.03, 0.125], [0.048, 0.037 + up, 0.02 + up, 0.116], [0.07, 0.024 + up, 0.014 + up, 0.098]] as const);
    const face = row.map(([x, top, low, z]) => [[s * x, top, z - 0.006], [s * x, (top + low) / 2, z + 0.004], [s * x, low, z - 0.004], [s * x, low + 0.002, z - 0.03]] as P3[]);
    g.add(facets([
      ...face.slice(1).flatMap((r, i) => [0, 1, 2].map((k) => [face[i]![k]!, r[k]!, r[k + 1]!, face[i]![k + 1]!])),
    ]), TONE.silver, { vary: 0.12 });
  }
  g.box(0.02, 0.016, 0.014, TONE.silver, { at: [0.002, 0.006, 0.118], vary: 0.1 });

  // Rapado a los lados: casquete fino y oscuro, pegado al hueso.
  drape(g, [skull(0.03, 0.003, [112, 248]), skull(0.074, 0.005, [98, 262]), skull(0.112, 0.006, [76, 284]), skull(0.15, 0.007, [44, 316]), skull(0.19, 0.008, [18, 342])], TONE.shaved, { seg: 12, square: 0.9, vary: 0.07 });
  // Arriba, largo y peinado hacia atrás: tres mechones gruesos desde la frente hasta el nudo.
  const lock = (x: number, w: number, lift: number): void => {
    const rib = [[0.166, 0.092, 0.75], [0.198, 0.07, 1], [0.218, 0.02, 1], [0.223, -0.038, 0.85], [0.21, -0.086, 0.62]] as const;
    const row = rib.map(([y, z, k]) => [[x * k - w * k, y - 0.024, z], [x * k - w * 0.45 * k, y + lift, z], [x * k + w * 0.45 * k, y + lift, z], [x * k + w * k, y - 0.024, z]] as P3[]);
    const q: P3[][] = [];
    for (let i = 0; i < row.length - 1; i++) for (let k = 0; k < 3; k++) q.push([row[i]![k]!, row[i]![k + 1]!, row[i + 1]![k + 1]!, row[i + 1]![k]!]);
    for (const r of [row[0]!, row.at(-1)!]) q.push([r[0]!, r[1]!, r[2]!, r[3]!]);
    g.add(facets(q), TONE.silver, { vary: 0.12 });
  };
  lock(-0.05, 0.036, -0.002);
  lock(0.05, 0.036, 0);
  lock(0, 0.034, 0.012);
  g.ico(0.075, 1, TONE.silver, { at: [0, 0.168, -0.062], scale: [0.98, 0.66, 0.86], vary: 0.1 });
  // Nudo alto, atado con cuero, y las puntas que se escapan.
  g.cyl(0.03, 0.036, 0.024, 7, TONE.leather, { at: [0, 0.213, -0.094], rot: [-0.9, 0, 0] });
  g.ico(0.046, 1, TONE.silver, { at: [0, 0.225, -0.124], scale: [1.05, 0.88, 1], vary: 0.13 });
  for (const [x, z, r] of [[-0.026, -0.16, 0.5], [0.024, -0.164, -0.42], [0, -0.168, 0]] as const) g.cone(0.016, 0.07, 4, TONE.silver, { at: [x, 0.219, z], rot: [-2.1, 0, r], vary: 0.12 });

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
    g.ico(0.031, 1, TONE.jade, { at: at(x, 0, 0.011), rot: [tilt, yaw, 0], scale: [1, 1, 0.42], glow: 0.22, vary: 0.14 });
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

function pelvis(): Geo {
  const g = new Geo(PLAIN);
  drape(g, [{ y: 0.1, rx: 0.17, rz: 0.134 }, { y: 0.02, rx: 0.186, rz: 0.146 }, { y: -0.08, rx: 0.2, rz: 0.15 }, { y: -0.16, rx: 0.18, rz: 0.14 }, { y: -0.215, rx: 0.1, rz: 0.1 }], TONE.coal, { seg: 12, square: 0.88, vary: 0.07, caps: true });
  drape(g, [{ y: 0.05, rx: 0.188, rz: 0.147 }, { y: 0.095, rx: 0.182, rz: 0.142 }], TONE.leather, { seg: 12, square: 0.88, thick: 0.014, vary: 0.08 });
  // Hebilla: la boca de una campana vista de frente.
  g.torus(0.032, 0.0095, 10, TONE.brass, { at: [0, 0.072, 0.152], vary: 0.12 });
  g.cyl(0.012, 0.012, 0.014, 6, TONE.crack, { at: [0, 0.06, 0.152], rot: [Math.PI / 2, 0, 0] });
  return g;
}

/** Un trozo del bajo de la chaqueta: canales y borde de punto. Cuelga de la cintura; por detrás, más largo. */
function hem(width: number, channels: 1 | 2): Geo {
  const g = new Geo(PLAIN);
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

/** Manga acolchada hasta donde diga `rows`, con el hombro redondeado. */
const sleeve = (g: Geo, rows: readonly (readonly [number, number])[], puff: number, cap: readonly (readonly [number, number])[] = []): Geo => drape(g, [...tube(cap, 1.04), ...quilt(tube(rows, 1.04), puff)], TONE.ivory, { seg: 10, vary: 0.045, soft: baggy(0.02, rows.at(-1)![0]) });
const SHOULDER = [[0.112, 0.002], [0.104, 0.045], [0.072, 0.092], [0.02, 0.118]] as const;

/** Mano con guante de cuero sin dedos. El puño se cierra alrededor de su +Z, a la altura de la muñeca. */
function hand(side: 1 | -1): { palm: Geo; fist: Geo } {
  const palm = new Geo(PLAIN)
    .cyl(0.043, 0.046, 0.04, 8, TONE.leather, { at: [0, -FORE + 0.078, 0] })
    .box(0.034, 0.088, 0.086, TONE.leather, { at: [side * 0.03, -FORE + 0.012, 0.002], rot: [0, 0, side * 0.12], vary: 0.08 });
  // Los dedos rodean lo que agarre: nudillos por fuera, yemas de vuelta.
  const fist = new Geo(PLAIN);
  for (let i = 0; i < 4; i++) {
    const z = 0.033 - i * 0.021;
    fist.box(0.05, 0.026, 0.019, TONE.skin, { at: [side * 0.012, -FORE - 0.04, z], rot: [0, 0, side * 0.3], vary: 0.03 });
    fist.box(0.022, 0.05, 0.018, TONE.skin, { at: [side * -0.032, -FORE - 0.012, z], rot: [0, 0, side * -0.12], vary: 0.03 });
  }
  fist.box(0.022, 0.055, 0.024, TONE.skin, { at: [side * -0.022, -FORE + 0.036, 0.034], rot: [0.5, 0, side * 0.5], vary: 0.03 });
  return { palm, fist };
}

/** Bota pesada: suela gruesa, empeine, caña y puntera de acero. El tobillo, en el origen. */
function boot(): Geo {
  const g = new Geo(PLAIN);
  const y0 = -SOLE + 0.026;
  // Secciones de talón a punta: [z, medio ancho, alto].
  const cuts = [[-0.082, 0.044, 0.1], [-0.05, 0.056, 0.13], [0.03, 0.058, 0.125], [0.09, 0.062, 0.085], [0.135, 0.065, 0.07]] as const;
  const slice = (z: number, w: number, h: number, y = y0): P3[] => [[-w, y, z], [-w * 0.98, y + h * 0.6, z], [-w * 0.55, y + h, z], [w * 0.55, y + h, z], [w * 0.98, y + h * 0.6, z], [w, y, z]];
  const skin = (list: P3[][]): P3[][] => [
    ...list.slice(1).flatMap((s, i) => s.map((_, k) => { const n = (k + 1) % 6; return [list[i]![k]!, list[i]![n]!, s[n]!, s[k]!]; })),
    ...[list[0]!, list.at(-1)!].flatMap((s) => [[s[0]!, s[1]!, s[4]!, s[5]!], [s[1]!, s[2]!, s[3]!, s[4]!]]),
  ];
  g.add(facets(skin(cuts.map(([z, w, h]) => slice(z, w, h)))), TONE.boot, { vary: 0.09 });
  g.add(facets(skin([slice(0.138, 0.069, 0.073), slice(0.17, 0.066, 0.067), slice(0.2, 0.05, 0.048), slice(0.21, 0.03, 0.026)])), TONE.steelDark, { vary: 0.14 });
  const sole = (z0: number, z1: number, w: number, h: number): void => void g.box(w, h, z1 - z0, TONE.under, { at: [0, -SOLE + h / 2, (z0 + z1) / 2], vary: 0.1 });
  sole(-0.09, 0.0, 0.122, 0.034);
  sole(-0.02, 0.19, 0.142, 0.026);
  g.cyl(0.07, 0.066, 0.13, 8, TONE.boot, { at: [0, 0.1, -0.008], vary: 0.09 });
  g.torus(0.071, 0.009, 8, TONE.leather, { at: [0, 0.162, -0.008], rot: [Math.PI / 2, 0, 0] });
  for (const y of [0.052, 0.082, 0.112]) g.box(0.07, 0.009, 0.012, TONE.brass, { at: [0, y, 0.062 - (y - 0.05) * 0.12], vary: 0.1 });
  g.box(0.146, 0.022, 0.03, TONE.leather, { at: [0, 0.028, 0.03], rot: [0.4, 0, 0] });
  g.box(0.01, 0.026, 0.028, TONE.brass, { at: [0.072, 0.03, 0.03] });
  return g;
}

/** Pantalón: ancho de arriba abajo y recogido en el tobillo. */
const THIGH_CUTS: readonly Cut[] = [{ y: 0.05, rx: 0.085, rz: 0.1 }, { y: -0.03, rx: 0.108, rz: 0.128 }, { y: -0.18, rx: 0.13, rz: 0.146, z: 0.004 }, { y: -0.38, rx: 0.146, rz: 0.156, z: 0.008 }, { y: -THIGH - 0.02, rx: 0.14, rz: 0.146, z: 0.008 }];
const SHIN_CUTS: readonly Cut[] = [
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

/** El cuerpo de Yugen, sin armas. */
export function buildBody() {
  const g = (): Geo => new Geo(PLAIN);
  const L = hand(1);
  const R = hand(-1);
  // Izquierda: manga entera, con puño de punto.
  const uarmL = sleeve(g(), [[-0.03, 0.116], [-0.145, 0.108], [-0.26, 0.1], [-UPPER - 0.035, 0.09]], 0.014, SHOULDER);
  // El codo doblado asoma redondo, no cortado.
  const farmL = sleeve(g(), [[0.02, 0.09], [-0.09, 0.092], [-0.2, 0.086], [-0.265, 0.062]], 0.014, [[0.096, 0.002], [0.086, 0.04], [0.058, 0.07]]);
  drape(farmL, tube([[-0.255, 0.058], [-0.315, 0.05]]), TONE.jadeDeep, { seg: 9, thick: 0.01 });
  // Derecha: remangada por encima del codo, con dos vueltas que enseñan el forro.
  const uarmR = sleeve(g(), [[-0.03, 0.116], [-0.14, 0.108], [-0.235, 0.098]], 0.014, SHOULDER);
  drape(uarmR, quilt(tube([[-0.215, 0.106], [-0.268, 0.11]]), 0.014), TONE.jadeDeep, { seg: 10, thick: 0.03, vary: 0.08 });
  drape(uarmR, quilt(tube([[-0.256, 0.099], [-0.302, 0.1]]), 0.013), TONE.ivoryShade, { seg: 10, thick: 0.03, vary: 0.05 });
  drape(uarmR, tube([[-0.2, 0.066], [-0.27, 0.064], [-UPPER - 0.01, 0.058]]), TONE.skin, { seg: 8, vary: 0.03 });
  const farmR = drape(g(), tube([[0.045, 0.036], [0.02, 0.056], [-0.05, 0.067], [-0.11, 0.07], [-0.19, 0.06], [-0.27, 0.046], [-0.33, 0.041]], 1.08), TONE.skin, { seg: 8, vary: 0.035 });
  // Marcas de bronce fundido: dos aros, una onda entre ellos y las gotas que resbalaron.
  const marks = g();
  drape(marks, tube([[-0.062, 0.0705], [-0.08, 0.0715]], 1.08), TONE.scar, { seg: 8, vary: 0.12 });
  drape(marks, tube([[-0.232, 0.0545], [-0.25, 0.0515]], 1.08), TONE.scar, { seg: 8, vary: 0.12 });
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    const drop = i % 2 ? 0.05 : 0.085;
    marks.box(0.015, drop, 0.01, TONE.scar, { at: [Math.sin(a) * 0.066, -0.078 - drop / 2, Math.cos(a) * 0.072], rot: [0, a, 0], vary: 0.12 });
    marks.box(0.022, 0.022, 0.01, TONE.scar, { at: [Math.sin(a) * (i % 2 ? 0.0655 : 0.0615), -0.09 - drop, Math.cos(a) * (i % 2 ? 0.071 : 0.067)], rot: [0, a, Math.PI / 4], vary: 0.12 });
    if (i % 2) marks.box(0.014, 0.05, 0.01, TONE.scar, { at: [Math.sin(a) * 0.057, -0.212, Math.cos(a) * 0.0615], rot: [0.12, a, 0], vary: 0.12 });
  }
  // Pantalón: ancho de arriba abajo, con pliegues, y recogido en el tobillo.
  const fold = { seg: 10, ruff: 0.035, vary: 0.075 };
  const thigh = drape(g(), THIGH_CUTS, TONE.coal, { ...fold, caps: true, soft: baggy(-0.06, -THIGH - 0.03) });
  const shin = drape(g(), SHIN_CUTS, TONE.coal, { ...fold, caps: true, soft: baggy(0.03, -0.385) });
  drape(shin, tube([[-0.375, 0.083], [-0.408, 0.08]]), TONE.brassDark, { seg: 9, thick: 0.012, vary: 0.1 });
  drape(shin, tube([[-0.4, 0.078], [-0.425, 0.088], [-0.44, 0.082]]), TONE.coal, { seg: 9, thick: 0.014, vary: 0.08 });
  drape(shin, tube([[-0.38, 0.05], [-SHIN, 0.05]]), TONE.boot, { seg: 7 });
  return { pelvis: pelvis(), chest: chest(), head: head(), uarmL, farmL, uarmR, farmR, marks, palmL: L.palm, palmR: R.palm, fistL: L.fist, fistR: R.fist, thigh, shin, boot: boot(), hem: hem(0.2, 2), flap: hem(0.165, 1) };
}
