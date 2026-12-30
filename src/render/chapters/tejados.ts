import { BackSide, Color, DirectionalLight, Euler, Group, HemisphereLight, Matrix4, Mesh, Quaternion, ShaderMaterial, SphereGeometry, Vector3, type MeshStandardMaterial, type Object3D } from 'three';
import { clamp, damp, wrapAngle, yawTo, type Vec3 } from '../../core/math';
import { Rng } from '../../core/rng';
import type { SimEvent } from '../../sim/events';
import type { BoxSolid, LevelDef, RegionDef } from '../../sim/level/types';
import { STALLS } from '../../sim/level/tejados';
import { HEARD, moverAt } from '../../sim/region';
import type { Simulation } from '../../sim/sim';
import { YARN_R } from '../../sim/yarn';
import { yarnGeo } from './yarn';
import { Batches, type Flash } from '../batch';
import { CAT_SIZE, CatTroupe, STAND, type CatPose } from '../characters/mario/catTroupe';
import { disposeScene } from '../dispose';
import { Geo, builtOf } from '../geo';
import { ATMOSPHERE_GLSL, fogUniforms } from '../materials';
import { PAL } from '../palette';
import { followSun, type Stage } from '../scenery';
import { VILLAGE } from '../world/looks';
import { worldMaterial } from '../world/material';

const c = (hex: string): Color => new Color(hex);
/** Cal, barro cocido, añil de contraventana y ropa tendida. Nada de esto sale en el resto del juego. */
const TOWN = {
  lime: c('#efe3cf'), limeWarm: c('#ecd3b0'), limeBlue: c('#c5dbe0'), limeRose: c('#e8b9a0'), plinth: c('#b98d68'),
  tile: c('#c4582c'), tileDark: c('#a13f22'), tileLight: c('#dc7a43'), floor: c('#d3a273'), floorDark: c('#ad6f49'),
  shutter: c('#1f6f94'), shutterDark: c('#184f70'), plank: c('#9a6a42'), rope: c('#cbb07c'), leaf: c('#3f7f42'), flower: c('#e2385c'), glass: c('#24404f'),
  red: c('#d2433b'), yellow: c('#f0b53a'), white: c('#f6efe2'), fish: c('#8fb3c4'), yarn: c('#d93a4e'), yarnDark: c('#a4243c'), hill: c('#8fae7c'), hillFar: c('#7fb0b4'), brass: c('#c8913f'),
};
builtOf('stone', TOWN.lime, TOWN.limeWarm, TOWN.limeBlue, TOWN.limeRose, TOWN.plinth, TOWN.tile, TOWN.tileDark, TOWN.tileLight, TOWN.floor, TOWN.floorDark);
builtOf('wood', TOWN.plank, TOWN.shutter, TOWN.shutterDark);
builtOf('bronze', TOWN.brass);
const WALLS = [TOWN.lime, TOWN.lime, TOWN.limeWarm, TOWN.limeBlue, TOWN.limeRose];
const TILES = [TOWN.tile, TOWN.tile, TOWN.tileDark, TOWN.tileLight];
const CELL = 36;
/** Hasta dónde bajan las casas: más abajo, la calima. */
const STREET = -26;
const AIR = { far: c('#cfe6de'), low: c('#2f9fc0'), glow: c('#ffdf9e').multiplyScalar(0.55) };
/** Con la Marquesa enfadada, el cielo se pone de atardecer. */
const DUSK = { far: c('#f0b487'), low: c('#4a6fa8'), glow: c('#ff8a4a').multiplyScalar(0.8) };
const SUN = { day: c('#fff0d2'), dusk: c('#ffc083') };

type Bit = 'hoja' | 'huella' | 'encendida' | 'onda' | 'ovillo' | 'lazo' | 'cartel' | 'punto' | 'aqui' | 'zeta' | 'pelusa';
interface Puff { p: Vector3; v: Vector3; t: number; s: number }

/** Un pueblo de tejados a las cuatro de la tarde. Se parece a La Caída lo que una terraza a una fundición. */
export class TejadosScenery implements Stage {
  readonly sun: DirectionalLight;
  private readonly root = new Group();
  private readonly fill: DirectionalLight;
  private readonly hemi: HemisphereLight;
  private readonly sky: Mesh;
  private readonly far: Mesh;
  private readonly movers: Mesh[] = [];
  private readonly parts: Batches<Bit>;
  private readonly cats: CatTroupe;
  private readonly wear: MeshStandardMaterial;
  /** Cuánto se ha abierto cada trampilla y cuántas huellas lleva encendidas. */
  private readonly flaps: { swing: number; full: number; no: number }[];
  private readonly puffs: Puff[] = [];
  private dusk = 0;
  /** Segundos desde que se rindió; -1, aún no. */
  private calm = -1;
  private readonly prior = { far: fogUniforms.uFogFar.value.clone(), low: fogUniforms.uFogLow.value.clone(), glow: fogUniforms.uFogGlow.value.clone(), rim: fogUniforms.uRim.value.clone(), density: fogUniforms.uDensity.value };
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly e = new Euler();
  private readonly v = new Vector3();
  private readonly one = new Vector3();
  private readonly flash: Flash = { r: 0, g: 0, b: 0, boost: 0 };
  /** Los de la colección: dónde se tumba cada uno. */
  private readonly court: { at: Vec3; yaw: number; coat: number; nap: boolean }[];

