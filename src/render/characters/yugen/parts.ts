import { BufferAttribute, BufferGeometry, type Color, SphereGeometry, Vector3 } from 'three';
import { Rng } from '../../../core/rng';
import { Geo, PLAIN, WROUGHT, cached } from '../../geo';
import { buildExtras } from './body';
import { TONE } from './tones';

/** Boca, en el espacio de la cabeza: ahí va siempre la boquilla. */
export const MOUTH = new Vector3(0.002, 0.0195, 0.126);

/** Saxofón: la punta de la boquilla en el origen, +Y arriba, la campana hacia +Z. */
export const HORN = {
  /** Eje del cuerpo, para girarlo sobre sí mismo. */
  axis: 0.255,
  bell: new Vector3(0, -0.235, 0.58),
  bellDir: new Vector3(0, 0.46, 0.89).normalize(),
  middle: new Vector3(0, -0.42, 0.33),
  strap: new Vector3(0, -0.2, 0.215),
  /** Palma derecha (abajo) e izquierda (arriba), a cada lado del cuerpo. */
  palm: [new Vector3(-0.066, -0.5, 0.235), new Vector3(0.062, -0.25, 0.225)] as const,
  /** Primera llave de cada mano; las demás bajan de una en una. */
  key: [new Vector3(-0.004, -0.445, 0.318), new Vector3(0.004, -0.19, 0.296)] as const,
  keyStep: 0.037,
} as const;

/** Meridiana: del agarre a la punta. */
export const BLADE = 2.2;
/** Pivote del péndulo dentro de la hoja, y su largo. */
export const PENDULUM = { pivot: 1.56, length: 0.62 } as const;

function strip(points: readonly (readonly [number, number, number])[][]): BufferGeometry {
  const pos: number[] = [];
  for (const row of points) for (const i of [0, 1, 2, 0, 2, 3]) pos.push(...row[i]!);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(pos.length), 3));
  return g;
}

/** Hoja abierta en el centro, como la aguja de un reloj antiguo: lomo recto y filo con vientre. */
function blade(g: Geo): void {
  // [altura, lomo, hueco por el lomo, hueco por el filo, filo]
  const S = [
    [0.24, -0.07, 0, 0, 0.09], [0.42, -0.15, 0, 0, 0.17], [0.6, -0.185, -0.015, 0.015, 0.225], [0.74, -0.2, -0.1, 0.11, 0.255], [1.05, -0.205, -0.115, 0.13, 0.285],
    [1.38, -0.19, -0.1, 0.12, 0.28], [1.56, -0.165, -0.02, 0.03, 0.25], [1.78, -0.12, 0.02, 0.02, 0.19], [2.0, -0.055, 0.03, 0.03, 0.115], [BLADE, 0.045, 0.045, 0.045, 0.045],
  ] as const;
  // Entre sección y sección, tres pasos: el filo curva y lleva mellas; la hoja adelgaza hacia la punta.
  const rng = new Rng(17);
  const FINE = 3;
  type P = readonly [number, number, number];
  const rows = Array.from({ length: (S.length - 1) * FINE + 1 }, (_, n) => {
    const i = Math.min(S.length - 2, Math.floor(n / FINE));
    const t = n / FINE - i;
    const mid = (k: 0 | 1 | 2 | 3 | 4): number => {
      const [a, b, c, d] = [S[Math.max(0, i - 1)]![k], S[i]![k], S[i + 1]![k], S[Math.min(S.length - 1, i + 2)]![k]];
      return k === 0 ? b + (c - b) * t : b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
    };
    const nick = n % FINE && rng.next() < 0.3 ? rng.range(0.004, 0.011) : 0;
    const [y, a, b, c, d] = [mid(0), mid(1), Math.min(mid(2), mid(3)), mid(3), mid(4) - nick];
    return { y, a, b, c: Math.max(b, c), d, t: 0.034 - 0.02 * ((y - 0.24) / (BLADE - 0.24)) };
  });
  const body: P[][] = [];
  const edge: P[][] = [];
  const inner: P[][] = [];
  for (let i = 0; i < rows.length - 1; i++) {
    const [p, q] = [rows[i]!, rows[i + 1]!];
    const tip = i === rows.length - 2 ? 0.1 : 1;
    for (const s of [1, -1]) {
      const face = (f: P[]): P[] => (s > 0 ? f : f.reverse());
      // De lado a lado: bisel del lomo, nervio, canal hundido y borde del hueco; y lo mismo hacia el filo.
      const spine = (r: typeof p, k: number): P[] => [[r.a, r.y, 0], [r.a * 0.86 + r.b * 0.14, r.y, r.t * k], [r.a * 0.62 + r.b * 0.38, r.y, r.t * k], [r.a * 0.5 + r.b * 0.5, r.y, r.t * 0.62 * k], [r.a * 0.24 + r.b * 0.76, r.y, r.t * 0.62 * k], [r.b, r.y, r.t * 0.85 * k]];
      const belly = (r: typeof p, k: number): P[] => [[r.c, r.y, r.t * 0.85 * k], [r.c * 0.8 + r.d * 0.2, r.y, r.t * k], [r.c * 0.42 + r.d * 0.58, r.y, r.t * 0.9 * k], [r.c * 0.12 + r.d * 0.88, r.y, r.t * 0.3 * k], [r.d, r.y, 0]];
      for (const [side, sharp] of [[spine, 0], [belly, 2]] as const) {
        const [u, v] = [side(p, s), side(q, s * tip)];
        for (let k = 0; k < u.length - 1; k++) (sharp ? k >= sharp : k === 0) ? edge.push(face([u[k]!, u[k + 1]!, v[k + 1]!, v[k]!])) : body.push(face([u[k]!, u[k + 1]!, v[k + 1]!, v[k]!]));
      }
    }
    if (p.c - p.b > 0.004 || q.c - q.b > 0.004) {
      const [z0, z1] = [p.t * 0.85, q.t * 0.85];
      inner.push([[p.b, p.y, z0], [p.b, p.y, -z0], [q.b, q.y, -z1], [q.b, q.y, z1]]);
      inner.push([[p.c, p.y, -z0], [p.c, p.y, z0], [q.c, q.y, z1], [q.c, q.y, -z1]]);
    }
  }
  g.add(strip(body), TONE.steelDark, { vary: 0.07 });
  g.add(strip(edge), TONE.steel, { vary: 0.06, glow: 0.12 });
  g.add(strip(inner), TONE.jade, { vary: 0, glow: 1.3 });
}

