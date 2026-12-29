import { BufferAttribute, BufferGeometry, Color, Matrix4, Vector3 } from 'three';
import { layerOf, type Soft } from './geo';

/**
 * Modelado de cuerpos: volúmenes blandos, cada uno en el espacio de su hueso, que se funden entre sí.
 * De su superficie sale una sola malla con pesos: hombros, codos y rodillas doblan sin costuras.
 */
type P3 = readonly [x: number, y: number, z: number];
type Paint = Color | ((x: number, y: number, z: number) => Color);

/** Un volumen: distancia con signo a su superficie, en metros y en el espacio de su hueso. */
export interface Lump {
  bone: string;
  d(x: number, y: number, z: number): number;
  min: P3;
  max: P3;
  color: Paint;
  /** Anchura de la unión con lo anterior. Sin ella, la de su masa. */
  k?: number;
  soft?: Soft;
}
export interface Mass {
  /** Lado de la malla: lo más fino que se distingue. */
  cell: number;
  blend: number;
  /** Anchura con que un hueso cede el sitio al siguiente. */
  grip?: number;
  lumps: readonly Lump[];
  /** Lo que se vacía. Con color propio, así queda el corte. */
  carve?: readonly (Omit<Lump, 'color'> & { color?: Color })[];
}

/** Un corte horizontal: altura, medio ancho, medio fondo y centro. */
export interface Slice {
  y: number;
  rx: number;
  rz: number;
  z?: number;
}
/** Cortes redondos a lo largo de un hueso: [altura, radio]. */
export const rows = (list: readonly (readonly [number, number])[], flat = 1): Slice[] => list.map(([y, r]) => ({ y, rx: r, rz: r * flat }));
/** Volumen que pasa por varios cortes. `square`: 1 = elipse; menos, más cuadrado. `puff`: relieve según altura y rumbo. */
export function trunk(bone: string, cuts: readonly Slice[], color: Paint, o: { square?: number; puff?: (y: number, a: number) => number; k?: number; soft?: Soft } = {}): Lump {
  const list = [...cuts].sort((a, b) => a.y - b.y);
  const [lo, hi] = [list[0]!.y, list.at(-1)!.y];
  const N = 48;
  const table = new Float32Array((N + 1) * 3);
  for (let n = 0, i = 0; n <= N; n++) {
    const y = lo + ((hi - lo) * n) / N;
    while (i < list.length - 2 && y > list[i + 1]!.y) i++;
    const [a, b, c, d] = [list[Math.max(0, i - 1)]!, list[i]!, list[i + 1]!, list[Math.min(list.length - 1, i + 2)]!];
    const t = (y - b.y) / (c.y - b.y);
    (['rx', 'rz', 'z'] as const).forEach((k, j) => {
      const [p, q, r, s] = [a[k] ?? 0, b[k] ?? 0, c[k] ?? 0, d[k] ?? 0];
      const mq = ((r - p) / (c.y - a.y || 1)) * (c.y - b.y);
      const mr = ((s - q) / (d.y - b.y || 1)) * (c.y - b.y);
      const [t2, t3] = [t * t, t * t * t];
      table[n * 3 + j] = (2 * t3 - 3 * t2 + 1) * q + (t3 - 2 * t2 + t) * mq + (3 * t2 - 2 * t3) * r + (t3 - t2) * mr;
    });
  }
  const pow = 2 / (o.square ?? 1);
  const wide = Math.max(...list.map((c) => c.rx)) + 0.03;
  const [back, front] = [Math.min(...list.map((c) => (c.z ?? 0) - c.rz)) - 0.03, Math.max(...list.map((c) => (c.z ?? 0) + c.rz)) + 0.03];
  return {
    bone, color, ...(o.k === undefined ? {} : { k: o.k }), ...(o.soft ? { soft: o.soft } : {}), min: [-wide, lo - 0.01, back], max: [wide, hi + 0.01, front],
    d(x, y, z) {
      const at = Math.min(N - 1e-3, Math.max(0, ((y - lo) / (hi - lo)) * N));
      const n = at | 0;
      const f = at - n;
      const v = (j: number): number => table[n * 3 + j]! * (1 - f) + table[n * 3 + 3 + j]! * f;
      const more = o.puff ? o.puff(y, Math.atan2(x, z)) : 0;
      const [rx, rz, dz] = [Math.max(1e-3, v(0) + more), Math.max(1e-3, v(1) + more), z - v(2)];
      const [u, w] = [Math.abs(x) / rx, Math.abs(dz) / rz];
      const e = pow === 2 ? Math.sqrt(u * u + w * w) : (u ** pow + w ** pow) ** (1 / pow);
      const r = Math.sqrt(x * x + dz * dz);
      const side = e < 0.05 ? -Math.min(rx, rz) : (r - r / e) * 0.92;
      const cap = Math.max(lo - y, y - hi);
      if (cap > 0) return side > 0 ? Math.sqrt(side * side + cap * cap) : cap;
      return Math.max(side, cap);
    },
  };
}
/** Cordón por puntos [x, y, z, radio]: dedos, mechones, labios. `flat` lo aplasta en Z. */
export function cord(bone: string, pts: readonly (readonly [number, number, number, number])[], color: Paint, o: { k?: number; flat?: number; soft?: Soft } = {}): Lump {
  const f = o.flat ?? 1;
  const edge = (i: 0 | 1 | 2, s: 1 | -1): number => s * Math.max(...pts.map((p) => s * p[i] + p[3] * 1.1));
  return {
    bone, color, ...(o.k === undefined ? {} : { k: o.k }), ...(o.soft ? { soft: o.soft } : {}), min: [edge(0, -1), edge(1, -1), edge(2, -1)], max: [edge(0, 1), edge(1, 1), edge(2, 1)],
    d(x, y, z) {
      let best = 9;
      for (let i = 0; i < pts.length - 1; i++) {
        const [a, b] = [pts[i]!, pts[i + 1]!];
        const [bx, by, bz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const [px, py, pz] = [x - a[0], y - a[1], z - a[2]];
        const t = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
        const [qx, qy, qz] = [px - bx * t, py - by * t, (pz - bz * t) / f];
        best = Math.min(best, Math.sqrt(qx * qx + qy * qy + qz * qz) - a[3] - (b[3] - a[3]) * t);
      }
      return best;
    },
  };
}
/** Bola aplastada; `turn` la ladea en el plano de la cara. */
export function ball(bone: string, c: P3, r: P3, color: Paint, o: { k?: number; turn?: number; puff?: (x: number, y: number, z: number) => number } = {}): Lump {
  const big = Math.max(...r) + 0.006;
  const [cs, sn] = [Math.cos(o.turn ?? 0), Math.sin(o.turn ?? 0)];
  return {
    bone, color, ...(o.k === undefined ? {} : { k: o.k }), min: [c[0] - big, c[1] - big, c[2] - big], max: [c[0] + big, c[1] + big, c[2] + big],
    d(x, y, z) {
      const [ax, ay, dz] = [x - c[0], y - c[1], z - c[2]];
      const [dx, dy] = [ax * cs + ay * sn, ay * cs - ax * sn];
      const e = Math.hypot(dx / r[0], dy / r[1], dz / r[2]);
      const g = Math.hypot(dx / (r[0] * r[0]), dy / (r[1] * r[1]), dz / (r[2] * r[2]));
      return (g < 1e-6 ? -Math.min(...r) : (e * (e - 1)) / g) - (o.puff ? o.puff(dx, dy, dz) : 0);
    },
  };
}
/** Caja de cantos redondos. */
export function slab(bone: string, c: P3, h: P3, round: number, color: Paint, o: { k?: number } = {}): Lump {
  return {
    bone, color, ...(o.k === undefined ? {} : { k: o.k }), min: [c[0] - h[0], c[1] - h[1], c[2] - h[2]], max: [c[0] + h[0], c[1] + h[1], c[2] + h[2]],
    d(x, y, z) {
      const [a, b, e] = [Math.abs(x - c[0]) - h[0] + round, Math.abs(y - c[1]) - h[1] + round, Math.abs(z - c[2]) - h[2] + round];
      return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(e, 0)) + Math.min(0, Math.max(a, b, e)) - round;
    },
  };
}
/** Canales hinchados entre costura y costura. */
export const channels = (seams: readonly number[], puff: number, elsewhere = 0) => (y: number): number => {
  for (let i = 0; i < seams.length - 1; i++) {
    const [a, b] = [Math.min(seams[i]!, seams[i + 1]!), Math.max(seams[i]!, seams[i + 1]!)];
    if (y >= a && y <= b) return puff * Math.sin(((y - a) / (b - a)) * Math.PI) ** 0.75;
  }
  return elsewhere;
};

