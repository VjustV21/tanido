import { BufferAttribute, BufferGeometry, CatmullRomCurve3, IcosahedronGeometry, TubeGeometry, Vector3, type Color } from 'three';
import { Rng } from '../core/rng';
import { Geo, WROUGHT } from './geo';
import { PAL } from './palette';
import { shell } from './world/generators';

export const ARM = 0.42;
type P3 = readonly [number, number, number];

/** Falda de tela en dos capas: la de fuera, rota; la de dentro cierra los huecos. */
function rags(g: Geo, profile: readonly (readonly [number, number])[], c: Color, folds: number): Geo {
  return g.shell(profile, folds * 3, c, { folds, depth: 0.13, tear: 0.12 }, { vary: 0.12 }).shell(profile.map(([r, y]) => [r * 0.86, y + 0.03] as const), folds * 2, c, { folds: folds - 2, depth: 0.1, tear: 0.04 }, { vary: 0.12 });
}
/** Máscara de bronce sin boca: ceño, nariz, costura y remaches. */
function face(g: Geo, x: number, y: number, z: number, k: number): Geo {
  const at = (dx: number, dy: number, dz: number): P3 => [x + dx * k, y + dy * k, z + dz * k];
  g.shell([[0.02, 0.17], [0.1, 0.14], [0.155, 0.04], [0.16, -0.06], [0.11, -0.16], [0.03, -0.2]], 18, PAL.bronze, { dent: 0.03 }, { at: at(0, 0, 0), scale: [k, k * 1.05, k * 0.8], vary: 0.08 });
  for (const s of [1, -1]) g.box(0.095 * k, 0.026 * k, 0.04 * k, PAL.bronzeDark, { at: at(s * 0.062, 0.072, 0.112), rot: [0.15, s * 0.4, s * 0.24], vary: 0.1 });
  g.box(0.026 * k, 0.11 * k, 0.045 * k, PAL.bronze, { at: at(0, 0, 0.128), rot: [-0.14, 0, 0], vary: 0.08 });
  g.box(0.008 * k, 0.08 * k, 0.01 * k, PAL.bronzeDark, { at: at(0, -0.105, 0.105), rot: [0.5, 0, 0] });
  for (const s of [1, -1]) for (const h of [0.1, -0.1]) g.ico(0.011 * k, 1, PAL.gold, { at: at(s * 0.105, h * 0.8, 0.078 - Math.abs(h) * 0.1), vary: 0.1 });
  return g;
}
const curve = (p: readonly P3[]): CatmullRomCurve3 => new CatmullRomCurve3(p.map((q) => new Vector3(...q)));
/** Varilla por puntos que se afina hacia la punta. */
function rib(p: readonly P3[], r: number, sides = 5): BufferGeometry {
  const steps = (p.length - 1) * 3;
  const c = curve(p);
  const g = new TubeGeometry(c, steps, r, sides, false);
  const a = g.getAttribute('position');
  for (let i = 0; i <= steps; i++) for (let j = 0; j <= sides; j++) {
    const q = i * (sides + 1) + j;
    const o = c.getPointAt(i / steps);
    const k = 1 - 0.85 * (i / steps) ** 1.5;
    a.setXYZ(q, o.x + (a.getX(q) - o.x) * k, o.y + (a.getY(q) - o.y) * k, o.z + (a.getZ(q) - o.z) * k);
  }
  return g;
}
/** Uña o chorretón colgante, algo curvo. */
const talon = (l: number): BufferGeometry => rib([[0, 0, 0], [0, -l * 0.35, l * 0.07], [0, -l * 0.7, l * 0.06], [0, -l, -l * 0.04]], 0.032, 6);
const antenna = (s: 1 | -1): BufferGeometry => rib([[s * 0.05, 0.95, 0.16], [s * 0.1, 1.12, 0.17], [s * 0.17, 1.3, 0.26], [s * 0.26, 1.4, 0.4]], 0.02);
/** Grieta quebrada: varios tramos que se afinan. */
function crack(p: readonly P3[], w: number): BufferGeometry {
  const v: number[] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b] = [p[i]!, p[i + 1]!];
    const [wa, wb] = [w * (1 - i / p.length) * 0.5, w * (1 - (i + 1) / p.length) * 0.5];
    const z = 0.012;
    v.push(a[0] - wa, a[1], a[2] + z, a[0] + wa, a[1], a[2] + z, b[0] + wb, b[1], b[2] + z, a[0] - wa, a[1], a[2] + z, b[0] + wb, b[1], b[2] + z, b[0] - wb, b[1], b[2] + z);
  }
  return raw(v);
}
/** Corona de remaches. */
function studs(n: number, r: number, y: number): BufferGeometry {
  const v: number[] = [];
  const one = new IcosahedronGeometry(0.018, 1).getAttribute('position');
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    for (let k = 0; k < one.count; k++) v.push(one.getX(k) + Math.sin(a) * r, one.getY(k) + y, one.getZ(k) + Math.cos(a) * r);
  }
  return raw(v);
}
/** Hombrera: media campana con cordón. */
const pauldron = (): BufferGeometry => shell(new Rng(6), [[0.02, 0.2], [0.13, 0.15], [0.19, 0.02], [0.2, -0.05], [0.215, -0.07], [0.2, -0.09]], 13, { dent: 0.03 });
function raw(v: number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3));
  g.computeVertexNormals();
  return g;
}
/** Tela tensa entre nervios, en el plano XZ: abanico desde el primer punto, abombada y con el borde comido. */
function membrane(rng: Rng, p: readonly (readonly [number, number])[]): BufferGeometry {
  const rim: [number, number][] = [];
  for (let i = 1; i < p.length - 1; i++) for (let k = 0; k < 4; k++) {
    const [a, b] = [p[i]!, p[i + 1]!];
    const t = k / 4;
    const bite = k ? 1 - rng.range(0.01, 0.09) - Math.sin(t * Math.PI) * 0.05 : 1;
    rim.push([p[0]![0] + (a[0] + (b[0] - a[0]) * t - p[0]![0]) * bite, p[0]![1] + (a[1] + (b[1] - a[1]) * t - p[0]![1]) * bite]);
  }
  rim.push([...p[p.length - 1]!]);
  const at = (i: number, k: number): number[] => {
    const s = k / 4;
    const [x, z] = [p[0]![0] + (rim[i]![0] - p[0]![0]) * s, p[0]![1] + (rim[i]![1] - p[0]![1]) * s];
    return [x, Math.sin(s * Math.PI) * 0.05 + Math.sin(i * 1.6) * 0.02 * s, z];
  };
  const v: number[] = [];
  for (let i = 0; i < rim.length - 1; i++) for (let k = 0; k < 4; k++) {
    if (k) v.push(...at(i, k), ...at(i, k + 1), ...at(i + 1, k));
    v.push(...at(i + 1, k), ...at(i, k + 1), ...at(i + 1, k + 1));
  }
  return raw(v);
}