function sword(): Geo {
  const g = new Geo({ ...WROUGHT, bevel: 0.006, seed: 9 });
  blade(g);
  // Puño largo, para dos manos, y guarda dentada como una rueda de escape.
  g.shell([[0.02, 0.14], [0.0235, 0.06], [0.022, -0.1], [0.0255, -0.24], [0.0225, -0.36], [0.026, -0.42]], 9, TONE.under, {}, { vary: 0.05 });
  for (let i = 0; i < 18; i++) g.torus(0.0235, 0.0042, 7, TONE.leather, { at: [0, -0.385 + i * 0.027, 0], rot: [Math.PI / 2 + 0.28, 0, 0], vary: 0.12 });
  for (const y of [-0.36, -0.2, -0.04, 0.1]) g.torus(0.026, 0.008, 6, TONE.brass, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0] });
  g.shell([[0.02, -0.4], [0.044, -0.44], [0.034, -0.48], [0, -0.52]], 10, TONE.brass, { dent: 0.03 });
  g.ico(0.022, 0, TONE.jade, { at: [0, -0.52, 0], glow: 1.6 });
  g.torus(0.13, 0.022, 14, TONE.brass, { at: [0.01, 0.2, 0], scale: [1, 1, 1.5], vary: 0.15 });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    g.box(0.03, 0.05, 0.05, TONE.brass, { at: [0.01 + Math.sin(a) * 0.155, 0.2 + Math.cos(a) * 0.155, 0], rot: [0, 0, -a + 0.3], vary: 0.2 });
  }
  g.box(0.16, 0.026, 0.03, TONE.brassDark, { at: [0.01, 0.2, 0] });
  // Cubo con remaches, y el casquillo que abraza la raíz de la hoja.
  g.shell([[0.012, 0.05], [0.036, 0.042], [0.04, 0], [0.036, -0.042], [0.012, -0.05]], 10, TONE.brass, { dent: 0.03 }, { at: [0.01, 0.2, 0], rot: [Math.PI / 2, 0, 0] });
  g.box(0.13, 0.07, 0.075, TONE.brassDark, { at: [0.01, 0.275, 0], vary: 0.1 });
  for (const x of [-0.03, 0.05]) for (const z of [0.039, -0.039]) g.ico(0.009, 1, TONE.crack, { at: [x, 0.275, z], vary: 0.1 });
  // Grabado de las horas junto al lomo.
  for (let i = 0; i < 5; i++) for (const z of [0.024, -0.024]) g.box(i % 2 ? 0.02 : 0.034, 0.008, 0.006, TONE.crack, { at: [-0.155, 0.78 + i * 0.14, z], glow: 0.9 });
  return g;
}

