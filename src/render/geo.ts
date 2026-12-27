import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  type Color,
  ConeGeometry,
  CylinderGeometry,
  Euler,
  IcosahedronGeometry,
  LatheGeometry,
  Matrix4,
  Quaternion,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';

import { PAL } from './palette';
import { LAYER } from './world/looks';

/** Qué material del mundo le toca a cada color de la paleta. Los demás (telas, cera, luces) se quedan lisos. */
const KIND = new Map<Color, number>([
  ...[PAL.stone, PAL.stoneDark, PAL.stoneLight, PAL.indigo, PAL.indigoMid].map((c) => [c, LAYER.stone] as const),
  ...[PAL.bronze, PAL.bronzeDark, PAL.patina].map((c) => [c, LAYER.bronze] as const),
  [PAL.wood, LAYER.wood],
]);

export interface Place {
  at?: readonly [number, number, number];
  rot?: readonly [number, number, number];
  scale?: number | readonly [number, number, number];
  /** Brillo propio de los vértices. */
  glow?: number;
  /** Variación de tono por cara, 0..1: rompe el plástico del low-poly. */
  vary?: number;
  /** Tela suelta: cuánto se deja llevar cada punto y hacia dónde se hincha. */
  soft?: Soft;
}
/** De un punto de la pieza a [holgura 0..1, dirección x, dirección z]. */
export type Soft = (x: number, y: number, z: number) => readonly [k: number, x: number, z: number];

/** Une primitivas coloreadas en una sola geometría sin índices. Todo el arte sale de aquí. */
export class Geo {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly col: number[] = [];
  private readonly glo: number[] = [];
  private readonly kin: number[] = [];
  private readonly sof: number[] = [];
  private loose = false;
  private seed = 11;

  private rand(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  add(src: BufferGeometry, color: Color, p: Place = {}): this {
    const g = src.index ? src.toNonIndexed() : src;
    const s = p.scale ?? 1;
    const [sx, sy, sz] = typeof s === 'number' ? [s, s, s] : s;
    g.applyMatrix4(
      new Matrix4().compose(
        new Vector3(...(p.at ?? [0, 0, 0])),
        new Quaternion().setFromEuler(new Euler(...(p.rot ?? [0, 0, 0]))),
        new Vector3(sx, sy, sz),
      ),
    );
    g.computeVertexNormals();
    const a = g.getAttribute('position');
    const n = g.getAttribute('normal');
    let k = 1;
    for (let i = 0; i < a.count; i++) {
      if (i % 3 === 0) k = 1 + (this.rand() - 0.5) * 2 * (p.vary ?? 0.1);
      this.pos.push(a.getX(i), a.getY(i), a.getZ(i));
      this.nor.push(n.getX(i), n.getY(i), n.getZ(i));
      this.col.push(color.r * k, color.g * k, color.b * k);
      this.glo.push(p.glow ?? 0);
      this.kin.push(p.glow ? -1 : (KIND.get(color) ?? -1));
      const [w, ox, oz] = p.soft?.(a.getX(i), a.getY(i), a.getZ(i)) ?? [0, 0, 0];
      this.sof.push(w, ox * w, oz * w);
      this.loose ||= w > 0;
    }
    return this;
  }

  box(w: number, h: number, d: number, c: Color, p?: Place): this {
    return this.add(new BoxGeometry(w, h, d), c, p);
  }
  cyl(rTop: number, rBottom: number, h: number, seg: number, c: Color, p?: Place): this {
    return this.add(new CylinderGeometry(rTop, rBottom, h, seg), c, p);
  }
  cone(r: number, h: number, seg: number, c: Color, p?: Place): this {
    return this.add(new ConeGeometry(r, h, seg), c, p);
  }
  ico(r: number, detail: number, c: Color, p?: Place): this {
    return this.add(new IcosahedronGeometry(r, detail), c, p);
  }
  torus(r: number, tube: number, seg: number, c: Color, p?: Place): this {
    return this.add(new TorusGeometry(r, tube, 5, seg), c, p);
  }
  /** Revolución de un perfil [radio, altura]. */
  lathe(profile: readonly (readonly [number, number])[], seg: number, c: Color, p?: Place): this {
    return this.add(new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), seg), c, p);
  }

  /** `kinds`: con la capa de material de cada vértice, para `worldMaterial`. */
  build(kinds = false): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.nor), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3));
    g.setAttribute('glow', new BufferAttribute(new Float32Array(this.glo), 1));
    if (kinds) g.setAttribute('kind', new BufferAttribute(new Float32Array(this.kin), 1));
    if (this.loose) g.setAttribute('soft', new BufferAttribute(new Float32Array(this.sof), 3));
    return g;
  }
}
