import { Box3, BoxGeometry, BufferAttribute, Color, Euler, InstancedMesh, Matrix4, Quaternion, Vector3, type BufferGeometry, type Material, type Object3D } from 'three';
import { Rng } from '../../core/rng';
import type { BoxSolid, CylinderSolid } from '../../sim/level/types';
import type { Geo } from '../geo';
import { PAL } from '../palette';
import { bronze, drum, rock, ruin, wedge } from './generators';
import { LAYER, type Layer, type WorldLook } from './looks';

const TILE = 2.4;
const COURSE = 1.2;
const VARIANTS = 3;
type Piece = 'tile' | 'block' | 'rock' | 'bronze';
/** De lejos, piezas sin rebajes. */
export const FAR = 30;
type Clear = (x: number, y: number, z: number) => boolean;

/** Viste sólidos con piezas instanciadas. Solo dibujo: nunca sale del sólido más que unos centímetros. */
export class WorldKit {
  private readonly rng: Rng;
  private readonly shapes: Record<Piece, BufferGeometry[]>;
  private readonly far = new Map<BufferGeometry, BufferGeometry | null>();
  private readonly meshes: { mesh: InstancedMesh; near: BufferGeometry; far: BufferGeometry | null }[] = [];
  private readonly bounds = new Box3();
  private put = new Map<BufferGeometry, { m: Matrix4; c: Color }[]>();

  constructor(private readonly look: WorldLook) {
    const rng = (this.rng = new Rng(look.seed));
    const { bevel, damage } = look.shape;
    const make = (layer: Layer, f: () => BufferGeometry): BufferGeometry[] => Array.from({ length: VARIANTS }, () => dress(f(), LAYER[layer]));
    this.shapes = {
      tile: make('stone', () => ruin(rng, [TILE, 0.3, TILE], bevel, damage)),
      block: make('stone', () => ruin(rng, [TILE, COURSE, 0.5], bevel, damage)),
      rock: make('stone', () => rock(rng, bevel)),
      bronze: make('bronze', () => bronze(rng, bevel, damage)),
    };
    const low = { tile: dress(new BoxGeometry(TILE, 0.3, TILE).toNonIndexed(), LAYER.stone), block: dress(new BoxGeometry(TILE, COURSE, 0.5).toNonIndexed(), LAYER.stone), rock: dress(ruin(rng, [1.7, 1.3, 1.7], 0.6, 1), LAYER.stone), bronze: null };
    for (const k in low) for (const g of this.shapes[k as Piece]) this.far.set(g, low[k as Piece]);
  }