/** Cada pieza de los Mudos, por hornada. Bronce, cera y tela salen todos de `Geo.shell`. */
function recipes(batch: number) {
  let n = 0;
  const rng = new Rng(300 + batch);
  const g = (): Geo => new Geo({ ...WROUGHT, seed: 1 + batch * 101 + n++ });
  const parts = {
    // --- Pábilo: cera y tela alrededor de una mecha, máscara de bronce sin boca.
    robe: () => rags(g(), [[0.16, 1], [0.24, 0.82], [0.33, 0.5], [0.46, 0.16], [0.54, -0.02]], PAL.cloth, 9)
      .shell([[0.15, 1.05], [0.25, 0.92], [0.31, 0.76], [0.33, 0.62]], 16, PAL.clothLight, { folds: 7, depth: 0.1, tear: 0.09 }, { vary: 0.1 })
      .shell([[0.17, 1.06], [0.23, 0.98], [0.28, 0.86], [0.3, 0.74]], 15, PAL.wax, { drip: 0.2, dent: 0.03 }, { vary: 0.06 })
      .shell([[0.33, 0.6], [0.36, 0.57], [0.37, 0.53], [0.355, 0.5]], 14, PAL.bronzeDark, { dent: 0.03 }, { vary: 0.12 })
      .shell([[0.012, 0.07], [0.04, 0.05], [0.05, 0], [0.07, -0.05]], 9, PAL.bronze, { dent: 0.05 }, { at: [0.1, 0.46, 0.37], vary: 0.12 }),
    torso: () => g()
      .shell([[0.1, 0.4], [0.2, 0.33], [0.23, 0.18], [0.2, 0]], 14, PAL.wax, { dent: 0.04, drip: 0.05 }, { scale: [1.1, 1, 0.85], vary: 0.07 })
      .shell([[0.03, 0.13], [0.11, 0.09], [0.14, 0], [0.12, -0.12]], 11, PAL.waxDark, { drip: 0.12, dent: 0.05 }, { at: [0.24, 0.3, 0], rot: [0, 0, -0.35], vary: 0.08 })
      .shell([[0.03, 0.13], [0.11, 0.09], [0.14, 0], [0.12, -0.12]], 11, PAL.waxDark, { drip: 0.12, dent: 0.05 }, { at: [-0.24, 0.3, 0], rot: [0, 0, 0.35], vary: 0.08 })
      .torus(0.21, 0.03, 10, PAL.bronzeDark, { at: [0, 0.02, 0], rot: [Math.PI / 2, 0, 0], vary: 0.12 }),
    mask: () => face(g().shell([[0.03, 0.31], [0.1, 0.29], [0.14, 0.2], [0.17, 0]], 13, PAL.wax, { drip: 0.08, dent: 0.03 }, { at: [0, 0, -0.04], vary: 0.06 }), 0, 0.13, 0.06, 1)
      .box(0.075, 0.022, 0.03, PAL.coral, { at: [0.062, 0.17, 0.172], rot: [0, 0.35, 0.28], glow: 2.6 })
      .box(0.075, 0.022, 0.03, PAL.coral, { at: [-0.062, 0.17, 0.172], rot: [0, -0.35, -0.28], glow: 2.6 })
      .cyl(0.01, 0.018, 0.12, 5, PAL.abyss, { at: [0, 0.34, -0.02], rot: [0.1, 0, 0.08] }),
    flame: () => g()
      .cone(0.055, 0.2, 5, PAL.coralHot, { at: [0, 0.1, 0], glow: 3 })
      .ico(0.055, 0, PAL.coral, { at: [0, 0.02, 0], glow: 3 }),
    limb: () => g()
      .shell([[0.05, 0], [0.056, -0.1], [0.04, -0.26], [0.036, -ARM]], 9, PAL.waxDark, { dent: 0.07 }, { vary: 0.08 })
      .shell([[0.052, 0.01], [0.062, -0.05], [0.058, -0.13]], 9, PAL.wax, { drip: 0.1 }, { vary: 0.06 }),
    claw: () => g()
      .shell([[0.035, 0], [0.05, -0.1], [0.07, -0.26], [0.085, -ARM * 0.84]], 13, PAL.clothLight, { folds: 5, depth: 0.14, tear: 0.07 }, { vary: 0.12 })
      .shell([[0.03, -0.3], [0.045, -0.34], [0.05, -0.4], [0.03, -0.45]], 9, PAL.bronzeDark, { dent: 0.06 }, { vary: 0.12 })
      .add(talon(0.34), PAL.bronze, { at: [0.05, -ARM + 0.05, 0.02], rot: [0, 0, 0.12], vary: 0.1 })
      .add(talon(0.4), PAL.bronze, { at: [0, -ARM + 0.05, 0.04], vary: 0.1 })
      .add(talon(0.34), PAL.bronze, { at: [-0.05, -ARM + 0.05, 0.02], rot: [0, 0, -0.12], vary: 0.1 }),
    // --- Celador: media campana por escudo. Ancho, bajo y pesado.
    celRobe: () => g()
      .shell([[0.18, 1], [0.34, 0.82], [0.42, 0.52], [0.47, 0.3], [0.52, 0.14], [0.56, 0.02]], 18, PAL.patina, { dent: 0.035 }, { vary: 0.1 })
      .shell([[0.22, 0.98], [0.35, 0.86], [0.42, 0.68], [0.45, 0.6]], 16, PAL.bronzeDark, { dent: 0.04, tear: 0.03 }, { vary: 0.12 })
      .torus(0.44, 0.04, 14, PAL.bronzeDark, { at: [0, 0.42, 0], rot: [Math.PI / 2, 0, 0], vary: 0.12 })
      .torus(0.555, 0.028, 14, PAL.bronze, { at: [0, 0.05, 0], rot: [Math.PI / 2, 0, 0], vary: 0.12 })
      .add(studs(8, 0.485, 0.42), PAL.gold, { vary: 0.1 }),
    celTorso: () => g()
      .shell([[0.14, 0.42], [0.3, 0.35], [0.32, 0.18], [0.26, -0.04]], 14, PAL.bronzeDark, { dent: 0.03 }, { scale: [1.15, 1, 0.9], vary: 0.1 })
      .box(0.05, 0.34, 0.03, PAL.bronze, { at: [0, 0.18, 0.28], vary: 0.1 })
      .add(pauldron(), PAL.bronze, { at: [0.36, 0.3, 0], rot: [0, 0, -0.5], vary: 0.12 })
      .add(pauldron(), PAL.bronze, { at: [-0.36, 0.3, 0], rot: [0, 0, 0.5], vary: 0.12 }),
    celMask: () => g()
      .shell([[0.04, 0.3], [0.15, 0.27], [0.18, 0.18], [0.205, 0.04], [0.21, -0.02]], 13, PAL.bronzeDark, { dent: 0.03 }, { at: [0, 0, -0.02], vary: 0.1 })
      .shell([[0.05, 0.35], [0.17, 0.32], [0.215, 0.27], [0.2, 0.235]], 13, PAL.bronze, { dent: 0.03 }, { at: [0, 0, -0.02], vary: 0.1 })
      .box(0.3, 0.035, 0.08, PAL.bronze, { at: [0, 0.18, 0.145], rot: [0.2, 0, 0], vary: 0.1 })
      .box(0.24, 0.03, 0.05, PAL.coral, { at: [0, 0.14, 0.17], glow: 2.8 })
      .box(0.04, 0.13, 0.05, PAL.bronze, { at: [0, 0.055, 0.18], rot: [-0.12, 0, 0], vary: 0.1 })
      .cyl(0.012, 0.018, 0.1, 5, PAL.abyss, { at: [0, 0.38, -0.02] }),
    // La boca de la campana mira al frente: el escudo se ve desde cualquier ángulo.
    shield: () => g()
      .shell([[0.05, 0.5], [0.24, 0.46], [0.36, 0.3], [0.44, 0.06], [0.6, -0.2], [0.72, -0.42]], 24, PAL.bronze, { dent: 0.022 }, { rot: [0.12, 0, 0], scale: [1, 1.12, 0.42], vary: 0.1 })
      .torus(0.44, 0.035, 16, PAL.patina, { at: [0, 0.04, 0], rot: [Math.PI / 2, 0, 0], scale: [1.02, 0.46, 1], vary: 0.12 })
      .torus(0.31, 0.018, 16, PAL.bronzeDark, { at: [0, 0.39, 0.04], rot: [Math.PI / 2 + 0.12, 0, 0], scale: [1.02, 0.44, 1], vary: 0.12 })
      .torus(0.715, 0.03, 20, PAL.bronzeDark, { at: [0, -0.455, -0.055], rot: [Math.PI / 2 + 0.12, 0, 0], scale: [1, 0.42, 1], vary: 0.12 })
      .add(crack([[0.02, 0.24, 0.186], [0.12, 0.1, 0.19], [0.05, -0.02, 0.215], [0.16, -0.2, 0.225]], 0.035), PAL.coral, { glow: 1.2 }),
    club: () => g()
      .shell([[0.02, 0.02], [0.034, -0.05], [0.028, -0.3], [0.036, -0.62], [0.03, -0.72]], 9, PAL.wood, { dent: 0.06 }, { vary: 0.08 })
      .torus(0.17, 0.055, 12, PAL.bronze, { at: [0, -0.82, 0], vary: 0.12 })
      .shell([[0.03, 0.05], [0.05, 0.03], [0.055, -0.04], [0.03, -0.07]], 9, PAL.bronzeDark, { dent: 0.05 }, { at: [0, -0.62, 0], vary: 0.1 })
      .add(studs(7, 0.225, 0), PAL.bronzeDark, { at: [0, -0.82, 0], rot: [Math.PI / 2, 0, 0], vary: 0.1 }),
    // --- Goterón: vela alta y torcida con ala de cera; pálido, se ve de lejos.
    gotRobe: () => g()
      .shell([[0.15, 1.26], [0.2, 0.94], [0.21, 0.72], [0.26, 0.42], [0.36, 0.14], [0.48, 0.01]], 18, PAL.wax, { folds: 5, depth: 0.14, dent: 0.035 }, { vary: 0.06 })
      .shell([[0.16, 1.24], [0.21, 1.08], [0.235, 0.88], [0.24, 0.74]], 16, PAL.waxDark, { drip: 0.34, dent: 0.03 }, { vary: 0.07 })
      .shell([[0.25, 0.5], [0.3, 0.38], [0.36, 0.24]], 18, PAL.wax, { drip: 0.16, dent: 0.04 }, { vary: 0.06 })
      .torus(0.225, 0.022, 12, PAL.bronzeDark, { at: [0, 0.68, 0], rot: [Math.PI / 2, 0, 0], vary: 0.12 }),
    gotTorso: () => g().shell([[0.1, 0.42], [0.17, 0.36], [0.185, 0.16], [0.17, -0.06]], 13, PAL.wax, { dent: 0.05, drip: 0.05 }, { vary: 0.06 })
      .shell([[0.1, 0.44], [0.2, 0.36], [0.24, 0.24], [0.23, 0.16]], 15, PAL.wax, { drip: 0.16 }, { vary: 0.06 })
      .torus(0.19, 0.03, 12, PAL.bronzeDark, { at: [0, 0.06, 0], rot: [Math.PI / 2, 0, 0], vary: 0.12 }),
    gotMask: () => g()
      .shell([[0.08, 0.26], [0.13, 0.22], [0.14, 0.08], [0.15, -0.04]], 13, PAL.wax, { dent: 0.03 }, { vary: 0.05 })
      .shell([[0.03, 0.37], [0.12, 0.33], [0.27, 0.26], [0.4, 0.19], [0.44, 0.1]], 20, PAL.wax, { drip: 0.17, dent: 0.03 }, { vary: 0.06 })
      .shell([[0.4, 0.14], [0.26, 0.17], [0.12, 0.2]], 14, PAL.waxDark, {}, { vary: 0.06 })
      .add(talon(0.24), PAL.waxDark, { at: [0.36, 0.14, 0.12], vary: 0.06 })
      .add(talon(0.18), PAL.waxDark, { at: [-0.34, 0.14, -0.14], vary: 0.06 })
      .add(talon(0.2), PAL.waxDark, { at: [-0.12, 0.14, 0.37], vary: 0.06 })
      .torus(0.062, 0.014, 11, PAL.bronzeDark, { at: [0, 0.1, 0.14], vary: 0.1 })
      .ico(0.05, 1, PAL.coral, { at: [0, 0.1, 0.14], glow: 3 }),
    drop: () => g()
      .ico(0.3, 1, PAL.coral, { glow: 2.2, vary: 0.1 })
      .ico(0.2, 0, PAL.coralHot, { scale: [1.25, 1.25, 1.25], glow: 3 }),
    // --- Polilla: máscara con alas de tela y nervios de bronce.
    moth: () => face(g()
      .shell([[0.05, 0.34], [0.14, 0.24], [0.15, 0.08], [0.1, -0.12], [0.05, -0.34]], 14, PAL.clothLight, { folds: 5, depth: 0.16, tear: 0.1, dent: 0.03 }, { at: [0, 0.5, -0.12], rot: [0.5, 0, 0], vary: 0.12 })
      .shell([[0.05, 0.17], [0.17, 0.1], [0.21, 0], [0.18, -0.14]], 16, PAL.cloth, { folds: 9, depth: 0.12, tear: 0.08 }, { at: [0, 0.78, 0.02], vary: 0.12 })
      .torus(0.13, 0.016, 10, PAL.bronzeDark, { at: [0, 0.5, -0.12], rot: [2.07, 0, 0], vary: 0.1 }), 0, 0.84, 0.17, 1.05)
      .box(0.09, 0.024, 0.03, PAL.coral, { at: [0.068, 0.88, 0.29], rot: [0, 0.35, 0.4], glow: 2.8 })
      .box(0.09, 0.024, 0.03, PAL.coral, { at: [-0.068, 0.88, 0.29], rot: [0, -0.35, -0.4], glow: 2.8 })
      .add(antenna(1), PAL.bronze, { vary: 0.1 })
      .add(antenna(-1), PAL.bronze, { vary: 0.1 }),
    // Ala izquierda (+X); la derecha es la misma girada.
    wing: () => g()
      .add(membrane(rng, [[0, 0.12], [0.62, 0.5], [1.18, 0.34], [1.02, -0.1], [0.66, -0.3], [0, -0.12]]), PAL.clothLight, { vary: 0.12 })
      .add(membrane(rng, [[0.05, -0.1], [0.62, -0.32], [0.7, -0.72], [0.36, -0.7]]), PAL.coralDeep, { vary: 0.1 })
      .add(rib([[0.02, 0, 0.1], [0.32, 0.05, 0.32], [0.62, 0.03, 0.49], [1.2, -0.01, 0.35]], 0.017), PAL.bronze, { vary: 0.1 })
      .add(rib([[0.04, 0, 0.04], [0.5, 0.05, 0.12], [1.0, 0.02, 0.1]], 0.011), PAL.bronzeDark, { vary: 0.1 })
      .add(rib([[0.05, 0, -0.04], [0.4, 0.05, -0.1], [0.68, 0.02, -0.29]], 0.011), PAL.bronzeDark, { vary: 0.1 })
      .add(rib([[0.08, 0, -0.1], [0.36, 0.04, -0.34], [0.6, 0, -0.7]], 0.01), PAL.bronzeDark, { vary: 0.1 })
      .ico(0.09, 1, PAL.coral, { at: [0.78, 0.045, 0.24], scale: [1, 0.25, 1], glow: 1.6 })
      .torus(0.1, 0.012, 12, PAL.bronzeDark, { at: [0.78, 0.045, 0.24], rot: [Math.PI / 2, 0, 0], vary: 0.1 }),
    // --- Sacristán: el doble de alto que nadie, mitra partida y maza de campana.
    sacRobe: () => rags(g(), [[0.2, 1.02], [0.3, 0.84], [0.36, 0.5], [0.5, 0.14], [0.62, -0.01]], PAL.abyss, 11)
      .shell([[0.21, 1.02], [0.33, 0.86], [0.39, 0.66], [0.42, 0.52]], 20, PAL.cloth, { folds: 9, depth: 0.1, tear: 0.06 }, { vary: 0.1 })
      .box(0.19, 0.84, 0.022, PAL.coralDeep, { at: [0, 0.5, 0.45], rot: [-0.28, 0, 0], vary: 0.06 })
      .box(0.21, 0.035, 0.03, PAL.bronze, { at: [0, 0.12, 0.56], rot: [-0.28, 0, 0], vary: 0.1 })
      .box(0.13, 0.13, 0.024, PAL.bronze, { at: [0, 0.34, 0.503], rot: [-0.28, 0, 0.78], vary: 0.1 })
      .box(0.08, 0.08, 0.03, PAL.coral, { at: [0, 0.34, 0.512], rot: [-0.28, 0, 0.78], glow: 2 }),
    sacTorso: () => g()
      .shell([[0.16, 0.4], [0.27, 0.34], [0.28, 0.16], [0.22, -0.06]], 14, PAL.cloth, { folds: 6, depth: 0.06 }, { scale: [1.15, 1, 0.85], vary: 0.1 })
      .shell([[0.1, 0.47], [0.24, 0.42], [0.36, 0.28], [0.42, 0.1]], 20, PAL.bronzeDark, { dent: 0.025 }, { scale: [1.1, 1, 0.9], vary: 0.1 })
      .torus(0.415, 0.02, 18, PAL.bronze, { at: [0, 0.1, 0], rot: [Math.PI / 2, 0, 0], scale: [1.1, 0.9, 1], vary: 0.1 })
      .add(studs(12, 0.4, 0.2), PAL.gold, { scale: [1.1, 1, 0.9], vary: 0.1 })
      .torus(0.4, 0.022, 18, PAL.coral, { at: [0, 0.145, 0], rot: [Math.PI / 2, 0, 0], scale: [1.08, 0.9, 1], glow: 0.8 }),
    sacMask: () => face(g().shell([[0.05, 0.28], [0.13, 0.25], [0.15, 0.12], [0.18, -0.05]], 13, PAL.abyss, { folds: 5, depth: 0.08 }, { at: [0, 0, -0.03] }), 0, 0.13, 0.07, 1.05)
      .box(0.09, 0.024, 0.03, PAL.coral, { at: [0.066, 0.17, 0.188], rot: [0, 0.35, -0.3], glow: 3 })
      .box(0.09, 0.024, 0.03, PAL.coral, { at: [-0.066, 0.17, 0.188], rot: [0, -0.35, 0.3], glow: 3 })
      .shell([[0.012, 0.27], [0.07, 0.12], [0.11, -0.08], [0.125, -0.25]], 11, PAL.bronze, { dent: 0.05, tear: 0.03 }, { at: [0.09, 0.5, -0.04], rot: [0, 0.4, -0.22], scale: [1, 1, 0.75], vary: 0.1 })
      .shell([[0.012, 0.21], [0.07, 0.08], [0.11, -0.08], [0.125, -0.2]], 11, PAL.bronze, { dent: 0.05, tear: 0.03 }, { at: [-0.1, 0.44, -0.04], rot: [0, 0.2, 0.34], scale: [1, 1, 0.75], vary: 0.1 })
      .shell([[0.14, 0.05], [0.175, 0.03], [0.175, -0.02], [0.14, -0.04]], 13, PAL.bronzeDark, { dent: 0.03 }, { at: [0, 0.27, -0.02], vary: 0.1 }),
    mace: () => g()
      .shell([[0.02, 0.18], [0.034, 0.12], [0.028, -0.2], [0.036, -0.6], [0.03, -0.96]], 9, PAL.wood, { dent: 0.05 }, { vary: 0.08 })
      .shell([[0.02, 0.2], [0.1, 0.17], [0.16, 0.02], [0.21, -0.16], [0.29, -0.28], [0.26, -0.29]], 18, PAL.bronze, { dent: 0.03 }, { at: [0, -1.05, 0], vary: 0.1 })
      .torus(0.185, 0.016, 14, PAL.patina, { at: [0, -1.12, 0], rot: [Math.PI / 2, 0, 0], vary: 0.1 })
      .torus(0.285, 0.018, 16, PAL.bronzeDark, { at: [0, -1.33, 0], rot: [Math.PI / 2, 0, 0], vary: 0.1 })
      .shell([[0.03, 0.04], [0.052, 0.02], [0.052, -0.02], [0.03, -0.04]], 9, PAL.bronzeDark, { dent: 0.05 }, { at: [0, -0.8, 0], vary: 0.1 })
      .ico(0.09, 1, PAL.coral, { at: [0, -1.33, 0], glow: 2.6 }),
    // --- El Campanero Hueco: ropa de campanero sobre aros de bronce, y dentro nadie. Por cabeza, una campana vacía.
    camRobe: () => g()
      .lathe([[0.24, 1.04], [0.33, 0.8], [0.37, 0.52], [0.48, 0.2]], 9, PAL.coat, { vary: 0.3 })
      // Bajos en jirones, y por la abertura se ve la luz.
      .cone(0.13, 0.44, 4, PAL.coat, { at: [0.34, 0.16, 0.2], rot: [Math.PI, 0.3, 0.1], vary: 0.25 })
      .cone(0.13, 0.5, 4, PAL.coat, { at: [-0.34, 0.14, 0.18], rot: [Math.PI, -0.3, -0.1], vary: 0.25 })
      .cone(0.14, 0.42, 4, PAL.coatLight, { at: [0.3, 0.17, -0.26], rot: [Math.PI, 0, 0], vary: 0.25 })
      .cone(0.14, 0.52, 4, PAL.coat, { at: [-0.24, 0.13, -0.32], rot: [Math.PI, 0, 0], vary: 0.25 })
      .cone(0.13, 0.4, 4, PAL.coatLight, { at: [0.02, 0.17, -0.42], rot: [Math.PI, 0, 0], vary: 0.25 })
      .box(0.13, 0.62, 0.03, PAL.coral, { at: [0, 0.62, 0.36], rot: [-0.16, 0, 0], glow: 0.9 })
      .box(0.1, 0.78, 0.05, PAL.coatLight, { at: [0.12, 0.6, 0.37], rot: [-0.16, 0, 0.05], vary: 0.2 })
      .box(0.1, 0.78, 0.05, PAL.coatLight, { at: [-0.12, 0.6, 0.37], rot: [-0.16, 0, -0.05], vary: 0.2 })
      .torus(0.35, 0.035, 9, PAL.straw, { at: [0, 0.78, 0], rot: [Math.PI / 2, 0, 0], vary: 0.2 }),
    camTorso: () => g()
      .torus(0.24, 0.03, 9, PAL.bronze, { at: [0, 0.02, 0], rot: [Math.PI / 2, 0, 0], vary: 0.2 })
      .torus(0.3, 0.035, 9, PAL.bronze, { at: [0, 0.16, 0], rot: [Math.PI / 2, 0, 0], scale: [1.1, 0.85, 1], vary: 0.2 })
      .torus(0.31, 0.035, 9, PAL.bronze, { at: [0, 0.3, 0], rot: [Math.PI / 2, 0, 0], scale: [1.15, 0.85, 1], vary: 0.2 })
      .ico(0.13, 0, PAL.coral, { at: [0, 0.18, 0], scale: [0.9, 1.6, 0.9], glow: 1.8 })
      // Capa corta de lluvia y hombreras de campana.
      .lathe([[0.1, 0.52], [0.26, 0.47], [0.42, 0.33], [0.46, 0.2]], 8, PAL.coat, { scale: [1.12, 1, 0.9], vary: 0.3 })
      .box(0.05, 0.42, 0.04, PAL.bronzeDark, { at: [0, 0.18, -0.27], vary: 0.2 })
      .lathe([[0.02, 0.2], [0.11, 0.15], [0.17, 0], [0.22, -0.1]], 7, PAL.bronze, { at: [0.42, 0.36, 0], rot: [0, 0, -0.6], vary: 0.25 })
      .lathe([[0.02, 0.2], [0.11, 0.15], [0.17, 0], [0.22, -0.1]], 7, PAL.patina, { at: [-0.42, 0.36, 0], rot: [0, 0, 0.6], vary: 0.25 }),
    camMask: () => g()
      .lathe([[0.02, 0.5], [0.11, 0.48], [0.17, 0.36], [0.2, 0.14], [0.27, -0.02], [0.31, -0.08], [0.27, -0.06]], 11, PAL.bronze, { vary: 0.24 })
      .torus(0.205, 0.018, 11, PAL.patina, { at: [0, 0.14, 0], rot: [Math.PI / 2, 0, 0] })
      .torus(0.06, 0.02, 7, PAL.bronzeDark, { at: [0, 0.54, 0] })
      // Grieta: por ahí se escapa lo que queda dentro.
      .box(0.025, 0.17, 0.02, PAL.coral, { at: [0.05, 0.02, 0.265], rot: [-0.42, 0.2, 0.3], glow: 2.6 })
      .box(0.02, 0.18, 0.02, PAL.coral, { at: [0.035, 0.18, 0.2], rot: [-0.1, 0.1, -0.35], glow: 2.6 }),
    // Pértiga de tocar: madera larga con una campana rajada en la punta.
    pole: () => g()
      .cyl(0.032, 0.038, 2.15, 6, PAL.wood, { at: [0, -0.2, 0], vary: 0.2 })
      .torus(0.05, 0.02, 7, PAL.bronze, { at: [0, -0.35, 0], rot: [Math.PI / 2, 0, 0] })
      .torus(0.05, 0.02, 7, PAL.bronze, { at: [0, 0.3, 0], rot: [Math.PI / 2, 0, 0] })
      .cone(0.05, 0.2, 5, PAL.bronze, { at: [0, 0.95, 0] })
      .lathe([[0.02, 0.24], [0.1, 0.22], [0.16, 0.08], [0.2, -0.14], [0.3, -0.27], [0.27, -0.28]], 10, PAL.bronze, { at: [0, -1.26, 0], vary: 0.25 })
      .torus(0.19, 0.018, 10, PAL.patina, { at: [0, -1.34, 0], rot: [Math.PI / 2, 0, 0] })
      .box(0.03, 0.3, 0.02, PAL.coral, { at: [0, -1.38, 0.21], rot: [0.2, 0, 0.25], glow: 2.4 })
      .ico(0.09, 0, PAL.coral, { at: [0, -1.52, 0], glow: 2.4 }),
    // --- Muñecos
    dummy: () => g()
      .cyl(0.05, 0.06, 0.9, 6, PAL.wood, { at: [0, 0.45, 0] })
      .cyl(0.42, 0.5, 0.12, 8, PAL.stoneDark, { at: [0, 0.06, 0] })
      .cyl(0.26, 0.2, 0.62, 8, PAL.straw, { at: [0, 1.12, 0], vary: 0.25 })
      .torus(0.25, 0.028, 9, PAL.wood, { at: [0, 0.98, 0], rot: [Math.PI / 2, 0, 0] })
      .torus(0.27, 0.028, 9, PAL.wood, { at: [0, 1.28, 0], rot: [Math.PI / 2, 0, 0] })
      .cyl(0.045, 0.045, 1.15, 5, PAL.wood, { at: [0, 1.28, 0], rot: [0, 0, Math.PI / 2] })
      .ico(0.17, 1, PAL.straw, { at: [0, 1.62, 0], vary: 0.25 })
      .box(0.14, 0.03, 0.03, PAL.coral, { at: [0, 1.64, 0.16], glow: 0.8 }),
    plates: () => g()
      .cyl(0.33, 0.27, 0.66, 6, PAL.bronze, { at: [0, 1.13, 0], vary: 0.25 })
      .torus(0.33, 0.03, 6, PAL.patina, { at: [0, 1.44, 0], rot: [Math.PI / 2, 0, 0] })
      .torus(0.29, 0.03, 6, PAL.patina, { at: [0, 0.84, 0], rot: [Math.PI / 2, 0, 0] })
      .box(0.34, 0.3, 0.08, PAL.bronzeDark, { at: [0.46, 1.42, 0], rot: [0, 0, -0.4], vary: 0.2 })
      .box(0.34, 0.3, 0.08, PAL.bronzeDark, { at: [-0.46, 1.42, 0], rot: [0, 0, 0.4], vary: 0.2 })
      .lathe([[0.02, 0.26], [0.13, 0.2], [0.2, 0.04], [0.23, -0.06]], 7, PAL.bronze, { at: [0, 1.62, 0], vary: 0.2 }),
    metroBase: () => g()
      .cyl(0.3, 0.62, 1.9, 4, PAL.bronzeDark, { at: [0, 0.95, 0], rot: [0, Math.PI / 4, 0], vary: 0.2 })
      .box(0.08, 1.5, 0.05, PAL.coral, { at: [0, 0.95, 0.35], rot: [-0.165, 0, 0], glow: 0.35 })
      .cyl(0.36, 0.36, 0.1, 4, PAL.bronze, { at: [0, 1.95, 0], rot: [0, Math.PI / 4, 0] })
      .ico(0.13, 0, PAL.patina, { at: [0, 2.1, 0] }),
    metroArm: () => g()
      .box(0.08, 0.06, 2.7, PAL.bronze, { at: [0, 0, 1.35] })
      .cyl(0.2, 0.3, 0.42, 6, PAL.bronze, { at: [0, 0, 2.7], rot: [Math.PI / 2, 0, 0], vary: 0.2 })
      .box(0.34, 0.05, 0.05, PAL.coral, { at: [0, 0.1, 2.5], glow: 1.6 }),
    bellFrame: () => g()
      .cyl(0.07, 0.1, 2.5, 5, PAL.stone, { at: [0.75, 1.25, 0], vary: 0.2 })
      .cyl(0.07, 0.1, 2.5, 5, PAL.stone, { at: [-0.75, 1.25, 0], vary: 0.2 })
      .box(1.9, 0.14, 0.2, PAL.stoneDark, { at: [0, 2.5, 0] })
      .box(2, 0.12, 0.7, PAL.stoneDark, { at: [0, 0.06, 0] }),
    bell: () => g()
      .shell([[0.02, 0], [0.14, -0.02], [0.23, -0.12], [0.28, -0.4], [0.36, -0.68], [0.48, -0.86], [0.46, -0.9]], 20, PAL.bronze, { dent: 0.015 }, { vary: 0.08 })
      .torus(0.3, 0.02, 18, PAL.patina, { at: [0, -0.46, 0], rot: [Math.PI / 2, 0, 0] })
      .torus(0.37, 0.012, 18, PAL.bronzeDark, { at: [0, -0.7, 0], rot: [Math.PI / 2, 0, 0] })
      .ico(0.09, 1, PAL.coral, { at: [0, -0.92, 0], glow: 1.6 }),
    ember: () => g().ico(0.07, 0, PAL.coral, { glow: 2.2 }),
    // --- Restos
    scrapWax: () => g().shell([[0.02, 0.1], [0.12, 0.07], [0.16, 0], [0.12, -0.08]], 9, PAL.wax, { dent: 0.1, drip: 0.05 }, { vary: 0.08 }),
    scrapCloth: () => g().box(0.4, 0.04, 0.34, PAL.clothLight, { rot: [0.1, 0, 0.2], vary: 0.2 }),
    scrapClaw: () => g()
      .cone(0.03, 0.36, 4, PAL.bronze, { at: [0.05, 0, 0], rot: [0, 0, 0.12] })
      .cone(0.03, 0.4, 4, PAL.bronze, { rot: [0.1, 0, 0] })
      .cone(0.03, 0.36, 4, PAL.bronze, { at: [-0.05, 0, 0], rot: [0, 0, -0.12] }),
    scrapPlate: () => g().lathe([[0.3, 0.1], [0.36, -0.16], [0.42, -0.24]], 4, PAL.bronze, { scale: [1, 1, 0.3], vary: 0.25 }),
    scrapMask: () => face(g(), 0, 0, -0.06, 1),
  };
  return parts;
}
/** Piezas con tres hornadas. */
const MANY = ['robe', 'torso', 'mask', 'claw', 'celRobe', 'celMask', 'shield', 'gotRobe', 'gotMask', 'moth', 'wing', 'sacRobe', 'sacMask'] as const;
export const VARIED: ReadonlySet<string> = new Set(MANY);
export const VARIANTS = 3;
export type PartKey = keyof ReturnType<typeof recipes>;

export function buildParts(): Record<PartKey, BufferGeometry> {
  const out: Record<string, BufferGeometry> = {};
  for (const [k, f] of Object.entries(recipes(0))) out[k] = f().build(true);
  for (let v = 1; v < VARIANTS; v++) {
    const r = recipes(v);
    for (const k of MANY) out[`${k}${v}`] = r[k]().build(true);
  }
  return out as Record<PartKey, BufferGeometry>;
}
