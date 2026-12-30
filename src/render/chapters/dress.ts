import { Color, Euler, Matrix4, Quaternion, Vector3, type BufferGeometry, type Object3D } from 'three';
import type { Dress } from '../../extras/catalog';
import { Batches } from '../batch';
import type { BodyRig } from '../bodyRig';
import { Geo, cached, madeOf } from '../geo';
import { PAL } from '../palette';
import { wornMaterial } from '../world/material';

/** Una pieza prendida de un hueso. `sway`: se balancea con el paso; `links`: se repite en cadena. */
interface Piece {
  bone: 'head' | 'chest' | 'pelvis';
  geo: () => BufferGeometry;
  at: readonly [number, number, number];
  rot?: readonly [number, number, number];
  sway?: number;
  links?: { n: number; step: number; curl: number };
}
const c = (hex: string): Color => new Color(hex);
const FUR = c('#d8702f');
const STRIPE = c('#8f3d1a');
const CREAM = c('#ffe8c8');
madeOf('fabric', FUR, STRIPE, CREAM);
const HIDE = c('#6b4a30');
madeOf('leather', HIDE);
const TAILS = c('#201b30');
const CLARET = c('#8e2940');
const PEARL = c('#f2ede2');
madeOf('cloth', TAILS, CLARET, PEARL);
const LACQUER = c('#e9e4f2');
const INK = c('#5a3fd0');
const RAINCAPE = c('#39346a');
const CORD = c('#b02b45');
madeOf('cloth', RAINCAPE, CORD, LACQUER, INK);
const APRON = c('#6f4430');
const APRON_DARK = c('#472c24');
madeOf('leather', APRON, APRON_DARK);
const fine = { bevel: 0.004, crease: 1.2, worn: true };

