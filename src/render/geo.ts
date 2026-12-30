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

import { Rng } from '../core/rng';
import { PAL } from './palette';
import { ruin, shell, type ShellOpts } from './world/generators';
import { LAYER, WORN_LAYER } from './world/looks';

/** Qué material del mundo le toca a cada color de la paleta. Los demás (telas, cera, luces) se quedan lisos. */
const KIND = new Map<Color, number>([
  ...[PAL.stone, PAL.stoneDark, PAL.stoneLight, PAL.indigo, PAL.indigoMid, PAL.mist].map((c) => [c, LAYER.stone] as const),
  ...[PAL.bronze, PAL.bronzeDark, PAL.patina].map((c) => [c, LAYER.bronze] as const),
  [PAL.wood, LAYER.wood],
]);
/** Lo mismo para lo que se lleva o se mueve: aquí la tela, la cera y el acero también tienen textura. */
const WORN_KIND = new Map<Color, number>([
  ...KIND,
  ...[PAL.cloth, PAL.clothLight, PAL.coat, PAL.coatLight].map((c) => [c, WORN_LAYER.cloth] as const),
  ...[PAL.wax, PAL.waxDark].map((c) => [c, WORN_LAYER.wax] as const),
]);
export function madeOf(layer: keyof typeof WORN_LAYER, ...colors: Color[]): void {
  for (const c of colors) WORN_KIND.set(c, WORN_LAYER[layer]);
}

/** Lo mismo para un decorado con paleta propia. */
export function builtOf(layer: keyof typeof LAYER, ...colors: Color[]): void {
  for (const c of colors) KIND.set(c, LAYER[layer]);
}

/** Estos van lisos: terciopelo, pintura, papel. */
export function flatOf(...colors: Color[]): void {
  for (const c of colors) KIND.set(c, -1);
}

export const layerOf = (c: Color): number => WORN_KIND.get(c) ?? -1;

/** Los tonos mezclados toman el material del color de la paleta más parecido. */
function kindOf(c: Color): number {
  const known = KIND.get(c);
  if (known !== undefined) return known;
  const far = (p: Color): number => (p.r - c.r) ** 2 + (p.g - c.g) ** 2 + (p.b - c.b) ** 2;
  // El azul del abrigo se parece demasiado a la piedra: quien quiera tela, que use su color tal cual.
  const near = Object.values(PAL).filter((p) => p !== PAL.coat && p !== PAL.coatLight).reduce<Color>((a, b) => (far(b) < far(a) ? b : a), PAL.stone);
  const k = KIND.get(near) ?? -1;
  KIND.set(c, k);
  return k;
}

/** Acabado de las primitivas: canto rebajado (m), roturas 0..1 y cuánto aclara el uso los cantos. */
export interface Finish {
  bevel: number;
  damage?: number;
  wear?: number;
  seed?: number;
  /** Guarda también la versión sencilla, para verla de lejos. */
  lod?: boolean;
  /** Para `wornMaterial`: solo llevan textura los colores que la tienen asignada. */
  worn?: boolean;
  /** Suaviza las aristas con menos de este ángulo (radianes). */
  crease?: number;
}
/** Piezas con el facetado de siempre, y piezas trabajadas. */
export const PLAIN: Finish = { bevel: 0, worn: true };
export const WROUGHT: Finish = { bevel: 0.009, damage: 0, wear: 0.3, worn: true, crease: 0.75 };

/** Normales suaves entre caras de la misma pieza que forman poco ángulo. */
function soften(g: BufferGeometry, crease: number): void {
  const [p, n] = [g.getAttribute('position'), g.getAttribute('normal')];
  const at = new Map<string, number[]>();
  const keys: string[] = [];
  for (let i = 0; i < p.count; i++) {
    const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 5e3)).join();
    keys.push(k);
    at.get(k)?.push(i) ?? at.set(k, [i]);
  }
  const face = (n.array as Float32Array).slice();
  const cos = Math.cos(crease);
  const v = new Vector3();
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [face[i * 3]!, face[i * 3 + 1]!, face[i * 3 + 2]!];
    v.set(0, 0, 0);
    for (const j of at.get(keys[i]!)!) {
      const [a, b, c] = [face[j * 3]!, face[j * 3 + 1]!, face[j * 3 + 2]!];
      if (x * a + y * b + z * c >= cos) v.x += a, v.y += b, v.z += c;
    }
    if (v.lengthSq() > 1e-8) v.normalize(), n.setXYZ(i, v.x, v.y, v.z);
  }
}

