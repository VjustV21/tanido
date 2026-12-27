import { Matrix4, Vector3, type Scene } from 'three';
import { clamp } from '../core/math';
import { boneMatrix } from './anim/ik';
import { Batches, type Flash } from './batch';
import { Geo } from './geo';
import { stylized } from './materials';
import { PAL } from './palette';

export const ROPE_POINTS = 22;
/** Retraso de la punta respecto a la mano: es lo que curva el látigo. */
const LAG = 0.075;

interface Past {
  t: number;
  dir: Vector3;
}

/**
 * Un látigo. Cada tramo sigue la dirección que tenía la mano hace un instante, más cuanto más lejos:
 * sale solo la curva de un restallido, sin simular nada, y congelar el tiempo lo congela.
 */
export class Whip {
  readonly points = Array.from({ length: ROPE_POINTS }, () => new Vector3());
  private readonly past: Past[] = [];
  private t = 0;
  private readonly d = new Vector3();

  update(hand: Vector3, dir: Vector3, length: number, floor: number, dt: number, lag: number): void {
    this.t += dt;
    if (dt > 0 || !this.past.length) {
      this.past.unshift({ t: this.t, dir: dir.clone() });
      while (this.past.length > 2 && this.past[this.past.length - 2]!.t < this.t - LAG * 1.5) this.past.pop();
    }
    // Congelada, la mano sigue mandando: el parón debe pillar la cuerda ya en el blanco.
    if (dt <= 0) this.past[0]!.dir.copy(dir);
    const step = length / (ROPE_POINTS - 1);
    this.points[0]!.copy(hand);
    for (let i = 1; i < ROPE_POINTS; i++) {
      const s = i / (ROPE_POINTS - 1);
      this.sample(this.t - LAG * lag * s ** 1.4);
      const p = this.points[i]!.copy(this.points[i - 1]!).addScaledVector(this.d, step);
      if (p.y < floor) p.y = floor;
    }
  }

  private sample(t: number): void {
    let i = 0;
    while (i < this.past.length - 1 && this.past[i]!.t > t) i++;
    const b = this.past[i]!;
    const a = this.past[Math.max(0, i - 1)]!;
    const span = a.t - b.t;
    const k = span > 1e-5 ? clamp((t - b.t) / span, 0, 1) : 1;
    // Dos direcciones casi opuestas se anulan al promediar: se pasa por encima.
    this.d.copy(b.dir).lerp(a.dir, k);
    if (this.d.lengthSq() < 0.02) this.d.y += 0.3;
    this.d.normalize();
  }

  get tip(): Vector3 {
    return this.points[ROPE_POINTS - 1]!;
  }
  get mid(): Vector3 {
    return this.points[Math.floor(ROPE_POINTS * 0.86)]!;
  }
}

/** Dibuja cuerdas por tramos: látigos, gancho y quien venga arrastrado. */
export class Ropes {
  private readonly parts: Batches<'cord' | 'knot' | 'weight'>;
  private readonly m = new Matrix4();
  private readonly front = new Vector3(0, 0.3, 1);
  private readonly buf = Array.from({ length: 13 }, () => new Vector3());
  private readonly f: Flash = { r: 0, g: 0, b: 0, boost: 0 };
  boost = 0;

  constructor(scene: Scene) {
    this.parts = new Batches(
      scene,
      {
        cord: new Geo().cyl(0.032, 0.032, 1.04, 5, PAL.gold, { at: [0, -0.5, 0], vary: 0.12, glow: 0.75 }).build(),
        knot: new Geo().ico(0.055, 0, PAL.bronze, { vary: 0.2 }).build(),
        // Contrapeso: una campanilla que marca dónde está la punta.
        weight: new Geo().lathe([[0.01, 0], [0.05, -0.03], [0.07, -0.12], [0.11, -0.2], [0, -0.17]], 6, PAL.bronze, { vary: 0.2 }).ico(0.06, 0, PAL.coral, { at: [0, -0.2, 0], glow: 3 }).build(),
      },
      stylized({ instanced: true, rim: 0.8 }),
      200,
    );
  }

  push(pts: readonly Vector3[], n: number, knots: boolean): void {
    this.f.boost = this.boost;
    for (let i = 0; i < n - 1; i++) {
      const a = pts[i]!;
      const b = pts[i + 1]!;
      this.parts.push('cord', boneMatrix(a, b, this.front, this.m, a.distanceTo(b)), this.f);
      if (knots && i % 6 === 5) this.parts.push('knot', this.m.makeTranslation(a.x, a.y, a.z), this.f);
    }
    this.parts.push('weight', boneMatrix(pts[n - 1]!, this.ahead(pts[n - 2]!, pts[n - 1]!), this.front, this.m), this.f);
  }
  private readonly tmp = new Vector3();
  private ahead(a: Vector3, b: Vector3): Vector3 {
    return this.tmp.copy(b).multiplyScalar(2).sub(a);
  }

  /** Cuerda entre dos puntos, con panza `sag` en metros. */
  taut(a: Vector3, b: Vector3, sag: number): void {
    const n = this.buf.length;
    for (let i = 0; i < n; i++) {
      const s = i / (n - 1);
      this.buf[i]!.lerpVectors(a, b, s).y += Math.sin(s * Math.PI * 3) * sag * 0.5;
    }
    this.push(this.buf, n, false);
  }

  flush(): void {
    this.parts.flush();
  }
}
