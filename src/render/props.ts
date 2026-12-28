import type { Rng } from '../core/rng';
import type { Prop, PropKind } from '../sim/level/types';
import { BufferAttribute, BufferGeometry, CylinderGeometry, TorusGeometry } from 'three';
import type { Geo, Place } from './geo';
import { PAL } from './palette';

/** Celda: aro y tapa de seis lados, mirando a +Z. */
const rim = (r: number, tube: number): BufferGeometry => new TorusGeometry(r, tube, 5, 6);
const comb = (r: number): BufferGeometry => new CylinderGeometry(r, r, 0.06, 6).rotateY(Math.PI / 6).rotateX(Math.PI / 2);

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
  shell(prof: readonly (readonly [number, number])[], n: number, c: typeof PAL.stone, o: Parameters<Geo['shell']>[3], p: Place): void {
    this.g.shell(prof.map(([r, y]) => [r * this.k, y * this.k] as const), n, c, o, this.place(p));
  }
  /** Celda de panal: seis lados y, a veces, miel encendida. `z` es hacia donde mira. */
  cell(r: number, p: Place, lit: number): void {
    this.g.add(rim(r * this.k, r * 0.16 * this.k), PAL.waxDark, this.place({ ...p, vary: 0.14 }));
this.g.add(comb(r * 0.88 * this.k), lit ? PAL.gold : PAL.bronzeDark, this.place({ ...p, glow: lit || undefined, vary: 0.2 }));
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
  /** Vela del tamaño de una persona, con sus chorretones. */
  velon(b, rng) {
    b.shell([[0.5, 3.3], [0.62, 3.36], [0.66, 3.2], [0.64, 1.6], [0.7, 0.5], [0.86, 0.12], [1.05, 0.02]], 16, PAL.wax, { dent: 0.035 }, { vary: 0.06 });
    b.shell([[0.1, 3.18], [0.5, 3.24], [0.7, 3.3], [0.74, 2.9], [0.7, 2.2]], 18, PAL.wax, { drip: 0.9, dent: 0.03 }, { vary: 0.06 });
    b.cyl(0.05, 0.05, 0.4, 5, PAL.indigo, { at: [0, 3.4, 0] });
    b.ico(0.2, PAL.gold, { at: [0, 3.86, 0], scale: [0.8, 2.1, 0.8], glow: 2.8 });
    for (let i = 0; i < 3; i++) b.cyl(0.09, 0.14, 0.5 + i * 0.25, 6, PAL.waxDark, { at: [Math.sin(i * 2 + 1) * 0.95, 0.25 + i * 0.12, Math.cos(i * 2 + 1) * 0.95], rot: [rng.range(-0.05, 0.05), 0, 0], vary: 0.14 });
  },
  /** Bastidor de cerero: velas colgadas de su mecha, a medio hacer. */
  velero(b, rng) {
    for (const x of [-2.3, 2.3]) {
      b.box(0.16, 3, 0.16, PAL.wood, { at: [x, 1.5, 0], vary: 0.2 });
      b.box(0.2, 0.16, 1.3, PAL.wood, { at: [x, 0.08, 0], vary: 0.2 });
    }
    for (const [y, z] of [[2.9, 0], [2.7, 0.42], [2.7, -0.42]] as const) {
      b.box(4.9, 0.1, 0.1, PAL.wood, { at: [0, y, z], vary: 0.2 });
      for (let i = 0; i < 8; i++) {
        const [x, h] = [-1.96 + i * 0.56, rng.range(0.7, 1.7)];
        b.cyl(0.012, 0.012, 0.3, 4, PAL.straw, { at: [x, y - 0.15, z] });
        b.cyl(0.05, 0.11, h, 7, rng.next() < 0.3 ? PAL.waxDark : PAL.wax, { at: [x, y - 0.3 - h / 2, z], rot: [rng.range(-0.04, 0.04), 0, rng.range(-0.04, 0.04)], vary: 0.1 });
      }
    }
  },
  /** Trozo de panal en pie, alto como una casa. */
  panal(b, rng) {
    const R = 0.62;
    const [dx, dy] = [R * 1.5, R * 1.74];
    for (let i = -3; i <= 3; i++) {
      const tall = Math.round(4.6 - Math.abs(i) * 0.55 + rng.range(-0.4, 0.7));
      for (let j = 0; j < tall; j++) {
        const at = [i * dx, 0.55 + j * dy + (i & 1 ? dy / 2 : 0), Math.abs(i) * 0.05] as const;
        const lit = rng.next() < 0.34 ? rng.range(0.7, 1.5) : 0;
        b.cell(R, { at: [...at] }, lit);
        if (rng.next() < 0.12) b.shell([[0.05, 0.1], [0.12, 0], [0.09, -0.3], [0.03, -0.42]], 7, PAL.wax, { drip: 0.4 }, { at: [at[0], at[1] - R * 0.7, 0.14], vary: 0.1 });
      }
    }
    b.shell([[0.2, 0.5], [1.3, 0.36], [2.9, 0.12], [3.6, 0.01]], 20, PAL.wax, { folds: 5, depth: 0.1, dent: 0.05 }, { at: [0, 0, 0], scale: [1, 1, 0.3], vary: 0.06 });
  },
  /** El Cirio Mayor: hueco, con la puerta al sur y la llama quieta en lo alto. Sus medidas son las de sus muros. */
  cirio(b, rng) {
    const [cols, rows, top, door] = [57, 13, 46, 5.6];
    const ys = [0, door, ...Array.from({ length: rows - 1 }, (_, i) => door + ((top - door) * (i + 1)) / (rows - 1))];
    const lip = Array.from({ length: cols }, (_, i) => Math.sin(i * 0.9) * 1.1 + Math.sin(i * 2.3 + 1) * 0.8);
    // Chorretones: cada columna baja hasta donde cuajó.
    const run = Array.from({ length: cols }, () => (rng.next() < 0.45 ? rng.range(0.1, 0.95) : 1.2));
    const point = (i: number, j: number, inner: boolean): [number, number, number] => {
      const c = ((i % cols) + cols) % cols;
      const t = ys[j]! / top;
      const a = ((c - 0.5) / cols) * Math.PI * 2;
      const fat = t > run[c]! ? 0.4 * Math.sin(Math.min(1, (t - run[c]!) * 5) * 1.57) : 0;
      const r = inner ? 16 + (c % 2) * 0.12 : 17.7 + fat + 0.5 * (1 - Math.min(1, t * 7)) ** 2 + Math.sin(a * 3 + t * 4) * 0.15;
      return [Math.sin(a) * r, ys[j]! + (j === ys.length - 1 ? lip[c]! : 0), Math.cos(a) * r];
    };
    const skin = (inner: boolean): BufferGeometry => {
      const pos: number[] = [];
      for (let i = 0; i < cols; i++) for (let j = 0; j < ys.length - 1; j++) {
        // El hueco de la puerta: tres columnas, hasta la primera hilada.
        if (j === 0 && (i <= 1 || i === cols - 1)) continue;
        const [p, q, r, s] = [point(i, j, inner), point(i + 1, j, inner), point(i + 1, j + 1, inner), point(i, j + 1, inner)];
        pos.push(...(inner ? [...p, ...r, ...q, ...p, ...s, ...r] : [...p, ...q, ...r, ...p, ...r, ...s]));
      }
      if (!inner) for (let i = 0; i < cols; i++) {
        const j = ys.length - 1;
        const [p, q, r, s] = [point(i, j, false), point(i + 1, j, false), point(i + 1, j, true), point(i, j, true)];
        pos.push(...p, ...q, ...r, ...p, ...r, ...s);
      }
      return new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    };
    const { p } = b;
    b.g.add(skin(false), PAL.wax, { at: [p.x, p.y, p.z], vary: 0.05 }).add(skin(true), PAL.waxDark, { at: [p.x, p.y, p.z], vary: 0.07 });
    // Jambas y dintel de bronce.
    for (const x of [-3, 3]) b.box(0.6, 6.4, 3.4, PAL.bronzeDark, { at: [x, 3.2, 17.1], vary: 0.14 });
    b.box(6.6, 0.8, 3.5, PAL.bronzeDark, { at: [0, 6, 17.1], vary: 0.14 });
    b.box(7.2, 0.35, 3.8, PAL.bronze, { at: [0, 6.5, 17.1], vary: 0.14 });
    for (let i = 0; i < 5; i++) b.torus(0.42, 0.06, 6, PAL.gold, { at: [-2 + i, 6, 18.9], glow: i % 2 ? 1.1 : 0.5 });
    // Por dentro, celdas hasta donde alcanza la luz.
    for (let j = 0; j < 5; j++) for (let i = 0; i < 30; i++) {
      const a = ((i + (j % 2) * 0.5) / 30) * Math.PI * 2;
      const y = 3.2 + j * 2.86;
      if ((Math.cos(a) > 0.94 && y < 9) || rng.next() < 0.12 + j * 0.09) continue;
      const lit = rng.next() < 0.3 ? rng.range(0.5, 1.3) : 0;
      const [x, z] = [Math.sin(a) * 15.85, Math.cos(a) * 15.85];
      b.g.add(rim(1.76, 0.22).rotateZ(Math.PI / 6), PAL.waxDark, { at: [p.x + x, p.y + y, p.z + z], rot: [0, a, 0], vary: 0.14 });
      if (lit) b.g.add(comb(1.6).rotateZ(Math.PI / 6), PAL.gold, { at: [p.x + x, p.y + y, p.z + z], rot: [0, a, 0], glow: lit * 0.5, vary: 0.2 });
    }
    // Mecha colgada de cadenas y, encima, la llama que no se mueve.
    b.cyl(0.9, 0.7, 9, 8, PAL.indigo, { at: [0, 45.5, 0], rot: [0.03, 0, 0.05], vary: 0.2 });
    for (let i = 0; i < 4; i++) {
      const a = i * 1.57 + 0.6;
      b.cyl(0.14, 0.14, 17, 5, PAL.bronzeDark, { at: [Math.sin(a) * 8.6, 44.4, Math.cos(a) * 8.6], rot: [Math.PI / 2 - 0.12, 0, 0].map((v, k) => (k === 1 ? a : v)) as [number, number, number], vary: 0.2 });
    }
    b.lathe([[0.05, 47], [2.6, 49], [3.9, 52.5], [3.4, 57], [1.9, 62], [0.6, 66.5], [0.02, 69]], 14, PAL.coral, { glow: 1.35, vary: 0.08 });
    b.lathe([[0.05, 48], [1.7, 50], [2.5, 53], [1.9, 57], [0.02, 62]], 12, PAL.gold, { at: [0, 0, 1.7], glow: 2.2, vary: 0.05 });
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
