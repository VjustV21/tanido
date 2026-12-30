import { BackSide, DodecahedronGeometry, Mesh, PlaneGeometry, ShaderMaterial, SphereGeometry, SpotLight, Vector3, type BufferGeometry, type Object3D } from 'three';
import { clamp, damp, lerp, yawTo, type Vec3 } from '../../core/math';
import { Rng } from '../../core/rng';
import { GAS_R, LAMP, type MineRun } from '../../sim/chapters/mina';
import type { SimEvent } from '../../sim/events';
import { ARENA, MINA_DEF } from '../../sim/level/mina';
import type { BoxSolid, LevelDef, Mover, RegionDef } from '../../sim/level/types';
import type { Simulation } from '../../sim/sim';
import { Geo, builtOf } from '../geo';
import { ATMOSPHERE_GLSL, fogUniforms } from '../materials';
import { PAL } from '../palette';
import { MINE } from '../world/looks';
import { Folk, type Gesture, type Person } from './folk';
import { ChapterStage, c, crag, type Air } from './stage';

/** Pizarra, madera de entibar, óxido y dos luces: la del aceite y la de los hongos. */
const PIT = {
  rock: c('#6b6f7c'), rockDark: c('#474b58'), rockWarm: c('#84776a'), floor: c('#7d7873'), timber: c('#94693f'), timberDark: c('#654629'),
  rail: c('#8d6c50'), iron: c('#5b5148'), rope: c('#b89a66'), fungus: c('#58e8c0'), fungusStem: c('#9fc7b8'), vein: c('#7fd4ff'), gas: c('#ff4326'), oil: c('#ffb866'), red: c('#a83a2c'), crystal: c('#8fb8ff'), white: c('#e9e2d2'),
};
builtOf('stone', PIT.rock, PIT.rockDark, PIT.rockWarm, PIT.floor);
builtOf('wood', PIT.timber, PIT.timberDark);
builtOf('bronze', PIT.rail, PIT.iron);
const OUT: Air = { far: c('#4b5a86'), low: c('#1a2140'), glow: c('#ff9d62').multiplyScalar(0.5) };
const DEEP: Air = { far: c('#0a0d15'), low: c('#04050a'), glow: c('#000000') };
const FOUL: Air = { far: c('#0a1a1c'), low: c('#040a0d'), glow: c('#000000') };
const DAWN: Air = { far: c('#f3b98c'), low: c('#5f7fb8'), glow: c('#ffcf8a').multiplyScalar(0.9) };
/** Galerías con techo dibujado: z de sur a norte, x, medio ancho, suelo y alto. */
const VAULTS = [[-12.6, -30, 0, 7, 24, 8.4], [-60, -98, 0, 8.6, 9, 8.6], [-158, -220, -4, 7, 7.6, 8.8], [-221, -237, -2, 11, 7, 8.4]] as const;

type Bit = 'veta' | 'fisura' | 'grieta' | 'gas' | 'barril' | 'cable' | 'canto' | 'cascote' | 'farol' | 'aqui' | 'polvo' | 'chispa' | 'brasa' | 'anillo';
interface Mote { p: Vector3; v: Vector3; t: number; life: number; s: number; k: Bit; g: number; spin: number }

const CREW: Record<'telmo' | 'bruna' | 'nico', Person> = {
  telmo: {
    coat: c('#4f5d53'), legs: c('#4a3c33'), skin: c('#b98a70'), hair: c('#d9d4cb'), wide: 1.12, tall: 0.96,
    head: (g) => {
      // Barba y casco de cuero con su vela.
      g.ico(0.085, 1, c('#d9d4cb'), { at: [0, 0.045, 0.07], scale: [1, 1.35, 0.7] });
      g.lathe([[0, 0.13], [0.07, 0.115], [0.115, 0.05], [0.118, 0], [0.15, -0.012]], 16, PAL.wood, { at: [0, 0.2, -0.01] });
      g.cyl(0.02, 0.022, 0.07, 8, PAL.wax, { at: [0, 0.27, 0.115] }).ico(0.018, 1, PIT.oil, { at: [0, 0.325, 0.115], scale: [1, 1.8, 1], glow: 2.6 });
    },
    body: (g) => void g.box(0.42, 0.05, 0.34, PAL.bronzeDark, { at: [0, 0.98, 0] }).torus(0.11, 0.022, 14, PIT.rope, { at: [0.2, 0.9, 0.06], rot: [0, 1.4, 0] }),
  },
  bruna: {
    coat: c('#8c4a34'), legs: c('#3a3f52'), skin: c('#8f6248'), hair: c('#2c1d1a'), wide: 1.06, tall: 1.04,
    head: (g) => {
      g.torus(0.112, 0.022, 18, PIT.red, { at: [0, 0.2, 0], rot: [Math.PI / 2 - 0.15, 0, 0] });
      for (let i = 0; i < 4; i++) g.ico(0.035 - i * 0.003, 1, c('#2c1d1a'), { at: [0.02, 0.14 - i * 0.06, -0.12 - i * 0.012] });
    },
    body: (g) => void g.box(0.38, 0.05, 0.3, PAL.bronzeDark, { at: [0, 0.98, 0] }).box(0.11, 0.42, 0.02, PAL.wood, { at: [0.08, 1.22, 0.135], rot: [-0.08, 0, 0] }).box(0.11, 0.42, 0.02, PAL.wood, { at: [-0.08, 1.22, 0.135], rot: [-0.08, 0, 0] }),
  },
  nico: {
    coat: c('#c2a24e'), legs: c('#5a4a3c'), skin: c('#c99a7e'), hair: c('#6a4326'), wide: 0.86, tall: 0.82,
    head: (g) => void g.lathe([[0, 0.135], [0.075, 0.12], [0.125, 0.05], [0.13, -0.01], [0.17, -0.03]], 16, PAL.wood, { at: [0, 0.19, -0.01], rot: [0.12, 0, 0.06] }),
    body: (g) => void g.torus(0.085, 0.03, 14, PIT.red, { at: [0, 1.44, 0], rot: [Math.PI / 2, 0, 0] }),
  },
};

/** Bajar a una mina de noche. La única luz de fiar es la que se lleva encima. */
export class MinaScenery extends ChapterStage<Bit> {
  private readonly lamp = new SpotLight(0xffd9a2, 0, 24, LAMP.half * 1.12, 0.85, 1.1);
  private readonly folk: Folk<'telmo' | 'bruna' | 'nico'>;
  private readonly sky: Mesh;
  private readonly water: Mesh;
  private readonly motes: Mote[] = [];
  private readonly seen = new Map<string, number>();
  private deep = 0;
  private dawn = 0;
  /** Foco de Telmo: hacia dónde y cuánto le queda. */
  private beam = { at: new Vector3(), t: 0 };
  private done = false;