  constructor(parent: Object3D, level: LevelDef, private readonly def: RegionDef, sim: Simulation) {
    const { root } = this;
    parent.add(root);
    fogUniforms.uDensity.value = 0.0062;
    fogUniforms.uRim.value.set(0.5, 0.46, 0.36);
    const rng = new Rng(404);
    this.wear = worldMaterial(VILLAGE, { rim: 0.04 });

    const cells = new Map<string, Geo>();
    const cell = (x: number, z: number): Geo => {
      const key = `${Math.round(x / CELL)},${Math.round(z / CELL)}`;
      return cells.get(key) ?? (cells.set(key, new Geo()), cells.get(key)!);
    };
    for (const s of level.solids) if (s.kind === 'box' && !s.bare) this.solid(cell(s.c[0], s.c[2]), s, rng);
    this.town(cell, level, rng);
    for (const g of def.gateras ?? []) this.hole(cell(g.x, g.z), g);
    for (const p of def.props) if (p.kind === 'tendedero') laundry(cell(p.x, p.z), p.x, p.y, p.z, p.yaw, rng);
    for (const a of level.anchors ?? []) vane(cell(a.x, a.z), a);
    this.market(cell);
    this.palace(cell(0, -262), rng);
    for (const g of cells.values()) this.mesh(g);

    for (const d of def.movers) {
      const g = new Geo();
      const [hx, hy, hz] = d.solid.h;
      if (d.look === 'portillo') {
        g.box(hx * 2, hy * 2, hz * 1.4, TOWN.shutter, { vary: 0.08 });
        const n = Math.round(hx * 3);
        for (let i = 0; i <= n; i++) g.box(0.08, hy * 2, hz * 2, TOWN.shutterDark, { at: [-hx + (i * hx * 2) / n, 0, 0], vary: 0.1 });
        for (const y of [-0.6, 0.6]) g.box(hx * 2, 0.2, hz * 2.3, TOWN.brass, { at: [0, y * hy, 0] });
        for (const s of [-1, 1]) paw(g, [0, 0.1, s * (hz + 0.06)], 0.75, TOWN.yellow, s > 0 ? 0 : Math.PI);
      } else if (d.look === 'tablon') {
        const n = Math.round((hz * 2) / 0.42);
        for (let i = 0; i < n; i++) g.box(hx * 2 * rng.range(0.94, 1.05), 0.12, 0.36, TOWN.plank, { at: [rng.range(-0.05, 0.05), hy - 0.06, -hz + ((i + 0.5) * hz * 2) / n], rot: [0, rng.range(-0.03, 0.03), 0], vary: 0.25 });
        for (const s of [-1, 1]) g.box(0.16, 0.2, hz * 2, TOWN.plank, { at: [s * hx * 0.8, hy - 0.22, 0], vary: 0.2 });
      } else {
        // Toldo de rayas, tieso como una bandeja.
        const n = 6;
        for (let i = 0; i < n; i++) g.box((hx * 2) / n, 0.07, hz * 2, i % 2 ? TOWN.white : TOWN.red, { at: [-hx + ((i + 0.5) * hx * 2) / n, hy - 0.035, 0], vary: 0.05 });
        for (let i = 0; i < n; i++) g.cyl(hx / n, hx / n, 0.07, 10, i % 2 ? TOWN.white : TOWN.red, { at: [-hx + ((i + 0.5) * hx * 2) / n, hy - 0.06, hz], rot: [Math.PI / 2, 0, 0] });
        for (const s of [-1, 1]) g.box(hx * 2 + 1.4, 0.09, 0.09, TOWN.brass, { at: [0.7, hy - 0.16, s * hz * 0.86] });
      }
      this.movers.push(this.mesh(g));
    }

    const h = new Geo();
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const r = rng.range(210, 270);
      h.ico(rng.range(38, 66), 2, i % 2 ? TOWN.hill : TOWN.hillFar, { at: [Math.sin(a) * r, -52, Math.cos(a) * r], scale: [1.5, rng.range(0.7, 1.05), 1], rot: [0, a, 0], vary: 0.1 });
    }
    this.far = new Mesh(h.build(true), worldMaterial(VILLAGE, { rim: 0.02, haze: 0.62 }));
    this.far.frustumCulled = false;
    this.sky = daySky();
    root.add(this.far, this.sky);

    this.cats = new CatTroupe(root);
    this.parts = new Batches(root, bits(), worldMaterial(VILLAGE, { instanced: true, rim: 0.15, local: true, dissolve: true }), 90);
    this.flaps = (def.gateras ?? []).map(() => ({ swing: 0, full: 0, no: 0 }));

    this.hemi = new HemisphereLight(0xbfe6ff, 0xd79b6a, 1.15);
    this.sun = new DirectionalLight(0xffffff, 2.5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const cam = this.sun.shadow.camera;
    cam.left = cam.bottom = -20;
    cam.right = cam.top = 20;
    cam.near = 1;
    cam.far = 70;
    this.sun.shadow.bias = -0.0012;
    this.sun.shadow.normalBias = 0.07;
    this.fill = new DirectionalLight(0x9fd0ff, 0.5);
    root.add(this.hemi, this.sun, this.sun.target, this.fill, this.fill.target);

    const z = def.boss.zones[0]!;
    this.court = Array.from({ length: 13 }, (_, i) => {
      const a = -2.2 + (i / 12) * 4.4 + Math.PI;
      const r = 15.4 + (i % 3) * 0.5;
      return { at: { x: z.x + Math.sin(a) * r, y: z.y, z: z.z + Math.cos(a) * r }, yaw: a + Math.PI, coat: 1 + (i % 3), nap: i % 2 === 0 };
    });
    if (sim.region!.progress.done) this.calm = 99;
  }

  private mesh(g: Geo): Mesh {
    const m = new Mesh(g.build(true), this.wear);
    m.castShadow = m.receiveShadow = true;
    this.root.add(m);
    return m;
  }

