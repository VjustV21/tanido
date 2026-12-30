import { BufferAttribute, BufferGeometry, CatmullRomCurve3, DodecahedronGeometry, IcosahedronGeometry, TubeGeometry, Vector3, Color as Tone, type Color } from 'three';
import { Rng } from '../core/rng';
import { Geo, WROUGHT, madeOf } from './geo';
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
/** Telas del teatro. */
const tone = (h: string): Color => new Tone(h);
const SHOW = { wine: tone('#8a2438'), gilt: tone('#d9a64c'), black: tone('#1d1822'), paper: tone('#efe6d6'), pearl: tone('#dcd6e6'), rose: tone('#b65a78'), canvas: tone('#6a6472'), rope: tone('#c4a26c'), sack: tone('#b09a78'), glow: tone('#ffd08a') };
madeOf('cloth', SHOW.wine, SHOW.black, SHOW.pearl, SHOW.rose, SHOW.canvas, SHOW.sack, SHOW.rope, SHOW.paper);
madeOf('bronze', SHOW.gilt);
/** Los de la ronda: paño oscuro y mojado, y un solo color cada uno. */
const NIGHT = { coat: tone('#2f3a5a'), cape: tone('#1f2740'), white: tone('#e8e4ee'), crimson: tone('#a8283c'), black: tone('#17151f'), brass: tone('#cfa35c'), steel: tone('#c8cfdf'), green: tone('#1f6a52'), livery: tone('#6d2338'), glove: tone('#f2ece0'), oak: tone('#6a4632'), pane: tone('#2a3350'), violet: tone('#9a78ff'), lit: tone('#ffc98a'), card: tone('#f6f0e2') };
madeOf('cloth', NIGHT.coat, NIGHT.cape, NIGHT.white, NIGHT.crimson, NIGHT.black, NIGHT.green, NIGHT.livery, NIGHT.glove, NIGHT.pane, NIGHT.card);
madeOf('bronze', NIGHT.brass, NIGHT.steel);
madeOf('wood', NIGHT.oak);
/** Los de la noche de la Campana: bronce recién roto, cuero de fragua y hierro. */
const FORGE = { bronze: tone('#c98f4e'), dark: tone('#6d4933'), iron: tone('#4a4452'), ironLight: tone('#767082'), leather: tone('#7d4a33'), leatherDark: tone('#4d3026'), hot: tone('#ff7646'), white: tone('#ffe2b8') };
madeOf('bronze', FORGE.bronze, FORGE.dark, FORGE.iron, FORGE.ironLight);
madeOf('cloth', FORGE.leather, FORGE.leatherDark);
/** Esquirla de campana: un gajo curvo que se afila. */
const shard = (g: Geo, at: P3, rot: P3, l: number, w: number, c: Color = FORGE.bronze): Geo => g.shell([[w * 0.1, l * 0.5], [w * 0.62, l * 0.24], [w, -l * 0.1], [w * 0.42, -l * 0.34], [w * 0.02, -l * 0.5]], 7, c, { dent: 0.12 }, { at: [...at], rot: [...rot], scale: [1, 1, 0.34], vary: 0.14 });
/** Piedras encajadas unas en otras: x, y, z, radio. */
function rubble(g: Geo, rng: Rng, list: readonly (readonly [number, number, number, number])[]): Geo {
  for (const [i, [x, y, z, r]] of list.entries()) g.add(new DodecahedronGeometry(r, 0), i % 3 === 1 ? PAL.stoneDark : i % 3 ? PAL.stoneLight : PAL.stone, { at: [x, y, z], rot: [rng.range(0, 3), rng.range(0, 3), 0], scale: [rng.range(0.9, 1.15), rng.range(0.85, 1.1), rng.range(0.9, 1.15)], vary: 0.14 });
  return g;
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
    // --- Acomodador: levita granate, botones dorados y una gorra redonda. Dentro no hay nadie.
    acoRobe: () => g()
      .shell([[0.16, 0.98], [0.21, 0.8], [0.25, 0.5], [0.3, 0.06]], 16, SHOW.wine, { folds: 7, depth: 0.06 }, { vary: 0.1 })
      .torus(0.305, 0.022, 20, SHOW.gilt, { at: [0, 0.08, 0], rot: [Math.PI / 2, 0, 0] })
      .torus(0.2, 0.03, 16, SHOW.black, { at: [0, 0.86, 0], rot: [Math.PI / 2, 0, 0] }),
    acoTorso: () => {
      const t = g().shell([[0.07, 0.43], [0.19, 0.36], [0.22, 0.2], [0.17, -0.04]], 16, SHOW.wine, { folds: 3, depth: 0.03 }, { scale: [1.12, 1, 0.8], vary: 0.08 });
      for (const s of [-1, 1]) {
        for (let i = 0; i < 4; i++) t.ico(0.021, 1, SHOW.gilt, { at: [s * 0.07, 0.29 - i * 0.085, 0.168 - i * 0.004] });
        t.box(0.16, 0.03, 0.13, SHOW.gilt, { at: [s * 0.2, 0.37, 0], rot: [0, 0, -s * 0.24] });
      }
      return t.torus(0.075, 0.024, 12, SHOW.paper, { at: [0, 0.42, 0], rot: [Math.PI / 2, 0, 0] });
    },
    acoMask: () => g()
      .shell([[0.03, 0.22], [0.1, 0.19], [0.12, 0.08], [0.09, -0.05], [0.03, -0.1]], 14, SHOW.black, {}, {})
      .cyl(0.125, 0.12, 0.12, 18, SHOW.wine, { at: [0, 0.23, -0.01], rot: [0.08, 0, 0.12] })
      .torus(0.125, 0.017, 18, SHOW.gilt, { at: [0, 0.175, -0.01], rot: [Math.PI / 2 + 0.08, 0.12, 0] })
      .box(0.06, 0.02, 0.03, SHOW.glow, { at: [0.045, 0.08, 0.115], rot: [0, 0.3, 0.1], glow: 2.6 })
      .box(0.06, 0.02, 0.03, SHOW.glow, { at: [-0.045, 0.08, 0.115], rot: [0, -0.3, -0.1], glow: 2.6 }),
    linterna: () => g()
      .cyl(0.014, 0.014, 0.4, 7, SHOW.gilt, { at: [0, -0.2, 0] })
      .lathe([[0.02, 0.06], [0.09, 0.02], [0.1, -0.01]], 12, SHOW.gilt, { at: [0, -0.42, 0] })
      .cyl(0.07, 0.08, 0.17, 10, SHOW.glow, { at: [0, -0.52, 0], glow: 1.9 })
      .cyl(0.1, 0.09, 0.03, 12, SHOW.gilt, { at: [0, -0.62, 0] }),
    // --- Figurín: un traje de baile vacío, con media máscara y un estoque de utilería.
    figRobe: () => {
      const t = g().shell([[0.11, 1], [0.2, 0.92], [0.46, 0.8], [0.6, 0.72]], 22, SHOW.pearl, { folds: 11, depth: 0.1 }, { vary: 0.05 })
        .shell([[0.1, 0.96], [0.2, 0.86], [0.42, 0.7], [0.52, 0.62]], 20, SHOW.rose, { folds: 10, depth: 0.12 }, { vary: 0.06 });
      for (const s of [-1, 1]) t.cyl(0.055, 0.035, 0.72, 9, SHOW.pearl, { at: [s * 0.09, 0.44, 0] }).cone(0.045, 0.16, 8, SHOW.rose, { at: [s * 0.09, 0.05, 0.02], rot: [Math.PI, 0, 0] });
      return t;
    },
    figTorso: () => g()
      .shell([[0.09, 0.36], [0.16, 0.31], [0.165, 0.18], [0.115, 0.02], [0.13, -0.05]], 16, SHOW.rose, { folds: 0, depth: 0 }, { scale: [1.1, 1, 0.8], vary: 0.05 })
      .add(crack([[0.03, 0.28, 0.13], [-0.03, 0.2, 0.14], [0.03, 0.12, 0.12], [-0.02, 0.05, 0.1]], 0.018), SHOW.gilt)
      .ico(0.09, 1, SHOW.pearl, { at: [0.21, 0.33, 0], scale: [1, 0.8, 1] })
      .ico(0.09, 1, SHOW.pearl, { at: [-0.21, 0.33, 0], scale: [1, 0.8, 1] }),
    figMask: () => {
      const t = g().shell([[0.02, 0.2], [0.09, 0.17], [0.105, 0.07], [0.075, -0.05], [0.02, -0.1]], 14, SHOW.black, {}, {})
        .box(0.19, 0.075, 0.03, SHOW.paper, { at: [0, 0.085, 0.1] }).torus(0.1, 0.02, 14, SHOW.gilt, { at: [0, 0.17, 0], rot: [Math.PI / 2 - 0.2, 0, 0] });
      for (const s of [-1, 1]) t.box(0.05, 0.022, 0.02, SHOW.glow, { at: [s * 0.048, 0.09, 0.118], rot: [0, 0, s * 0.25], glow: 2.6 });
      for (let i = -2; i <= 2; i++) t.shell([[0.008, 0.34], [0.03, 0.2], [0.012, 0]], 6, i % 2 ? SHOW.rose : SHOW.pearl, {}, { at: [i * 0.03, 0.19, -0.02], rot: [-0.2, 0, -i * 0.3], scale: [1, 1, 0.4] });
      return t;
    },
    estoque: () => g()
      .cyl(0.016, 0.02, 0.18, 8, SHOW.black, { at: [0, 0, 0] })
      .torus(0.07, 0.012, 14, SHOW.gilt, { at: [0, -0.1, 0], rot: [Math.PI / 2, 0, 0] })
      .cone(0.018, 0.98, 6, SHOW.paper, { at: [0, -0.6, 0], rot: [Math.PI, 0, 0] }),
    // --- Tramoyista: hombros de montar decorados, cuerdas al pecho y un saco de arena en cada puño.
    traRobe: () => {
      const t = g().shell([[0.2, 0.94], [0.27, 0.8], [0.29, 0.6]], 14, SHOW.canvas, { folds: 4, depth: 0.05 }, { vary: 0.1 });
      for (const s of [-1, 1]) t.shell([[0.15, 0.7], [0.15, 0.4], [0.12, 0.08]], 11, SHOW.canvas, { folds: 3, depth: 0.06 }, { at: [s * 0.14, 0, 0], vary: 0.1 }).box(0.19, 0.11, 0.32, SHOW.black, { at: [s * 0.14, 0.05, 0.05] });
      return t.torus(0.25, 0.04, 16, SHOW.rope, { at: [0, 0.84, 0], rot: [Math.PI / 2, 0, 0] });
    },
    traTorso: () => {
      const t = g().shell([[0.1, 0.44], [0.32, 0.36], [0.35, 0.16], [0.24, -0.06]], 16, SHOW.black, { folds: 4, depth: 0.05 }, { scale: [1.12, 1, 0.84], vary: 0.1 });
      for (let i = 0; i < 4; i++) t.torus(0.3, 0.026, 20, SHOW.rope, { at: [0, 0.18 + i * 0.012, 0], rot: [0.15 * i, 0, 0.72 + i * 0.05], scale: [1.05, 1.05, 0.9], vary: 0.1 });
      return t.add(crack([[0.05, 0.36, 0.26], [-0.04, 0.26, 0.29], [0.04, 0.16, 0.29], [-0.02, 0.04, 0.24]], 0.035), SHOW.glow, { glow: 1.1 });
    },
    traMask: () => g()
      .shell([[0.03, 0.22], [0.12, 0.18], [0.14, 0.06], [0.11, -0.06], [0.03, -0.1]], 14, SHOW.canvas, { dent: 0.05 }, { vary: 0.1 })
      .lathe([[0, 0.12], [0.11, 0.09], [0.15, 0.02], [0.152, 0]], 16, SHOW.black, { at: [0, 0.15, -0.01], rot: [-0.05, 0, 0] })
      .box(0.17, 0.02, 0.12, SHOW.black, { at: [0, 0.15, 0.13], rot: [0.2, 0, 0] })
      .box(0.17, 0.025, 0.03, SHOW.glow, { at: [0, 0.07, 0.137], glow: 2.6 }),
    traFist: () => g()
      .lathe([[0.03, -0.02], [0.07, -0.12], [0.06, -0.2], [0.17, -0.34], [0.22, -0.52], [0.16, -0.68], [0, -0.72]], 14, SHOW.sack, { vary: 0.12 })
      .torus(0.068, 0.022, 12, SHOW.rope, { at: [0, -0.2, 0], rot: [Math.PI / 2, 0, 0] })
      .box(0.14, 0.14, 0.02, SHOW.wine, { at: [0, -0.5, 0.205], rot: [0.1, 0, 0.78] }),
    // --- El Sereno: capote hasta los pies, gorra de plato y un manojo de llaves de todas las casas.
    serRobe: () => {
      const t = g().shell([[0.17, 0.98], [0.24, 0.78], [0.3, 0.4], [0.36, 0.03]], 18, NIGHT.coat, { folds: 8, depth: 0.08 }, { vary: 0.08 }).torus(0.21, 0.03, 18, NIGHT.black, { at: [0, 0.88, 0], rot: [Math.PI / 2, 0, 0] }).torus(0.075, 0.01, 14, NIGHT.brass, { at: [0.2, 0.74, 0.14] });
      for (let i = 0; i < 5; i++) t.box(0.018, 0.12, 0.012, NIGHT.brass, { at: [0.15 + i * 0.024, 0.62 - (i % 2) * 0.03, 0.17], rot: [0, 0, (i - 2) * 0.2] });
      return t;
    },
    serTorso: () => {
      const t = g().shell([[0.08, 0.44], [0.24, 0.36], [0.33, 0.14], [0.37, -0.1]], 18, NIGHT.cape, { folds: 7, depth: 0.06 }, { scale: [1.1, 1, 0.86], vary: 0.08 }).torus(0.1, 0.045, 14, NIGHT.coat, { at: [0, 0.43, 0], rot: [Math.PI / 2, 0, 0] });
      for (const s of [-1, 1]) t.ico(0.028, 1, NIGHT.brass, { at: [s * 0.06, 0.35, 0.17] });
      return t.box(0.1, 0.012, 0.012, NIGHT.brass, { at: [0, 0.34, 0.185] });
    },
    serMask: () => g()
      .shell([[0.03, 0.22], [0.1, 0.19], [0.12, 0.08], [0.1, -0.05], [0.03, -0.1]], 14, NIGHT.black, {}, {})
      .shell([[0.09, 0.02], [0.13, -0.06], [0.08, -0.2], [0.01, -0.27]], 12, NIGHT.white, { folds: 6, depth: 0.1 }, { at: [0, 0, 0.04], scale: [1, 1, 0.7] })
      .lathe([[0, 0.1], [0.15, 0.09], [0.16, 0.06], [0.12, 0.02], [0.125, -0.02]], 20, NIGHT.coat, { at: [0, 0.2, 0], rot: [0.08, 0, 0] }).torus(0.124, 0.014, 20, NIGHT.brass, { at: [0, 0.2, 0], rot: [Math.PI / 2 + 0.08, 0, 0] }).box(0.19, 0.014, 0.1, NIGHT.black, { at: [0, 0.18, 0.15], rot: [0.35, 0, 0] })
      .box(0.05, 0.02, 0.03, NIGHT.lit, { at: [0.045, 0.09, 0.118], glow: 2.4 }).box(0.05, 0.02, 0.03, NIGHT.lit, { at: [-0.045, 0.09, 0.118], glow: 2.4 }),
    chuzo: () => {
      const q = g().shell([[0.012, 0.86], [0.03, 0.84], [0.028, 0], [0.032, -1.3]], 10, NIGHT.oak, { dent: 0.05 }, { vary: 0.08 });
      for (const y of [0.3, -0.4, -1.1]) q.torus(0.034, 0.012, 10, NIGHT.brass, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0] });
      // Punta, gancho y la mecha de encender.
      return q.cone(0.045, 0.42, 6, NIGHT.steel, { at: [0, -1.56, 0], rot: [Math.PI, 0, 0] }).torus(0.12, 0.018, 14, NIGHT.steel, { at: [0.1, -1.36, 0], scale: [1, 1, 1] }).ico(0.065, 1, NIGHT.lit, { at: [0.22, -1.42, 0], scale: [1, 1.6, 1], glow: 2.4 });
    },
    // --- La Esgrimista: chaquetilla blanca, media capa y careta de rejilla.
    esgRobe: () => {
      const t = g().shell([[0.15, 1], [0.17, 0.88], [0.15, 0.78]], 14, NIGHT.white, {}, {}).torus(0.165, 0.026, 18, NIGHT.crimson, { at: [0, 0.95, 0], rot: [Math.PI / 2, 0, 0] });
      for (const s of [-1, 1]) t.shell([[0.09, 0.86], [0.085, 0.5], [0.06, 0.42]], 10, NIGHT.white, { folds: 2, depth: 0.05 }, { at: [s * 0.09, 0, 0] }).shell([[0.066, 0.46], [0.058, 0.2], [0.05, 0.05]], 10, NIGHT.black, {}, { at: [s * 0.1, 0, 0] }).box(0.09, 0.07, 0.22, NIGHT.black, { at: [s * 0.1, 0.035, 0.05] });
      return t;
    },
    esgTorso: () => {
      const t = g().shell([[0.06, 0.42], [0.17, 0.35], [0.18, 0.18], [0.13, -0.02]], 16, NIGHT.white, {}, { scale: [1.1, 1, 0.78], vary: 0.04 }).box(0.028, 0.36, 0.02, NIGHT.crimson, { at: [0.05, 0.18, 0.135], rot: [-0.06, 0, 0.14] });
      for (let i = 0; i < 4; i++) t.ico(0.014, 1, NIGHT.brass, { at: [0.01, 0.3 - i * 0.08, 0.142] });
      return t.shell([[0.1, 0.4], [0.24, 0.32], [0.3, 0.02], [0.34, -0.34]], 14, NIGHT.crimson, { folds: 5, depth: 0.1 }, { at: [0.09, 0, -0.1], scale: [0.9, 1, 0.36], rot: [0.1, 0.5, 0.08], vary: 0.08 });
    },
    esgMask: () => {
      const t = g().shell([[0.03, 0.24], [0.11, 0.2], [0.135, 0.08], [0.11, -0.06], [0.04, -0.13]], 16, NIGHT.black, {}, { scale: [1, 1, 1.05] }).torus(0.13, 0.016, 20, NIGHT.steel, { at: [0, 0.06, 0.03], rot: [0.1, 0, 0], scale: [1, 1.24, 1] });
      for (let i = -3; i <= 3; i++) t.box(0.008, 0.26, 0.01, NIGHT.steel, { at: [i * 0.03, 0.06, 0.135 - Math.abs(i) * 0.008] }).box(0.2, 0.008, 0.01, NIGHT.steel, { at: [0, 0.06 + i * 0.036, 0.135] });
      return t.box(0.16, 0.022, 0.02, NIGHT.violet, { at: [0, 0.09, 0.125], glow: 2 }).shell([[0.02, 0.1], [0.05, 0], [0.03, -0.2], [0.005, -0.44]], 9, NIGHT.crimson, { folds: 3, depth: 0.1 }, { at: [0, 0.16, -0.13], rot: [-0.3, 0, 0] });
    },
    florete: () => g()
      .cyl(0.018, 0.022, 0.17, 8, NIGHT.black).lathe([[0.03, 0], [0.09, 0.03], [0.095, 0.07]], 16, NIGHT.brass, { at: [0, -0.1, 0] }).torus(0.07, 0.009, 12, NIGHT.brass, { at: [0.05, 0, 0] })
      .cone(0.017, 1.34, 5, NIGHT.steel, { at: [0, -0.78, 0], rot: [Math.PI, 0, 0] }).ico(0.02, 0, NIGHT.violet, { at: [0, -1.44, 0], glow: 1.8 }),
    // --- El Crupier: chaleco, pajarita, visera verde y manguitos. Enseña siempre las palmas.
    cruRobe: () => {
      const t = g().shell([[0.15, 0.98], [0.18, 0.86], [0.17, 0.74]], 14, NIGHT.black, {}, {});
      for (const s of [-1, 1]) t.shell([[0.095, 0.84], [0.085, 0.4], [0.08, 0.08]], 10, NIGHT.black, { folds: 2, depth: 0.04 }, { at: [s * 0.09, 0, 0] }).box(0.1, 0.07, 0.24, NIGHT.livery, { at: [s * 0.09, 0.035, 0.05] });
      return t.torus(0.17, 0.03, 18, NIGHT.green, { at: [0, 0.94, 0], rot: [Math.PI / 2, 0, 0] });
    },
    cruTorso: () => {
      const t = g().shell([[0.07, 0.44], [0.19, 0.37], [0.2, 0.2], [0.15, -0.04]], 16, NIGHT.white, {}, { scale: [1.12, 1, 0.78] }).shell([[0.17, 0.33], [0.212, 0.2], [0.165, -0.06]], 16, NIGHT.green, {}, { scale: [1.1, 1, 0.8] }).box(0.09, 0.2, 0.03, NIGHT.white, { at: [0, 0.3, 0.145], rot: [-0.1, 0, 0] });
      for (const s of [-1, 1]) t.cone(0.045, 0.09, 6, NIGHT.livery, { at: [s * 0.045, 0.42, 0.115], rot: [0, 0, s * Math.PI / 2], scale: [1, 1, 0.5] }).ico(0.085, 1, NIGHT.white, { at: [s * 0.23, 0.33, 0] }).torus(0.07, 0.014, 12, NIGHT.livery, { at: [s * 0.28, 0.25, 0.02], rot: [Math.PI / 2, 0.5, 0] });
      for (let i = 0; i < 3; i++) t.ico(0.015, 1, NIGHT.brass, { at: [0, 0.16 - i * 0.075, 0.168] });
      return t;
    },
    cruMask: () => g()
      .shell([[0.03, 0.23], [0.1, 0.2], [0.115, 0.08], [0.09, -0.05], [0.03, -0.11]], 14, NIGHT.black, {}, {})
      .box(0.15, 0.2, 0.014, NIGHT.card, { at: [0, 0.05, 0.115], rot: [0.04, 0, 0.05] }).box(0.045, 0.045, 0.02, NIGHT.crimson, { at: [0, 0.01, 0.122], rot: [0, 0, Math.PI / 4] })
      .torus(0.118, 0.016, 18, NIGHT.black, { at: [0, 0.17, 0], rot: [Math.PI / 2, 0, 0] }).lathe([[0.11, 0.02], [0.24, -0.03], [0.245, -0.04], [0.11, 0.005]], 20, NIGHT.green, { at: [0, 0.17, 0.05], rot: [0.2, 0, 0], scale: [0.86, 1, 1] })
      .box(0.045, 0.018, 0.02, NIGHT.lit, { at: [0.04, 0.1, 0.125], glow: 2.4 }).box(0.045, 0.018, 0.02, NIGHT.lit, { at: [-0.04, 0.1, 0.125], glow: 2.4 }),
    /** Abanico de cartas en la mano. */
    mazo: () => {
      const t = g();
      for (let i = -2; i <= 2; i++) t.box(0.13, 0.2, 0.006, NIGHT.card, { at: [i * 0.045, -0.12 - Math.cos(i * 0.4) * 0.05, i * 0.008], rot: [0, 0, i * 0.28] }).box(0.03, 0.03, 0.01, i % 2 ? NIGHT.black : NIGHT.crimson, { at: [i * 0.055, -0.15 - Math.cos(i * 0.4) * 0.05, i * 0.008], rot: [0, 0, Math.PI / 4] });
      return t;
    },
    naipe: () => g().box(0.34, 0.48, 0.014, NIGHT.card, { glow: 0.5 }).box(0.14, 0.14, 0.02, NIGHT.crimson, { rot: [0, 0, Math.PI / 4], glow: 0.7 }),
    balin: () => g().lathe([[0, 0.34], [0.09, 0.2], [0.12, 0], [0.1, -0.14], [0.02, -0.5], [0, -0.8]], 10, NIGHT.violet, { rot: [Math.PI / 2, 0, 0], glow: 2 }),
    // --- El Portero: un armario con librea, chistera y una puerta giratoria por escudo.
    porRobe: () => {
      const t = g().shell([[0.22, 0.98], [0.29, 0.8], [0.31, 0.5], [0.34, 0.12]], 18, NIGHT.livery, { folds: 5, depth: 0.05 }, { vary: 0.06 }).torus(0.342, 0.022, 22, NIGHT.brass, { at: [0, 0.14, 0], rot: [Math.PI / 2, 0, 0] }).torus(0.26, 0.035, 18, NIGHT.black, { at: [0, 0.88, 0], rot: [Math.PI / 2, 0, 0] }).box(0.09, 0.08, 0.03, NIGHT.brass, { at: [0, 0.88, 0.27] });
      for (const s of [-1, 1]) t.box(0.15, 0.1, 0.28, NIGHT.black, { at: [s * 0.14, 0.05, 0.06] });
      return t;
    },
    porTorso: () => {
      const t = g().shell([[0.1, 0.46], [0.31, 0.38], [0.34, 0.18], [0.26, -0.06]], 18, NIGHT.livery, {}, { scale: [1.12, 1, 0.84], vary: 0.05 }).torus(0.1, 0.03, 14, NIGHT.black, { at: [0, 0.46, 0], rot: [Math.PI / 2, 0, 0] });
      for (const s of [-1, 1]) {
        for (let i = 0; i < 4; i++) t.ico(0.026, 1, NIGHT.brass, { at: [s * 0.1, 0.31 - i * 0.09, 0.275 - Math.abs(i - 1) * 0.008] });
        t.cyl(0.13, 0.13, 0.04, 14, NIGHT.brass, { at: [s * 0.32, 0.41, 0] });
        for (let i = 0; i < 8; i++) t.cyl(0.01, 0.01, 0.1, 4, NIGHT.brass, { at: [s * 0.32 + Math.sin(i * 0.785) * 0.12, 0.35, Math.cos(i * 0.785) * 0.12] });
      }
      return t.add(crack([[0.28, 0.36, 0.16], [0.16, 0.24, 0.28], [0, 0.16, 0.3]], 0.03), NIGHT.brass);
    },
    porMask: () => g()
      .shell([[0.03, 0.22], [0.12, 0.18], [0.14, 0.06], [0.13, -0.06], [0.04, -0.11]], 14, NIGHT.black, {}, {})
      .shell([[0.02, 0.03], [0.06, 0], [0.02, -0.03]], 8, NIGHT.white, {}, { at: [0.055, 0, 0.13], rot: [0, 0, -0.5], scale: [1.3, 1, 0.6] }).shell([[0.02, 0.03], [0.06, 0], [0.02, -0.03]], 8, NIGHT.white, {}, { at: [-0.055, 0, 0.13], rot: [0, 0, 0.5], scale: [1.3, 1, 0.6] })
      .lathe([[0, 0.31], [0.13, 0.305], [0.14, 0.28], [0.125, 0.03], [0.21, 0.02], [0.215, 0]], 22, NIGHT.black, { at: [0, 0.18, 0], rot: [0.04, 0, 0] }).torus(0.13, 0.02, 20, NIGHT.livery, { at: [0, 0.225, 0], rot: [Math.PI / 2, 0, 0] })
      .box(0.055, 0.02, 0.03, NIGHT.lit, { at: [0.05, 0.09, 0.135], rot: [0, 0, -0.2], glow: 2.4 }).box(0.055, 0.02, 0.03, NIGHT.lit, { at: [-0.05, 0.09, 0.135], rot: [0, 0, 0.2], glow: 2.4 }),
    guanton: () => g().shell([[0.05, 0.04], [0.07, -0.02], [0.06, -0.08]], 10, NIGHT.livery, {}, {}).ico(0.1, 1, NIGHT.glove, { at: [0, -0.17, 0], scale: [0.95, 1.1, 0.85] }).box(0.13, 0.06, 0.09, NIGHT.glove, { at: [0, -0.24, 0.02] }),
    guante: () => g().shell([[0.03, 0.03], [0.045, -0.02], [0.04, -0.1]], 9, NIGHT.black, {}, {}).ico(0.055, 1, NIGHT.glove, { at: [0, -0.14, 0], scale: [0.85, 1.2, 0.7] }).box(0.075, 0.07, 0.04, NIGHT.glove, { at: [0, -0.21, 0.01] }).box(0.02, 0.07, 0.03, NIGHT.glove, { at: [0.045, -0.15, 0.03], rot: [0.3, 0, 0.4] }),
    hoja: () => {
      const t = g().box(1.02, 1.62, 0.05, NIGHT.pane, { at: [0, 0.05, 0] });
      for (const s of [-1, 1]) t.box(0.12, 1.7, 0.1, NIGHT.oak, { at: [s * 0.5, 0.05, 0] });
      for (const y of [-0.74, -0.3, 0.86]) t.box(1.1, y === -0.3 ? 0.1 : 0.16, 0.1, NIGHT.oak, { at: [0, y, 0] });
      return t.box(1, 0.4, 0.07, NIGHT.oak, { at: [0, -0.52, 0] }).cyl(0.026, 0.026, 0.9, 9, NIGHT.brass, { at: [0, 0.1, 0.1], rot: [0, 0, Math.PI / 2] }).ico(0.05, 1, NIGHT.brass, { at: [0.45, 0.1, 0.1] }).ico(0.05, 1, NIGHT.brass, { at: [-0.45, 0.1, 0.1] }).box(0.4, 0.14, 0.02, NIGHT.brass, { at: [0, 0.62, 0.05] });
    },
    // --- La Sombra: un manto negro, una sonrisa pintada y dos hojas cortas.
    somRobe: () => g().shell([[0.15, 0.98], [0.2, 0.76], [0.24, 0.4], [0.2, 0.05]], 16, NIGHT.black, { folds: 9, depth: 0.16, tear: 0.25 }, { vary: 0.05 }),
    somTorso: () => g().shell([[0.07, 0.42], [0.19, 0.36], [0.22, 0.14], [0.2, -0.16]], 16, NIGHT.black, { folds: 6, depth: 0.09, tear: 0.12 }, { scale: [1.12, 1, 0.82], vary: 0.05 }).torus(0.12, 0.05, 14, NIGHT.cape, { at: [0, 0.4, 0.01], rot: [Math.PI / 2 - 0.2, 0, 0] }).shell([[0.05, 0.02], [0.08, -0.2], [0.03, -0.62]], 9, NIGHT.violet, { folds: 3, depth: 0.12 }, { at: [0.12, 0.38, -0.16], rot: [-0.5, 0, 0.3], scale: [1, 1, 0.3] }),
    somMask: () => {
      const t = g().shell([[0.02, 0.27], [0.12, 0.21], [0.145, 0.06], [0.12, -0.08], [0.05, -0.14]], 16, NIGHT.black, { folds: 3, depth: 0.05 }, { at: [0, 0, -0.02] }).shell([[0.02, 0.17], [0.085, 0.13], [0.095, 0.03], [0.06, -0.08], [0.01, -0.11]], 16, NIGHT.white, {}, { at: [0, 0.01, 0.055], scale: [1, 1, 0.75] });
      for (let i = -3; i <= 3; i++) t.box(0.026, 0.013, 0.012, NIGHT.crimson, { at: [i * 0.02, -0.03 + i * i * 0.0032, 0.122 - Math.abs(i) * 0.005], rot: [0, 0, i * 0.18] });
      return t.box(0.05, 0.012, 0.02, NIGHT.violet, { at: [0.038, 0.065, 0.122], rot: [0, 0, 0.3], glow: 2.6 }).box(0.05, 0.012, 0.02, NIGHT.violet, { at: [-0.038, 0.065, 0.122], rot: [0, 0, -0.3], glow: 2.6 });
    },
    daga: () => g().cyl(0.016, 0.018, 0.14, 7, NIGHT.black).box(0.12, 0.02, 0.03, NIGHT.brass, { at: [0, -0.08, 0] }).shell([[0.03, 0.3], [0.036, 0.1], [0.02, -0.22], [0.002, -0.36]], 5, NIGHT.steel, {}, { at: [0, -0.4, 0.02], scale: [0.4, 1, 1] }),
    // --- Esquirla: gajos de Campana que se tienen en pie a base de ganas. Por los cantos, aún al rojo.
    esqRobe: () => {
      const t = g();
      for (let i = 0; i < 7; i++) shard(t, [Math.sin(i * 0.9) * 0.17, 0.52 - (i % 2) * 0.06, Math.cos(i * 0.9) * 0.15], [0.12, i * 0.9, 0], 0.98 - (i % 3) * 0.1, 0.13, i % 3 ? FORGE.bronze : FORGE.dark);
      return t.ico(0.1, 1, FORGE.hot, { at: [0, 0.74, 0], scale: [1, 2.6, 1], glow: 1.5 });
    },
    esqTorso: () => {
      const t = g();
      for (const s of [-1, 1]) shard(shard(shard(t, [s * 0.12, 0.2, 0.1], [0, s * 0.5, s * 0.16], 0.6, 0.15), [s * 0.29, 0.38, -0.02], [0, s * 1.2, s * -1.05], 0.5, 0.12), [s * 0.1, 0.24, -0.13], [0, Math.PI - s * 0.4, 0], 0.58, 0.14, FORGE.dark);
      return t.ico(0.1, 1, FORGE.hot, { at: [0, 0.2, 0], scale: [1, 1.8, 0.8], glow: 1.9 }).add(crack([[0.02, 0.4, 0.17], [-0.03, 0.28, 0.2], [0.03, 0.14, 0.2], [0, -0.02, 0.16]], 0.04), FORGE.hot, { glow: 2.2 });
    },
    esqMask: () => {
      const t = shard(shard(g(), [0, 0.14, 0.06], [-0.1, 0, 0], 0.52, 0.13), [0, 0.2, -0.06], [0.2, Math.PI, 0], 0.5, 0.12, FORGE.dark);
      for (const s of [-1, 1]) shard(t, [s * 0.12, 0.26, -0.02], [0, s * 0.9, s * -0.5], 0.36, 0.06).box(0.075, 0.02, 0.03, FORGE.white, { at: [s * 0.045, 0.13, 0.115], rot: [0, s * 0.3, s * 0.35], glow: 2.8 });
      return t;
    },
    esqFilo: () => shard(shard(g(), [0, -0.44, 0], [0, Math.PI / 2, 0], 0.98, 0.1), [0.03, -0.08, 0], [0, 0.6, 0.2], 0.34, 0.08, FORGE.dark).box(0.012, 0.62, 0.02, FORGE.hot, { at: [0, -0.5, 0.075], rot: [0.08, 0, 0], glow: 1.7 }),
    // --- Fuelle: un pulmón de cuero con patas de hierro y una boca de bronce. Respira hondo y escupe.
    fueRobe: () => {
      const t = g().lathe([[0, 0.8], [0.3, 0.74], [0.36, 0.62], [0.3, 0.52]], 18, FORGE.dark);
      for (let i = 0; i < 4; i++) t.cyl(0.045, 0.065, 0.72, 8, FORGE.iron, { at: [Math.sin(i * 1.57 + 0.78) * 0.3, 0.36, Math.cos(i * 1.57 + 0.78) * 0.3], rot: [Math.cos(i * 1.57 + 0.78) * -0.3, 0, Math.sin(i * 1.57 + 0.78) * 0.3] }).box(0.15, 0.07, 0.2, FORGE.ironLight, { at: [Math.sin(i * 1.57 + 0.78) * 0.4, 0.035, Math.cos(i * 1.57 + 0.78) * 0.4] });
      return t.torus(0.34, 0.03, 20, FORGE.bronze, { at: [0, 0.64, 0], rot: [Math.PI / 2, 0, 0] });
    },
    fueTorso: () => {
      const t = g();
      // Pliegues del fuelle: anchos, estrechos, anchos.
      t.lathe([[0.24, -0.06], [0.42, 0.02], [0.27, 0.1], [0.45, 0.18], [0.29, 0.26], [0.45, 0.34], [0.27, 0.42], [0.38, 0.5], [0, 0.55]], 22, FORGE.leather, { scale: [1, 1, 0.92], vary: 0.08 });
      for (const y of [0.02, 0.18, 0.34]) t.torus(0.44, 0.018, 24, FORGE.leatherDark, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.92, 1] });
      for (const s of [-1, 1]) t.box(0.07, 0.66, 0.1, FORGE.dark, { at: [s * 0.4, 0.22, 0] }).ico(0.07, 1, FORGE.bronze, { at: [s * 0.4, 0.5, 0] });
      return t.box(0.1, 0.34, 0.03, FORGE.hot, { at: [0, 0.2, 0.41], glow: 1.3 });
    },
    fueMask: () => {
      const t = g().lathe([[0, 0.2], [0.14, 0.17], [0.2, 0.04], [0.16, -0.08], [0, -0.1]], 18, FORGE.bronze, { vary: 0.06 });
      t.shell([[0.09, -0.1], [0.1, 0.1], [0.17, 0.3], [0.21, 0.36], [0.19, 0.37], [0.08, 0.1]], 18, FORGE.dark, {}, { at: [0, 0.02, 0.12], rot: [Math.PI / 2 - 0.12, 0, 0] }).cyl(0.09, 0.09, 0.03, 16, FORGE.white, { at: [0, 0.04, 0.28], rot: [Math.PI / 2 - 0.12, 0, 0], glow: 2.4 });
      for (const s of [-1, 1]) t.torus(0.05, 0.018, 14, FORGE.iron, { at: [s * 0.1, 0.13, 0.12], rot: [0, s * 0.6, 0] }).ico(0.036, 1, FORGE.hot, { at: [s * 0.1, 0.13, 0.125], glow: 2.6 });
      return t.cyl(0.035, 0.05, 0.22, 8, FORGE.iron, { at: [0, 0.27, -0.06], rot: [-0.3, 0, 0] });
    },
    // --- Yunque: el de Oria, puesto en pie. Pecho de hierro, cuerno por hombro y un mazo que no suelta.
    yunRobe: () => {
      const t = g().cyl(0.3, 0.26, 0.24, 12, FORGE.leatherDark, { at: [0, 0.8, 0] });
      for (const s of [-1, 1]) t.box(0.23, 0.44, 0.26, FORGE.iron, { at: [s * 0.18, 0.5, 0], rot: [0, 0, s * 0.06], vary: 0.06 }).box(0.28, 0.32, 0.34, FORGE.ironLight, { at: [s * 0.2, 0.17, 0.03], vary: 0.06 }).box(0.3, 0.05, 0.36, FORGE.dark, { at: [s * 0.2, 0.32, 0.03] });
      return t.shell([[0.27, 0.86], [0.33, 0.6], [0.36, 0.34]], 14, FORGE.leather, { folds: 4, depth: 0.05 }, { at: [0, 0, 0.04], scale: [0.86, 1, 0.9], vary: 0.08 });
    },
    yunTorso: () => {
      const t = g().box(0.5, 0.3, 0.42, FORGE.iron, { at: [0, 0.02, 0] }).box(0.78, 0.3, 0.52, FORGE.ironLight, { at: [0, 0.3, 0], vary: 0.04 }).box(0.96, 0.1, 0.58, FORGE.iron, { at: [0, 0.48, 0] });
      t.cone(0.19, 0.56, 14, FORGE.ironLight, { at: [0.68, 0.36, 0], rot: [0, 0, -Math.PI / 2 + 0.12] }).box(0.3, 0.26, 0.42, FORGE.iron, { at: [-0.54, 0.36, 0] });
      for (const s of [-1, 1]) for (const y of [0.22, 0.38]) t.ico(0.028, 1, FORGE.bronze, { at: [s * 0.32, y, 0.27] });
      return t.add(crack([[0.12, 0.44, 0.27], [0.02, 0.34, 0.27], [0.1, 0.22, 0.27], [-0.04, 0.12, 0.27]], 0.06), FORGE.hot, { glow: 2 }).torus(0.12, 0.022, 18, FORGE.bronze, { at: [-0.14, 0.28, 0.262] });
    },
    yunMask: () => g()
      .box(0.26, 0.24, 0.26, FORGE.iron, { at: [0, 0.1, 0.02] }).box(0.32, 0.07, 0.32, FORGE.ironLight, { at: [0, 0.24, 0.02] }).box(0.2, 0.09, 0.08, FORGE.dark, { at: [0, 0, 0.15] })
      .box(0.21, 0.034, 0.04, FORGE.hot, { at: [0, 0.12, 0.145], glow: 3 }),
    yunMaza: () => g()
      .cyl(0.034, 0.04, 1.02, 9, FORGE.leatherDark, { at: [0, -0.42, 0] }).box(0.3, 0.3, 0.56, FORGE.ironLight, { at: [0, -0.92, 0], vary: 0.05 }).box(0.34, 0.34, 0.09, FORGE.dark, { at: [0, -0.92, 0.2] }).box(0.34, 0.34, 0.09, FORGE.dark, { at: [0, -0.92, -0.2] }).box(0.24, 0.24, 0.03, FORGE.hot, { at: [0, -0.92, 0.29], glow: 1.8 }),
    colada: () => g().ico(0.17, 2, FORGE.white, { glow: 1.7 }).ico(0.24, 1, FORGE.hot, { at: [0, 0, -0.06], scale: [0.9, 0.9, 1.2], glow: 1.1 }),
    // --- Tiznado: lo que queda de un turno que no subió. Hollín, un casco de cuero y un pico.
    tizRobe: () => rags(g(), [[0.15, 0.96], [0.21, 0.78], [0.25, 0.5], [0.3, 0.2], [0.26, 0.02]], PAL.abyss, 9)
      .shell([[0.16, 0.98], [0.24, 0.84], [0.28, 0.66], [0.27, 0.54]], 15, PAL.cloth, { folds: 6, depth: 0.12, tear: 0.12 }, { vary: 0.16 })
      .torus(0.215, 0.03, 12, PAL.wood, { at: [0, 0.8, 0], rot: [Math.PI / 2, 0, 0], vary: 0.14 }),
    tizTorso: () => g()
      .shell([[0.08, 0.4], [0.2, 0.33], [0.22, 0.16], [0.17, -0.04]], 13, PAL.abyss, { dent: 0.06, folds: 5, depth: 0.06 }, { scale: [1.15, 1, 0.8], vary: 0.14 })
      .box(0.07, 0.42, 0.025, PAL.wood, { at: [0.1, 0.17, 0.165], rot: [-0.1, 0, 0.05], vary: 0.14 })
      .box(0.07, 0.42, 0.025, PAL.wood, { at: [-0.1, 0.17, 0.165], rot: [-0.1, 0, -0.05], vary: 0.14 })
      .add(crack([[0, 0.3, 0.17], [0.05, 0.2, 0.19], [-0.03, 0.12, 0.19], [0.03, 0.02, 0.17]], 0.03), PAL.coral, { glow: 1.6 }),
    tizMask: () => g()
      .shell([[0.03, 0.25], [0.11, 0.2], [0.13, 0.09], [0.1, -0.05], [0.04, -0.12]], 12, PAL.abyss, { dent: 0.06 }, { vary: 0.12 })
      .shell([[0.02, 0.31], [0.1, 0.28], [0.155, 0.19], [0.165, 0.13], [0.23, 0.1]], 15, PAL.wood, { dent: 0.05 }, { at: [0, 0, -0.01], rot: [0.1, 0, 0.04], vary: 0.14 })
      .cyl(0.045, 0.055, 0.05, 8, PAL.bronzeDark, { at: [0, 0.23, 0.15], rot: [1.4, 0, 0] })
      .box(0.05, 0.05, 0.03, PAL.coral, { at: [0.05, 0.075, 0.12], rot: [0, 0.35, 0.78], glow: 3 })
      .box(0.05, 0.05, 0.03, PAL.coral, { at: [-0.05, 0.075, 0.12], rot: [0, -0.35, 0.78], glow: 3 }),
    pick: () => g()
      .cyl(0.024, 0.03, 0.86, 7, PAL.wood, { at: [0, -0.34, 0], vary: 0.12 })
      .shell([[0.005, 0.36], [0.03, 0.2], [0.045, 0], [0.03, -0.2], [0.005, -0.36]], 7, PAL.bronzeDark, { dent: 0.08 }, { at: [0, -0.76, 0], rot: [Math.PI / 2, 0, 0], scale: [0.8, 1, 1], vary: 0.14 }),
    // --- Cascajo: escombro que se ha puesto de pie.
    casRobe: () => rubble(g(), rng, [[0.2, 0.2, 0.04, 0.26], [-0.2, 0.2, 0.04, 0.26], [0.17, 0.52, 0, 0.27], [-0.17, 0.52, 0, 0.27], [0, 0.74, -0.03, 0.32], [0.25, 0.04, 0.12, 0.2], [-0.25, 0.04, 0.12, 0.2]]),
    casTorso: () => rubble(g(), rng, [[0, 0.12, -0.04, 0.34], [0.26, 0.26, 0, 0.3], [-0.26, 0.26, 0, 0.3], [0, 0.36, -0.12, 0.3], [0.4, 0.36, 0, 0.22], [-0.4, 0.36, 0, 0.22], [0.1, 0.02, 0.16, 0.2]])
      .add(crack([[0.02, 0.42, 0.24], [0.12, 0.28, 0.3], [-0.02, 0.16, 0.32], [0.08, 0, 0.3]], 0.06), PAL.coral, { glow: 1.8 })
      .box(0.09, 0.8, 0.09, PAL.wood, { at: [0.2, 0.55, -0.26], rot: [-0.4, 0, -0.5], vary: 0.2 }),
    casMask: () => rubble(g(), rng, [[0, 0.08, 0, 0.2], [0.08, 0.2, 0, 0.13], [-0.09, 0.18, -0.02, 0.14]])
      .box(0.2, 0.034, 0.04, PAL.coral, { at: [0, 0.1, 0.17], glow: 3 }),
    casFist: () => rubble(g(), rng, [[0, -0.12, 0, 0.13], [0, -0.32, 0.01, 0.16], [0.03, -0.54, 0.03, 0.23], [-0.08, -0.6, 0.12, 0.13], [0.1, -0.62, 0.12, 0.13]]),
    // --- El Campanero Hueco: ropa de campanero sobre aros de bronce, y dentro nadie. Por cabeza, una campana vacía.
    camRobe: () => {
      const q = rags(g(), [[0.235, 1.05], [0.3, 0.86], [0.345, 0.7], [0.39, 0.5], [0.47, 0.28], [0.52, 0.06]], PAL.coat, 13);
      // Abierta por delante: dos solapas y, dentro, la luz.
      q.box(0.13, 0.66, 0.03, PAL.coral, { at: [0, 0.6, 0.375], rot: [-0.24, 0, 0], glow: 0.9 });
      for (const s of [1, -1]) {
        q.box(0.095, 0.8, 0.045, PAL.coatLight, { at: [s * 0.118, 0.6, 0.392], rot: [-0.24, s * 0.12, s * 0.06], vary: 0.14 });
        for (let i = 0; i < 4; i++) q.ico(0.018, 1, PAL.bronze, { at: [s * (0.108 + i * 0.008), 0.88 - i * 0.18, 0.348 + i * 0.044], vary: 0.2 });
      }
      // Tirantes de bronce por fuera del paño, como los nervios de una campana.
      for (const a of [1.15, 1.95, 2.75, 3.53, 4.33, 5.13]) q.add(rib([[0.25, 1.02, 0], [0.335, 0.8, 0], [0.4, 0.55, 0], [0.485, 0.33, 0]], 0.017), PAL.bronzeDark, { rot: [0, a, 0], vary: 0.16 });
      // Cuerda de campanero: tres vueltas y dos cabos que cuelgan.
      for (const [y, r] of [[0.75, 0.352], [0.785, 0.343], [0.82, 0.336]] as const) q.torus(r, 0.023, 20, PAL.straw, { at: [0, y, 0], rot: [Math.PI / 2 + 0.05, 0, 0], vary: 0.2 });
      q.ico(0.055, 1, PAL.straw, { at: [0.23, 0.77, 0.27], vary: 0.2 });
      q.shell([[0.012, 0.03], [0.024, 0], [0.02, -0.2], [0.028, -0.4], [0.04, -0.47], [0.01, -0.49]], 8, PAL.straw, { dent: 0.12 }, { at: [0.25, 0.74, 0.31], rot: [-0.2, 0, 0.1], vary: 0.2 });
      return q.shell([[0.012, 0.03], [0.022, 0], [0.018, -0.14], [0.026, -0.28], [0.036, -0.34], [0.01, -0.36]], 8, PAL.straw, { dent: 0.12 }, { at: [0.19, 0.74, 0.34], rot: [-0.24, 0, -0.06], vary: 0.2 });
    },
    camTorso: () => {
      const q = g();
      // Aros de bronce batido y, dentro, nadie: solo la brasa.
      for (const [y, r, k] of [[0.02, 0.24, 1], [0.1, 0.275, 1.05], [0.19, 0.3, 1.1], [0.29, 0.31, 1.15]] as const) {
        q.shell([[r - 0.012, 0.03], [r + 0.012, 0.024], [r + 0.02, 0], [r + 0.012, -0.024], [r - 0.012, -0.03]], 20, PAL.bronze, { dent: 0.025 }, { at: [0, y, 0], scale: [k, 1, 0.88], vary: 0.14 });
        for (const s of [1, -1]) q.ico(0.017, 1, PAL.gold, { at: [s * 0.11 * k, y, Math.sqrt(1 - 0.13) * (r + 0.018) * 0.88], vary: 0.2 });
      }
      for (const a of [0.55, -0.55, 2.2, -2.2]) q.box(0.034, 0.36, 0.018, PAL.bronzeDark, { at: [Math.sin(a) * 0.295, 0.16, Math.cos(a) * 0.25], rot: [-0.12 * Math.cos(a), a, 0], vary: 0.16 });
      q.ico(0.13, 2, PAL.coral, { at: [0, 0.18, 0], scale: [0.9, 1.6, 0.9], glow: 1.8 });
      q.box(0.055, 0.44, 0.045, PAL.bronzeDark, { at: [0, 0.18, -0.275], vary: 0.2 });
      // Capa corta de lluvia, rota por abajo, con su cadena; y una hombrera de campana a cada lado.
      q.shell([[0.1, 0.53], [0.2, 0.505], [0.33, 0.43], [0.42, 0.32], [0.47, 0.17]], 39, PAL.coat, { folds: 11, depth: 0.1, tear: 0.08 }, { scale: [1.12, 1, 0.9], vary: 0.12 });
      q.shell([[0.1, 0.5], [0.3, 0.42], [0.41, 0.28]], 24, PAL.coat, { folds: 9, depth: 0.08 }, { scale: [1.08, 1, 0.86], vary: 0.12 });
      for (let i = 0; i < 9; i++) {
        const t = (i - 4) / 4;
        q.torus(0.026, 0.008, 7, PAL.bronze, { at: [t * 0.2, 0.335 + t * t * 0.09, 0.425 - t * t * 0.07], rot: [0.5, i % 2 ? 1.3 : 0.2, 0], scale: [1.25, 0.8, 1], vary: 0.2 });
      }
      for (const s of [1, -1]) {
        const o = { at: [s * 0.42, 0.36, 0] as const, rot: [0, 0, -s * 0.6] as const };
        const c = s > 0 ? PAL.bronze : PAL.patina;
        q.shell([[0.012, 0.23], [0.07, 0.215], [0.115, 0.15], [0.16, 0.03], [0.185, -0.04], [0.235, -0.11], [0.215, -0.115], [0.16, -0.02]], 18, c, { dent: 0.05 }, { at: [...o.at], rot: [...o.rot], vary: 0.14 });
        q.shell([[0.14, 0.085], [0.158, 0.075], [0.163, 0.06], [0.156, 0.045]], 18, PAL.bronzeDark, {}, { at: [...o.at], rot: [...o.rot] });
        q.shell([[0.215, -0.09], [0.238, -0.095], [0.244, -0.108], [0.232, -0.12], [0.21, -0.118]], 18, s > 0 ? PAL.patina : PAL.bronze, {}, { at: [...o.at], rot: [...o.rot], vary: 0.1 });
        q.torus(0.035, 0.012, 9, PAL.bronzeDark, { at: [s * 0.555, 0.57, 0], rot: [0, Math.PI / 2, 0] });
      }
      return q;
    },
    camMask: () => {
      const q = g();
      // Por cabeza, una campana vacía, con el borde mellado y los cordones en relieve.
      q.shell([[0.015, 0.505], [0.08, 0.5], [0.125, 0.46], [0.165, 0.37], [0.185, 0.24], [0.205, 0.12], [0.24, 0.02], [0.292, -0.055], [0.316, -0.085], [0.296, -0.092], [0.235, -0.01], [0.185, 0.1]], 28, PAL.bronze, { dent: 0.045, tear: 0.012 }, { vary: 0.14 });
      for (const [y, r, t, c] of [[0.14, 0.2, 0.017, PAL.patina], [0.105, 0.209, 0.008, PAL.bronzeDark], [0.175, 0.194, 0.008, PAL.bronzeDark], [0.385, 0.158, 0.011, PAL.bronzeDark], [-0.045, 0.287, 0.012, PAL.patina]] as const) q.torus(r, t, 24, c, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0], vary: 0.1 });
      // Asas de la corona y el perno del que colgaba.
      q.torus(0.06, 0.02, 12, PAL.bronzeDark, { at: [0, 0.54, 0] }).torus(0.05, 0.016, 10, PAL.bronzeDark, { at: [0, 0.525, 0], rot: [0, Math.PI / 2, 0] }).ico(0.032, 1, PAL.bronze, { at: [0, 0.6, 0] });
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + 0.26;
        q.box(0.018, 0.085, 0.014, PAL.bronzeDark, { at: [Math.sin(a) * 0.182, 0.28, Math.cos(a) * 0.182], rot: [-0.13 * Math.cos(a), a, 0], vary: 0.2 });
        if (i % 2) q.ico(0.013, 1, PAL.gold, { at: [Math.sin(a) * 0.225, 0.06, Math.cos(a) * 0.225], vary: 0.2 });
      }
      // Grieta: por ahí se escapa lo que queda dentro. Sube quebrada desde el borde.
      const path = [[0.075, -0.085], [0.04, -0.02], [0.07, 0.05], [0.028, 0.115], [0.055, 0.19], [0.022, 0.26], [0.04, 0.32]] as const;
      const wall = (y: number): number => 0.186 + 0.115 * Math.min(1, Math.max(0, (0.13 - y) / 0.21)) ** 1.35;
      for (let i = 0; i < path.length - 1; i++) {
        const [[x0, y0], [x1, y1]] = [path[i]!, path[i + 1]!];
        const [z0, z1] = [Math.sqrt(wall(y0) ** 2 - x0 * x0), Math.sqrt(wall(y1) ** 2 - x1 * x1)];
        q.box(0.031 - i * 0.0035, Math.hypot(x1 - x0, y1 - y0, z1 - z0) * 1.1, 0.024, PAL.coral, { at: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2 + 0.002], rot: [Math.atan2(z1 - z0, y1 - y0), 0, -Math.atan2(x1 - x0, y1 - y0)], glow: 2.6 });
      }
      return q;
    },
    // --- La Madre de Cera: una falda de velas fundidas, un talle fino y una cara lisa que nadie terminó. Corona de llamas.
    madRobe: () => {
      const q = g();
      q.shell([[0.17, 1.2], [0.23, 1.02], [0.33, 0.82], [0.44, 0.56], [0.58, 0.28], [0.76, 0.07], [0.9, 0.01]], 30, PAL.wax, { folds: 9, depth: 0.12, dent: 0.03 }, { vary: 0.05 });
      q.shell([[0.18, 1.22], [0.27, 1.02], [0.38, 0.84], [0.47, 0.66]], 28, PAL.waxDark, { drip: 0.42, dent: 0.03 }, { vary: 0.06 });
      q.shell([[0.4, 0.72], [0.53, 0.5], [0.64, 0.34]], 32, PAL.wax, { drip: 0.26, dent: 0.03 }, { vary: 0.05 });
      // Velas que la falda se fue tragando: unas arden todavía.
      for (let i = 0; i < 13; i++) {
        const a = i * 2.4 + 0.4;
        const [r, y, h] = [0.5 + (i % 4) * 0.1, 0.5 - (i % 4) * 0.12, 0.22 + ((i * 5) % 4) * 0.05];
        const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
        q.cyl(0.03, 0.042, h, 8, i % 3 ? PAL.wax : PAL.waxDark, { at: [x, y + h / 2 - 0.04, z], rot: [Math.cos(a) * 0.2, 0, -Math.sin(a) * 0.2], vary: 0.1 });
        if (i % 2) q.ico(0.026, 1, PAL.gold, { at: [x * 1.06, y + h - 0.01, z * 1.06], scale: [1, 1.9, 1], glow: 2.6 });
      }
      // Cordel de encender a la cintura, con medidas de niño anudadas.
      for (const [y, r] of [[1.06, 0.245], [1.02, 0.262]] as const) q.torus(r, 0.018, 20, PAL.straw, { at: [0, y, 0], rot: [Math.PI / 2 + 0.04, 0, 0], vary: 0.2 });
      for (let i = 0; i < 4; i++) q.shell([[0.012, 0.02], [0.018, 0], [0.013, -0.16 - i * 0.05], [0.026, -0.24 - i * 0.05], [0.008, -0.28 - i * 0.05]], 7, PAL.straw, { dent: 0.12 }, { at: [0.2 - i * 0.12, 1.02, 0.24 + (i % 2) * 0.03], rot: [-0.34, 0, 0], vary: 0.2 });
      return q;
    },
    madTorso: () => {
      const q = g();
      q.shell([[0.075, 0.46], [0.13, 0.4], [0.2, 0.31], [0.205, 0.2], [0.165, 0.06], [0.175, -0.08]], 22, PAL.wax, { dent: 0.025 }, { scale: [1.08, 1, 0.8], vary: 0.05 });
      // Brasa en el pecho, tras una reja de cera.
      q.ico(0.085, 2, PAL.coral, { at: [0, 0.2, 0.115], scale: [0.8, 1.3, 0.6], glow: 2 });
      for (const x of [-0.055, 0, 0.055]) q.add(rib([[x * 1.4, 0.33, 0.13], [x * 1.1, 0.21, 0.2], [x * 0.6, 0.07, 0.15]], 0.016, 6), PAL.waxDark, { vary: 0.06 });
      // Toquilla de cera derramada sobre los hombros.
      q.shell([[0.1, 0.47], [0.22, 0.42], [0.35, 0.33], [0.39, 0.2]], 30, PAL.wax, { drip: 0.34, dent: 0.03 }, { scale: [1.05, 1, 0.86], vary: 0.06 });
      q.shell([[0.12, 0.49], [0.26, 0.43], [0.33, 0.35]], 24, PAL.waxDark, { drip: 0.16, dent: 0.03 }, { scale: [1.03, 1, 0.84], vary: 0.06 });
      for (const s of [1, -1]) for (let i = 0; i < 4; i++) {
        const [x, y, z, h] = [s * (0.24 + i * 0.04), 0.4 - i * 0.03, -0.1 + ((i * 7) % 4) * 0.06, 0.14 + ((i * 3 + (s > 0 ? 1 : 0)) % 4) * 0.055];
        q.cyl(0.026, 0.036, h, 8, i % 2 ? PAL.wax : PAL.waxDark, { at: [x, y + h / 2 - 0.02, z], rot: [0, 0, -s * 0.16 * i], vary: 0.1 });
        q.ico(0.022, 1, PAL.gold, { at: [x + s * h * 0.12 * i, y + h + 0.01, z], scale: [1, 2, 1], glow: 2.8 });
      }
      return q;
    },
    madMask: () => {
      const q = g();
      // Cara de cera sin rasgos: dos huecos apenas hundidos y una gota que nunca acabó de caer.
      q.shell([[0.02, 0.24], [0.1, 0.215], [0.145, 0.13], [0.148, 0.03], [0.115, -0.09], [0.055, -0.17], [0.01, -0.19]], 24, PAL.wax, { dent: 0.015 }, { scale: [0.94, 1.05, 0.96], vary: 0.03 });
      for (const s of [1, -1]) {
        q.shell([[0.004, 0.016], [0.026, 0.01], [0.034, -0.006]], 12, PAL.waxDark, {}, { at: [s * 0.055, 0.045, 0.124], rot: [Math.PI / 2 - 0.12, 0, -s * 0.42], scale: [1.15, 0.5, 0.5], vary: 0.03 });
        q.add(talon(0.12 + (s > 0 ? 0.05 : 0)), PAL.wax, { at: [s * 0.056, 0.036, 0.127], rot: [0.24, 0, 0], scale: [0.42, 1, 0.42], vary: 0.04 });
      }
      q.add(talon(0.2), PAL.wax, { at: [0.012, -0.13, 0.08], scale: [0.7, 1, 0.7], vary: 0.05 });
      // Velo de cera que cae por detrás.
      q.shell([[0.05, 0.27], [0.16, 0.2], [0.2, 0.06], [0.24, -0.14], [0.31, -0.36]], 22, PAL.waxDark, { folds: 7, depth: 0.12, drip: 0.24 }, { at: [0, 0.01, -0.075], scale: [1, 1, 0.72], vary: 0.06 });
      // Corona: un aro de palmatorias, la de en medio más alta.
      q.torus(0.205, 0.02, 22, PAL.bronze, { at: [0, 0.235, -0.03], rot: [Math.PI / 2 - 0.16, 0, 0], vary: 0.14 });
      q.torus(0.2, 0.01, 22, PAL.gold, { at: [0, 0.262, -0.032], rot: [Math.PI / 2 - 0.16, 0, 0], vary: 0.1 });
      for (let i = 0; i < 9; i++) {
        const a = ((i - 4) / 9) * Math.PI * 1.86;
        const h = 0.3 - Math.abs(i - 4) * 0.045;
        const [x, z, y] = [Math.sin(a) * 0.205, Math.cos(a) * 0.205 - 0.03, 0.235 + Math.cos(a) * 0.032];
        q.shell([[0.02, 0.012], [0.044, 0.02], [0.034, -0.01], [0.012, -0.03]], 10, PAL.bronze, {}, { at: [x, y + 0.015, z], vary: 0.1 });
        q.cyl(0.02, 0.029, h, 9, PAL.wax, { at: [x, y + 0.02 + h / 2, z], rot: [z * 0.3, 0, -x * 0.5], vary: 0.06 });
        q.ico(0.022, 1, PAL.gold, { at: [x * (1 + h * 0.5), y + h + 0.055, z], scale: [1, 2.3, 1], glow: 3 });
      }
      return q;
    },
    // Mano de cera: dedos largos, derretidos en punta.
    madHand: () => {
      const q = g();
      q.shell([[0.036, 0], [0.05, -0.08], [0.044, -0.24], [0.034, -ARM * 0.86], [0.046, -ARM * 0.96], [0.03, -ARM - 0.05]], 14, PAL.wax, { dent: 0.04 }, { vary: 0.05 });
      q.shell([[0.04, 0.01], [0.075, -0.1], [0.085, -0.2]], 16, PAL.waxDark, { drip: 0.22 }, { vary: 0.06 });
      for (let i = 0; i < 4; i++) q.add(talon(0.24 + (i === 1 || i === 2 ? 0.06 : 0)), PAL.wax, { at: [0.036 - i * 0.024, -ARM - 0.02, 0.012 + (i % 2) * 0.006], rot: [0, 0, 0.2 - i * 0.13], scale: [0.62, 1, 0.62], vary: 0.05 });
      return q.add(talon(0.17), PAL.wax, { at: [0.045, -ARM * 0.93, 0.025], rot: [-0.4, 0, 0.6], scale: [0.62, 1, 0.62], vary: 0.05 });
    },
    // Cazo de cerero: mango largo de madera y cuenco de bronce lleno.
    ladle: () => {
      const q = g();
      q.shell([[0.012, 0.8], [0.03, 0.78], [0.026, 0.4], [0.031, 0], [0.027, -0.5], [0.032, -1.1]], 10, PAL.wood, { dent: 0.06 }, { vary: 0.1 });
      for (let i = 0; i < 9; i++) q.torus(0.033, 0.008, 9, i % 3 ? PAL.straw : PAL.clothLight, { at: [0, -0.1 + i * 0.028, 0], rot: [Math.PI / 2 + (i % 2 ? 0.1 : -0.08), 0, 0], vary: 0.16 });
      q.shell([[0.032, 0.05], [0.052, 0.03], [0.05, -0.12], [0.036, -0.16]], 12, PAL.bronze, { dent: 0.04 }, { at: [0, -1.05, 0], vary: 0.12 });
      q.torus(0.055, 0.016, 12, PAL.bronzeDark, { at: [0, 0.84, 0], vary: 0.12 });
      // El cuenco mira hacia delante: de ahí sale todo.
      const tilt = 1.1;
      const [cy, cz] = [-1.4, -0.03];
      const o = { at: [0, cy, cz] as const, rot: [tilt, 0, 0] as const };
      q.shell([[0.24, 0.1], [0.27, 0.085], [0.265, 0.02], [0.225, -0.1], [0.13, -0.19], [0.02, -0.215]], 22, PAL.bronze, { dent: 0.035 }, { ...o, vary: 0.12 });
      q.torus(0.255, 0.024, 22, PAL.gold, { at: [0, cy + 0.09 * Math.cos(tilt), cz + 0.09 * Math.sin(tilt)], rot: [tilt - Math.PI / 2, 0, 0], vary: 0.1 });
      q.shell([[0.01, 0.1], [0.12, 0.095], [0.24, 0.07]], 16, PAL.gold, { dent: 0.03 }, { ...o, glow: 1.5, vary: 0.1 });
      // Rebosa por el borde de fuera.
      for (let i = 0; i < 5; i++) {
        const a = (i - 2) * 0.42;
        q.add(talon(0.12 + (i % 3) * 0.07), PAL.wax, { at: [Math.sin(a) * 0.265, cy + 0.07 * Math.cos(tilt) - Math.cos(a) * 0.265 * Math.sin(tilt), cz + 0.07 * Math.sin(tilt) + Math.cos(a) * 0.265 * Math.cos(tilt)], vary: 0.06 });
      }
      return q;
    },
    // Pértiga de tocar: madera larga con una campana rajada en la punta.
    pole: () => {
      const q = g();
      q.shell([[0.012, 0.88], [0.034, 0.86], [0.031, 0.5], [0.036, 0.1], [0.033, -0.3], [0.037, -0.8], [0.034, -1.26]], 11, PAL.wood, { dent: 0.06 }, { vary: 0.1 });
      for (const y0 of [0.02, -0.68]) for (let i = 0; i < 8; i++) q.torus(0.037, 0.0085, 9, i % 3 ? PAL.straw : PAL.clothLight, { at: [0, y0 + i * 0.03, 0], rot: [Math.PI / 2 + (i % 2 ? 0.1 : -0.08), 0, 0], vary: 0.16 });
      for (const y of [-0.35, 0.3, -0.98]) q.shell([[0.034, 0.036], [0.056, 0.024], [0.061, 0], [0.056, -0.024], [0.034, -0.036]], 12, PAL.bronze, { dent: 0.04 }, { at: [0, y, 0], vary: 0.12 });
      q.shell([[0.004, 0.2], [0.022, 0.1], [0.05, -0.02], [0.056, -0.06], [0.03, -0.1]], 11, PAL.bronze, { dent: 0.05 }, { at: [0, 0.9, 0], vary: 0.12 });
      q.shell([[0.015, 0.245], [0.085, 0.235], [0.13, 0.17], [0.16, 0.06], [0.185, -0.08], [0.23, -0.19], [0.302, -0.275], [0.282, -0.284], [0.21, -0.18], [0.16, -0.05]], 24, PAL.bronze, { dent: 0.045 }, { at: [0, -1.26, 0], vary: 0.14 });
      for (const [y, r, t, c] of [[-1.34, 0.186, 0.017, PAL.patina], [-1.3, 0.176, 0.008, PAL.bronzeDark], [-1.38, 0.2, 0.008, PAL.bronzeDark], [-1.52, 0.29, 0.014, PAL.bronzeDark]] as const) q.torus(r, t, 20, c, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0], vary: 0.1 });
      for (const [x, y, z, r] of [[0.02, -1.24, 0.168, 0.4], [-0.005, -1.34, 0.196, -0.35], [0.02, -1.44, 0.238, 0.4]] as const) q.box(0.028, 0.12, 0.024, PAL.coral, { at: [x, y, z], rot: [-0.3, 0, r], glow: 2.4 });
      return q.shell([[0.014, 0.12], [0.022, 0.02], [0.05, -0.03], [0.088, -0.08], [0.08, -0.14], [0, -0.17]], 12, PAL.coral, {}, { at: [0, -1.44, 0], glow: 2.4 });
    },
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