  constructor(parent: Object3D, level: LevelDef, def: RegionDef, sim: Simulation) {
    super(parent, level, def, {
      look: MINE, density: 0.022, rim: c('#3d5578'), edge: 0.05, lamps: 4,
      hemi: [0x8aa2d8, 0x4a4038, 0.9], sun: [0xffb98a, 1.5], fill: [0x6f8fd0, 0.35],
    });
    const rng = new Rng(812);
    for (const s of level.solids) if (s.kind === 'box') this.solid(s, rng);
    this.outside(rng);
    for (const v of VAULTS) this.vault(v, rng);
    this.tracks(rng);
    this.lake(rng);
    this.flight(rng);
    this.camp(rng);
    this.quarry(rng);
    this.finish(bits(), (d, g) => this.mover(d, g, rng), 130);
    this.folk = new Folk(this.root, 'mina', CREW, 4);
    this.sky = nightSky();
    this.water = water();
    this.root.add(this.sky, this.water, this.lamp, this.lamp.target);
    this.lamp.castShadow = true;
    this.lamp.shadow.mapSize.set(1024, 1024);
    this.lamp.shadow.bias = -0.002;
    this.lamp.shadow.normalBias = 0.05;
    this.lamp.shadow.camera.near = 0.4;
    if (sim.region!.progress.done) (this.done = true, this.dawn = 1);
  }

  // --- Obra -------------------------------------------------------------------