  /** Una casa, vista por donde se pisa. */
  private solid(g: Geo, s: BoxSolid, rng: Rng): void {
    const [x, y, z] = s.c;
    const [hx, hy, hz] = s.h;
    const top = y + hy;
    if (s.surface === 'muro') return this.wallBlock(g, s, rng);
    const wall = rng.pick(WALLS);
    house(g, x, top - 0.34, z, hx - 0.35, hz - 0.35, wall, rng);
    if (s.surface === 'teja') {
      g.box(hx * 2, 0.24, hz * 2, TOWN.tileDark, { at: [x, top - 0.26, z], vary: 0.1 });
      tiles(g, x, top, z, hx, hz, rng);
      return;
    }
    // Azotea de baldosa, con su pretil bajo.
    g.box(hx * 2, 0.3, hz * 2, TOWN.plinth, { at: [x, top - 0.18, z], vary: 0.06 });
    const n = [Math.round(hx / 0.75), Math.round(hz / 0.75)] as const;
    const [w, d] = [(hx * 2) / n[0], (hz * 2) / n[1]];
    for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) g.box(w - 0.05, 0.06, d - 0.05, (i + j) % 2 ? TOWN.floor : TOWN.floorDark, { at: [x - hx + (i + 0.5) * w, top - 0.03, z - hz + (j + 0.5) * d], vary: 0.12 });
    for (const k of [-1, 1]) {
      g.box(0.3, 0.42, hz * 2, TOWN.lime, { at: [x + k * (hx - 0.15), top + 0.05, z], vary: 0.05 });
      for (let i = -1; i <= 1; i++) pot(g, x + k * (hx - 0.15), top + 0.26, z + i * hz * 0.62, rng);
    }
  }

  private wallBlock(g: Geo, s: BoxSolid, rng: Rng): void {
    const [x, y, z] = s.c;
    const [hx, hy, hz] = s.h;
    const slim = hx < 1 && hz < 1;
    const tint = slim ? TOWN.limeWarm : rng.pick(WALLS);
    g.box(hx * 2, hy * 2, hz * 2, tint, { at: [x, y, z], vary: 0.05 });
    // Remate de tejas y zócalo.
    g.box(hx * 2 + 0.4, 0.16, hz * 2 + 0.4, TOWN.tileDark, { at: [x, y + hy + 0.05, z], vary: 0.1 });
    tiles(g, x, y + hy + 0.3, z, hx + 0.2, hz + 0.2, rng);
    if (hy > 1.6) g.box(hx * 2 + 0.06, 0.5, hz * 2 + 0.06, TOWN.plinth, { at: [x, y - hy + 0.25, z], vary: 0.08 });
    if (slim) return void g.box(hx * 2 + 0.3, 0.3, hz * 2 + 0.3, TOWN.lime, { at: [x, y + hy - 0.4, z] });
    if (hx > 3 && hy > 3) for (let i = -1; i <= 1; i += 2) for (const f of [-1, 1]) opening(g, x + i * hx * 0.45, y + hy * 0.38, z + f * hz, f > 0 ? 0 : Math.PI, rng);
    else if (hz > 5) for (let i = -2; i <= 2; i++) for (let j = 0; j < 3; j++) opening(g, x - hx, y - hy + 10.5 + j * 4.2, z + i * hz * 0.38, -Math.PI / 2, rng);
  }

  /** El resto del pueblo: casas con su tejado a dos aguas, más bajas que por donde se anda. */
  private town(cell: (x: number, z: number) => Geo, level: LevelDef, rng: Rng): void {
    const busy = (x: number, z: number, w: number, d: number): boolean => level.solids.some((s) => s.kind === 'box' && Math.abs(s.c[0] - x) < s.h[0] + w + 1.5 && Math.abs(s.c[2] - z) < s.h[2] + d + 1.5);
    /** Lo que hay por donde pasa el camino a esa altura del pueblo. */
    const level_ = (z: number): number => {
      let [best, top] = [1e9, 0];
      for (const q of level.solids) if (q.kind === 'box' && q.surface !== 'muro' && Math.abs(q.c[2] - z) < best) [best, top] = [Math.abs(q.c[2] - z), q.c[1] + q.h[1]];
      return top;
    };
    for (let z = 24; z > -285; z -= 11.5) for (let x = -78; x <= 78; x += 12.5) {
      const [px, pz] = [x + rng.range(-2.4, 2.4), z + rng.range(-2, 2)];
      const [w, d] = [rng.range(3.4, 5.2), rng.range(3.2, 4.8)];
      if (busy(px, pz, w, d) || (Math.abs(px) < 20 && pz < -248)) continue;
      const away = Math.abs(px);
      // Junto al camino, por debajo; lejos, el pueblo sube por la ladera.
      const top = level_(pz) - (away < 30 ? rng.range(5, 9.5) : rng.range(1, 7) - (away - 30) * 0.2);
      cottage(cell(px, pz), px, top, pz, w, d, away < 48, rng);
    }
    // Ropa tendida de casa a casa.
    for (let i = 0; i < 9; i++) {
      const z = -30 - i * 24;
      const s = i % 2 ? 1 : -1;
      laundry(cell(s * 18, z), s * (17 + (i % 3) * 2), level_(z) + 0.6, z, i, rng);
    }
  }

  /** Marco azul, repisa y una huella por gato que hace falta. */
  private hole(g: Geo, h: NonNullable<RegionDef['gateras']>[number]): void {
    const [s, k] = [Math.sin(h.yaw), Math.cos(h.yaw)];
    const at = (x: number, y: number, z: number): [number, number, number] => [h.x + x * k + z * s, h.y + y, h.z - x * s + z * k];
    const rot = [0, h.yaw, 0] as const;
    // Las que no tienen casa detrás van en un cuarto de contadores.
    g.box(1.7, 1.62, 0.8, TOWN.limeWarm, { at: at(0, 0.76, -0.42), rot, vary: 0.05 });
    g.box(2, 0.14, 1.15, TOWN.tileDark, { at: at(0, 1.63, -0.38), rot, vary: 0.1 });
    for (const x of [-0.62, 0.62]) g.box(0.2, 1.05, 0.2, TOWN.shutter, { at: at(x, 0.5, 0.02), rot, vary: 0.1 });
    g.box(1.44, 0.2, 0.2, TOWN.shutter, { at: at(0, 1.08, 0.02), rot, vary: 0.1 });
    g.box(1.06, 1, 0.06, PAL.abyss, { at: at(0, 0.5, -0.02), rot });
    if (!h.drop) return;
    // La cesta de la lana, arriba de su torre.
    const { x, y, z } = h.drop;
    const d = 2.2 / (Math.hypot(h.x - x, h.z - z) || 1);
    g.box(0.18, 0.18, 3, TOWN.plank, { at: [x + (h.x - x) * d * 0.4, y + 1.35, z + (h.z - z) * d * 0.4], rot: [0, Math.atan2(h.x - x, h.z - z), 0] });
    g.torus(1.02, 0.09, 16, TOWN.rope, { at: [x, y + 0.7, z], rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 4; i++) g.box(0.05, 0.9, 0.05, TOWN.rope, { at: [x + Math.sin(i * 1.57) * 0.8, y + 1.05, z + Math.cos(i * 1.57) * 0.8], rot: [Math.cos(i * 1.57) * -0.5, 0, Math.sin(i * 1.57) * 0.5] });
  }

  /** Puestos de sardinas, con su toldo, y farolillos. */
  private market(cell: (x: number, z: number) => Geo): void {
    const rng = new Rng(9);
    for (const [x, z, side] of STALLS) {
      const g = cell(x, z);
      g.box(1.5, 0.9, 3.2, TOWN.plank, { at: [x, 13.05, z], vary: 0.2 });
      g.box(1.2, 0.16, 2.9, TOWN.white, { at: [x - side * 0.1, 13.56, z], rot: [0, 0, side * 0.12] });
      for (let i = 0; i < 14; i++) g.ico(0.13, 1, TOWN.fish, { at: [x - side * (0.1 + (i % 2) * 0.42) + side * 0.2, 13.7, z - 1.25 + (i >> 1) * 0.41], scale: [2, 0.55, 0.8], rot: [0, rng.range(-0.3, 0.3), side * 0.12], vary: 0.2 });
      for (const k of [-1, 1]) g.box(0.1, 2.9, 0.1, TOWN.plank, { at: [x - side * 0.7, 14.05, z + k * 1.55] });
      for (let i = 0; i < 6; i++) g.box(1.9, 0.07, 0.56, i % 2 ? TOWN.white : side > 0 ? TOWN.red : TOWN.yellow, { at: [x - side * 0.1, 15.5, z - 1.4 + i * 0.56], rot: [0, 0, side * 0.26] });
    }
    // Banderines de lado a lado.
    for (const z of [-170, -176, -182]) {
      const g = cell(0, z);
      for (let i = 0; i <= 26; i++) {
        const k = i / 26;
        g.cone(0.24, 0.5, 3, [TOWN.red, TOWN.yellow, TOWN.shutter, TOWN.white][i % 4]!, { at: [-13.6 + k * 27.2, 17.8 - Math.sin(k * Math.PI) * 1.5, z], rot: [Math.PI, 0, 0], scale: [1, 1, 0.2] });
      }
      g.box(27.4, 0.03, 0.03, TOWN.rope, { at: [0, 16.9, z] });
    }
  }

  /** El palacio: visto desde el tejado, la fachada tiene cara de gata. */
  private palace(g: Geo, rng: Rng): void {
    const z = -264;
    g.box(46, 46, 8, TOWN.lime, { at: [0, 6, z], vary: 0.03 });
    for (const s of [-1, 1]) {
      // Orejas.
      g.cone(9, 15, 4, TOWN.tile, { at: [s * 14.5, 36, z], rot: [0, Math.PI / 4, 0], scale: [1, 1, 0.42], vary: 0.12 });
      g.cone(5, 8.6, 4, TOWN.limeRose, { at: [s * 14.5, 33.4, z + 3.1], rot: [0, Math.PI / 4, 0], scale: [1, 1, 0.12] });
      // Ojos: dos rosetones.
      g.cyl(4.4, 4.4, 0.7, 22, TOWN.brass, { at: [s * 10, 24, z + 4], rot: [Math.PI / 2, 0, 0], vary: 0.1 });
      g.cyl(3.7, 3.7, 0.9, 22, TOWN.yellow, { at: [s * 10, 24, z + 4.05], rot: [Math.PI / 2, 0, 0], glow: 0.35 });
      g.box(1.3, 6.4, 0.3, TOWN.glass, { at: [s * 10, 24, z + 4.6] });
      for (let i = -1; i <= 1; i++) g.box(9, 0.28, 0.28, TOWN.brass, { at: [s * 14, 17 + i * 1.7, z + 4.5], rot: [0, 0, s * i * 0.16] });
      g.cyl(2.6, 3, 34, 10, TOWN.limeWarm, { at: [s * 24, 8, z + 3], vary: 0.05 });
      g.cone(3.8, 6, 10, TOWN.tile, { at: [s * 24, 28, z + 3], vary: 0.15 });
    }
    g.cone(1.7, 1.9, 4, TOWN.limeRose, { at: [0, 18.6, z + 4.3], rot: [Math.PI, Math.PI / 4, 0], scale: [1.2, 1, 0.5] });
    g.box(9.4, 1.1, 1, TOWN.tileDark, { at: [0, 29.4, z], vary: 0.1 });
    for (let i = 0; i < 6; i++) opening(g, -9 + i * 3.6, 12.5, z + 4, 0, rng);
    // Dibujo de la solería: un ovillo del que tira una hebra.
    const [x0, y, z0] = [0, 16.012, -240];
    for (const [r, w] of [[13.6, 0.18], [13, 0.07], [4.6, 0.16]] as const) g.torus(r, w, 44, TOWN.shutter, { at: [x0, y - w * 0.8, z0], rot: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 5; i++) g.torus(4.4 - i * 0.5, 0.1, 30, TOWN.yarn, { at: [x0 + (i % 2) * 0.3, y - 0.07, z0 + (i % 3) * 0.25], rot: [Math.PI / 2, 0, 0], scale: [1, 0.75 + i * 0.04, 1] });
    for (let i = 0; i < 12; i++) paw(g, [x0 + Math.sin(i * 0.5236) * 9, y + 0.01, z0 + Math.cos(i * 0.5236) * 9], 1.2, TOWN.shutter, i * 0.5236, true);
  }

  onEvent(e: SimEvent): void {
    if (e.type === 'gatera') {
      const i = this.def.gateras!.findIndex((g) => g.id === e.id);
      const f = this.flaps[i]!;
      if (e.what === 'entra') f.swing = 1;
      if (e.what === 'no') f.no = 1;
      if (e.what === 'vacía' || e.what === 'sueño') f.swing = Math.max(f.swing, 0.6);
    }
    if (e.type === 'yarn' && e.what !== 'bota') for (let i = 0; i < 12; i++) this.fluff(e.pos, e.what === 'fin' ? 4 : 2);
    if (e.type === 'belly') for (let i = 0; i < 16; i++) this.fluff(e.pos, 5);
    if (e.type === 'finale') this.calm = 0;
  }
  private fluff(at: Vec3, speed: number): void {
    if (this.puffs.length > 60) this.puffs.shift();
    this.puffs.push({ p: new Vector3(at.x, at.y + 0.5, at.z), v: new Vector3((Math.random() - 0.5) * 2, Math.random() + 0.3, (Math.random() - 0.5) * 2).multiplyScalar(speed), t: 0, s: 0.5 + Math.random() });
  }

  private put(k: Bit, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s = 1, f?: Flash): void {
    this.parts.push(k, this.m.compose(this.v.set(x, y, z), this.q.setFromEuler(this.e.set(rx, ry, rz, 'YXZ')), this.one.setScalar(s)), f);
  }

  update(focus: Vector3, now: number, sim: Simulation, alpha: number, dt: number): void {
    const run = sim.region;
    if (!run) return;
    followSun(this.sun, focus);
    this.fill.position.set(focus.x + 14, focus.y + 9, focus.z - 16);
    this.fill.target.position.copy(focus);
    this.fill.target.updateMatrixWorld();
    this.far.position.set(focus.x * 0.8, 0, focus.z * 0.8 - 30);

    if (this.calm >= 0) this.calm += dt;
    const angry = run.boss.active && run.boss.phase >= 2 ? 1 : this.calm >= 0 ? 0.62 : 0;
    this.dusk = damp(this.dusk, angry, 0.7, dt);
    const u = fogUniforms;
    u.uFogFar.value.copy(AIR.far).lerp(DUSK.far, this.dusk);
    u.uFogLow.value.copy(AIR.low).lerp(DUSK.low, this.dusk);
    u.uFogGlow.value.copy(AIR.glow).lerp(DUSK.glow, this.dusk);
    this.sun.color.copy(SUN.day).lerp(SUN.dusk, this.dusk);
    this.hemi.intensity = 1.15 - this.dusk * 0.3;
    (this.sky.material as ShaderMaterial).uniforms['uTime']!.value = now;

    for (const [i, mesh] of this.movers.entries()) {
      const s = run.movers[i]!;
      const k = s.prev + (s.k - s.prev) * alpha;
      const at = moverAt(s, k);
      mesh.position.set(at.x, at.y, at.z);
      // Recogidos se quedan tras su fachada; lo hundido no se ve.
      mesh.visible = s.def.look !== 'portillo' || k > 0.02;
      const g = run.gateras.find((o) => o.def.moves.includes(s.def.id));
      const tired = g && g.until > sim.tick && g.until - sim.tick < 108;
      mesh.rotation.z = tired ? Math.sin(now * 31 + i) * 0.012 : 0;
    }

    this.holes(run, sim, focus, now, dt);
    this.trail(run, now, alpha);
    this.guests(run, focus, now);
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i]!;
      p.t += dt;
      if (p.t > 1.1) {
        this.puffs.splice(i, 1);
        continue;
      }
      p.v.multiplyScalar(Math.exp(-dt * 2.4));
      p.v.y -= dt * 0.9;
      p.p.addScaledVector(p.v, dt);
      this.put('pelusa', p.p.x, p.p.y, p.p.z, p.t * 3, p.t * 4, 0, p.s * (1 - p.t / 1.1));
    }
    for (const k of this.def.checkpoints) if (Math.abs(k.z - focus.z) < 60) this.put(k.id === run.progress.checkpoint ? 'aqui' : 'punto', k.x, k.y - 0.05, k.z);
    for (const k of this.def.echoes) if (k.id.startsWith('cartel') && Math.abs(k.z - focus.z) < 60) this.put('cartel', k.x, k.y - 0.05, k.z, 0, k.x > 0 ? -0.5 : 0.5);
    this.parts.flush();
    this.cats.flush();
  }

  private holes(run: NonNullable<Simulation['region']>, sim: Simulation, focus: Vector3, now: number, dt: number): void {
    for (const [i, g] of run.gateras.entries()) {
      const f = this.flaps[i]!;
      const { def } = g;
      f.swing = damp(f.swing, 0, 3, dt);
      f.no = damp(f.no, 0, 5, dt);
      const done = run.progress.rung.includes(def.id);
      const full = done || g.until > sim.tick;
      f.full = damp(f.full, full ? 1 : 0, 9, dt);
      if (Math.abs(def.z - focus.z) > 70) continue;
      const [s, k] = [Math.sin(def.yaw), Math.cos(def.yaw)];
      const [x, z] = [def.x + s * 0.06, def.z + k * 0.06];
      const wait = !full && !g.body.immune;
      this.put('hoja', x, def.y + 0.96, z, Math.sin(now * 13) * 0.9 * f.swing + 0.02, def.yaw, Math.sin(now * 40) * 0.12 * f.no);
      // Huellas: una por gato que falta. Se encienden según entran.
      for (let n = 0; n < def.need; n++) {
        const o = (n - (def.need - 1) / 2) * 0.44;
        const on = full || n < g.cats.length;
        this.flash.boost = on ? 0.4 + (full && !done && def.hold && g.until - sim.tick < 108 ? Math.sin(now * 22) * 0.7 : 0) : 0;
        const beat = wait && !on ? 1 + Math.max(0, Math.sin(now * 3.4 - n * 0.5)) * 0.13 : 1;
        this.put(on ? 'encendida' : 'huella', x + o * k + s * 0.12, def.y + 1.98, z - o * s + k * 0.12, 0, def.yaw, 0, beat * (g.body.immune && !full ? 0.6 : 1), this.flash);
      }
      if (def.drop && !g.body.immune) this.put('ovillo', def.drop.x, def.drop.y + 0.75 + Math.sin(now * 1.3 + i) * 0.04, def.drop.z, 0, now * 0.2, 0, YARN_R * 0.96);
      // Dentro, dos ojos. Y si se duermen, la zeta.
      if (g.cats.length && full && !done && !def.drop) for (let n = 0; n < 2; n++) {
        const t = (now * 0.7 + n * 0.5) % 1;
        if (g.until - sim.tick < 150) this.put('zeta', def.x + s * 0.4 + Math.sin(t * 5) * 0.15, def.y + 2.3 + t * 1.3, def.z + k * 0.4, 0, def.yaw, 0.2, 0.6 + t * 0.7);
      }
    }
  }

  /** Chupito: en su sitio, o yéndose al siguiente por los tejados. */
  private trail(run: NonNullable<Simulation['region']>, now: number, alpha: number): void {
    const { cat } = run;
    if (!cat) return;
    const spots = this.def.trail!.spots;
    const to = spots[cat.i]!;
    const from = spots[Math.max(0, cat.i - 1)]!;
    const size = CAT_SIZE * 1.25;
    const at = new Vector3(to.x, to.y - 0.05, to.z);
    let [yaw, o]: [number, CatPose] = [to.yaw, sitting(now, 0)];
    if (cat.k < 1) {
      const k = clamp(cat.k + alpha / 54, 0, 1);
      const far = Math.hypot(to.x - from.x, to.z - from.z);
      at.set(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k + Math.sin(k * Math.PI) * Math.min(4, far * 0.16), from.z + (to.z - from.z) * k);
      yaw = yawTo(from, to);
      o = { ...STAND, pitch: (0.5 - k) * 0.9, long: 1.15, legs: [1.3, 1.1, -1.1, -1.3], tail: 0.4, curl: 0.1 };
    } else {
      const p = run.sim.player.pos;
      yaw = this.calm >= 0 ? to.yaw : yawTo(to, p);
      if (this.calm >= 0) {
        // Al final baja de donde estaba y se tumba con ella.
        const e = run.boss.enemy;
        if (e) {
          const k = clamp(this.calm - 1.5, 0, 1);
          const a = e.yaw + 1.15;
          at.lerp(new Vector3(e.pos.x + Math.sin(a) * 2.3, e.pos.y, e.pos.z + Math.cos(a) * 2.3), k * k * (3 - 2 * k));
          at.y += Math.sin(k * Math.PI) * 1.4;
          yaw = a + Math.PI;
          if (this.calm > 3) o = napping(now, 3);
        }
      }
    }
    this.cats.draw(0, at, yaw, size, cat.heard > HEARD - 30 && !cat.other ? { ...o, nod: -0.45 } : o);
    this.put('lazo', at.x + Math.sin(yaw) * 0.2 * size, at.y + (o.lift + 0.24) * size, at.z + Math.cos(yaw) * 0.2 * size, 0.3, yaw, 0, size);
    // El maullido se ve: tres ondas desde quien maúlla.
    if (cat.heard > 0) for (let n = 0; n < 3; n++) {
      const t = (HEARD - cat.heard) / 60 - n * 0.22;
      if (t < 0 || t > 1.1) continue;
      this.flash.boost = 0.5 - t * 0.9;
      const p = run.sim.player.pos;
      this.put('onda', cat.at.x, cat.at.y + 0.8, cat.at.z, 0, yawTo(cat.at, p), 0, 0.5 + t * (cat.other ? 2 : 4.2), this.flash);
    }
  }

  /** Los otros: el que no es, los de la colección y los tumbados al sol. */
  private guests(run: NonNullable<Simulation['region']>, focus: Vector3, now: number): void {
    const p = run.sim.player.pos;
    for (const [i, o] of this.def.trail!.others.entries()) if (Math.abs(o.z - focus.z) < 60) this.cats.draw(i ? 1 : 3, this.v.set(o.x, o.y, o.z), yawTo(o, p), CAT_SIZE * 1.15, sitting(now, i + 2));
    if (focus.z > -190) return;
    const e = run.boss.enemy;
    const come = this.calm < 0 || !e ? 0 : clamp((this.calm - 1.2) / 2.2, 0, 1);
    for (const [i, g] of this.court.entries()) {
      const k = come * come * (3 - 2 * come);
      const at = new Vector3(g.at.x, g.at.y, g.at.z);
      let yaw = g.yaw;
      if (k > 0 && e) {
        const a = e.yaw + Math.PI + (i - 6) * 0.42;
        at.lerp(new Vector3(e.pos.x + Math.sin(a) * (3.1 + (i % 2) * 0.8), e.pos.y, e.pos.z + Math.cos(a) * (3.1 + (i % 2) * 0.8)), k);
        yaw = k < 1 ? yawTo(g.at, at) : a + Math.PI + Math.sin(i * 7) * 0.7;
      }
      const run_ = k > 0 && k < 1;
      const w = now * 22 + i;
      this.cats.draw(g.coat, at, yaw, CAT_SIZE, run_ ? { ...STAND, legs: [Math.sin(w), Math.sin(w - 0.5), Math.sin(w + 2.3), Math.sin(w + 1.9)], tail: 1.2 } : g.nap || k === 1 ? napping(now, i) : { ...sitting(now, i), look: clamp(wrapAngle(yawTo(at, p) - yaw), -0.9, 0.9) });
    }
  }

  dispose(): void {
    disposeScene(this.root);
    this.root.removeFromParent();
    const u = fogUniforms;
    u.uFogFar.value.copy(this.prior.far);
    u.uFogLow.value.copy(this.prior.low);
    u.uFogGlow.value.copy(this.prior.glow);
    u.uRim.value.copy(this.prior.rim);
    u.uDensity.value = this.prior.density;
  }
}