/** Tubo por puntos: [y, z, radio]. */
function tube(g: Geo, knots: readonly (readonly [number, number, number])[], color: Color, sides = 8, vary = 0.16): void {
  const seg = Math.round(sides * 1.7);
  // Curva suave por los puntos dados.
  const pts = knots.length < 4 ? knots : knots.flatMap((b, i) => {
    const [a, c, d] = [knots[Math.max(0, i - 1)]!, knots[i + 1], knots[Math.min(knots.length - 1, i + 2)]!];
    if (!c) return [b];
    return [0, 1 / 3, 2 / 3].map((t) => [0, 1, 2].map((k) => b[k]! + 0.5 * t * (c[k]! - a[k]! + t * (2 * a[k]! - 5 * b[k]! + 4 * c[k]! - d[k]! + t * (3 * (b[k]! - c[k]!) + d[k]! - a[k]!)))) as unknown as readonly [number, number, number]);
  });
  const quads: (readonly [number, number, number])[][] = [];
  const ring = (i: number): (readonly [number, number, number])[] => {
    const [y, z, r] = pts[i]!;
    const p = pts[Math.max(0, i - 1)]!;
    const q = pts[Math.min(pts.length - 1, i + 1)]!;
    const [ty, tz] = [q[0] - p[0], q[1] - p[1]];
    const n = Math.hypot(ty, tz) || 1;
    // Perpendicular a la dirección, dentro del plano YZ.
    const [uy, uz] = [-tz / n, ty / n];
    return Array.from({ length: seg }, (_, k) => {
      const a = (k / seg) * Math.PI * 2;
      return [Math.sin(a) * r, y + uy * Math.cos(a) * r, z + uz * Math.cos(a) * r] as const;
    });
  };
  for (let i = 0; i < pts.length - 1; i++) {
    const a = ring(i);
    const b = ring(i + 1);
    for (let k = 0; k < seg; k++) {
      const l = (k + 1) % seg;
      quads.push([a[k]!, b[k]!, b[l]!, a[l]!]);
    }
  }
  g.add(strip(quads), color, { vary });
}

function horn(): Geo {
  const g = new Geo({ ...WROUGHT, bevel: 0.003, seed: 13 });
  // Boquilla negra con abrazadera, tudel y cuerpo cónico.
  tube(g, [[0, 0, 0.007], [0.001, 0.035, 0.013], [0.001, 0.085, 0.016]], TONE.under, 7);
  tube(g, [[0.001, 0.05, 0.0185], [0.001, 0.066, 0.0185]], TONE.crack, 7);
  tube(g, [[0.001, 0.08, 0.013], [0.004, 0.13, 0.015], [-0.012, 0.185, 0.017], [-0.055, 0.225, 0.02], [-0.1, 0.238, 0.023]], TONE.brass, 7);
  tube(g, [[-0.1, 0.238, 0.03], [-0.125, 0.24, 0.03]], TONE.crack, 8);
  tube(g, [[-0.12, 0.24, 0.026], [-0.35, 0.25, 0.037], [-0.6, 0.26, 0.05], [-0.68, 0.275, 0.054], [-0.735, 0.325, 0.057], [-0.735, 0.385, 0.06], [-0.68, 0.435, 0.064], [-0.55, 0.455, 0.074]], TONE.brass, 8, 0.2);
  // Campana ancha: por fuera bronce, por dentro luz.
  tube(g, [[-0.55, 0.455, 0.074], [-0.42, 0.472, 0.1], [-0.33, 0.5, 0.135], [-0.27, 0.54, 0.185], [-0.24, 0.578, 0.225]], TONE.brass, 10, 0.2);
  tube(g, [[-0.243, 0.574, 0.222], [-0.28, 0.535, 0.176], [-0.35, 0.497, 0.12], [-0.45, 0.47, 0.07]], TONE.brassDark, 10, 0.2);
  tube(g, [[-0.236, 0.583, 0.222], [-0.24, 0.578, 0.236], [-0.246, 0.57, 0.222]], TONE.crack, 10, 0.1);
  g.add(new SphereGeometry(0.075, 8, 5), TONE.jade, { at: [0, -0.37, 0.49], glow: 2.6, scale: [1, 0.7, 1] });
  // Cordones en las uniones del tubo y chimeneas de las llaves.
  for (const [y, z, r] of [[-0.16, 0.2415, 0.029], [-0.33, 0.249, 0.0385], [-0.5, 0.2565, 0.0475], [-0.62, 0.262, 0.0535]] as const) tube(g, [[y + 0.007, z, r], [y, z, r + 0.004], [y - 0.007, z, r]], TONE.crack, 8, 0.08);
  for (const [y, z] of [[-0.27, 0.281], [-0.4, 0.288], [-0.55, 0.302]] as const) g.shell([[0.012, 0.016], [0.015, 0.01], [0.011, 0]], 8, TONE.brassDark, {}, { at: [0.02, y, z], rot: [Math.PI / 2, 0, 0.2] });
  // Abrazaderas entre cuerpo y campana.
  for (const y of [-0.44, -0.58]) g.box(0.016, 0.02, 0.15, TONE.brassDark, { at: [0, y, 0.37] });
  // Llaves de porcelana: dos grupos, uno por mano, y dos grandes abajo.
  for (const { x, y, z } of HORN.key) for (let i = 0; i < 4; i++) {
    g.cyl(0.0185, 0.0185, 0.012, 8, TONE.porcelain, { at: [x, y - i * HORN.keyStep, z - 0.012 + i * 0.0015], rot: [Math.PI / 2, 0, 0], vary: 0.03 });
    g.cyl(0.008, 0.012, 0.022, 5, TONE.brassDark, { at: [x, y - i * HORN.keyStep, z - 0.026], rot: [Math.PI / 2, 0, 0] });
  }
  for (const [x, y, z, r] of [[0.058, -0.62, 0.27, 0.033], [-0.06, -0.66, 0.4, 0.036], [0.07, -0.55, 0.45, 0.034]] as const) {
    g.cyl(r, r, 0.014, 9, TONE.porcelain, { at: [x, y, z], rot: [0, 0, Math.PI / 2], vary: 0.04 });
  }
  for (const x of [0.034, -0.034]) g.cyl(0.005, 0.005, 0.44, 4, TONE.brassDark, { at: [x, -0.37, 0.278], rot: [-0.04, 0, 0] });
  // Reparado con oro.
  for (const [x, y, z, l, r] of [[0.03, -0.3, 0.232, 0.13, 0.4], [-0.034, -0.42, 0.236, 0.1, -0.5], [0.02, -0.52, 0.22, 0.12, -0.3], [-0.07, -0.45, 0.5, 0.12, 0.5], [0.1, -0.36, 0.525, 0.1, -0.4], [0.05, -0.7, 0.36, 0.08, 1.2]] as const) {
    g.box(0.007, l, 0.007, TONE.crack, { at: [x * 1.16, y, z], rot: [0.05, 0, r], glow: 1.9 });
  }
  return g;
}