const WARDROBE: Record<Dress, readonly Piece[]> = {
  /** Capucha con orejas, collar de cascabel y una cola que va a lo suyo. */
  gato: [
    {
      bone: 'head', at: [0, 0.112, -0.012],
      geo: () => {
        const g = new Geo(fine).lathe([[0.0, 0.142], [0.05, 0.136], [0.092, 0.108], [0.117, 0.062], [0.124, 0.01], [0.121, -0.02]], 24, FUR);
        g.torus(0.121, 0.012, 26, CREAM, { at: [0, -0.018, 0], rot: [Math.PI / 2, 0, 0] });
        // La nuca, hasta el cuello.
        g.box(0.17, 0.12, 0.05, FUR, { at: [0, -0.07, -0.098], rot: [0.12, 0, 0] });
        for (const s of [-1, 1]) {
          g.cone(0.042, 0.1, 4, FUR, { at: [s * 0.075, 0.145, 0.01], rot: [0, Math.PI / 4, -s * 0.36], scale: [1, 1, 0.6] });
          g.cone(0.026, 0.066, 4, CREAM, { at: [s * 0.074, 0.142, 0.026], rot: [0.1, Math.PI / 4, -s * 0.36], scale: [1, 1, 0.4] });
          g.box(0.012, 0.012, 0.09, STRIPE, { at: [s * 0.034, 0.128, 0.03], rot: [0.5, 0, 0] });
        }
        g.box(0.013, 0.012, 0.1, STRIPE, { at: [0, 0.137, 0.03], rot: [0.45, 0, 0] });
        return g.build(true);
      },
    },
    {
      bone: 'chest', at: [0, 0.4, 0.012], rot: [0.25, 0, 0],
      geo: () => new Geo(fine).torus(0.098, 0.014, 24, PAL.coralDeep, { rot: [Math.PI / 2, 0, 0] }).ico(0.029, 2, PAL.gold, { at: [0, -0.026, 0.104] }).box(0.034, 0.005, 0.01, PAL.bronzeDark, { at: [0, -0.034, 0.129] }).build(true),
    },
    {
      bone: 'pelvis', at: [0, 0.03, -0.13], rot: [-2.2, 0, 0], sway: 1, links: { n: 6, step: 0.105, curl: 0.24 },
      geo: () => new Geo(fine).cyl(0.026, 0.028, 0.12, 9, FUR, { at: [0, 0.052, 0] }).cyl(0.0285, 0.0285, 0.03, 9, STRIPE, { at: [0, 0.07, 0] }).build(true),
    },
  ],
  /** Casco de cuero con su candil, peto de tablas, cuerda y un farol a la cadera. */
  capataz: [
    {
      bone: 'head', at: [0, 0.112, -0.012],
      geo: () => {
        const g = new Geo(fine).lathe([[0, 0.15], [0.055, 0.143], [0.1, 0.112], [0.127, 0.06], [0.131, 0.02], [0.176, -0.004], [0.178, -0.012], [0.128, 0.004]], 24, HIDE);
        for (const a of [0, 1.05, 2.1]) g.torus(0.131, 0.008, 22, PAL.bronzeDark, { at: [0, 0.018, 0], rot: [0, a, 0], scale: [1, 1.02, 1] });
        g.torus(0.133, 0.011, 24, PAL.bronzeDark, { at: [0, 0.03, 0], rot: [Math.PI / 2, 0, 0] });
        g.cyl(0.03, 0.034, 0.03, 12, PAL.bronze, { at: [0, 0.085, 0.118], rot: [1.25, 0, 0] }).cyl(0.03, 0.03, 0.012, 12, PAL.gold, { at: [0, 0.09, 0.136], rot: [1.25, 0, 0], glow: 1.7 });
        return g.build(true);
      },
    },
    {
      bone: 'chest', at: [0, 0.16, 0],
      geo: () => {
        const g = new Geo(fine);
        for (const s of [-1, 1]) g.torus(0.2, 0.02, 26, HIDE, { at: [s * 0.03, 0.03, 0.005], rot: [0.1, 0.2 * s, s * 0.75], scale: [0.92, 1.12, 0.86] });
        g.torus(0.045, 0.012, 14, PAL.bronze, { at: [0, 0.035, 0.168], rot: [0.1, 0, 0] });
        return g.build(true);
      },
    },
    {
      bone: 'pelvis', at: [0.2, 0.02, 0.06], sway: 0.5,
      geo: () => new Geo(fine).torus(0.026, 0.005, 12, PAL.bronzeDark, { at: [0, -0.02, 0] }).cyl(0.012, 0.04, 0.03, 10, PAL.bronze, { at: [0, -0.06, 0] }).cyl(0.036, 0.036, 0.085, 10, PAL.gold, { at: [0, -0.115, 0], glow: 1.3 }).cyl(0.044, 0.046, 0.022, 10, PAL.bronze, { at: [0, -0.168, 0] }).build(true),
    },
    {
      bone: 'pelvis', at: [-0.17, 0.03, 0.02], rot: [0.1, 0.4, 0.2], sway: 0.25,
      geo: () => {
        const g = new Geo(fine);
        for (let i = 0; i < 4; i++) g.torus(0.075 + (i % 2) * 0.008, 0.011, 18, PAL.straw, { at: [(i - 1.5) * 0.014, -0.08, 0], rot: [0, Math.PI / 2, 0], vary: 0.2 });
        return g.build(true);
      },
    },
  ],
  /** Chistera, corbata blanca, faja y los faldones del frac. */
  frac: [
    {
      bone: 'head', at: [0.012, 0.165, -0.016], rot: [-0.08, 0, -0.12],
      geo: () => new Geo(fine).lathe([[0, 0.225], [0.1, 0.222], [0.112, 0.2], [0.103, 0.06], [0.108, 0.012], [0.176, 0.006], [0.184, 0.016], [0.176, -0.006], [0.104, -0.004]], 28, TAILS).torus(0.107, 0.014, 26, CLARET, { at: [0, 0.032, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 1, 1.6] }).ico(0.02, 1, PAL.gold, { at: [0.098, 0.04, 0.045] }).build(true),
    },
    {
      bone: 'chest', at: [0, 0.27, 0.105], rot: [-0.12, 0, 0],
      geo: () => {
        const g = new Geo(fine).ico(0.02, 1, PEARL);
        for (const s of [-1, 1]) g.cone(0.036, 0.075, 8, PEARL, { at: [s * 0.045, 0, 0], rot: [0, 0, s * Math.PI / 2], scale: [1, 1, 0.5] });
        return g.build(true);
      },
    },
    {
      bone: 'pelvis', at: [0, 0.075, 0],
      geo: () => new Geo(fine).torus(0.158, 0.034, 28, CLARET, { rot: [Math.PI / 2, 0, 0], scale: [1.06, 0.8, 1.7] }).build(true),
    },
    ...[-1, 1].map((s): Piece => ({
      bone: 'pelvis', at: [s * 0.085, 0.07, -0.115], rot: [0.1, 0, s * 0.05], sway: 0.35,
      geo: () => new Geo(fine).shell([[0.085, 0], [0.1, -0.2], [0.09, -0.44], [0.03, -0.6]], 12, TAILS, { folds: 2, depth: 0.05 }, { scale: [1, 1, 0.34] }).box(0.12, 0.4, 0.008, CLARET, { at: [0, -0.23, 0.032] }).ico(0.014, 1, PAL.gold, { at: [0, -0.02, -0.04] }).build(true),
    })),
  ],
  /** La mitad de la cara del Oni, una esclavina para la lluvia y su cordón. */
  mascara: [
    {
      bone: 'head', at: [0, 0.03, 0.02],
      geo: () => {
        const g = new Geo(fine).shell([[0.03, 0.12], [0.1, 0.09], [0.118, 0.02], [0.1, -0.05], [0.05, -0.1]], 22, LACQUER, {}, { at: [-0.012, 0, 0.012], scale: [1.02, 1, 1.1], glow: 0.22 });
        // Solo la mitad derecha: la otra se la queda ella.
        const p = g.build(true);
        const [pos, idx] = [p.getAttribute('position'), [] as number[]];
        for (let i = 0; i < pos.count; i += 3) if ([0, 1, 2].every((k) => pos.getX(i + k) < 0.004 && pos.getZ(i + k) > -0.012)) idx.push(i, i + 1, i + 2);
        p.setIndex(idx);
        return p;
      },
    },
    {
      bone: 'head', at: [0, 0.03, 0.02],
      geo: () => {
        const g = new Geo(fine).cone(0.026, 0.17, 9, INK, { at: [-0.062, 0.135, 0.075], rot: [-0.25, 0, 0.34] }).torus(0.03, 0.009, 14, INK, { at: [-0.062, 0.062, 0.09], rot: [Math.PI / 2 - 0.3, 0, 0.3] });
        g.box(0.07, 0.014, 0.014, INK, { at: [-0.05, 0.045, 0.125], rot: [0, -0.4, -0.35] }).box(0.04, 0.012, 0.012, PAL.gold, { at: [-0.05, 0.018, 0.127], rot: [0, -0.4, -0.2], glow: 1.4 });
        g.cone(0.009, 0.05, 6, PAL.gold, { at: [-0.03, -0.052, 0.12], rot: [0.1, 0, 0] });
        for (const y of [-0.02, -0.036]) g.box(0.05, 0.006, 0.01, INK, { at: [-0.075, y, 0.105], rot: [0, -0.7, 0.2] });
        return g.torus(0.121, 0.006, 26, CORD, { at: [0, 0.03, -0.005], rot: [Math.PI / 2 - 0.12, 0, 0], scale: [1, 1.08, 1] }).build(true);
      },
    },
    {
      bone: 'chest', at: [0, 0.5, -0.01], sway: 0.12,
      geo: () => new Geo(fine).shell([[0.09, 0.05], [0.2, 0.02], [0.33, -0.08], [0.375, -0.26]], 22, RAINCAPE, { folds: 9, depth: 0.07 }, { scale: [1.04, 1, 0.74] }).torus(0.088, 0.017, 20, INK, { at: [0, 0.045, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.86, 1] }).ico(0.02, 1, PAL.gold, { at: [0, 0.02, 0.165] }).build(true),
    },
    {
      bone: 'pelvis', at: [0.12, 0.05, 0.08], rot: [0, 0.6, 0], sway: 0.4,
      geo: () => new Geo(fine).torus(0.03, 0.008, 12, CORD).box(0.012, 0.24, 0.012, CORD, { at: [-0.012, -0.15, 0] }).box(0.012, 0.2, 0.012, CORD, { at: [0.012, -0.13, 0.004] }).ico(0.016, 1, PAL.gold, { at: [-0.012, -0.28, 0] }).ico(0.016, 1, PAL.gold, { at: [0.012, -0.24, 0.004] }).build(true),
    },
  ],
  /** Mandil de cuero con quemaduras, gafas de fragua sobre el sombrero, tenazas al cinto y una hombrera de molde. */
  fundidora: [
    {
      bone: 'chest', at: [0, 0.02, 0],
      geo: () => {
        const g = new Geo(fine).box(0.25, 0.34, 0.022, APRON, { at: [0, 0.26, 0.178], rot: [-0.06, 0, 0] }).box(0.27, 0.035, 0.03, APRON_DARK, { at: [0, 0.43, 0.17], rot: [-0.06, 0, 0] });
        for (const s of [-1, 1]) g.box(0.034, 0.3, 0.016, APRON_DARK, { at: [s * 0.115, 0.5, 0.1], rot: [-0.95, 0, s * 0.12] }).ico(0.013, 1, PAL.gold, { at: [s * 0.115, 0.43, 0.192] });
        // Salpicaduras que aún brillan.
        for (const [x, y, r] of [[0.06, 0.2, 0.5], [-0.05, 0.31, -0.4], [0.02, 0.36, 0.9]] as const) g.box(0.052, 0.009, 0.01, PAL.coral, { at: [x, y, 0.192], rot: [0, 0, r], glow: 2.2 });
        return g.box(0.1, 0.075, 0.016, APRON_DARK, { at: [-0.04, 0.15, 0.194] }).build(true);
      },
    },
    {
      bone: 'pelvis', at: [0, 0.05, 0.12], rot: [-0.1, 0, 0], sway: 0.15,
      geo: () => new Geo(fine).shell([[0.17, 0.04], [0.19, -0.16], [0.22, -0.4], [0.225, -0.46]], 16, APRON, { folds: 3, depth: 0.04 }, { at: [0, 0, -0.1], scale: [0.94, 1, 0.92] }).box(0.13, 0.01, 0.01, PAL.coral, { at: [0.05, -0.38, 0.112], rot: [0, 0, 0.3], glow: 2 }).build(true),
    },
    {
      bone: 'head', at: [0, 0.232, 0.012], rot: [-0.12, 0, 0],
      geo: () => {
        const g = new Geo(fine).torus(0.142, 0.013, 24, APRON_DARK, { rot: [Math.PI / 2, 0, 0] });
        for (const s of [-1, 1]) g.cyl(0.044, 0.05, 0.05, 16, PAL.bronze, { at: [s * 0.054, 0.006, 0.14], rot: [Math.PI / 2, 0, s * -0.3] }).torus(0.045, 0.01, 16, PAL.gold, { at: [s * 0.058, 0.006, 0.166], rot: [0, s * 0.3, 0] }).cyl(0.037, 0.037, 0.01, 16, PAL.gold, { at: [s * 0.057, 0.006, 0.166], rot: [Math.PI / 2, 0, s * -0.3], glow: 1 });
        return g.box(0.03, 0.02, 0.02, PAL.bronzeDark, { at: [0, 0.006, 0.158] }).build(true);
      },
    },
    {
      bone: 'chest', at: [0.23, 0.5, 0], rot: [0, 0, -0.42],
      geo: () => new Geo(fine).shell([[0.02, 0.09], [0.08, 0.07], [0.115, 0.0], [0.13, -0.075], [0.122, -0.075], [0.1, 0]], 18, PAL.bronze, { dent: 0.03 }, { scale: [1, 1, 0.92] }).torus(0.126, 0.01, 20, PAL.bronzeDark, { at: [0, -0.07, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.92, 1] }).box(0.06, 0.012, 0.01, PAL.coral, { at: [0.05, 0.02, 0.09], rot: [0, 0.4, 0.5], glow: 2 }).build(true),
    },
    {
      bone: 'pelvis', at: [0.19, 0.04, -0.02], rot: [0, 0.4, -0.12], sway: 0.5,
      geo: () => {
        const g = new Geo(fine).torus(0.03, 0.007, 12, PAL.bronzeDark);
        for (const s of [-1, 1]) g.box(0.014, 0.3, 0.014, PAL.bronzeDark, { at: [s * 0.02, -0.17, 0], rot: [0, 0, s * 0.09] }).box(0.014, 0.09, 0.014, PAL.bronze, { at: [s * 0.022, -0.35, 0], rot: [0, 0, s * -0.4] });
        return g.ico(0.014, 1, PAL.gold, { at: [0, -0.24, 0.006] }).build(true);
      },
    },
  ],
};