/** Sentado, con la cola a compás. */
const sitting = (now: number, i: number): CatPose => ({ ...STAND, pitch: 0.62, lift: -0.012, legs: [-0.55, -0.55, 0.75, 0.75], nod: 0.35, look: Math.sin(now * 0.7 + i * 2) * 0.25, tail: 0.1, curl: 0.35, wag: Math.sin(now * 2 + i) * 0.3 });
/** Hecho un pan. */
const napping = (now: number, i: number): CatPose => ({ ...STAND, lift: -0.085 + Math.sin(now * 1.7 + i) * 0.004, legs: [1.45, 1.45, 1.4, 1.4], nod: -0.25, look: 0.25, tail: -0.05, curl: 0.12, wag: 0.55, lids: 1 });

/** Filas de teja curva, algo desiguales. Los canales quedan por debajo de donde se pisa. */
function tiles(g: Geo, x: number, top: number, z: number, hx: number, hz: number, rng: Rng): void {
  const n = Math.max(2, Math.round((hx * 2) / 0.46));
  const w = (hx * 2) / n;
  const rows = Math.max(1, Math.round((hz * 2) / 1.05));
  const d = (hz * 2) / rows;
  for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) {
    g.cyl(w * 0.47, w * 0.53, d * 1.04, 6, rng.pick(TILES), { at: [x - hx + (i + 0.5) * w, top - w * 0.44, z - hz + (j + 0.5) * d], rot: [Math.PI / 2 + 0.02, 0, 0], vary: 0.16 });
  }
}
/** Cuerpo de casa hasta la calle, con ventanas en las cuatro caras. */
function house(g: Geo, x: number, top: number, z: number, hx: number, hz: number, wall: Color, rng: Rng): void {
  const h = top - STREET;
  g.box(hx * 2, h, hz * 2, wall, { at: [x, STREET + h / 2, z], vary: 0.04 });
  for (let y = top - 2.3; y > STREET + 6 && y > top - 14; y -= 3.6) {
    for (const f of [-1, 1]) {
      for (let i = -hx + 1.8; i < hx - 1; i += 3.1) if (rng.next() < 0.7) opening(g, x + i, y, z + f * hz, f > 0 ? 0 : Math.PI, rng);
      for (let i = -hz + 1.8; i < hz - 1; i += 3.1) if (rng.next() < 0.7) opening(g, x + f * hx, y, z + i, (f * Math.PI) / 2, rng);
    }
  }
}
/** Ventana con contraventanas y, a veces, geranios. */
function opening(g: Geo, x: number, y: number, z: number, yaw: number, rng: Rng): void {
  const [s, k] = [Math.sin(yaw), Math.cos(yaw)];
  const at = (a: number, b: number, d: number): [number, number, number] => [x + a * k + d * s, y + b, z - a * s + d * k];
  const rot = [0, yaw, 0] as const;
  g.box(0.86, 1.3, 0.08, TOWN.glass, { at: at(0, 0, 0.02), rot });
  const open = rng.next() < 0.6;
  for (const a of [-1, 1]) g.box(0.46, 1.36, 0.07, TOWN.shutter, { at: at(a * (open ? 0.68 : 0.22), 0, 0.09), rot, vary: 0.16 });
  g.box(1.1, 0.1, 0.3, TOWN.plinth, { at: at(0, -0.72, 0.12), rot });
  if (rng.next() < 0.4) for (let i = -1; i <= 1; i++) g.ico(0.2, 0, i ? TOWN.leaf : TOWN.flower, { at: at(i * 0.28, -0.5, 0.22), vary: 0.3 });
}
function pot(g: Geo, x: number, y: number, z: number, rng: Rng): void {
  g.cyl(0.2, 0.14, 0.32, 8, TOWN.tile, { at: [x, y + 0.14, z], vary: 0.1 });
  for (let i = 0; i < 4; i++) g.ico(0.17, 0, i % 2 ? TOWN.leaf : TOWN.flower, { at: [x + rng.range(-0.13, 0.13), y + rng.range(0.36, 0.6), z + rng.range(-0.13, 0.13)], vary: 0.25 });
}
/** Casa del montón, con tejado a dos aguas. */
function cottage(g: Geo, x: number, top: number, z: number, w: number, d: number, near: boolean, rng: Rng): void {
  const wall = rng.pick(WALLS);
  if (near) house(g, x, top, z, w, d, wall, rng);
  else g.box(w * 2, top - STREET, d * 2, wall, { at: [x, (top + STREET) / 2, z], vary: 0.05 });
  const rise = rng.range(0.38, 0.55);
  const slope = Math.hypot(w + 0.4, (w + 0.4) * rise);
  const tilt = Math.atan(rise);
  for (const s of [-1, 1]) {
    g.box(slope, 0.2, d * 2 + 0.7, rng.pick(TILES), { at: [x + (s * (w + 0.4)) / 2, top + ((w + 0.4) * rise) / 2, z], rot: [0, 0, -s * tilt], vary: 0.14 });
    if (near) for (let j = 0; j < 8; j++) g.cyl(0.13, 0.13, slope, 5, rng.pick(TILES), { at: [x + (s * (w + 0.4)) / 2, top + ((w + 0.4) * rise) / 2 + 0.12, z - d + 0.1 + (j * (d * 2 - 0.2)) / 7], rot: [0, 0, Math.PI / 2 - s * tilt], vary: 0.14 });
    // El hastial.
    g.cone(w * 1.02, w * rise, 4, wall, { at: [x, top + (w * rise) / 2, z + s * (d - 0.12)], rot: [0, Math.PI / 4, 0], scale: [1.41, 1, 0.04] });
  }
  if (rng.next() < 0.6) g.box(0.8, 1.7, 0.8, TOWN.lime, { at: [x + w * 0.45, top + w * rise * 0.7 + 0.4, z + rng.range(-d, d) * 0.5], vary: 0.06 });
}
/** Cuerda de lado a lado con ropa de colores. */
function laundry(g: Geo, x: number, y: number, z: number, seed: number, rng: Rng): void {
  const tones = [TOWN.white, TOWN.red, TOWN.yellow, TOWN.fish, TOWN.limeRose, TOWN.shutter];
  const lift = y + 2.6;
  for (const s of [-1, 1]) g.box(0.1, 2.8, 0.1, TOWN.plank, { at: [x + s * 2.7, y + 1.35, z] });
  g.box(5.4, 0.03, 0.03, TOWN.rope, { at: [x, lift, z] });
  for (let i = -2.2; i < 2.3; i += rng.range(0.75, 1)) {
    const h = rng.range(0.7, 1.35);
    g.box(rng.range(0.5, 0.72), h, 0.035, tones[Math.abs(Math.round(i * 3 + seed)) % 6]!, { at: [x + i, lift - h / 2, z + 0.05], rot: [rng.range(-0.12, 0.2), 0, rng.range(-0.04, 0.04)], vary: 0.06 });
  }
}
/** Torre con una veleta en forma de gato, de la que cuelga la argolla. */
function vane(g: Geo, a: Vec3): void {
  const x = a.x + 6.2;
  g.box(3, 46, 3, TOWN.lime, { at: [x, a.y - 22.4, a.z], vary: 0.05 });
  g.cone(2.7, 3, 4, TOWN.tile, { at: [x, a.y + 2.1, a.z], rot: [0, Math.PI / 4, 0], vary: 0.14 });
  g.box(6.6, 0.16, 0.16, TOWN.brass, { at: [x - 3.2, a.y + 0.95, a.z] });
  g.cyl(0.06, 0.06, 3, 6, TOWN.brass, { at: [x, a.y + 4.4, a.z] });
  // El gato de chapa, de perfil.
  for (const [dx, dy, w, h, r] of [[0, 0, 1.5, 0.62, 0], [-0.86, 0.42, 0.62, 0.56, 0], [-1.04, 0.78, 0.2, 0.3, 0.2], [-0.68, 0.78, 0.2, 0.3, -0.2], [-0.5, -0.5, 0.16, 0.6, 0], [0.5, -0.5, 0.16, 0.6, 0], [0.98, 0.42, 0.14, 0.95, -0.4]] as const) g.box(w, h, 0.08, TOWN.brass, { at: [x + dx, a.y + 6.5 + dy, a.z], rot: [0, 0, r] });
  g.torus(0.55, 0.1, 14, TOWN.brass, { at: [a.x, a.y, a.z] });
  g.torus(0.36, 0.05, 14, TOWN.yellow, { at: [a.x, a.y, a.z], glow: 1.5 });
  g.box(0.05, 0.5, 0.05, TOWN.rope, { at: [a.x, a.y + 0.75, a.z] });
}
/** Huella de gato: almohadilla y cuatro dedos. */
function paw(g: Geo, at: readonly [number, number, number], size: number, tone: Color, yaw: number, flat = false, glow = 0): void {
  const [s, k] = [Math.sin(yaw), Math.cos(yaw)];
  for (const [x, y, r] of [[0, -0.1, 0.24], [-0.3, 0.14, 0.11], [-0.11, 0.3, 0.12], [0.11, 0.3, 0.12], [0.3, 0.14, 0.11]] as const) {
    const [u, w] = [x * size, y * size];
    g.cyl(r * size, r * size, 0.05, 10, tone, flat
      ? { at: [at[0] + u * k + w * s, at[1], at[2] - u * s + w * k], scale: [1, 0.4, 1], glow }
      : { at: [at[0] + u * k, at[1] + w, at[2] - u * s], rot: [Math.PI / 2, 0, -yaw], glow });
  }
}
function bits(): Record<Bit, ReturnType<Geo['build']>> {
  const print = (tone: Color, glow: number) => {
    const g = new Geo();
    paw(g, [0, 0, 0], 0.62, tone, 0, false, glow);
    return g.build(true);
  };
  const mat = (tone: Color, glow: number) => {
    const g = new Geo().cyl(1.05, 1.15, 0.1, 20, TOWN.red, { at: [0, 0.06, 0] }).cyl(0.86, 0.9, 0.05, 20, TOWN.white, { at: [0, 0.12, 0] });
    paw(g, [0, 0.16, 0], 1.15, tone, Math.PI, true, glow);
    return g.build(true);
  };
  return {
    // Gira por arriba, como la de una puerta de cocina.
    hoja: new Geo().box(1, 0.9, 0.05, TOWN.brass, { at: [0, -0.47, 0], vary: 0.08 }).box(0.5, 0.05, 0.08, TOWN.shutterDark, { at: [0, -0.75, 0.03] }).build(true),
    huella: print(TOWN.shutterDark, 0),
    encendida: print(TOWN.yellow, 1.25),
    onda: new Geo().torus(1, 0.028, 34, TOWN.yellow, { glow: 1.2 }).build(true),
    ovillo: yarnGeo(),
    lazo: new Geo().torus(0.052, 0.013, 14, TOWN.red, { rot: [Math.PI / 2 - 0.9, 0, 0] }).ico(0.018, 1, TOWN.yellow, { at: [0, -0.03, 0.045], glow: 0.5 }).build(true),
    cartel: new Geo().box(0.1, 1.7, 0.1, TOWN.plank, { at: [0, 0.85, -0.06] }).box(1, 1.2, 0.05, TOWN.white, { at: [0, 1.55, 0] }).box(0.62, 0.5, 0.03, TOWN.limeBlue, { at: [0, 1.62, 0.03] }).ico(0.16, 1, TOWN.tile, { at: [0, 1.58, 0.05], scale: [1, 1, 0.2] }).cone(0.07, 0.12, 3, TOWN.tile, { at: [-0.1, 1.76, 0.05], scale: [1, 1, 0.3] }).cone(0.07, 0.12, 3, TOWN.tile, { at: [0.1, 1.76, 0.05], scale: [1, 1, 0.3] }).box(0.7, 0.09, 0.03, TOWN.red, { at: [0, 2, 0.03] }).box(0.6, 0.05, 0.03, TOWN.glass, { at: [0, 1.2, 0.03] }).box(0.44, 0.05, 0.03, TOWN.glass, { at: [0, 1.08, 0.03] }).build(true),
    punto: mat(TOWN.shutter, 0),
    aqui: mat(TOWN.yellow, 1.2),
    zeta: new Geo().box(0.3, 0.06, 0.05, TOWN.white, { at: [0, 0.16, 0], glow: 0.8 }).box(0.3, 0.06, 0.05, TOWN.white, { at: [0, -0.16, 0], glow: 0.8 }).box(0.42, 0.06, 0.05, TOWN.white, { rot: [0, 0, 0.85], glow: 0.8 }).build(true),
    pelusa: new Geo().ico(0.09, 1, TOWN.yarn).build(true),
  };
}