/** Bajos arrastrados por el suelo: el polvo se come el color desde el borde hacia arriba, a manchas. */
const DIRT = [0.052, 0.045, 0.058] as const;
function soiled(g: BufferGeometry): BufferGeometry {
  const [p, c] = [g.getAttribute('position'), g.getAttribute('color')];
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const top = 0.3 + 0.1 * Math.sin(Math.atan2(x, z) * 5 + 1.3) + 0.05 * Math.sin(x * 31 + z * 23);
    const k = 0.72 * Math.min(1, Math.max(0, (top - y) / 0.3));
    if (k > 0) c.setXYZ(i, ...(DIRT.map((d, n) => c.getComponent(i, n) * (1 - k) + d * k) as [number, number, number]));
  }
  return g;
}

export function buildParts(): Record<PartKey, BufferGeometry> {
  const out: Record<string, BufferGeometry> = {};
  for (const [k, f] of Object.entries(recipes(0))) out[k] = k.endsWith('obe') ? soiled(f().build(true)) : f().build(true);
  for (let v = 1; v < VARIANTS; v++) {
    const r = recipes(v);
    for (const k of MANY) out[`${k}${v}`] = k.endsWith('obe') ? soiled(r[k]().build(true)) : r[k]().build(true);
  }
  return out as Record<PartKey, BufferGeometry>;
}