/** Prendas con bulto que se ganan en los capítulos: se cuelgan del cuerpo sin tocar su malla. */
export class Wardrobe {
  private parts: Batches<string> | null = null;
  private on: Dress | null = null;
  private readonly m = new Matrix4();
  private readonly t = new Matrix4();
  private readonly q = new Quaternion();
  private readonly e = new Euler();
  private readonly v = new Vector3();
  private readonly one = new Vector3(1, 1, 1);
  constructor(private readonly parent: Object3D) {}

  set(d: Dress | null): void {
    if (d === this.on) return;
    // Lo anterior queda en la escena sin dibujarse: se suelta con ella.
    this.parts?.flush();
    this.on = d;
    this.parts = d && new Batches<string>(this.parent, cached(`prenda-${d}`, () => Object.fromEntries(WARDROBE[d].map((p, i) => [String(i), p.geo()]))), wornMaterial({ rim: 0.6 }), 8);
  }

  draw(rig: BodyRig, clock: number, speed: number): void {
    const { parts, on } = this;
    if (!parts || !on) return;
    WARDROBE[on].forEach((p, i) => {
      const swing = (p.sway ?? 0) * Math.sin(clock * (2.4 + speed * 0.5)) * (0.12 + Math.min(0.12, speed * 0.02));
      rig.boneTo(p.bone, this.m).multiply(this.local(p.at, p.rot ?? [0, 0, 0], swing));
      parts.push(String(i), this.m);
      for (let k = 1; k < (p.links?.n ?? 0); k++) {
        const { step, curl } = p.links!;
        this.m.multiply(this.local([0, step, 0], [curl, 0, 0], swing + Math.sin(clock * 2 - k * 0.8) * 0.06));
        parts.push(String(i), this.m);
      }
    });
    parts.flush();
  }
  private local(at: readonly [number, number, number], rot: readonly [number, number, number], swing: number): Matrix4 {
    return this.t.compose(this.v.set(...at), this.q.setFromEuler(this.e.set(rot[0], rot[1], rot[2] + swing, 'YXZ')), this.one);
  }
}