  private solid(s: BoxSolid, rng: Rng): void {
    const [x, y, z] = s.c;
    const [hx, hy, hz] = s.h;
    const g = this.cell(x, z);
    const seed = Math.round(x * 7 + z * 3);
    if (hx < 0.5 && hz < 0.5) return this.prop(g, x, y - hy, z, hy * 2);
    if (s.surface === 'muro') {
      g.add(crag(hx * 2, hy * 2, hz * 2, seed, { step: 1.35, rough: 0.55 }), rng.next() < 0.4 ? PIT.rockDark : PIT.rock, { at: [x, y, z], vary: 0.16 });
      // Costillas y salientes por fuera de la caja, siempre altos o pegados al suelo.
      const long = Math.max(hx, hz) * 2;
      for (let i = 0; i < long / 2.2; i++) {
        const k = rng.range(-0.95, 0.95);
        const up = rng.next() < 0.45 ? rng.range(0, 0.35) : rng.range(3.4, hy * 2);
        g.add(new DodecahedronGeometry(rng.range(0.4, 1.05), 0), rng.pick([PIT.rock, PIT.rockDark, PIT.rockWarm]), { at: [x + (hx > hz ? k * hx : rng.pick([-1, 1]) * hx * 0.8), y - hy + up, z + (hx > hz ? rng.pick([-1, 1]) * hz * 0.8 : k * hz)], rot: [rng.range(0, 3), rng.range(0, 3), 0], scale: [1, rng.range(0.7, 1.5), 1], vary: 0.14 });
      }
      return;
    }
    // Suelo: una losa gruesa, con su barranco debajo.
    const drop = 7;
    g.add(crag(hx * 2, hy * 2 + drop, hz * 2, seed, { step: 1.25, rough: 0.5, flat: true }), PIT.floor, { at: [x, y - drop / 2, z], vary: 0.12 });
    for (let i = 0; i < (hx * hz) / 9; i++) {
      const [px, pz] = [x + rng.range(-1, 1) * (hx - 0.3), z + rng.range(-1, 1) * (hz - 0.3)];
      g.add(new DodecahedronGeometry(rng.range(0.08, 0.2), 0), PIT.rockWarm, { at: [px, y + hy, pz], rot: [rng.range(0, 3), 0, 1], vary: 0.2 });
    }
  }
  /** Un puntal con su cuña. */
  private prop(g: Geo, x: number, y: number, z: number, h: number): void {
    g.cyl(0.2, 0.24, h, 9, PIT.timber, { at: [x, y + h / 2, z], vary: 0.16 });
    g.box(0.7, 0.16, 0.6, PIT.timberDark, { at: [x, y + h + 0.05, z], vary: 0.2 });
    for (const k of [0.3, 0.7]) g.torus(0.235, 0.03, 10, PIT.rope, { at: [x, y + h * k, z], rot: [Math.PI / 2, 0, 0] });
  }
  /** Bóveda de roca y marcos de madera cada pocos metros. */
  private vault([z0, z1, x, half, y, h]: (typeof VAULTS)[number], rng: Rng): void {
    for (let z = z0 - 3; z > z1; z -= 6) {
      const g = this.cell(x, z);
      g.add(crag(half * 2 + 2, 3, 6.2, Math.round(z), { step: 1.5, rough: 0.9 }), PIT.rockDark, { at: [x, y + h + 1.6, z], vary: 0.14 });
      for (let i = 0; i < 5; i++) g.cone(rng.range(0.2, 0.45), rng.range(0.7, 2), 6, PIT.rock, { at: [x + rng.range(-1, 1) * half * 0.85, y + h - rng.range(0, 0.5), z + rng.range(-3, 3)], rot: [Math.PI, 0, 0], vary: 0.15 });
    }
    const wide = half - 1.7;
    for (let z = z0 - 4; z > z1 + 2; z -= 7.5) {
      const g = this.cell(x, z);
      for (const s of [-1, 1]) g.box(0.34, 6.2, 0.34, PIT.timber, { at: [x + s * wide, y + 3.1, z], rot: [0, 0, s * 0.05], vary: 0.18 });
      g.box(wide * 2 + 1, 0.4, 0.42, PIT.timberDark, { at: [x, y + 6.35, z], rot: [0, 0, rng.range(-0.03, 0.03)], vary: 0.18 });
      for (const s of [-1, 1]) g.box(0.18, 1.7, 0.2, PIT.timber, { at: [x + s * (wide - 0.6), y + 5.65, z], rot: [0, 0, s * 0.8], vary: 0.18 });
    }
  }
  private lantern(x: number, y: number, z: number, power = 14, dist = 11): void {
    const g = this.cell(x, z);
    g.cyl(0.1, 0.12, 0.05, 8, PIT.iron, { at: [x, y - 0.17, z] }).cyl(0.07, 0.1, 0.07, 8, PIT.iron, { at: [x, y + 0.17, z] }).torus(0.07, 0.012, 8, PIT.iron, { at: [x, y + 0.26, z] });
    g.cyl(0.075, 0.085, 0.26, 8, PIT.oil, { at: [x, y, z], glow: 1.9 });
    this.glows.push({ x, y: y + 0.1, z, tone: PIT.oil, power, dist, flick: 0.18 });
  }
  /** La bocamina al anochecer: castillete, rueda y montes. */
  private outside(rng: Rng): void {
    const g = this.cell(0, -4);
    for (const s of [-1, 1]) {
      g.box(0.6, 5.2, 0.6, PIT.timber, { at: [s * 2.9, 26.4, -11], vary: 0.18 });
      g.box(0.34, 17, 0.34, PIT.timber, { at: [s * 4.2, 40, -13], rot: [0, 0, s * 0.16], vary: 0.18 });
      g.torus(2.2, 0.16, 20, PIT.iron, { at: [s * 1.2, 48.4, -13], rot: [0, 0, 0], vary: 0.1 });
      for (let i = 0; i < 4; i++) g.box(0.12, 4.3, 0.12, PIT.iron, { at: [s * 1.2, 48.4, -13], rot: [0, 0, (i * Math.PI) / 4] });
    }
    g.box(7.4, 0.66, 0.7, PIT.timberDark, { at: [0, 29.1, -11], vary: 0.18 });
    g.box(3.4, 0.9, 0.12, PIT.timber, { at: [0, 29.9, -10.75], vary: 0.2 });
    for (const [i, t] of [0.6, 0.35, 0.85, 0.5].entries()) g.box(0.12, t * 0.6, 0.05, PIT.white, { at: [-1 + i * 0.66, 29.9, -10.67], rot: [0, 0, i * 0.4 - 0.5] });
    for (let i = 0; i < 6; i++) g.box(9, 0.14, 0.14, PIT.timber, { at: [0, 33 + i * 2.6, -13], rot: [0, 0, i % 2 ? 0.2 : -0.2], vary: 0.16 });
    this.lantern(-2.5, 27.4, -10.4, 26, 16);
    this.lantern(2.5, 27.4, -10.4, 26, 16);
    // La placa, y una vagoneta que ya no baja.
    g.box(0.16, 1.9, 0.16, PIT.timber, { at: [6.4, 24.95, -7.3] }).box(1.5, 0.95, 0.1, PIT.iron, { at: [6.4, 25.5, -7.2], vary: 0.1 });
    cart(g, -6, 24, -3, 0.5, rng, true);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const r = rng.range(26, 60);
      const [x, z] = [Math.sin(a) * r, 2 + Math.cos(a) * r * 0.9];
      if (z < -10 && Math.abs(x) < 24) continue;
      this.cell(0, -4).add(new DodecahedronGeometry(rng.range(8, 17), 1), i % 2 ? PIT.rockDark : PIT.rock, { at: [x, 16, z], scale: [1.2, rng.range(0.9, 1.7), 1], rot: [0, a, 0], vary: 0.12 });
    }
    for (const s of [-1, 1]) g.add(crag(13, 26, 9, s + 5, { step: 3, rough: 1.6 }), PIT.rockDark, { at: [s * 14, 33, -15.5], vary: 0.14 });
    g.add(crag(18, 14, 8, 9, { step: 3, rough: 1.6 }), PIT.rockDark, { at: [0, 39.4, -16.5], vary: 0.14 });
  }
  /** Vías, traviesas y vagonetas. */
  private tracks(rng: Rng): void {
    for (let z = -61; z > -96; z -= 1.15) this.cell(0, z).box(2.6, 0.09, 0.34, PIT.timberDark, { at: [0, 9.02, z], rot: [0, rng.range(-0.05, 0.05), 0], vary: 0.25 });
    for (let z = -64; z > -96; z -= 6) for (const s of [-1, 1]) this.cell(0, z).box(0.1, 0.12, 6.1, PIT.rail, { at: [s * 0.85, 9.1, z], vary: 0.12 });
    cart(this.cell(4.9, -70), 5.4, 9, -69, 0.24, rng, true);
    cart(this.cell(-5, -78), -5.3, 9, -78, -0.5, rng, false);
    this.lantern(-5.3, 13, -66.4);
    this.lantern(5.3, 13, -91.4);
    // Cristales al fondo del pozo: se ve dónde se cae.
    for (const [x, z] of [[-10.6, -53], [10.8, -34.5], [-11.4, -38], [3, -57]] as const) this.crystals(x, 9, z, rng);
    this.lantern(-1.8, 27, -34.6, 10);
    // La cuerda del ascensor, en medio de todo.
    for (const s of [-1, 1]) this.cell(0, -45).box(0.06, 34, 0.06, PIT.rope, { at: [s * 0.7, 27, -45] });
    this.cell(0, -45).box(2.6, 0.2, 2.6, PIT.timber, { at: [0, 37, -45], vary: 0.2 });
  }
  private crystals(x: number, y: number, z: number, rng: Rng): void {
    const g = this.cell(x, z);
    for (let i = 0; i < 6; i++) g.cyl(0.02, rng.range(0.1, 0.2), rng.range(0.7, 1.9), 5, PIT.crystal, { at: [x + rng.range(-0.7, 0.7), y + 0.4, z + rng.range(-0.7, 0.7)], rot: [rng.range(-0.5, 0.5), 0, rng.range(-0.5, 0.5)], glow: 0.55 });
    this.glows.push({ x, y: y + 1, z, tone: PIT.crystal, power: 9, dist: 9 });
  }
  private fungi(x: number, y: number, z: number, n: number, rng: Rng, r = 0.5): void {
    const g = this.cell(x, z);
    for (let i = 0; i < n; i++) {
      const [px, pz, h] = [x + rng.range(-r, r), z + rng.range(-r, r), rng.range(0.14, 0.5)];
      g.cyl(0.025, 0.045, h, 6, PIT.fungusStem, { at: [px, y + h / 2, pz] });
      g.lathe([[0, 0.09], [0.08, 0.07], [0.15, 0]], 10, PIT.fungus, { at: [px, y + h, pz], scale: rng.range(0.7, 1.5), glow: 1.05 });
    }
  }
  /** Hongos en los bordes: por ahí se pisa. */
  private lake(rng: Rng): void {
    for (const s of this.level.solids) {
      if (s.kind !== 'box' || s.surface !== 'roca' || s.c[2] > -100 || s.c[2] < -158) continue;
      const [x, , z] = s.c;
      const [hx, hy, hz] = s.h;
      const top = s.c[1] + hy;
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) this.fungi(x + a * (hx - 0.35), top - 0.03, z + b * (hz - 0.35), 5, rng, 0.35);
      this.glows.push({ x, y: top + 1.4, z: z - hz * 0.6, tone: PIT.fungus, power: 11, dist: 10 });
    }
    // Columnas que salen del agua y no llevan a nada.
    for (let i = 0; i < 26; i++) {
      const [x, z] = [rng.pick([-1, 1]) * rng.range(15, 38), rng.range(-160, -98)];
      const g = this.cell(x, z);
      g.add(crag(rng.range(2, 5), 34, rng.range(2, 5), i, { step: 2.2, rough: 1 }), PIT.rockDark, { at: [x, 15, z], rot: [0, rng.range(0, 3), 0], vary: 0.14 });
      if (i % 3 === 0) this.fungi(x, 4, z + 2, 6, rng, 1.6);
    }
    for (let i = 0; i < 9; i++) this.cell(-4, -104 - i * 6).add(crag(46, 4, 8, i + 40, { step: 2.6, rough: 1.6 }), PIT.rockDark, { at: [-4, 23, -103 - i * 6.5], vary: 0.14 });
    // La grúa de Bruna.
    const g = this.cell(-4, -150);
    for (const s of [-1, 1]) g.box(0.3, 9, 0.3, PIT.timber, { at: [-4 + s * 2.3, 12.4, -149.6], vary: 0.18 });
    g.box(5.4, 0.4, 0.4, PIT.timberDark, { at: [-4, 16.8, -149.6], vary: 0.16 }).torus(0.5, 0.1, 14, PIT.iron, { at: [-4, 16.3, -149.6] });
  }
  private flight(rng: Rng): void {
    for (const [i, z] of [-162, -174, -190, -204, -216].entries()) this.lantern(-4 + (i % 2 ? 4.4 : -4.4), 12.4, z, 16, 12);
    for (const [x, y, z] of [[-7.6, 8, -163], [-1.4, 7.6, -199], [-6.8, 7.6, -211]] as const) for (let i = 0; i < 5; i++) this.cell(x, z).add(new DodecahedronGeometry(rng.range(0.2, 0.5), 0), PIT.rockWarm, { at: [x + rng.range(-0.8, 0.8), y + 0.1, z + rng.range(-1, 1)], rot: [i, i, 0], vary: 0.16 });
  }
  /** El refugio: lumbre, mantas y una olla. */
  private camp(rng: Rng): void {
    const g = this.cell(-5, -230);
    for (let i = 0; i < 8; i++) g.add(new DodecahedronGeometry(0.2, 0), PIT.rockWarm, { at: [-4.6 + Math.sin(i * 0.785) * 0.6, 7.05, -229.6 + Math.cos(i * 0.785) * 0.6], rot: [i, i, i], vary: 0.2 });
    for (let i = 0; i < 4; i++) g.cyl(0.07, 0.07, 0.9, 6, PIT.timberDark, { at: [-4.6, 7.16, -229.6], rot: [1.45, i * 0.8, 0], vary: 0.2 });
    g.box(2.2, 0.12, 0.9, PIT.red, { at: [-7.6, 7.1, -226.4], rot: [0, 0.3, 0], vary: 0.1 }).box(2.2, 0.12, 0.9, PIT.iron, { at: [-7.8, 7.1, -233], rot: [0, -0.2, 0], vary: 0.1 });
    cart(this.cell(5, -230), 5.6, 7, -231.8, 0.9, rng, true);
    this.glows.push({ x: -4.6, y: 7.9, z: -229.6, tone: PIT.oil, power: 42, dist: 16, flick: 0.3 });
    this.lantern(5.4, 11, -224.4);
    this.lantern(-2.7, 11.2, -238.6);
    this.lantern(2.7, 11.2, -238.6);
  }
  /** La cantera: bancales de roca al raso, grúas y los tres balcones. */
  private quarry(rng: Rng): void {
    const { x, y, z } = ARENA;
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const r = 25 + (i % 3) * 4;
      if (Math.cos(a) > 0.86) continue;
      this.cell(x + Math.sin(a) * r, z + Math.cos(a) * r).add(crag(rng.range(6, 10), 26 + (i % 3) * 7, rng.range(6, 10), i + 70, { step: 2.8, rough: 1.5 }), i % 2 ? PIT.rock : PIT.rockDark, { at: [x + Math.sin(a) * r, y + 4 + (i % 3) * 5, z + Math.cos(a) * r], rot: [0, a, 0], vary: 0.12 });
    }
    for (const s of [-1, 1]) {
      const g = this.cell(x + s * 20, z);
      for (const k of [-1, 1]) g.box(0.3, 3.2, 0.3, PIT.timber, { at: [x + s * 18.6, y + 7.6, z + 2 + k * 2.4], vary: 0.18 });
      g.box(0.24, 0.24, 6, PIT.timberDark, { at: [x + s * 18.3, y + 7.5, z + 2], vary: 0.18 });
      this.lantern(x + s * 18, y + 8.6, z + 4.4, 30, 20);
      // Pluma de la grúa.
      if (s > 0) g.box(16, 0.4, 0.4, PIT.timber, { at: [x + 12, y + 16.5, z], rot: [0, 0, -0.16], vary: 0.16 }).box(0.5, 12, 0.5, PIT.timber, { at: [x + 19.6, y + 12, z], vary: 0.16 });
    }
    this.lantern(x - 1.6, y + 9.4, z - 18.4, 30, 20);
    // Marcas de corte en el suelo del centro: lo que no se hunde.
    const g = this.cell(x, z);
    for (const k of [-1, 1]) g.box(15.4, 0.03, 0.14, PIT.rockWarm, { at: [x, y + 0.01, z + k * 7.6] }).box(0.14, 0.03, 15.4, PIT.rockWarm, { at: [x + k * 7.6, y + 0.01, z] });
    for (const [r, w] of [[4.6, 0.1], [2, 0.08]] as const) g.torus(r, w, 40, PIT.iron, { at: [x, y - w * 0.6, z], rot: [Math.PI / 2, 0, 0] });
  }
  private mover(d: Mover, g: Geo, rng: Rng): void {
    const [hx, hy, hz] = d.solid.h;
    if (d.look === 'roca') {
      // Un tapón: piedras encajadas de cualquier manera.
      g.add(crag(hx * 2, hy * 2, hz * 1.5, Math.round(hx * 90 + hy * 40), { step: 0.7, rough: 0.3 }), PIT.rockWarm, { vary: 0.16 });
      for (let i = 0; i < 14; i++) g.add(new DodecahedronGeometry(rng.range(0.28, 0.6), 0), rng.pick([PIT.rock, PIT.rockWarm]), { at: [rng.range(-1, 1) * hx * (hx > 1 ? 0.85 : 0.6), rng.range(-0.9, 0.9) * hy, rng.range(-0.8, 0.8) * hz], rot: [i, i * 2, 0], vary: 0.16 });
    } else if (d.look === 'losa') {
      g.add(crag(hx * 2, hy * 2 + 1.4, hz * 2, Math.round(hx * 31 + hz * 17 + d.id.length), { step: 1.2, rough: 0.4, flat: true }), PIT.floor, { at: [0, -0.7, 0], vary: 0.13 });
      for (const s of [-1, 1]) g.box(hx * 1.7, 0.03, 0.09, PIT.rockWarm, { at: [0, hy, s * hz * 0.86] });
    } else if (d.look === 'tablon') {
      const n = Math.round((hz * 2) / 0.42);
      for (let i = 0; i < n; i++) g.box(hx * 2 * rng.range(0.94, 1.05), 0.12, 0.36, PIT.timber, { at: [rng.range(-0.05, 0.05), hy - 0.06, -hz + ((i + 0.5) * hz * 2) / n], vary: 0.28 });
      for (const s of [-1, 1]) g.box(0.16, 0.2, hz * 2, PIT.timberDark, { at: [s * hx * 0.8, hy - 0.22, 0] }).box(0.05, 0.05, hz * 2, PIT.rope, { at: [s * hx, 0.9, 0] });
    } else {
      // Portón de tablas con flejes.
      const n = Math.round(hx * 2.6);
      for (let i = 0; i < n; i++) g.box((hx * 2) / n - 0.03, hy * 2, hz * 1.3, PIT.timber, { at: [-hx + ((i + 0.5) * hx * 2) / n, 0, 0], vary: 0.22 });
      for (const y of [-0.6, 0.55]) g.box(hx * 2, 0.24, hz * 1.9, PIT.iron, { at: [0, y * hy, 0], vary: 0.1 });
      g.box(hx * 2.2, 0.2, hz * 1.6, PIT.timberDark, { rot: [0, 0, 0.6], vary: 0.2 });
    }
  }

  // --- Lo que pasa ------------------------------------------------------------

  private mote(k: Bit, at: Vec3, speed: number, o: Partial<Mote> = {}): void {
    if (this.motes.length > 220) this.motes.shift();
    const r = (): number => Math.random() - 0.5;
    this.motes.push({ p: new Vector3(at.x + r() * 0.6, at.y + r() * 0.6, at.z + r() * 0.6), v: new Vector3(r() * 2, Math.random() * 1.4, r() * 2).multiplyScalar(speed), t: 0, life: 0.9, s: 0.5 + Math.random(), k, g: 14, spin: r() * 12, ...o });
  }
  private dust(at: Vec3, n: number, wide = 1.4): void {
    for (let i = 0; i < n; i++) this.mote('polvo', at, wide, { g: -0.4, life: 1.5, s: 0.8 + Math.random() * 1.4 });
  }
  override onEvent(e: SimEvent): void {
    if (e.type === 'vein') {
      if (e.what === 'golpe') for (let i = 0; i < 5; i++) this.mote('cascote', e.pos, 3.4);
      if (e.what === 'abre') {
        for (let i = 0; i < 26; i++) this.mote('cascote', e.pos, 5, { life: 1.4, s: 0.8 + Math.random() * 1.6 });
        this.dust(e.pos, 14);
      }
      if (e.what === 'estalla') {
        for (let i = 0; i < 26; i++) this.mote('chispa', e.pos, 7, { g: 5, life: 0.7 });
        for (let i = 0; i < 12; i++) this.mote('gas', e.pos, 4.5, { g: -2, life: 0.55, s: 1.6 + Math.random() * 1.6 });
        this.dust(e.pos, 10, 2.4);
      }
    }
    if (e.type === 'spotted') for (let i = 0; i < (e.big ? 20 : 7); i++) this.mote('chispa', e.pos, e.big ? 6 : 3.6, { g: 4, life: 0.5 });
    if (e.type === 'slab') this.dust(e.pos, 12, 2.6);
    if (e.type === 'lair') {
      if (e.what === 'foco') (this.beam.at.set(e.pos.x, e.pos.y, e.pos.z), this.beam.t = 2.6);
      if (e.what === 'esconde') this.dust(e.pos, 22, 3);
      if (e.what === 'brota') this.dust(e.pos, 16, 2);
    }
    if (e.type === 'finale') this.done = true;
  }

  protected override pose(d: Mover, mesh: Mesh, k: number, now: number, sim: Simulation): void {
    const own = sim.region!.own as MineRun;
    if (d.look === 'roca') mesh.visible &&= k < 0.98;
    if (d.look !== 'losa') return;
    const shake = own.shaky?.id === d.id;
    mesh.rotation.set(shake ? Math.sin(now * 38) * 0.012 : -k * 0.12, 0, shake ? Math.sin(now * 31 + 1) * 0.014 : k * 0.09);
    mesh.position.y -= shake ? 0.05 + Math.abs(Math.sin(now * 20)) * 0.05 : 0;
    if (shake && Math.random() < 0.3) this.mote('polvo', { x: mesh.position.x + (Math.random() - 0.5) * d.solid.h[0] * 2, y: mesh.position.y + 0.6, z: mesh.position.z + (Math.random() - 0.5) * d.solid.h[2] * 2 }, 0.7, { g: -0.3, life: 1 });
  }

  protected draw(focus: Vector3, now: number, sim: Simulation, alpha: number, dt: number): void {
    const run = sim.region!;
    const own = run.own as MineRun;
    const p = sim.player;
    const { z } = focus;
    // De la tarde al fondo, y del fondo al alba.
    const inside = clamp((-9 - z) / 7, 0, 1);
    this.deep = damp(this.deep, z < -243 ? 0.86 : inside, 2.4, dt);
    this.dawn = damp(this.dawn, this.done ? 1 : 0, 0.55, dt);
    const foul = clamp((-98 - z) / 8, 0, 1) * clamp((z + 156) / 6, 0, 1);
    const day = this.dawn * (z < -200 ? 1 : 0);
    if (day > 0.01) this.air(DEEP, DAWN, day);
    else if (foul > 0) this.air(DEEP, FOUL, foul);
    else this.air(OUT, DEEP, this.deep);
    fogUniforms.uDensity.value = lerp(lerp(0.01, 0.03, this.deep), 0.011, z < -243 ? 0.75 + day * 0.25 : 0);
    this.sun.intensity = lerp(1.5 * (1 - this.deep), 2.6, day);
    this.sun.color.setHex(day > 0.05 ? 0xffd9a8 : 0xffb98a);
    this.sun.shadow.autoUpdate = this.sun.intensity > 0.05;
    this.hemi.intensity = lerp(lerp(0.95, z < -243 ? 0.62 : 0.42, this.deep), 1.1, day);
    this.fill.intensity = lerp(0.35, 0.2, this.deep);
    this.sky.visible = z > -34 || z < -236;

    // La lámpara: en la mano izquierda, y mira a donde mira Pano.
    const yaw = p.prevYaw + Math.atan2(Math.sin(p.yaw - p.prevYaw), Math.cos(p.yaw - p.prevYaw)) * alpha;
    const [s, k] = [Math.sin(yaw), Math.cos(yaw)];
    const near = own.reach / LAMP.reach;
    this.lamp.position.set(focus.x + k * 0.45 - s * 0.9, focus.y + 2.5, focus.z - s * 0.45 - k * 0.9);
    this.lamp.target.position.set(focus.x + s * 9, focus.y + 0.7, focus.z + k * 9);
    this.lamp.target.updateMatrixWorld();
    this.lamp.intensity = (56 + Math.sin(now * 11) * 1.5 + Math.sin(now * 17.3) * 1.2) * lerp(0.4, 1, near) * lerp(0.12, 1, this.deep) * (1 - day * 0.8);
    this.lamp.distance = lerp(9, 24, near);

    this.veins(own, focus, now);
    this.crew(own, focus, now, sim);
    this.fall(own, focus);
    this.shades(own, now, sim, alpha);
    if (this.beam.t > 0) {
      this.beam.t -= dt;
      const a = this.beam.at;
      this.put('anillo', a.x, a.y + 0.1, a.z, 0, now, 0, 2.1 + Math.sin(now * 9) * 0.12, clamp(this.beam.t, 0, 1) - 0.3);
    }
    // Polvo en el haz.
    if (this.deep > 0.5 && day < 0.5 && Math.random() < dt * 14) {
      const d = 2 + Math.random() * 7;
      this.mote('brasa', { x: focus.x + s * d + (Math.random() - 0.5) * d * 0.7, y: focus.y + 0.5 + Math.random() * 2.4, z: focus.z + k * d + (Math.random() - 0.5) * d * 0.7 }, 0.15, { g: 0, life: 2.6, s: 0.4 });
    }
    for (let i = this.motes.length - 1; i >= 0; i--) {
      const o = this.motes[i]!;
      o.t += dt;
      if (o.t > o.life) {
        this.motes.splice(i, 1);
        continue;
      }
      o.v.y -= o.g * dt;
      if (o.k === 'polvo' || o.k === 'gas') o.v.multiplyScalar(Math.exp(-dt * 2));
      o.p.addScaledVector(o.v, dt);
      const f = o.t / o.life;
      const size = o.k === 'polvo' ? o.s * (0.5 + f) : o.k === 'brasa' ? o.s * Math.sin(f * Math.PI) : o.s * (1 - f * 0.7);
      this.put(o.k, o.p.x, o.p.y, o.p.z, o.t * o.spin, o.t * o.spin * 0.7, 0, size, o.k === 'polvo' || o.k === 'gas' ? -clamp(0.35 + f * 0.65, 0, 0.99) : 0);
    }
    for (const q of this.def.checkpoints) if (Math.abs(q.z - z) < 50) this.put(q.id === run.progress.checkpoint ? 'aqui' : 'farol', q.x, q.y - 0.05, q.z);
    this.folk.flush();
  }

  private veins(own: MineRun, focus: Vector3, now: number): void {
    for (const v of own.veins) {
      const { def } = v;
      if (Math.abs(def.z - focus.z) > 45) continue;
      const [s, k] = [Math.sin(def.yaw), Math.cos(def.yaw)];
      const gone = v.body.pos.y > def.y + 100;
      const was = this.seen.get(def.id) ?? 0;
      const now_ = damp(was, gone ? 0 : v.shown, 8, 1 / 60);
      this.seen.set(def.id, now_);
      const beat = 0.75 + Math.sin(now * (v.fuse ? 34 : 3.2)) * (v.fuse ? 0.5 : 0.18);
      if (def.keg) {
        if (gone) continue;
        const fall = Math.max(0, 1 - now_ * 1.1) * 9;
        this.put('barril', def.x, def.y + fall, def.z, 0, def.x, v.fuse ? Math.sin(now * 40) * 0.06 : 0, 1, v.fuse ? beat * 1.4 : 0);
        if (fall > 0.1) this.put('cable', def.x, def.y + fall + 1.1, def.z, 0, 0, 0, [1, 14, 1]);
        if (v.fuse && Math.random() < 0.6) this.mote('chispa', { x: def.x, y: def.y + 1.4, z: def.z }, 2, { life: 0.35, g: 6 });
        continue;
      }
      if (now_ < 0.02) {
        // El grisú se huele: un hilo rojo casi apagado.
        if (def.gas && !gone && Math.random() < 0.05) this.mote('gas', { x: def.x + s * 0.4, y: def.y + 0.4, z: def.z + k * 0.4 }, 0.25, { g: -0.5, life: 1.6, s: 0.35 });
        continue;
      }
      const hurt = v.blows / (def.need ?? 3);
      const [x, z] = [def.x + s * (def.gas ? -0.1 : 0.35), def.z + k * (def.gas ? -0.1 : 0.35)];
      this.put(def.gas ? 'fisura' : 'veta', x, def.y + 1.2 * (1 - now_), z, 0, def.yaw, 0, [now_, now_, 1], beat * now_ - 0.3 + hurt * 0.5);
      if (hurt > 0.1 && !def.gas) this.put('grieta', x + s * 0.06, def.y + 1.3, z + k * 0.06, 0, def.yaw, 1.1, 0.6 + hurt * 0.7, 0.6);
      if (def.gas) {
        if (Math.random() < (v.fuse ? 0.7 : 0.16)) this.mote('gas', { x: def.x + s * 0.5, y: def.y + 0.8, z: def.z + k * 0.5 }, 0.5, { g: -0.6, life: 1.3, s: 0.7 });
        // Hasta dónde llega: para apartarse.
        if (v.fuse) this.put('anillo', def.x, def.y + 0.08, def.z, 0, 0, 0, [GAS_R - 1.2, 1, GAS_R - 1.2], 0.4 + beat);
      }
    }
  }

  /** Atrapados, junto a la lumbre, o cada uno en su balcón. */
  private crew(own: MineRun, focus: Vector3, now: number, sim: Simulation): void {
    const { boss, progress } = sim.region!;
    const camp = progress.rung.includes('nico');
    const fight = boss.active || boss.stage === 'vencido' || (progress.done && focus.z < -240);
    const down = boss.stage === 'remate' || boss.stage === 'vencido' || progress.done;
    for (const [i, m] of MINA_DEF.mates.entries()) {
      const id = m.id as 'telmo' | 'bruna' | 'nico';
      const free = own.freed(id);
      const beat = Math.sin(now * 2 + i * 2);
      let at: Vec3 = m.trapped;
      let yaw = m.trapped.yaw;
      let g: Gesture = { lean: 0.1, nod: 0.2 };
      if (!free) g = id === 'bruna' ? { r: 1.7 + Math.max(0, Math.sin(now * 5)) * 0.5, lean: 0.12, sink: 0.1 } : id === 'telmo' ? { sink: 0.35, lean: 0.35, nod: 0.3 + beat * 0.05, r: 0.5, l: 0.5 } : { r: 2.9, l: 2.9, lean: 0.06, nod: -0.1 + beat * 0.03 };
      else if (fight) {
        at = m.post;
        yaw = yawTo(at, sim.player.pos);
        if (down) {
          // Bajan y le hacen corro.
          const e = boss.enemy;
          const a = [2.2, -2.2, 0.4][i]! + Math.PI;
          if (e || progress.done) at = { x: ARENA.x + Math.sin(a) * 6.4, y: ARENA.y, z: ARENA.z + Math.cos(a) * 6.4 };
          yaw = yawTo(at, { x: ARENA.x, y: 0, z: ARENA.z });
          g = boss.stage === 'remate' ? { r: 2.7 - Math.max(0, Math.sin(now * 3.6 + i)) * 1.9, l: 2.4 - Math.max(0, Math.sin(now * 3.6 + i)) * 1.7, lean: 0.2 } : { r: id === 'nico' ? 2.8 + beat * 0.2 : 0.2, lean: 0.03, nod: -0.15 };
        } else g = id === 'telmo' ? { r: 1.5, l: 1.4, lean: 0.08 } : id === 'bruna' ? { r: 1.2 + beat * 0.4, l: 1.2 - beat * 0.4, lean: 0.15 } : { r: 0.9 + beat * 0.6, l: 0.9 + beat * 0.6, lean: 0.3 };
      } else if (camp) {
        at = m.camp;
        yaw = yawTo(at, { x: -4.6, y: 0, z: -229.6 });
        g = { sink: id === 'nico' ? 0 : 0.42, lean: 0.16, r: 0.9 + beat * 0.06, l: 0.9, nod: 0.1 };
      } else if (Math.hypot(sim.player.pos.x - at.x, sim.player.pos.z - at.z) < 9) (yaw = yawTo(at, sim.player.pos), g = { r: 0.5 + beat * 0.15, nod: -0.05 });
      if (Math.abs(at.z - focus.z) < 60) this.folk.draw(id, at, yaw, g);
    }
    if (Math.abs(focus.z + 229) < 40) for (let i = 0; i < 3; i++) this.put('chispa', -4.6 + Math.sin(i * 2.1 + now) * 0.16, 7.3 + ((now * 0.9 + i * 0.33) % 1) * 0.8, -229.6 + Math.cos(i * 2.1 + now) * 0.16, now * 3, i, 0, 2.4 * (1 - ((now * 0.9 + i * 0.33) % 1)));
  }

  /** El techo que se viene abajo: cada piedra cae cuando le llega el turno. */
  private fall(own: MineRun, focus: Vector3): void {
    const f = own.front;
    if (f === null) return;
    const base = Math.floor((f + 9) / 0.75);
    for (let i = 0; i < 74; i++) {
      const n = base - Math.floor(i / 3);
      const r = (k: number): number => {
        const v = Math.sin(n * 91.7 + (i % 3) * 37.3 + k * 17.1) * 43758.5;
        return v - Math.floor(v);
      };
      const z = n * 0.75 + r(1) * 0.7;
      const t = (z - f + 3.4) / 5.4;
      if (t < 0) continue;
      const size = 0.7 + r(2) * 1.3;
      const rest = 7.4 + r(3) * 1.8 + clamp((z - f) * 0.35, 0, 3.4);
      const y = Math.max(rest, 17 - 0.5 * 22 * t * t);
      this.put('canto', -4 + (r(4) - 0.5) * 9.6, y, z, r(5) * 6 + (y > rest ? t * 3 : 0), r(6) * 6, 0, size);
    }
    if (Math.abs(f - focus.z) < 40 && Math.random() < 0.7) this.mote('polvo', { x: -4 + (Math.random() - 0.5) * 9, y: 8.4 + Math.random() * 3, z: f - 0.4 }, 1.6, { g: -0.5, life: 1.3, s: 2.2 });
  }

  /** De los que se esconden, a oscuras solo se ven dos brasas. */
  private shades(own: MineRun, now: number, sim: Simulation, alpha: number): void {
    for (const e of sim.enemies) {
      if (!e.def.lurks || !e.alive || own.shade(e) >= 0.99) continue;
      if (Math.sin(now * 1.7 + e.seed * 30) < -0.9) continue;
      const at = [lerp(e.prevPos.x, e.pos.x, alpha), lerp(e.prevPos.y, e.pos.y, alpha), lerp(e.prevPos.z, e.pos.z, alpha)] as const;
      this.put('grieta', at[0], at[1] + 1.4 + Math.sin(now * 2 + e.seed * 9) * 0.05, at[2], 0, e.yaw, Math.PI / 2, 0.24, 0.8);
    }
  }
}