/** Postura en que se modela: nombre del hueso (`thigh:1` es el segundo que se llama `thigh`) y su matriz. */
export type Bind = ReadonlyMap<string, Matrix4>;
export interface Skin {
  geometry: BufferGeometry;
  bones: readonly string[];
  inverse: readonly Matrix4[];
  /** La misma malla partida por huesos, para las copias. */
  pieces: Record<string, BufferGeometry>;
}

interface Placed {
  lump: Lump;
  bone: number;
  /** De la postura de modelado al hueso. */
  m: ArrayLike<number>;
  lo: Vector3;
  hi: Vector3;
}
/** Unión blanda de dos distancias. */
export const smooth = (a: number, b: number, k: number): number => {
  const h = Math.max(0, k - Math.abs(a - b)) / (k || 1);
  return Math.min(a, b) - h * h * k * 0.25;
};

export class Clay {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly col: number[] = [];
  private readonly glo: number[] = [];
  private readonly kin: number[] = [];
  private readonly sof: number[] = [];
  private readonly ski: number[] = [];
  private readonly skw: number[] = [];
  private readonly idx: number[] = [];
  private readonly masses: { from: number; to: number; depth: (x: number, y: number, z: number) => number }[] = [];
  private readonly names: string[];
  private readonly inverse: Matrix4[];

