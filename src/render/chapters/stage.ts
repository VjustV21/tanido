import { BoxGeometry, Color, DirectionalLight, Euler, Group, HemisphereLight, Matrix4, Mesh, PointLight, Quaternion, Vector3, type BufferGeometry, type MeshStandardMaterial, type Object3D } from 'three';
import type { Vec3 } from '../../core/math';
import type { SimEvent } from '../../sim/events';
import type { LevelDef, Mover, RegionDef } from '../../sim/level/types';
import { moverAt } from '../../sim/region';
import type { Simulation } from '../../sim/sim';
import { Batches, type Flash } from '../batch';
import { disposeScene } from '../dispose';
import { Geo } from '../geo';
import { fogUniforms } from '../materials';
import { followSun, type Stage } from '../scenery';
import type { WorldLook } from '../world/looks';
import { worldMaterial } from '../world/material';

export const c = (hex: string): Color => new Color(hex);
const CELL = 36;
/** Aire de un sitio: horizonte, arriba y abajo, y el resplandor del fondo. */
export interface Air { far: Color; low: Color; glow: Color }
export interface Climate {
  look: WorldLook;
  density: number;
  rim: Color;
  hemi: readonly [sky: number, ground: number, power: number];
  sun: readonly [tone: number, power: number];
  fill: readonly [tone: number, power: number];
  /** Contorno de la obra. */
  edge?: number;
  /** Luces de punto que se reparten las fuentes más cercanas. */
  lamps?: number;
}
/** Una fuente de luz del decorado. `flick`, cuánto tiembla. */
export interface Glow extends Vec3 { tone: Color; power: number; dist: number; flick?: number; on?: () => number }

/** Mota suelta: `k` pieza, `g` gravedad, `s` tamaño. `fade`: se deshace en vez de encoger. */
export interface Mote<B> { k: B; p: Vector3; v: Vector3; t: number; life: number; s: number; g: number; spin: number; fade: boolean }

/** Lo que comparten los decorados de los capítulos: luces, niebla, piezas móviles y bártulos por lotes. */
export abstract class ChapterStage<B extends string> implements Stage {
  readonly sun: DirectionalLight;
  protected readonly root = new Group();
  protected readonly hemi: HemisphereLight;
  protected readonly fill: DirectionalLight;
  protected readonly wear: MeshStandardMaterial;
  protected readonly movers: Mesh[] = [];
  protected parts!: Batches<B>;
  protected readonly glows: Glow[] = [];
  private readonly specks: Mote<B>[] = [];
  private readonly lamps: PointLight[];
  private readonly cells = new Map<string, Geo>();
  private readonly prior = { far: fogUniforms.uFogFar.value.clone(), low: fogUniforms.uFogLow.value.clone(), glow: fogUniforms.uFogGlow.value.clone(), rim: fogUniforms.uRim.value.clone(), density: fogUniforms.uDensity.value };
  protected readonly m = new Matrix4();
  protected readonly q = new Quaternion();
  protected readonly e = new Euler();
  protected readonly v = new Vector3();
  protected readonly s = new Vector3();
  protected readonly flash: Flash = { r: 0, g: 0, b: 0, boost: 0 };

  constructor(parent: Object3D, protected readonly level: LevelDef, protected readonly def: RegionDef, protected readonly climate: Climate) {
    const { root } = this;
    parent.add(root);
    fogUniforms.uDensity.value = climate.density;
    fogUniforms.uRim.value.copy(climate.rim);
    this.wear = worldMaterial(climate.look, { rim: climate.edge ?? 0.05 });
    this.hemi = new HemisphereLight(...climate.hemi);
    this.sun = new DirectionalLight(...climate.sun);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const cam = this.sun.shadow.camera;
    cam.left = cam.bottom = -20;
    cam.right = cam.top = 20;
    cam.near = 1;
    cam.far = 70;
    this.sun.shadow.bias = -0.0012;
    this.sun.shadow.normalBias = 0.07;
    this.fill = new DirectionalLight(...climate.fill);
    this.lamps = Array.from({ length: climate.lamps ?? 0 }, () => new PointLight(0xffffff, 0, 10, 1.6));
    root.add(this.hemi, this.sun, this.sun.target, this.fill, this.fill.target, ...this.lamps);
  }

