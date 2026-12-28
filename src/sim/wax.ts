import { distXZ, v3, yawTo, type Vec3 } from '../core/math';
import { ticks } from '../core/time';
import { GLINT_MS } from './enemies/defs';
import type { Enemy } from './enemies/enemy';
import type { Simulation } from './sim';

/** Charco de cera caliente: no quema, pero agarra los pies. */
export interface Pool {
  id: number;
  pos: Vec3;
  r: number;
  age: number;
  life: number;
}
/** Goterón que cae de lo alto: su sombra avisa dónde. */
export interface Falling {
  id: number;
  pos: Vec3;
  r: number;
  /** Ticks que le quedan, y los que tenía. */
  left: number;
  total: number;
  damage: number;
  owner: Enemy;
  glinted: boolean;
}

/** Paso dentro de un charco. */
export const STICKY = 0.58;
/** Ticks que tarda en extenderse y en cuajar. */
export const SPREAD = 14;
const SET = 50;
const MAX_POOLS = 12;
const LIFE = ticks(9000);

export class WaxField {
  readonly pools: Pool[] = [];
  readonly drops: Falling[] = [];
  private next = 1;
  constructor(private readonly sim: Simulation) {}

  pour(pos: Vec3, r: number, life = LIFE): void {
    const floor = this.sim.physics.raycast(pos.x, pos.y + 1, pos.z, 0, -1, 0, 2.5);
    if (!floor) return;
    if (this.pools.length >= MAX_POOLS) this.pools.shift();
    const p = v3(pos.x, pos.y + 1 - floor.dist, pos.z);
    this.pools.push({ id: this.next++, pos: p, r, age: 0, life });
    this.sim.emit({ type: 'pour', pos: v3(p.x, p.y, p.z), radius: r });
  }
  drop(owner: Enemy, pos: Vec3, r: number, delay: number, damage: number): void {
    this.drops.push({ id: this.next++, pos, r, left: delay, total: delay, damage, owner, glinted: false });
  }
  clear(): void {
    this.pools.length = this.drops.length = 0;
  }

  /** Lo que mide ahora: se extiende al caer y mengua al cuajar. */
  size(p: Pool): number {
    return p.r * Math.min(1, 0.3 + (0.7 * p.age) / SPREAD, (p.life - p.age) / SET);
  }
  /** Cuánto anda quien pisa aquí: 1 = suelo limpio. */
  grip(at: Vec3): number {
    return this.pools.some((p) => Math.abs(at.y - p.pos.y) < 0.4 && distXZ(at, p.pos) < this.size(p)) ? STICKY : 1;
  }

  step(scale: number): void {
    const { player: p } = this.sim;
    for (let i = this.pools.length - 1; i >= 0; i--) if ((this.pools[i]!.age += scale) >= this.pools[i]!.life) this.pools.splice(i, 1);
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i]!;
      if (!d.owner.alive) {
        this.drops.splice(i, 1);
        continue;
      }
      d.left -= scale;
      const under = p.alive && distXZ(d.pos, p.pos) < d.r + p.radius && p.pos.y - d.pos.y < 2.5;
      // Avisa con la antelación de siempre; a quien se mete debajo cuando ya era tarde para avisar, no le da.
      if (!d.glinted && under && d.left <= ticks(GLINT_MS) && d.left > ticks(GLINT_MS) - 3) {
        d.glinted = true;
        this.sim.emit({ type: 'glint', enemyId: -1, pos: v3(p.pos.x, p.pos.y + 1.9, p.pos.z), parryable: false });
      }
      if (d.left > 0) continue;
      this.drops.splice(i, 1);
      this.sim.emit({ type: 'splash', pos: v3(d.pos.x, d.pos.y + 0.3, d.pos.z) });
      if (under && d.glinted) p.receive(d.owner, d.damage, 6, false, yawTo(d.pos, p.pos));
      this.pour(d.pos, d.r * 1.15);
    }
  }
}
