import type { Rng } from '../core/rng';
import type { Prop, PropKind } from '../sim/level/types';
import type { Geo, Place } from './geo';
import { PAL } from './palette';

/** Pone piezas en el sistema de un adorno: su sitio, su rumbo y su tamaño. */
class Bench {
  private readonly c: number;
  private readonly s: number;
  constructor(readonly g: Geo, readonly p: Prop, readonly k: number) {
    this.c = Math.cos(p.yaw);
    this.s = Math.sin(p.yaw);
  }
  private place(p: Place): Place {
    const [x, y, z] = p.at ?? [0, 0, 0];
    const [rx, ry, rz] = p.rot ?? [0, 0, 0];
    const { k } = this;
    return { ...p, at: [this.p.x + (x * this.c + z * this.s) * k, this.p.y + y * k, this.p.z + (z * this.c - x * this.s) * k], rot: [rx, ry + this.p.yaw, rz] };
  }
  box(w: number, h: number, d: number, c: typeof PAL.stone, p: Place): void {
    this.g.box(w * this.k, h * this.k, d * this.k, c, this.place(p));
  }
  cyl(a: number, b: number, h: number, n: number, c: typeof PAL.stone, p: Place): void {
    this.g.cyl(a * this.k, b * this.k, h * this.k, n, c, this.place(p));
  }
  cone(r: number, h: number, n: number, c: typeof PAL.stone, p: Place): void {
    this.g.cone(r * this.k, h * this.k, n, c, this.place(p));
  }
  ico(r: number, c: typeof PAL.stone, p: Place): void {
    this.g.ico(r * this.k, 0, c, this.place(p));
  }
  torus(r: number, t: number, n: number, c: typeof PAL.stone, p: Place): void {
    this.g.torus(r * this.k, t * this.k, n, c, this.place(p));
  }
  lathe(prof: readonly (readonly [number, number])[], n: number, c: typeof PAL.stone, p: Place): void {
    const cut = prof.map(([r, y]) => [r * this.k, y * this.k] as const);
    // De arriba abajo es una campana: bronce golpeado. Lo demás, torno liso.
    if (prof[0]![1] > prof.at(-1)![1]) this.g.shell(cut, Math.round(n * 1.75), c, { dent: 0.025 }, this.place({ ...p, vary: 0.12 }));
    else this.g.lathe(cut, n, c, this.place(p));
  }
}

/** Perfil de campana, de la corona al labio. Lo comparten las de adorno y la última. */
export const BELL_PROFILE = [[0.05, 1.02], [0.3, 1], [0.45, 0.86], [0.52, 0.5], [0.62, 0.2], [0.82, 0.02], [0.8, -0.04], [0.7, 0.02]] as const;