const made = new Map<unknown, Record<string, BufferGeometry>>();
/** Las piezas se modelan una vez por sesión; cada escena recibe su envoltorio sobre los mismos datos. */
export function cached<T extends Record<string, BufferGeometry>>(key: unknown, make: () => T): T {
  if (!made.has(key)) made.set(key, make());
  return Object.fromEntries(Object.entries(made.get(key)!).map(([k, src]) => {
    const g = new BufferGeometry();
    for (const [name, a] of Object.entries(src.attributes)) g.setAttribute(name, a);
    if (src.index) g.setIndex(src.index);
    return [k, g];
  })) as T;
}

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
  /** La misma pieza sin rebajes. */
  readonly lite: Geo | null;
  private readonly rng: Rng;

  constructor(private readonly finish?: Finish) {
    this.lite = finish?.lod ? new Geo() : null;
    this.rng = new Rng(finish?.seed ?? 1);
  }

  private rand(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  /** `lite`: qué se ve de lejos; `null`, nada. */
  add(src: BufferGeometry, color: Color, p: Place = {}, lite: BufferGeometry | null = src): this {
    if (this.lite && lite) this.lite.add(lite === src ? src.clone() : lite, color, p);
    const wear = p.glow ? 0 : (this.finish?.wear ?? 0);
    const g = src.index ? src.toNonIndexed() : src;
    const s = p.scale ?? 1;
    const [sx, sy, sz] = typeof s === 'number' ? [s, s, s] : s;
    // Un canto rebajado no mira a ningún eje: es lo que el uso pule.
    if (wear) g.computeVertexNormals();
    const own = wear && src.userData['edged'] ? g.getAttribute('normal').clone() : null;
    g.applyMatrix4(
      new Matrix4().compose(
        new Vector3(...(p.at ?? [0, 0, 0])),
        new Quaternion().setFromEuler(new Euler(...(p.rot ?? [0, 0, 0]))),
        new Vector3(sx, sy, sz),
      ),
    );
    g.computeVertexNormals();
    if (this.finish?.crease) soften(g, this.finish.crease);
    const a = g.getAttribute('position');
    const n = g.getAttribute('normal');
    let k = 1;
    const kind = this.finish?.worn ? (WORN_KIND.get(color) ?? -1) : kindOf(color);
    for (let i = 0; i < a.count; i++) {
      if (i % 3 === 0) {
        k = 1 + (this.rand() - 0.5) * 2 * (p.vary ?? 0.1);
        if (own && src.userData['edged'] && Math.max(Math.abs(own.getX(i)), Math.abs(own.getY(i)), Math.abs(own.getZ(i))) < 0.97) k *= 1 + wear;
      }
      this.pos.push(a.getX(i), a.getY(i), a.getZ(i));
      this.nor.push(n.getX(i), n.getY(i), n.getZ(i));
      this.col.push(color.r * k, color.g * k, color.b * k);
      this.glo.push(p.glow ?? 0);
      this.kin.push(p.glow ? -1 : kind);
      const [w, ox, oz] = p.soft?.(a.getX(i), a.getY(i), a.getZ(i)) ?? [0, 0, 0];
      this.sof.push(w, ox * w, oz * w);
      this.loose ||= w > 0;
    }
    return this;
  }

  box(w: number, h: number, d: number, c: Color, p?: Place): this {
    const f = this.finish;
    const plain = new BoxGeometry(w, h, d);
    const least = Math.min(w, h, d);
    if (!f?.bevel || p?.glow || least < 0.012) return this.add(plain, c, p);
    const g = ruin(this.rng, [w, h, d], Math.min(f.bevel, least * 0.28), least > 0.1 ? (f.damage ?? 0) : 0);
    g.userData['edged'] = true;
    return this.add(g, c, p, plain);
  }
  cyl(rTop: number, rBottom: number, h: number, seg: number, c: Color, p?: Place): this {
    const f = this.finish;
    const plain = new CylinderGeometry(rTop, rBottom, h, seg);
    const b = f ? Math.min(f.bevel, h * 0.2, Math.max(rTop, rBottom) * 0.3) : 0;
    if (!f?.bevel || p?.glow || b < 0.003) return this.add(plain, c, p);
    // Con canto y una pizca de panza: nada torneado a mano sale recto.
    const lip = (r: number): number => Math.max(0, r - b);
    const mid = ((rTop + rBottom) / 2) * 1.025;
    const prof: [number, number][] = [[0, -h / 2], [lip(rBottom), -h / 2], [rBottom, -h / 2 + b], [mid, 0], [rTop, h / 2 - b], [lip(rTop), h / 2], [0, h / 2]];
    return this.add(new LatheGeometry(prof.map(([r, y]) => new Vector2(r, y)), Math.round(seg * 1.4)), c, p, plain);
  }
  cone(r: number, h: number, seg: number, c: Color, p?: Place): this {
    const plain = new ConeGeometry(r, h, seg);
    return this.finish?.bevel && !p?.glow ? this.add(new ConeGeometry(r, h, Math.round(seg * 1.4), 3), c, p, plain) : this.add(plain, c, p);
  }
  ico(r: number, detail: number, c: Color, p?: Place): this {
    return this.add(new IcosahedronGeometry(r, detail), c, p);
  }
  torus(r: number, tube: number, seg: number, c: Color, p?: Place): this {
    const plain = new TorusGeometry(r, tube, 5, seg);
    return this.finish?.bevel ? this.add(new TorusGeometry(r, tube, 7, Math.round(seg * 1.4)), c, p, plain) : this.add(plain, c, p);
  }
  /** Revolución de un perfil [radio, altura]. */
  lathe(profile: readonly (readonly [number, number])[], seg: number, c: Color, p?: Place): this {
    const turn = (n: number): LatheGeometry => new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), n);
    return this.finish?.bevel ? this.add(turn(Math.round(seg * 1.5)), c, p, turn(seg)) : this.add(turn(seg), c, p);
  }

  /** Cáscara con abolladuras, pliegues, jirones o chorretones. */
  shell(profile: readonly (readonly [number, number])[], seg: number, c: Color, o: ShellOpts, p?: Place): this {
    return this.add(shell(this.rng, profile, seg, o), c, p);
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