  /** Obra fija, por celdas: lo que no se ve no se dibuja. */
  protected cell(x: number, z: number): Geo {
    const key = `${Math.round(x / CELL)},${Math.round(z / CELL)}`;
    return this.cells.get(key) ?? (this.cells.set(key, new Geo()), this.cells.get(key)!);
  }
  protected mesh(g: Geo | BufferGeometry, mat: MeshStandardMaterial = this.wear): Mesh {
    const m = new Mesh(g instanceof Geo ? g.build(true) : g, mat);
    m.castShadow = m.receiveShadow = true;
    this.root.add(m);
    return m;
  }
  /** Cierra la obra: mallas, piezas móviles y bártulos. */
  protected finish(bits: Record<B, BufferGeometry>, mover: (d: Mover, g: Geo) => void, cap = 90): void {
    for (const g of this.cells.values()) this.mesh(g);
    for (const d of this.def.movers) {
      const g = new Geo();
      mover(d, g);
      this.movers.push(this.mesh(g));
    }
    this.parts = new Batches(this.root, bits, worldMaterial(this.climate.look, { instanced: true, rim: 0.15, local: true, dissolve: true }), cap);
  }

  protected air(a: Air, b: Air = a, k = 0): void {
    const u = fogUniforms;
    u.uFogFar.value.copy(a.far).lerp(b.far, k);
    u.uFogLow.value.copy(a.low).lerp(b.low, k);
    u.uFogGlow.value.copy(a.glow).lerp(b.glow, k);
  }
  /** Suelta una mota desde un sitio, hacia donde sea o en su rumbo. */
  protected puff(k: B, at: Vec3, speed: number, o: { g?: number; life?: number; s?: number; up?: number; fade?: boolean; dir?: Vec3; spread?: number } = {}): void {
    if (this.specks.length > 260) return;
    const a = Math.random() * Math.PI * 2;
    const r = (o.spread ?? 0.3) * Math.random();
    const v = o.dir ? new Vector3(o.dir.x, o.dir.y, o.dir.z).multiplyScalar(speed) : new Vector3(Math.sin(a) * speed, (o.up ?? 0.6) * speed * (0.5 + Math.random()), Math.cos(a) * speed);
    this.specks.push({ k, p: new Vector3(at.x + Math.cos(a) * r, at.y, at.z + Math.sin(a) * r), v, t: 0, life: (o.life ?? 1) * (0.7 + Math.random() * 0.6), s: (o.s ?? 1) * (0.6 + Math.random() * 0.8), g: o.g ?? 9, spin: (Math.random() - 0.5) * 9, fade: o.fade ?? false });
  }
  private drift(dt: number): void {
    for (let i = this.specks.length - 1; i >= 0; i--) {
      const o = this.specks[i]!;
      o.t += dt;
      if (o.t > o.life) {
        this.specks.splice(i, 1);
        continue;
      }
      o.v.y -= o.g * dt;
      if (o.fade) o.v.multiplyScalar(Math.exp(-dt * 2));
      o.p.addScaledVector(o.v, dt);
      const f = o.t / o.life;
      this.put(o.k, o.p.x, o.p.y, o.p.z, o.t * o.spin, o.t * o.spin * 0.7, 0, o.fade ? o.s * (0.5 + f) : o.g ? o.s * (1 - f * 0.7) : o.s * Math.sin(f * Math.PI), o.fade ? -Math.min(0.99, 0.3 + f * 0.7) : 0);
    }
  }
  protected put(k: B, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s: number | readonly [number, number, number] = 1, boost = 0): void {
    this.flash.boost = boost;
    this.parts.push(k, this.m.compose(this.v.set(x, y, z), this.q.setFromEuler(this.e.set(rx, ry, rz, 'YXZ')), typeof s === 'number' ? this.s.setScalar(s) : this.s.set(...s)), this.flash);
  }