  private add(k: Piece, at: [number, number, number], rot: [number, number, number], scale: [number, number, number], c: Color, vary = 0.16): void {
    const g = this.rng.pick(this.shapes[k]);
    const list = this.put.get(g) ?? [];
    this.put.set(g, list);
    list.push({ m: new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...rot)), new Vector3(...scale)), c: c.clone().multiplyScalar(1 + this.rng.range(-vary, vary)) });
  }

  /** Lo mismo que harían las piezas sueltas, pero fundido en `g`: para lo que se mueve entero. */
  bake(g: Geo, f: () => void): void {
    const keep = this.put;
    this.put = new Map();
    f();
    for (const [shape, list] of this.put) for (const { m, c } of list) g.add(shape.clone().applyMatrix4(m), c, { vary: 0.02 });
    this.put = keep;
  }

  /** Suelo redondo: losas en cuña, por anillos. */
  disc(g: Geo, x: number, y: number, z: number, rings: readonly number[], count: (k: number) => number): void {
    const { rng, look: { shape } } = this;
    for (let k = 1; k < rings.length; k++) {
      const [r0, r1] = [rings[k - 1]!, rings[k]!];
      const n = count(k);
      const w = (r: number): number => Math.max(0.03, 2 * r * Math.tan(Math.PI / n) - 0.06);
      for (let i = 0; i < n; i++) {
        const a = ((i + (k % 2) * 0.5) / n) * Math.PI * 2;
        g.add(wedge(rng, w(r0), w(r1), 0.3, r1 - r0 - 0.06, shape.bevel, shape.damage * 0.5), PAL.stoneDark.clone().lerp(PAL.stone, rng.range(0.15, 0.85)), { at: [x + Math.sin(a) * r0, y - 0.15 - rng.range(0, 0.02), z + Math.cos(a) * r0], rot: [0, a, 0], vary: 0.03 });
      }
    }
  }

  /** Columna de tambores con anillo de bronce y remate partido. */
  pillar(g: Geo, { c: [x, y, z], r, hh }: CylinderSolid): void {
    const { rng, look: { shape } } = this;
    const n = Math.max(1, Math.round((hh * 2) / (r * 1.5)));
    const h = (hh * 2) / n;
    for (let i = 0; i < n; i++) g.add(drum(rng, r * rng.range(0.94, 1), h - 0.02, shape.bevel, shape.damage), PAL.stoneLight, { at: [x, y - hh + (i + 0.5) * h, z], rot: [0, rng.range(0, 6), 0], vary: 0.06 });
    if (hh <= 1) return;
    g.add(rock(rng, shape.bevel, 0.9), PAL.stoneLight, { at: [x + 0.1, y + hh + 0.1, z], scale: r * 0.75, vary: 0.08 });
    g.torus(r * 0.99, 0.09, 12, PAL.bronzeDark, { at: [x, y + hh * 0.62, z], rot: [Math.PI / 2, 0, 0], vary: 0.2 });
  }

  /** Suelo: tierra debajo, losas encima y roca colgando. */
  deck(g: Geo, { c: [cx, cy, cz], h: [hx, hy, hz] }: BoxSolid): void {
    const { rng } = this;
    const top = cy + hy;
    g.box(hx * 2, hy * 2 - 0.05, hz * 2, PAL.stoneDark, { at: [cx, cy - 0.025, cz], vary: 0.05 });
    const [nx, nz] = [hx, hz].map((v) => Math.max(1, Math.round((v * 2) / TILE))) as [number, number];
    const [w, d] = [(hx * 2) / nx, (hz * 2) / nz];
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const rim = i === 0 || j === 0 || i === nx - 1 || j === nz - 1;
      if (rng.next() < this.look.shape.damage * (rim ? 0.3 : 0.08)) continue;
      this.add('tile', [cx - hx + (i + 0.5) * w, top - 0.15 - rng.range(0, 0.02), cz - hz + (j + 0.5) * d], [0, rng.pick([0, 1, 2, 3]) * (Math.PI / 2), 0], [Math.min(w, d) / TILE, 1, Math.min(w, d) / TILE], PAL.stoneDark.clone().lerp(PAL.stone, rng.range(0.2, 0.9)), 0.08);
    }
    for (let i = Math.max(1, Math.round((hx * hz) / 16)); i--; ) {
      const r = Math.min(hx * 0.6, hz * 0.6, rng.range(2, 4.2));
      const tall = r * rng.range(1.2, 2);
      // La roca mide como mucho su escala: colgada así, solo muerde medio metro del bloque.
      this.add('rock', [cx + (hx - r) * rng.range(-1, 1), cy - hy + 0.5 - tall, cz + (hz - r) * rng.range(-1, 1)], [0, rng.range(0, 6), 0], [r, tall, r], PAL.indigoMid);
    }
  }

  /** Muro: hiladas de sillares a matajunta sobre el bloque, con huecos donde se cayeron. */
  wall(g: Geo, s: BoxSolid): void {
    const { rng } = this;
    const [hx, hy, hz] = s.h;
    const ry = s.ry ?? 0;
    const at = (x: number, y: number, z: number): [number, number, number] => [s.c[0] + x * Math.cos(ry) + z * Math.sin(ry), s.c[1] + y, s.c[2] - x * Math.sin(ry) + z * Math.cos(ry)];
    g.box(hx * 2, hy * 2, hz * 2, PAL.stoneDark, { at: [...s.c], rot: [0, ry, 0], vary: 0.05 });
    if (s.runnable) for (const y of [-hy * 0.1, hy * 0.18]) g.box(hx * 2 + 0.26, 0.09, hz * 2 + 0.26, PAL.coral, { at: at(0, y, 0), rot: [0, ry, 0], glow: 0.75 });
    // Los muros enormes, con sillares enormes: se leen mejor y cuestan un tercio.
    const big = hy > 6 ? 1.75 : 1;
    const rows = Math.max(1, Math.round((hy * 2) / COURSE / big));
    const h = (hy * 2) / rows;
    for (const [len, off, turn] of [[hx, hz, 0], [hx, hz, Math.PI], [hz, hx, Math.PI / 2], [hz, hx, -Math.PI / 2]] as const) for (let r = 0; r < rows; r++) {
      const last = r === rows - 1;
      let x = -len;
      while (x < len - 0.05) {
        let w = x === -len && r % 2 ? (TILE * big) / 2 : TILE * big * rng.range(0.75, 1.15);
        if (len - x - w < 0.7) w = len - x;
        const mid = x + w / 2;
        x += w;
        if (!last && rng.next() < this.look.shape.damage * 0.12) continue;
        const out = off - 0.25 + (last ? 0.13 : rng.range(0.03, 0.09));
        const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
        this.add('block', at(mid * cos + out * sin, -hy + (r + 0.5) * h, -mid * sin + out * cos), [0, ry + turn, 0], [w / TILE, h / COURSE, 1], last ? PAL.stoneLight : PAL.stone);
      }
    }
  }

  /** Derrubios al pie de los bordes: bajos, pegados al canto y lejos del camino. */
  litter({ c: [cx, cy, cz], h: [hx, hy, hz] }: BoxSolid, clear: Clear): void {
    const { rng, look: { density, shape } } = this;
    const y = cy + hy;
    const around = (n: number, inset: number, f: (x: number, z: number, yaw: number) => void): void => {
      for (let i = Math.round(n * (hx + hz) * 4); i--; ) {
        const [k, side, o] = [rng.range(-1, 1), rng.sign(), rng.range(0.15, inset)];
        const onX = rng.next() < hx / (hx + hz);
        const [x, z] = onX ? [cx + k * (hx - 0.6), cz + side * (hz - o)] : [cx + side * (hx - o), cz + k * (hz - 0.6)];
        if (clear(x, y, z)) f(x, z, onX ? (side > 0 ? Math.PI : 0) : -side * (Math.PI / 2));
      }
    };
    around(density.rocks, 0.9, (x, z) => {
      const r = rng.range(0.1, 0.36);
      this.add('rock', [x, y + r * 0.3, z], [rng.range(-0.3, 0.3), rng.range(0, 6), 0], [r, r, r * rng.range(0.8, 1.3)], PAL.stone);
    });
    around(density.ruins, 0.8, (x, z, yaw) => {
      const k = rng.range(0.24, 0.42);
      this.add('block', [x, y + k * 0.45, z], [rng.range(-0.5, 0.5) * shape.damage * 2, yaw + rng.range(-0.6, 0.6), rng.range(-0.25, 0.25)], [k, k * 0.9, k * 1.6], PAL.stoneLight);
    });
    around(density.bronze, 0.55, (x, z, yaw) => {
      const k = rng.range(0.5, 0.95);
      this.add('bronze', [x, y - 0.06, z], [-0.22, yaw + rng.range(-0.4, 0.4), rng.range(-0.3, 0.3)], [k, k, k], PAL.bronze);
    });
  }

  /** Una malla instanciada por variante. Solo proyecta sombra lo que sobresale: el bloque ya da la del muro. */
  mount(root: Object3D, mat: Material): void {
    for (const [g, list] of this.put) {
      const mesh = new InstancedMesh(g, mat, list.length);
      list.forEach(({ m, c }, i) => (mesh.setMatrixAt(i, m), mesh.setColorAt(i, c)));
      mesh.castShadow = this.shapes.rock.includes(g) || this.shapes.bronze.includes(g);
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      mesh.computeBoundingBox();
      this.bounds.union(mesh.boundingBox!);
      this.meshes.push({ mesh, near: g, far: this.far.get(g) ?? null });
      root.add(mesh);
    }
  }
  /** Detalle según lo lejos que quede la zona. */
  focus(at: Vector3): void {
    const away = this.bounds.distanceToPoint(at) > FAR;
    for (const { mesh, near, far } of this.meshes) {
      mesh.visible = !away || far !== null;
      mesh.geometry = away && far ? far : near;
    }
  }
  dispose(): void {
    for (const [a, b] of this.far) (a.dispose(), b?.dispose());
  }
}

/** Color blanco (lo pone la instancia), sin brillo y con su capa. */
function dress(g: BufferGeometry, layer: number): BufferGeometry {
  const n = g.getAttribute('position').count;
  g.setAttribute('color', new BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  g.setAttribute('glow', new BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('kind', new BufferAttribute(new Float32Array(n).fill(layer), 1));
  return g;
}