/** Cielo de siesta: el mismo aire que la niebla, un sol redondo y nubes que casi no se mueven. */
function daySky(): Mesh {
  const m = new ShaderMaterial({
    side: BackSide, depthWrite: false,
    uniforms: { ...fogUniforms, uTime: { value: 0 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `${ATMOSPHERE_GLSL}
varying vec3 vD; uniform float uTime;
float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + 1.0), f.x), f.y); }
void main(){
  vec3 d = normalize(vD);
  vec3 c = atmosphere(d);
  if (d.y > 0.02) {
    vec2 p = d.xz / (d.y + 0.22) * 1.7 + uTime * 0.006;
    float k = n(p) * 0.55 + n(p * 2.3 + 4.0) * 0.28 + n(p * 5.1) * 0.17;
    float cloud = smoothstep(0.56, 0.74, k) * smoothstep(0.02, 0.2, d.y);
    c = mix(c, vec3(1.0, 0.95, 0.86) * (0.86 + 0.14 * smoothstep(0.6, 0.85, k)), cloud * 0.85);
  }
  vec3 s = normalize(vec3(-13.0, 28.0, 9.0));
  float g = max(dot(d, s), 0.0);
  c += vec3(1.0, 0.86, 0.55) * (pow(g, 900.0) * 2.4 + pow(g, 24.0) * 0.25);
  gl_FragColor = vec4(c, 1.0);
}`,
  });
  const sky = new Mesh(new SphereGeometry(1, 32, 20), m);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  return sky;
}