function cart(g: Geo, x: number, y: number, z: number, yaw: number, rng: Rng, full: boolean): void {
  const [s, k] = [Math.sin(yaw), Math.cos(yaw)];
  const at = (a: number, b: number, d: number): [number, number, number] => [x + a * k + d * s, y + b, z - a * s + d * k];
  for (const e of [-1, 1]) {
    g.box(0.08, 0.8, 1.7, PIT.iron, { at: at(e * 0.58, 0.85, 0), rot: [0, yaw, e * -0.14], vary: 0.14 });
    g.box(1.1, 0.8, 0.08, PIT.iron, { at: at(0, 0.85, e * 0.84), rot: [0, yaw, 0], vary: 0.14 });
    for (const d of [-1, 1]) g.cyl(0.24, 0.24, 0.1, 12, PIT.rail, { at: at(e * 0.5, 0.26, d * 0.5), rot: [0, yaw, Math.PI / 2] });
  }
  g.box(1.1, 0.1, 1.6, PIT.timberDark, { at: at(0, 0.48, 0), rot: [0, yaw, 0] });
  if (full) for (let i = 0; i < 9; i++) g.add(new DodecahedronGeometry(rng.range(0.2, 0.36), 0), PIT.rockWarm, { at: at(rng.range(-0.35, 0.35), 1.15 + rng.range(-0.1, 0.16), rng.range(-0.6, 0.6)), rot: [i, i, 0], vary: 0.2 });
}

