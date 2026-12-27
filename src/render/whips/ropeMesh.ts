import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Matrix4, Mesh, Vector3, type Object3D } from 'three';
import { clamp } from '../../core/math';
import { stylized } from '../materials';
import { PAL } from '../palette';
import { ROPE_RADIUS, type Lash } from './lash';

const SIDES = 6;
/** La última columna repite la primera: sin ella el dibujo de la trenza daría marcha atrás. */
const COLS = SIDES + 1;
const RINGS = 420;
/** Vueltas del rollo lleno. */
export const TURNS = 7;
const PER_TURN = 12;

const fract = (x: number): number => x - Math.floor(x);

/**
 * Una sola malla para las dos cuerdas: rollo, tramo hasta la mano y látigo son el mismo tubo, así que
 * nunca hay una cuerda de más ni un corte entre partes. La trenza va por metros desde la punta.
 */
export class RopeMesh {
  private readonly geo = new BufferGeometry();
  private readonly pos = new Float32Array(RINGS * COLS * 3);
  private readonly nor = new Float32Array(RINGS * COLS * 3);
  private readonly col = new Float32Array(RINGS * COLS * 3);
  private readonly glow = new Float32Array(RINGS * COLS);
  /** Metros desde la punta y vuelta alrededor del tubo. */
  private readonly weave = new Float32Array(RINGS * COLS * 2);
  private readonly idx = new Uint16Array(RINGS * SIDES * 6);
  private rings = 0;
  private tris = 0;
  /** Camino que se está trazando. */
  private readonly path = Array.from({ length: 260 }, () => new Vector3());
  private n = 0;
  private lashFrom = 0;
  private readonly t = new Vector3();
  private readonly u = new Vector3();
  private readonly w = new Vector3();
  private readonly c = new Vector3();