  constructor(private readonly bind: Bind) {
    this.names = [...bind.keys()];
    this.inverse = this.names.map((n) => bind.get(n)!.clone().invert());
  }

  /** Pieza dura prendida de un hueso: hebillas, gafas, correas. Trae `kind` de `Geo.build(true)`. */
  pin(bone: string, g: BufferGeometry): this {
    const m = this.bind.get(bone)!;
    const b = this.names.indexOf(bone);
    const v = new Vector3();
    const at = (n: string): BufferAttribute | undefined => g.getAttribute(n) as BufferAttribute | undefined;
    const [p, n, c, l, k, s] = [at('position')!, at('normal')!, at('color')!, at('glow')!, at('kind')!, at('soft')];
    const first = this.pos.length / 3;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m);
      this.pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).transformDirection(m);
      this.nor.push(v.x, v.y, v.z);
      this.col.push(c.getX(i), c.getY(i), c.getZ(i));
      this.glo.push(l.getX(i));
      this.kin.push(k.getX(i));
      this.loose(s ? [s.getX(i), s.getY(i), s.getZ(i)] : [0, 0, 0], m, v);
      this.ski.push(b, 0, 0, 0);
      this.skw.push(1, 0, 0, 0);
    }
    const { index } = g;
    for (let i = 0; i < (index?.count ?? p.count); i++) this.idx.push(first + (index ? index.getX(i) : i));
    return this;
  }
  private loose([w, x, z]: readonly [number, number, number], m: Matrix4, v: Vector3): void {
    const e = m.elements;
    v.set(e[0]! * x + e[8]! * z, e[1]! * x + e[9]! * z, e[2]! * x + e[10]! * z);
    this.sof.push(w, v.x, v.y, v.z);
  }

  add(mass: Mass): this {
    const { cell, blend } = mass;
    const place = (l: Omit<Lump, 'color'>): Placed => {
      const bone = this.names.indexOf(l.bone);
      if (bone < 0) throw new Error(`Sin hueso: ${l.bone}`);
      const m = this.bind.get(l.bone)!;
      const [lo, hi] = [new Vector3(9, 9, 9), new Vector3(-9, -9, -9)];
      for (let i = 0; i < 8; i++) {
        const v = new Vector3(i & 1 ? l.max[0] : l.min[0], i & 2 ? l.max[1] : l.min[1], i & 4 ? l.max[2] : l.min[2]).applyMatrix4(m);
        lo.min(v);
        hi.max(v);
      }
      return { lump: l as Lump, bone, m: this.inverse[bone]!.elements, lo, hi };
    };
    const lumps = mass.lumps.map(place);
    const cuts = (mass.carve ?? []).map(place);
    const at = ({ lump, m }: Placed, x: number, y: number, z: number): number =>
      lump.d(m[0]! * x + m[4]! * y + m[8]! * z + m[12]!, m[1]! * x + m[5]! * y + m[9]! * z + m[13]!, m[2]! * x + m[6]! * y + m[10]! * z + m[14]!);
    const field = (list: readonly Placed[], x: number, y: number, z: number): number => {
      let d = 1;
      for (const q of list) d = smooth(d, at(q, x, y, z), q.lump.k ?? blend);
      for (const q of cuts) d = -smooth(-d, at(q, x, y, z), q.lump.k ?? blend);
      return d;
    };

    const lo = new Vector3(9, 9, 9);
    const hi = new Vector3(-9, -9, -9);
    for (const q of lumps) lo.min(q.lo), hi.max(q.hi);
    lo.subScalar(cell * 3);
    hi.addScalar(cell * 3);
    const [nx, ny, nz] = [hi.x - lo.x, hi.y - lo.y, hi.z - lo.z].map((v) => Math.ceil(v / cell) + 1) as [number, number, number];
    const grid = new Float32Array(nx * ny * nz).fill(1);
    const BLOCK = 4;
    const near = new Map<number, Placed[]>();
    const [bx, by] = [Math.ceil(nx / BLOCK), Math.ceil(ny / BLOCK)];
    const reach = Math.max(blend + 0.045, (mass.grip ?? 0.014) * 5);
    for (let k = 0; k < nz; k += BLOCK) for (let j = 0; j < ny; j += BLOCK) for (let i = 0; i < nx; i += BLOCK) {
      const [x, y, z] = [lo.x + i * cell, lo.y + j * cell, lo.z + k * cell];
      const w = BLOCK * cell;
      const list = lumps.filter((q) => q.lo.x < x + w + reach && q.hi.x > x - reach && q.lo.y < y + w + reach && q.hi.y > y - reach && q.lo.z < z + w + reach && q.hi.z > z - reach);
      if (!list.length) continue;
      // Lejos de la superficie basta con saber a qué lado se está.
      const mid = field(list, x + w / 2, y + w / 2, z + w / 2);
      const sure = Math.abs(mid) > w * 1.35 + 0.012;
      near.set(((k / BLOCK) * by + j / BLOCK) * bx + i / BLOCK, list);
      for (let c = k; c < Math.min(nz, k + BLOCK); c++) for (let b = j; b < Math.min(ny, j + BLOCK); b++) for (let a = i; a < Math.min(nx, i + BLOCK); a++) {
        grid[(c * ny + b) * nx + a] = sure ? mid : field(list, lo.x + a * cell, lo.y + b * cell, lo.z + c * cell);
      }
    }

    // Un punto por celda que cruza la superficie y una cara por arista cruzada.
    const made = new Map<number, number>();
    const [p, n] = [new Vector3(), new Vector3()];
    const vertex = (i: number, j: number, k: number): number => {
      const key = (k * ny + j) * nx + i;
      const old = made.get(key);
      if (old !== undefined) return old;
      p.set(0, 0, 0);
      let hits = 0;
      const val = (a: number): number => grid[((k + (a >> 2)) * ny + j + ((a >> 1) & 1)) * nx + i + (a & 1)]!;
      for (const [a, b] of EDGES) {
        const [u, v] = [val(a), val(b)];
        if (u < 0 === v < 0) continue;
        const t = u / (u - v);
        p.x += (a & 1) + ((b & 1) - (a & 1)) * t;
        p.y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
        p.z += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
        hits++;
      }
      p.multiplyScalar(cell / hits);
      p.set(p.x + lo.x + i * cell, p.y + lo.y + j * cell, p.z + lo.z + k * cell);
      const list = near.get((Math.floor(k / BLOCK) * by + Math.floor(j / BLOCK)) * bx + Math.floor(i / BLOCK)) ?? lumps;
      const h = cell * 0.35;
      const d0 = field(list, p.x, p.y, p.z);
      n.set(field(list, p.x + h, p.y, p.z) - d0, field(list, p.x, p.y + h, p.z) - d0, field(list, p.x, p.y, p.z + h) - d0);
      const slope = Math.max(0.5, n.length() / h);
      p.addScaledVector(n.normalize(), -Math.min(cell * 0.6, Math.max(-cell * 0.6, d0 / slope)));
      n.set(field(list, p.x + h, p.y, p.z) - field(list, p.x - h, p.y, p.z), field(list, p.x, p.y + h, p.z) - field(list, p.x, p.y - h, p.z), field(list, p.x, p.y, p.z + h) - field(list, p.x, p.y, p.z - h)).normalize();
      const id = this.pos.length / 3;
      made.set(key, id);
      this.emit(p, n, list, mass, cuts, at, (r) => field(list, p.x + n.x * r, p.y + n.y * r, p.z + n.z * r));
      return id;
    };
    const first = this.idx.length;
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const o = (k * ny + j) * nx + i;
      const inside = grid[o]! < 0;
      const face = (other: number, q: readonly [number, number, number, number]): void => {
        if (inside === grid[other]! < 0) return;
        const [a, b, c, d] = inside ? q : [q[3], q[2], q[1], q[0]];
        this.idx.push(a, b, c, a, c, d);
      };
      if (inside !== grid[o + 1]! < 0) face(o + 1, [vertex(i, j - 1, k - 1), vertex(i, j, k - 1), vertex(i, j, k), vertex(i, j - 1, k)]);
      if (inside !== grid[o + nx]! < 0) face(o + nx, [vertex(i - 1, j, k - 1), vertex(i - 1, j, k), vertex(i, j, k), vertex(i, j, k - 1)]);
      if (inside !== grid[o + nx * ny]! < 0) face(o + nx * ny, [vertex(i - 1, j - 1, k), vertex(i, j - 1, k), vertex(i, j, k), vertex(i - 1, j, k)]);
    }
    this.split(first);
    this.masses.push({ from: first, to: this.idx.length, depth: (x, y, z) => field(lumps.filter((q) => x > q.lo.x && x < q.hi.x && y > q.lo.y && y < q.hi.y && z > q.lo.z && z < q.hi.z), x, y, z) });
    return this;
  }

  private emit(p: Vector3, n: Vector3, list: readonly Placed[], mass: Mass, cuts: readonly Placed[], at: (q: Placed, x: number, y: number, z: number) => number, out: (r: number) => number): void {
    const v = new Vector3();
    const dist = list.map((q) => at(q, p.x, p.y, p.z));
    const best = Math.min(...dist);
    const top = list[dist.indexOf(best)]!;
    const local = v.copy(p).applyMatrix4(this.inverse[top.bone]!);
    let color = typeof top.lump.color === 'function' ? top.lump.color(local.x, local.y, local.z) : top.lump.color;
    for (const q of cuts) if (q.lump.color && at(q, p.x, p.y, p.z) < mass.cell * 0.3) color = q.lump.color as Color;
    // Lo hundido recibe menos luz.
    const shade = 0.58 + 0.42 * Math.min(1, Math.max(0, 0.5 * (out(0.02) / 0.02) + 0.5 * (out(0.05) / 0.05)));
    // Y nada de contorno: en `glow`, lo negativo es cuánto lo tapa el resto del cuerpo.
    const clear = Math.min(1, Math.max(0, 0.3 * (out(0.03) / 0.03) + 0.7 * (out(0.09) / 0.09)));
    this.pos.push(p.x, p.y, p.z);
    this.nor.push(n.x, n.y, n.z);
    this.col.push(color.r * shade, color.g * shade, color.b * shade);
    this.glo.push(clear - 1);
    this.kin.push(layerOf(color));
    const weight = new Map<number, number>();
    const soft: [number, number, number, number] = [0, 0, 0, 0];
    let sum = 0;
    list.forEach((q, i) => {
      const w = Math.exp(-(dist[i]! - best) / (mass.grip ?? 0.014));
      if (w < 0.004) return;
      sum += w;
      weight.set(q.bone, (weight.get(q.bone) ?? 0) + w);
      if (!q.lump.soft) return;
      v.copy(p).applyMatrix4(this.inverse[q.bone]!);
      const [k, x, z] = q.lump.soft(v.x, v.y, v.z);
      const e = this.bind.get(this.names[q.bone]!)!.elements;
      soft[0] += k * w;
      for (let a = 0; a < 3; a++) soft[a + 1]! += (e[a]! * x + e[a + 8]! * z) * k * w;
    });
    this.sof.push(...soft.map((s) => s / sum));
    const four = [...weight].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const total = four.reduce((s, [, w]) => s + w, 0);
    for (let i = 0; i < 4; i++) this.ski.push(four[i]?.[0] ?? 0), this.skw.push((four[i]?.[1] ?? 0) / total);
  }

  /** Parte de lo ya modelado sobre `from` pasa a seguir a otro hueso. `k`, de 0 a 1, en el espacio de ese hueso. */
  flex(bone: string, from: string, k: (x: number, y: number, z: number) => number): this {
    const [b, h] = [this.names.indexOf(bone), this.names.indexOf(from)];
    const v = new Vector3();
    for (let i = 0; i < this.pos.length / 3; i++) {
      const slot = [0, 1, 2, 3].find((n) => this.ski[i * 4 + n] === h && this.skw[i * 4 + n]! > 0);
      if (slot === undefined) continue;
      v.set(this.pos[i * 3]!, this.pos[i * 3 + 1]!, this.pos[i * 3 + 2]!).applyMatrix4(this.inverse[h]!);
      const w = k(v.x, v.y, v.z);
      const free = [0, 1, 2, 3].find((n) => this.skw[i * 4 + n] === 0);
      if (w < 0.01 || free === undefined) continue;
      this.ski[i * 4 + free] = b;
      this.skw[i * 4 + free] = this.skw[i * 4 + slot]! * w;
      this.skw[i * 4 + slot]! *= 1 - w;
    }
    return this;
  }

  /** El material es de la cara, no del punto: donde cambia, el punto se repite. */
  private split(from: number): void {
    const twin = new Map<string, number>();
    for (let t = from; t < this.idx.length; t += 3) {
      const tri = [this.idx[t]!, this.idx[t + 1]!, this.idx[t + 2]!];
      const kinds = tri.map((i) => this.kin[i]!);
      const kind = kinds[0] === kinds[1] || kinds[0] === kinds[2] ? kinds[0]! : kinds[1]!;
      const donor = tri[kinds.indexOf(kind)]!;
      tri.forEach((i, c) => {
        if (this.kin[i] === kind) return;
        const key = `${i}:${kind}`;
        let id = twin.get(key);
        if (id === undefined) {
          id = this.pos.length / 3;
          twin.set(key, id);
          for (const [a, n] of [[this.pos, 3], [this.nor, 3], [this.glo, 1], [this.sof, 4], [this.ski, 4], [this.skw, 4]] as const) for (let k = 0; k < n; k++) a.push(a[i * n + k]!);
          for (let k = 0; k < 3; k++) this.col.push(this.col[donor * 3 + k]!);
          this.kin.push(kind);
        }
        this.idx[t + c] = id;
      });
    }
  }

  /** Fuera lo que queda enterrado en otro volumen: nadie lo ve. */
  private bury(): void {
    const keep: number[] = [];
    let next = 0;
    const p = this.pos;
    const under = new Map<number, boolean>();
    for (const m of this.masses) {
      while (next < m.from) keep.push(this.idx[next++]!);
      under.clear();
      for (; next < m.to; next += 3) {
        const tri = [this.idx[next]!, this.idx[next + 1]!, this.idx[next + 2]!];
        const hid = tri.every((i) => {
          let u = under.get(i);
          if (u === undefined) under.set(i, (u = this.masses.some((o) => o !== m && o.depth(p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!) < -0.012)));
          return u;
        });
        if (!hid) keep.push(...tri);
      }
    }
    while (next < this.idx.length) keep.push(this.idx[next++]!);
    this.idx.length = 0;
    for (const i of keep) this.idx.push(i);
  }

  build(): Skin {
    this.bury();
    const g = new BufferGeometry();
    const put = (name: string, a: number[], n: number): void => void g.setAttribute(name, new BufferAttribute(new Float32Array(a), n));
    put('position', this.pos, 3);
    put('normal', this.nor, 3);
    put('color', this.col, 3);
    put('glow', this.glo, 1);
    put('kind', this.kin, 1);
    put('soft', this.sof, 4);
    g.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(this.ski), 4));
    put('skinWeight', this.skw, 4);
    g.setIndex(new BufferAttribute(new Uint32Array(this.idx), 1));
    // Cada dedo cuenta como parte de su mano: en una copia que se deshace nadie los distingue.
    const home = this.names.map((n) => (/[RL]\d$/.test(n) ? this.names.indexOf(n.slice(0, -1)) : this.names.indexOf(n)));
    const loose = new Map<number, number[]>();
    const v = new Vector3();
    for (let t = 0; t < this.idx.length; t += 3) {
      const b = home[this.ski[this.idx[t]! * 4]!]!;
      let list = loose.get(b);
      if (!list) loose.set(b, (list = []));
      for (let c = 0; c < 3; c++) {
        const i = this.idx[t + c]! * 3;
        v.set(this.pos[i]!, this.pos[i + 1]!, this.pos[i + 2]!).applyMatrix4(this.inverse[b]!);
        list.push(v.x, v.y, v.z);
      }
    }
    const pieces: Record<string, BufferGeometry> = {};
    this.names.forEach((name, b) => {
      if (home[b] !== b) return;
      const q = (pieces[name] = new BufferGeometry());
      q.setAttribute('position', new BufferAttribute(new Float32Array(loose.get(b) ?? []), 3));
    });
    return { geometry: g, bones: this.names, inverse: this.inverse, pieces };
  }
}
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]] as const;
