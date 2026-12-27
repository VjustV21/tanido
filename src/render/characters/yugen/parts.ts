import { BufferAttribute, BufferGeometry, type Color, SphereGeometry, Vector3 } from 'three';
import { Geo } from '../../geo';
import { buildBody } from './body';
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
  const T = 0.026;
  const body: (readonly [number, number, number])[][] = [];
  const edge: (readonly [number, number, number])[][] = [];
  const inner: (readonly [number, number, number])[][] = [];
  for (let i = 0; i < S.length - 1; i++) {
    const [y0, a0, b0, c0, d0] = S[i]!;
    const [y1, a1, b1, c1, d1] = S[i + 1]!;
    const open = c0 > b0 || c1 > b1;
    for (const z of [T, -T]) {
      const face = (p: readonly (readonly [number, number, number])[]): readonly (readonly [number, number, number])[] => (z > 0 ? p : [...p].reverse());
      const [m0, m1] = [a0 * 0.8 + b0 * 0.2, a1 * 0.8 + b1 * 0.2];
      const [n0, n1] = [c0 * 0.35 + d0 * 0.65, c1 * 0.35 + d1 * 0.65];
      const tip = i === S.length - 2 ? 0.1 : 1;
      body.push([...face([[m0, y0, z], [b0, y0, z * 0.8], [b1, y1, z * 0.8 * tip], [m1, y1, z * tip]])]);
      body.push([...face([[c0, y0, z * 0.8], [n0, y0, z], [n1, y1, z * tip], [c1, y1, z * 0.8 * tip]])]);
      edge.push([...face([[a0, y0, 0], [m0, y0, z], [m1, y1, z * tip], [a1, y1, 0]])]);
      edge.push([...face([[n0, y0, z], [d0, y0, 0], [d1, y1, 0], [n1, y1, z * tip]])]);
    }
    if (open) {
      inner.push([[b0, y0, T * 0.8], [b0, y0, -T * 0.8], [b1, y1, -T * 0.8], [b1, y1, T * 0.8]]);
      inner.push([[c0, y0, -T * 0.8], [c0, y0, T * 0.8], [c1, y1, T * 0.8], [c1, y1, -T * 0.8]]);
    }
  }
  g.add(strip(body), TONE.steelDark, { vary: 0.1 });
  g.add(strip(edge), TONE.steel, { vary: 0.08, glow: 0.12 });
  g.add(strip(inner), TONE.jade, { vary: 0, glow: 1.3 });
}

function sword(): Geo {
  const g = new Geo();
  blade(g);
  // Puño largo, para dos manos, y guarda dentada como una rueda de escape.
  g.cyl(0.021, 0.025, 0.56, 6, TONE.under, { at: [0, -0.14, 0] });
  for (const y of [-0.36, -0.2, -0.04, 0.1]) g.torus(0.026, 0.008, 6, TONE.brass, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0] });
  g.lathe([[0, -0.52], [0.034, -0.48], [0.044, -0.44], [0.02, -0.4]], 6, TONE.brass, {});
  g.ico(0.022, 0, TONE.jade, { at: [0, -0.52, 0], glow: 1.6 });
  g.torus(0.13, 0.022, 14, TONE.brass, { at: [0.01, 0.2, 0], scale: [1, 1, 1.5], vary: 0.15 });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    g.box(0.03, 0.05, 0.05, TONE.brass, { at: [0.01 + Math.sin(a) * 0.155, 0.2 + Math.cos(a) * 0.155, 0], rot: [0, 0, -a + 0.3], vary: 0.2 });
  }
  g.box(0.16, 0.026, 0.03, TONE.brassDark, { at: [0.01, 0.2, 0] });
  // Grabado de las horas junto al lomo.
  for (let i = 0; i < 5; i++) for (const z of [0.024, -0.024]) g.box(i % 2 ? 0.02 : 0.034, 0.008, 0.006, TONE.crack, { at: [-0.155, 0.78 + i * 0.14, z], glow: 0.9 });
  return g;
}

/** Tubo por puntos: [y, z, radio]. */
function tube(g: Geo, pts: readonly (readonly [number, number, number])[], color: Color, seg = 8, vary = 0.16): void {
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
  const g = new Geo();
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
  const g = new Geo();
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
  const g = (): Geo => new Geo();
  const digit = g().cyl(0.0125, 0.0105, 0.09, 5, TONE.skin, { at: [0, -0.045, 0], vary: 0.03 });
  const pendulum = g()
    .cyl(0.0045, 0.0045, PENDULUM.length, 4, TONE.crack, { at: [0, -PENDULUM.length / 2, 0], glow: 0.7 })
    .add(new SphereGeometry(0.05, 9, 6), TONE.jade, { at: [0, -PENDULUM.length, 0], scale: [0.9, 1.15, 0.55], glow: 2.4 })
    .torus(0.052, 0.007, 9, TONE.crack, { at: [0, -PENDULUM.length, 0], glow: 0.7 });
  const cord = g().cyl(0.011, 0.011, 1, 4, TONE.leather, { at: [0, -0.5, 0], scale: [1.3, 1, 0.5] });
  const parts = {
    ...buildBody(), digit, pendulum, cord,
    sword: sword(), horn: horn(), ringA: ring(11, [2, 7], 5), ringB: ring(9, [4], 0), ringC: ring(13, [1, 6, 10], 8),
  };
  return Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, v.build()])) as Record<keyof typeof parts, BufferGeometry>;
}
export const swordGeometry = (): BufferGeometry => sword().build();