  onEvent(_e: SimEvent): void {}
  update(focus: Vector3, now: number, sim: Simulation, alpha: number, dt: number): void {
    const run = sim.region;
    if (!run) return;
    followSun(this.sun, focus);
    this.fill.position.set(focus.x + 14, focus.y + 9, focus.z - 16);
    this.fill.target.position.copy(focus);
    this.fill.target.updateMatrixWorld();
    for (const [i, mesh] of this.movers.entries()) {
      const s = run.movers[i]!;
      const k = s.prev + (s.k - s.prev) * alpha;
      const at = moverAt(s, k);
      mesh.position.set(at.x, at.y, at.z);
      mesh.visible = Math.abs(at.z - focus.z) < 90;
      this.pose(s.def, mesh, k, now, sim);
    }
    this.share(focus, now);
    this.draw(focus, now, sim, alpha, dt);
    this.drift(dt);
    this.parts.flush();
  }
  /** Las luces de punto van a las fuentes que más se notan desde aquí. */
  private share(focus: Vector3, now: number): void {
    if (!this.lamps.length) return;
    const near = this.glows
      .map((g) => ({ g, d: Math.hypot(g.x - focus.x, g.y - focus.y, g.z - focus.z) - g.dist }))
      .filter((o) => o.d < 16)
      .sort((a, b) => a.d - b.d);
    for (const [i, l] of this.lamps.entries()) {
      const o = near[i];
      if (!o) {
        l.intensity = 0;
        continue;
      }
      const { g, d } = o;
      l.position.set(g.x, g.y, g.z);
      l.color.copy(g.tone);
      l.distance = g.dist;
      l.intensity = g.power * (g.on?.() ?? 1) * Math.min(1, (16 - d) / 6) * (1 - (g.flick ?? 0) * (0.5 + 0.5 * Math.sin(now * 13 + g.x * 3) * Math.sin(now * 7.3 + g.z)));
    }
  }
  /** Cómo se mueve una pieza, además de lo que diga la simulación. */
  protected pose(_d: Mover, _mesh: Mesh, _k: number, _now: number, _sim: Simulation): void {}
  protected abstract draw(focus: Vector3, now: number, sim: Simulation, alpha: number, dt: number): void;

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

const hash = (x: number, y: number, z: number): number => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
/** Bloque de roca picada: caras rotas en planos, siempre hacia dentro de su caja. `flat` deja lisa la de arriba. */
export function crag(w: number, h: number, d: number, seed: number, o: { step?: number; rough?: number; flat?: boolean } = {}): BufferGeometry {
  const step = o.step ?? 1.5;
  const n = (l: number): number => Math.max(1, Math.min(26, Math.round(l / step)));
  const g = new BoxGeometry(w, h, d, n(w), n(h), n(d));
  const p = g.getAttribute('position');
  const rough = Math.min(o.rough ?? 0.5, Math.min(w, h, d) * 0.42);
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const r = (k: number): number => hash(Math.round(x * 50) + seed * 13 + k, Math.round(y * 50) - k * 7, Math.round(z * 50) + k * 3);
    const top = y > h / 2 - 0.01;
    // Cada vértice se mete un poco hacia el centro del bloque.
    const inX = Math.abs(x) > w / 2 - 0.01 ? -Math.sign(x) * r(1) * rough : (r(1) - 0.5) * step * 0.4;
    const inZ = Math.abs(z) > d / 2 - 0.01 ? -Math.sign(z) * r(2) * rough : (r(2) - 0.5) * step * 0.4;
    const inY = top ? (o.flat ? -r(3) * 0.05 : -r(3) * rough) : y < -h / 2 + 0.01 ? 0 : (r(3) - 0.5) * step * 0.4;
    p.setXYZ(i, x + (top && o.flat ? inX * 0.4 : inX), y + inY, z + (top && o.flat ? inZ * 0.4 : inZ));
  }
  return g;
}