function bits(): Record<Bit, BufferGeometry> {
  /** Vena de luz: tramos quebrados que suben desde el suelo. */
  const vein = (tone: (typeof PIT)['vein'], glow: number): BufferGeometry => {
    const g = new Geo();
    // Todas salen de donde hay que dar.
    for (const [x0, y0, x1, y1, w] of [[0, 1.2, -0.3, 0.75, 0.13], [-0.3, 0.75, -0.2, 0.3, 0.09], [-0.2, 0.3, -0.42, 0, 0.05], [-0.3, 0.75, -0.8, 0.6, 0.06], [0, 1.2, 0.36, 1.62, 0.13], [0.36, 1.62, 0.26, 2.1, 0.09], [0.26, 2.1, 0.5, 2.6, 0.05], [0.36, 1.62, 0.95, 1.78, 0.06], [0.95, 1.78, 1.2, 2.2, 0.035], [0, 1.2, -0.45, 1.55, 0.1], [-0.45, 1.55, -0.62, 2.1, 0.06], [-0.45, 1.55, -1.05, 1.5, 0.05], [0, 1.2, 0.45, 0.86, 0.1], [0.45, 0.86, 0.55, 0.35, 0.06], [0.45, 0.86, 1, 0.95, 0.045]] as const) {
      g.box(w, Math.hypot(x1 - x0, y1 - y0) * 1.06, 0.07, tone, { at: [(x0 + x1) / 2, (y0 + y1) / 2, 0], rot: [0, 0, Math.atan2(x0 - x1, y1 - y0)], glow });
    }
    return g.build(true);
  };
  const lamp = (lit: boolean): BufferGeometry => {
    // Farol en un hito de piedras: el sitio desde el que se vuelve.
    const g = new Geo();
    for (const [y, r] of [[0.12, 0.42], [0.36, 0.32], [0.56, 0.24]] as const) g.cyl(r * 0.92, r, 0.22, 7, PIT.rockWarm, { at: [0, y, 0], rot: [0, y * 9, 0], vary: 0.2 });
    g.cyl(0.12, 0.14, 0.06, 8, PIT.iron, { at: [0, 0.7, 0] }).cyl(0.08, 0.12, 0.08, 8, PIT.iron, { at: [0, 1.1, 0] }).torus(0.08, 0.014, 8, PIT.iron, { at: [0, 1.2, 0] });
    g.cyl(0.09, 0.1, 0.32, 8, lit ? PIT.oil : PIT.iron, { at: [0, 0.89, 0], glow: lit ? 2 : 0 });
    if (lit) g.torus(1.05, 0.03, 30, PIT.oil, { at: [0, 0.07, 0], rot: [Math.PI / 2, 0, 0], glow: 1.1 });
    return g.build(true);
  };
  const keg = new Geo().cyl(0.4, 0.4, 1.05, 14, PIT.timber, { at: [0, 0.56, 0], vary: 0.2 });
  for (const y of [0.24, 0.88]) keg.torus(0.42, 0.04, 16, PIT.iron, { at: [0, y, 0], rot: [Math.PI / 2, 0, 0] });
  keg.box(0.5, 0.34, 0.06, PIT.red, { at: [0, 0.56, 0.4], glow: 0.5 }).cyl(0.03, 0.03, 0.3, 6, PIT.oil, { at: [0, 1.2, 0], glow: 1.6 });
  const crack = new Geo().box(0.12, 1.1, 0.06, PAL.coral, { at: [0.3, 0.2, 0], rot: [0, 0, 0.3], glow: 2.4 }).box(0.12, 1.1, 0.06, PAL.coral, { at: [-0.3, -0.2, 0], rot: [0, 0, -0.3], glow: 2.4 });
  return {
    veta: vein(PIT.vein, 1.5), fisura: vein(PIT.gas, 1.4), grieta: crack.build(true),
    gas: new Geo().ico(0.34, 1, PIT.gas, { glow: 0.9 }).build(true),
    barril: keg.build(true),
    cable: new Geo().cyl(0.025, 0.025, 1, 5, PIT.rope, { at: [0, 0.5, 0] }).build(true),
    canto: new Geo().add(new DodecahedronGeometry(0.75, 0), PIT.rock, { vary: 0.2 }).build(true),
    cascote: new Geo().add(new DodecahedronGeometry(0.17, 0), PIT.rockWarm, { vary: 0.2 }).build(true),
    farol: lamp(false), aqui: lamp(true),
    polvo: new Geo().ico(0.5, 1, PIT.rockWarm).build(true),
    chispa: new Geo().ico(0.06, 0, PIT.oil, { glow: 2.6 }).build(true),
    brasa: new Geo().ico(0.035, 0, PIT.oil, { glow: 0.8 }).build(true),
    anillo: new Geo().torus(1, 0.03, 44, PIT.gas, { rot: [Math.PI / 2, 0, 0], glow: 1.4 }).build(true),
  };
}

