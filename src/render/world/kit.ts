import { BufferAttribute, Color, Euler, InstancedMesh, Matrix4, Quaternion, Vector3, type BufferGeometry, type Material, type Object3D } from 'three';
import { Rng } from '../../core/rng';
import type { BoxSolid } from '../../sim/level/types';
import type { Geo } from '../geo';
import { PAL } from '../palette';
import { bronze, rock, ruin } from './generators';
import { LAYER, type Layer, type WorldLook } from './looks';

const TILE = 2.4;
const COURSE = 1.2;
const VARIANTS = 3;
type Piece = 'tile' | 'block' | 'rock' | 'bronze';
type Clear = (x: number, y: number, z: number) => boolean;

/** Viste sólidos con piezas instanciadas. Solo dibujo: nunca sale del sólido más que unos centímetros. */
export class WorldKit {
  private readonly rng: Rng;
  private readonly shapes: Record<Piece, BufferGeometry[]>;
  private readonly put = new Map<BufferGeometry, { m: Matrix4; c: Color }[]>();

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
  }

  private add(k: Piece, at: [number, number, number], rot: [number, number, number], scale: [number, number, number], c: Color, vary = 0.16): void {
    const g = this.rng.pick(this.shapes[k]);
    const list = this.put.get(g) ?? [];
    this.put.set(g, list);
    list.push({ m: new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...rot)), new Vector3(...scale)), c: c.clone().multiplyScalar(1 + this.rng.range(-vary, vary)) });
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
    const rows = Math.max(1, Math.round((hy * 2) / COURSE));
    const h = (hy * 2) / rows;
    for (const [len, off, turn] of [[hx, hz, 0], [hx, hz, Math.PI], [hz, hx, Math.PI / 2], [hz, hx, -Math.PI / 2]] as const) for (let r = 0; r < rows; r++) {
      const last = r === rows - 1;
      let x = -len;
      while (x < len - 0.05) {
        let w = x === -len && r % 2 ? TILE / 2 : TILE * rng.range(0.75, 1.15);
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
      root.add(mesh);
    }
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