const DRAW: Record<PropKind, (b: Bench, rng: Rng) => void> = {
  /** Casa partida en dos: la mitad de arriba lleva una eternidad cayéndose. */
  casa(b, rng) {
    const lean = rng.range(-0.05, 0.05);
    b.box(6, 4.4, 5, PAL.stone, { at: [0, 2.2, 0], rot: [0, 0, lean * 0.4], vary: 0.14 });
    for (const x of [-2.9, 0, 2.9]) b.box(0.28, 4.5, 0.28, PAL.wood, { at: [x, 2.25, 2.5], vary: 0.2 });
    b.box(6.2, 0.26, 0.3, PAL.wood, { at: [0, 4.35, 2.5], vary: 0.2 });
    b.box(1.1, 2.1, 0.16, PAL.wood, { at: [-1.4, 1.05, 2.54], vary: 0.25 });
    b.box(1.1, 1.2, 0.1, PAL.coral, { at: [1.5, 2.4, 2.52], glow: 0.9, vary: 0.1 });
    b.box(1.3, 0.1, 0.2, PAL.wood, { at: [1.5, 2.4, 2.58] });
    b.box(0.1, 1.3, 0.2, PAL.wood, { at: [1.5, 2.4, 2.58] });
    const [tx, tz] = [rng.range(0.1, 0.24) * (rng.next() < 0.5 ? -1 : 1), rng.range(-0.12, 0.12)];
    const at = (x: number, y: number, z: number): [number, number, number] => [x * Math.cos(tx) - (y - 1) * Math.sin(tx) + 0.5, 6.4 + y + x * Math.sin(tx), z + 0.4];
    b.box(6.1, 2.6, 5.1, PAL.stoneLight, { at: at(0, 0, 0), rot: [tz, 0, tx], vary: 0.14 });
    b.box(1, 1, 5.2, PAL.coralDeep, { at: at(-1.6, 0.1, 0), rot: [tz, 0, tx], glow: 0.8 });
    // Tejado a dos aguas con tejas sueltas en el aire.
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
      const x = side * (0.5 + i * 0.95);
      b.box(1.12, 0.16, 5.9, i % 2 ? PAL.cloth : PAL.clothLight, { at: at(x, 3.3 - Math.abs(x) * 0.62, 0), rot: [tz, 0, tx - side * 0.56], vary: 0.18 });
    }
    b.box(0.3, 0.3, 6.1, PAL.bronzeDark, { at: at(0, 3.42, 0), rot: [tz, 0, tx] });
    for (let i = 0; i < 9; i++) b.box(rng.range(0.3, 0.9), 0.16, rng.range(0.4, 0.9), rng.pick([PAL.clothLight, PAL.stoneLight, PAL.wood]), { at: [rng.range(-4, 4), rng.range(4.6, 9.6), rng.range(-3.4, 3.4)], rot: [rng.range(0, 3), rng.range(0, 3), rng.range(0, 3)], vary: 0.2 });
    b.cone(3.6, 6, 6, PAL.indigo, { at: [0, -2.9, 0], rot: [Math.PI, 0.4, 0], vary: 0.3 });
  },
  arco(b, rng) {
    for (const x of [-3.35, 3.35]) {
      b.box(0.9, 5.2, 0.9, PAL.stoneLight, { at: [x, 2.6, 0], vary: 0.16 });
      b.box(1.15, 0.35, 1.15, PAL.bronzeDark, { at: [x, 5.1, 0], vary: 0.2 });
      b.box(1.15, 0.5, 1.15, PAL.stoneDark, { at: [x, 0.25, 0], vary: 0.2 });
    }
    // Dovelas: las del centro se han soltado y no terminan de caer.
    for (let i = 0; i < 9; i++) {
      const a = (i / 8 - 0.5) * 2.5;
      const loose = i === 4 ? 1 : i === 5 ? 0.45 : 0;
      b.box(0.95, 0.85, 0.8, i % 2 ? PAL.stoneLight : PAL.stone, {
        at: [Math.sin(a) * 3.5, 4.1 + Math.cos(a) * 2.7 - loose * 0.9, loose * 0.2], rot: [loose * 0.4, loose * rng.range(-0.4, 0.4), -a + loose * 0.5], vary: 0.18,
      });
    }
  },
  farol(b) {
    b.cyl(0.05, 0.09, 2.7, 6, PAL.bronzeDark, { at: [0, 1.35, 0], vary: 0.25 });
    b.cyl(0.2, 0.26, 0.22, 7, PAL.bronzeDark, { at: [0, 0.11, 0], vary: 0.25 });
    b.box(0.7, 0.06, 0.06, PAL.bronze, { at: [0.28, 2.68, 0] });
    // La llama cuelga boca abajo de una campanita: nadie la ha apagado.
    b.lathe(BELL_PROFILE.map(([r, y]) => [r * 0.36, y * 0.36] as const), 8, PAL.bronze, { at: [0.55, 2.26, 0], vary: 0.25 });
    b.ico(0.11, PAL.gold, { at: [0.55, 2.2, 0], scale: [1, 1.5, 1], glow: 3.2 });
  },
  estandarte(b, rng) {
    b.cyl(0.05, 0.05, 1.9, 6, PAL.bronze, { at: [0, 0, 0.12], rot: [0, 0, Math.PI / 2], vary: 0.2 });
    for (let i = 0; i < 6; i++) {
      const w = 1.5 - Math.max(0, i - 3) * 0.18;
      b.box(w, 0.62, 0.04, i === 2 ? PAL.coralDeep : i % 2 ? PAL.coat : PAL.coatLight, { at: [i > 3 ? rng.range(-0.1, 0.1) : 0, -0.32 - i * 0.6, 0.14 + Math.sin(i * 1.1) * 0.12], rot: [Math.cos(i * 1.1) * 0.2, 0, i > 3 ? rng.range(-0.08, 0.08) : 0], vary: 0.12 });
    }
    b.torus(0.3, 0.05, 9, PAL.bronze, { at: [0, -1.5, 0.3], vary: 0.2 });
  },
  /** Cuba de fundición, con el vertido quieto en el aire. */
  cuba(b, rng) {
    b.lathe([[0.7, 0], [1.4, 0.25], [1.5, 1.6], [1.62, 1.7], [1.3, 1.7], [1.2, 1.2]], 10, PAL.bronzeDark, { at: [0, 0, 0], vary: 0.25 });
    b.cyl(1.25, 1.25, 0.08, 10, PAL.coral, { at: [0, 1.5, 0], glow: 1.6, vary: 0.25 });
    for (let i = 0; i < 7; i++) b.ico(0.1 + 0.05 * (i % 3), PAL.coralHot, { at: [Math.sin(i * 1.9) * 0.6, 1.9 + i * 0.32, Math.cos(i * 1.9) * 0.6], rot: [i, i, 0], glow: 1.4, scale: [1, rng.range(1, 2), 1] });
  },
  campana(b) {
    b.lathe(BELL_PROFILE, 16, PAL.bronze, { at: [0, 0, 0], vary: 0.25 });
    b.torus(0.63, 0.03, 16, PAL.patina, { at: [0, 0.2, 0], rot: [Math.PI / 2, 0, 0], vary: 0.2 });
    b.torus(0.5, 0.02, 16, PAL.bronzeDark, { at: [0, 0.62, 0], rot: [Math.PI / 2, 0, 0], vary: 0.2 });
    for (let i = 0; i < 5; i++) b.box(0.035, 0.24, 0.02, PAL.coral, { at: [Math.sin(i * 0.09) * (0.66 - i * 0.03) + 0.06 * (i % 2), 0.12 + i * 0.17, Math.cos(i * 0.09) * (0.72 - i * 0.045)], rot: [-0.3, 0, i % 2 ? 0.4 : -0.4], glow: 2.4 });
    for (let i = 0; i < 34; i++) b.torus(0.07, 0.02, 6, PAL.bronzeDark, { at: [0, 1.1 + i * 0.13, 0], rot: [0, i % 2 ? Math.PI / 2 : 0, 0], scale: [1, 1.3, 1], vary: 0.2 });
  },
  /** Reloj de la plaza: las agujas se pararon a y media, a un minuto de seguir. */
  reloj(b) {
    b.cyl(2.05, 2.05, 0.5, 20, PAL.bronzeDark, { at: [0, 6.6, 0], rot: [Math.PI / 2, 0, 0], vary: 0.2 });
    for (const z of [-0.28, 0.28]) {
      const face = Math.sign(z);
      b.cyl(1.8, 1.8, 0.06, 20, PAL.wax, { at: [0, 6.6, z], rot: [Math.PI / 2, 0, 0], vary: 0.06 });
      b.torus(1.9, 0.1, 20, PAL.bronze, { at: [0, 6.6, z], vary: 0.2 });
      for (let h = 0; h < 12; h++) b.box(0.08, h % 3 ? 0.2 : 0.38, 0.05, PAL.bronzeDark, { at: [Math.sin((h * Math.PI) / 6) * 1.5, 6.6 + Math.cos((h * Math.PI) / 6) * 1.5, z + face * 0.05], rot: [0, 0, (-h * Math.PI) / 6] });
      b.box(0.1, 1.35, 0.05, PAL.indigo, { at: [face * 0.03, 5.95, z + face * 0.09], rot: [0, 0, face * 0.05] });
      b.box(0.14, 0.95, 0.05, PAL.indigo, { at: [face * 0.24, 7, z + face * 0.09], rot: [0, 0, -face * 0.52] });
      b.ico(0.13, PAL.coral, { at: [0, 6.6, z + face * 0.1], glow: 1.8 });
    }
  },
  tendedero(b, rng) {
    // `s` es la mitad de la cuerda, no el tamaño.
    const { g, p } = b;
    const half = p.s ?? 6;
    g.cyl(0.03, 0.03, half * 2, 5, PAL.straw, { at: [p.x, p.y, p.z], rot: [Math.PI / 2, 0, 0] });
    const tones = [PAL.clothLight, PAL.wax, PAL.coatLight, PAL.cloth, PAL.coralDeep];
    for (let z = -half + 1; z < half - 0.6; z += rng.range(1.2, 1.9)) {
      const h = rng.range(0.9, 1.9);
      const swing = rng.range(0.25, 0.8);
      g.box(0.04, h, rng.range(0.7, 1.15), rng.pick(tones), { at: [p.x + (Math.sin(swing) * h) / 2, p.y - (Math.cos(swing) * h) / 2, p.z + z], rot: [0, 0, swing], vary: 0.14 });
    }
  },
  /** Cuerdas del campanario: bajan de la campana al pozo. */
  cuerdas(b, rng) {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.3;
      const r = rng.range(13.4, 14.2);
      b.cyl(0.05, 0.05, 25, 5, PAL.straw, { at: [Math.sin(a) * r, 12.6, Math.cos(a) * r], rot: [rng.range(-0.02, 0.02), 0, rng.range(-0.02, 0.02)], vary: 0.2 });
      b.cyl(0.1, 0.06, 0.9, 6, PAL.coralDeep, { at: [Math.sin(a) * r, 0.9, Math.cos(a) * r], vary: 0.2 });
    }
  },
  velas(b, rng) {
    b.cyl(1.2, 1.5, 0.12, 9, PAL.waxDark, { at: [0, 0.05, 0], vary: 0.2 });
    for (let i = 0; i < 9; i++) {
      const h = rng.range(0.25, 1.5);
      const a = i * 2.4;
      const r = 0.2 + i * 0.1;
      const x = Math.sin(a) * r;
      const z = Math.cos(a) * r;
      b.cyl(0.1, 0.17, h, 6, i % 3 ? PAL.wax : PAL.waxDark, { at: [x, h / 2, z], vary: 0.14 });
      b.ico(0.055, PAL.gold, { at: [x, h + 0.13, z], scale: [1, 2, 1], glow: 3 });
    }
  },
};

export function drawProp(g: Geo, p: Prop, rng: Rng): void {
  DRAW[p.kind](new Bench(g, p, p.kind === 'tendedero' ? 1 : (p.s ?? 1)), rng);
}