/** Noche de monte, con estrellas; al final, amanece por el norte. */
function nightSky(): Mesh {
  const m = new ShaderMaterial({
    side: BackSide, depthWrite: false, uniforms: { ...fogUniforms },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `${ATMOSPHERE_GLSL}
varying vec3 vD;
float h(vec3 p){ return fract(sin(dot(p, vec3(41.3, 289.1, 97.7))) * 43758.5); }
void main(){
  vec3 d = normalize(vD);
  vec3 c = atmosphere(d);
  vec3 q = floor(d * 90.0);
  float dark = 1.0 - smoothstep(0.1, 0.5, dot(uFogFar, vec3(0.33)));
  float s = step(0.9935, h(q)) * smoothstep(0.75, 0.15, length(fract(d * 90.0) - 0.5) * 1.6);
  c += vec3(0.8, 0.86, 1.0) * s * smoothstep(0.1, 0.4, d.y) * dark;
  gl_FragColor = vec4(c, 1.0);
}`,
  });
  const sky = new Mesh(new SphereGeometry(1, 32, 20), m);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  return sky;
}
/** Agua negra: solo devuelve lo que brilla encima. */
function water(): Mesh {
  const m = new ShaderMaterial({
    uniforms: { ...fogUniforms, uTime: { value: 0 } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `${ATMOSPHERE_GLSL}
varying vec3 vW; uniform float uTime;
void main(){
  vec2 p = vW.xz;
  float t = uTime;
  float w = sin(p.x * 0.9 + sin(p.y * 0.7 + t * 0.5) * 1.6 + t * 0.4) * sin(p.y * 1.3 + sin(p.x * 0.5 - t * 0.3) * 1.4);
  vec3 v = vW - cameraPosition; float d = length(v);
  float graze = pow(1.0 - abs(v.y) / d, 3.0);
  vec3 c = vec3(0.004, 0.014, 0.018) + vec3(0.03, 0.2, 0.17) * smoothstep(0.72, 1.0, w) * (0.35 + graze) + vec3(0.01, 0.05, 0.05) * graze;
  float f = 1.0 - exp(-pow(d * uDensity, 1.5) * 1.6);
  gl_FragColor = vec4(mix(c, atmosphere(v / d), clamp(f, 0.0, 1.0)), 1.0);
}`,
  });
  const mesh = new Mesh(new PlaneGeometry(130, 76), m);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(-4, 3.4, -129);
  mesh.onBeforeRender = () => void (m.uniforms['uTime']!.value = performance.now() / 1000);
  return mesh;
}