  constructor(scene: Object3D) {
    const dyn = (a: Float32Array, n: number): BufferAttribute => new BufferAttribute(a, n).setUsage(DynamicDrawUsage);
    this.geo.setAttribute('position', dyn(this.pos, 3));
    this.geo.setAttribute('normal', dyn(this.nor, 3));
    this.geo.setAttribute('color', dyn(this.col, 3));
    this.geo.setAttribute('glow', dyn(this.glow, 1));
    this.geo.setAttribute('weave', dyn(this.weave, 2));
    this.geo.setIndex(new BufferAttribute(this.idx, 1).setUsage(DynamicDrawUsage));
    const mesh = new Mesh(this.geo, stylized({ instanced: false, rim: 0.7, braid: true, near: [1.2, 3.6] }));
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  begin(): void {
    this.rings = this.tris = 0;
  }
  start(): void {
    this.n = 0;
  }
  to(p: Vector3): void {
    // Dos puntos pegados tuercen el tubo.
    if (this.n > 0 && this.path[this.n - 1]!.distanceToSquared(p) < 1e-6) return;
    if (this.n < this.path.length) this.path[this.n++]!.copy(p);
  }

  /** Rollo colgado: `m` lleva del enganche al mundo (+Y arriba, +Z delante, +X hacia fuera). */
  coil(m: Matrix4, turns: number, out: Vector3): void {
    const total = Math.max(0, turns);
    const steps = Math.ceil(total * PER_TURN);
    if (steps > 0) this.to(this.c.set(0, 0, 0).applyMatrix4(m));
    for (let i = steps; i >= 0; i--) {
      const turn = (i / Math.max(1, steps)) * total;
      coilPoint(turn, Math.min(1, total * 2), this.c);
      this.to(this.c.applyMatrix4(m));
    }
    out.copy(this.c);
  }

  /** Curva suave por los nudos del látigo. */
  lash(l: Lash): void {
    const sub = l.length < 0.6 ? 2 : 3;
    this.lashFrom = this.n;
    for (let i = 0; i < l.m; i++) {
      const a = l.p[Math.max(0, i - 1)]!;
      const b = l.p[i]!;
      const c = l.p[i + 1]!;
      const d = l.p[Math.min(l.m, i + 2)]!;
      for (let k = 0; k < sub; k++) {
        const t = k / sub;
        const t2 = t * t;
        const t3 = t2 * t;
        this.c.set(0, 0, 0)
          .addScaledVector(a, -0.5 * t3 + t2 - 0.5 * t)
          .addScaledVector(b, 1.5 * t3 - 2.5 * t2 + 1)
          .addScaledVector(c, -1.5 * t3 + 2 * t2 + 0.5 * t)
          .addScaledVector(d, 0.5 * t3 - 0.5 * t2);
        this.to(this.c);
      }
    }
    this.to(l.tip);
  }

  /** Cierra el tubo trazado. `heat` enciende el hilo de cobre, más hacia la punta. */
  end(heat: number): void {
    const { path, n, t, u, w } = this;
    if (n < 2 || this.rings + n > RINGS) return;
    let s = 0;
    for (let i = 1; i < n; i++) s += path[i]!.distanceTo(path[i - 1]!);
    const base = PAL.straw;
    u.set(0.31, 0.2, 0.93);
    for (let i = 0; i < n; i++) {
      const p = path[i]!;
      if (i > 0) s -= p.distanceTo(path[i - 1]!);
      t.subVectors(path[Math.min(n - 1, i + 1)]!, path[Math.max(0, i - 1)]!).normalize();
      // Transporte paralelo: el tubo gira lo justo para seguir la curva.
      u.addScaledVector(t, -u.dot(t));
      if (u.lengthSq() < 1e-6) u.set(t.y, t.z, t.x).addScaledVector(t, -(t.y * t.x + t.z * t.y + t.x * t.z));
      u.normalize();
      w.crossVectors(t, u);
      const taper = clamp(s / 3.2, 0, 1);
      const r = ROPE_RADIUS * (0.46 + 0.54 * Math.sqrt(taper));
      const g = 0.16 + (i >= this.lashFrom ? (0.14 + heat * 0.5) * (1 - taper * 0.75) : 0);
      for (let k = 0; k < COLS; k++) {
        const a = (k / SIDES) * Math.PI * 2;
        const x = Math.cos(a);
        const y = Math.sin(a);
        const v = (this.rings * COLS + k) * 3;
        const nx = u.x * x + w.x * y;
        const ny = u.y * x + w.y * y;
        const nz = u.z * x + w.z * y;
        this.pos[v] = p.x + nx * r;
        this.pos[v + 1] = p.y + ny * r;
        this.pos[v + 2] = p.z + nz * r;
        this.nor[v] = nx;
        this.nor[v + 1] = ny;
        this.nor[v + 2] = nz;
        this.col[v] = base.r;
        this.col[v + 1] = base.g;
        this.col[v + 2] = base.b;
        this.glow[v / 3] = g;
        this.weave[(v / 3) * 2] = s;
        this.weave[(v / 3) * 2 + 1] = k / SIDES;
      }
      if (i > 0) {
        const a = (this.rings - 1) * COLS;
        const b = this.rings * COLS;
        for (let k = 0; k < SIDES; k++) {
          const j = k + 1;
          this.idx.set([a + k, a + j, b + k, a + j, b + j, b + k], this.tris);
          this.tris += 6;
        }
      }
      this.rings++;
    }
  }

  flush(): void {
    this.geo.setDrawRange(0, this.tris);
    for (const k of ['position', 'normal', 'color', 'glow', 'weave']) this.geo.getAttribute(k).needsUpdate = true;
    this.geo.getIndex()!.needsUpdate = true;
  }
}

/**
 * Punto del rollo a `turn` vueltas de la salida. Cada vuelta va por su carril y con su holgura: un
 * mazo de cuerda, no un muelle. `open` 0..1 encoge la última vuelta hasta el enganche.
 */
export function coilPoint(turn: number, open: number, out: Vector3): Vector3 {
  const lane = turn * 0.29;
  const tri = Math.abs(fract(lane) * 2 - 1);
  const layer = Math.floor(lane) % 2;
  const k = Math.floor(turn);
  const f = turn - k;
  const loose = (i: number): number => (fract(Math.sin(i * 12.9 + 3.1) * 437.6) - 0.5) * 0.034;
  const jit = loose(k) + (loose(k + 1) - loose(k)) * f;
  // Sale por abajo y un poco hacia delante.
  const a = -1.25 + turn * Math.PI * 2;
  const ry = 0.125 + layer * 0.02 + jit;
  const rz = 0.092 + layer * 0.02 + jit * 0.8;
  return out.set(0.018 + (tri - 0.5) * 0.082, -0.145 + Math.sin(a) * ry, Math.cos(a) * rz).multiplyScalar(open);
}
