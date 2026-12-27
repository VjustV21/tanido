import { distXZ, v3, yawTo, type Vec3 } from '../core/math';
import { DT } from '../core/time';
import { GLINT_MS } from './enemies/defs';
import type { Enemy } from './enemies/enemy';
import type { Simulation } from './sim';

/** Onda que recorre el suelo hacia fuera. Se salta o se esquiva; no se para. */
export interface GroundRing {
  id: number;
  pos: Vec3;
  r: number;
  prev: number;
  max: number;
  speed: number;
  damage: number;
  owner: Enemy;
  glinted: boolean;
  /** Ya ha pasado por la Tañedora. */
  passed: boolean;
}
/** Grosor que golpea y altura que hay que librar. */
const WIDTH = 0.5;
export const RING_HEIGHT = 0.75;

export class RingField {
  readonly items: GroundRing[] = [];
  private next = 1;
  constructor(private readonly sim: Simulation) {}

  cast(owner: Enemy, speed: number, max: number, damage: number): void {
    const pos = v3(owner.pos.x, owner.pos.y, owner.pos.z);
    this.items.push({ id: this.next++, pos, r: 0.6, prev: 0.6, max, speed, damage, owner, glinted: false, passed: false });
    this.sim.emit({ type: 'ring', pos: v3(pos.x, pos.y, pos.z), max });
  }

  step(scale: number): void {
    const { player: p } = this.sim;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const w = this.items[i]!;
      w.prev = w.r;
      w.r += w.speed * DT * scale;
      if (w.r > w.max || !w.owner.alive) {
        this.items.splice(i, 1);
        continue;
      }
      if (w.passed || !p.alive) continue;
      const d = distXZ(w.pos, p.pos);
      const left = d - p.radius - WIDTH - w.r;
      // El mismo pacto que cualquier golpe: el destello llega con la antelación de siempre.
      if (!w.glinted && left / w.speed <= GLINT_MS / 1000 && d < w.max) {
        w.glinted = true;
        this.sim.emit({ type: 'glint', enemyId: w.owner.id, pos: v3(p.pos.x, p.pos.y + 0.2, p.pos.z), parryable: false });
      }
      if (left > 0) continue;
      if (w.r - WIDTH > d + p.radius) {
        w.passed = true;
        continue;
      }
      if (Math.abs(p.pos.y - w.pos.y) > RING_HEIGHT) continue;
      if (p.receive(w.owner, w.damage, 7, false, yawTo(w.pos, p.pos)) !== 'evitado' || p.state === 'esquiva') w.passed = true;
    }
  }
}