/** Aro de cristal roto: faltan trozos, y los que quedan no encajan del todo. Plano XY, radio 1. */
function ring(n: number, missing: readonly number[], gold: number): Geo {
  const g = new Geo(PLAIN);
  for (let i = 0; i < n; i++) {
    if (missing.includes(i)) continue;
    const a = (i / n) * Math.PI * 2;
    const w = ((Math.PI * 2) / n) * 0.84;
    g.add(new SphereGeometry(1, 4, 2), i === gold ? TONE.crack : i % 2 ? TONE.jade : TONE.jadeHot, {
      at: [Math.sin(a), Math.cos(a), (i % 3) * 0.03 - 0.03], rot: [0, 0, -a + (i % 2 ? 0.09 : -0.07)], scale: [w * 0.5, 0.045 + (i % 3) * 0.016, 0.026], glow: 0.7, vary: 0.25,
    });
  }
  return g;
}

export function buildParts() {
  const g = (): Geo => new Geo({ ...WROUGHT, bevel: 0 });
  const digit = g().shell([[0.004, 0.002], [0.0128, -0.008], [0.0112, -0.03], [0.0125, -0.046], [0.0105, -0.072], [0.0095, -0.086], [0.002, -0.093]], 9, TONE.skin, {}, { vary: 0.02 });
  const pendulum = g()
    .cyl(0.0045, 0.0045, PENDULUM.length, 4, TONE.crack, { at: [0, -PENDULUM.length / 2, 0], glow: 0.7 })
    .add(new SphereGeometry(0.05, 9, 6), TONE.jade, { at: [0, -PENDULUM.length, 0], scale: [0.9, 1.15, 0.55], glow: 2.4 })
    .torus(0.052, 0.007, 9, TONE.crack, { at: [0, -PENDULUM.length, 0], glow: 0.7 });
  const cord = g().cyl(0.011, 0.011, 1, 4, TONE.leather, { at: [0, -0.5, 0], scale: [1.3, 1, 0.5] });
  const parts = {
    ...buildExtras(), digit, pendulum, cord,
    sword: sword(), horn: horn(), ringA: ring(11, [2, 7], 5), ringB: ring(9, [4], 0), ringC: ring(13, [1, 6, 10], 8),
  };
  return Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, v.build(true)])) as Record<keyof typeof parts, BufferGeometry>;
}
export const swordGeometry = (): BufferGeometry => cached('meridiana', () => ({ sword: sword().build() })).sword;
