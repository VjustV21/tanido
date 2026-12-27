import type RAPIER from '@dimforge/rapier3d-compat';
import type { Rng } from '../core/rng';
import { v3, type Vec3 } from '../core/math';
import type { Physics } from './physics';

export type DebrisKind = 'bronce' | 'mascara' | 'garra' | 'cera' | 'tela';
const PIECES: readonly DebrisKind[] = ['mascara', 'garra', 'garra', 'cera', 'cera', 'tela'];
const MAX = 72;
export const DEBRIS_LIFE = 210;

export interface Debris {
  kind: DebrisKind;
  body: RAPIER.RigidBody;
  life: number;
  prev: { p: Vec3; q: RAPIER.Rotation };
}

/** Restos físicos de los Mudos al romperse. Solo decorativos: no afectan al combate. */
export class DebrisField {
  readonly items: Debris[] = [];
  constructor(
    private readonly phys: Physics,
    private readonly rng: Rng,
  ) {}

  burst(pos: Vec3, yaw: number, force: number, pieces: readonly DebrisKind[] = PIECES): void {
    for (const kind of pieces) {
      if (this.items.length >= MAX) this.drop(0);
      const p = v3(pos.x + this.rng.range(-0.3, 0.3), pos.y + this.rng.range(0.5, 1.6), pos.z + this.rng.range(-0.3, 0.3));
      const a = yaw + this.rng.range(-0.8, 0.8);
      const f = force * this.rng.range(0.4, 1.1);
      const vel = v3(Math.sin(a) * f, this.rng.range(3, 8), Math.cos(a) * f);
      const spin = v3(this.rng.range(-12, 12), this.rng.range(-12, 12), this.rng.range(-12, 12));
      const body = this.phys.addDebris(p, kind === 'mascara' ? 0.2 : 0.14, vel, spin);
      this.items.push({ kind, body, life: DEBRIS_LIFE, prev: { p, q: { x: 0, y: 0, z: 0, w: 1 } } });
    }
  }

  /** Antes de avanzar la física: guarda la pose previa para interpolar. */
  tick(): void {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const d = this.items[i]!;
      const t = d.body.translation();
      if (--d.life <= 0 || t.y < -25) {
        this.drop(i);
        continue;
      }
      d.prev.p = v3(t.x, t.y, t.z);
      d.prev.q = d.body.rotation();
    }
  }

  private drop(i: number): void {
    const [d] = this.items.splice(i, 1);
    if (d) this.phys.world.removeRigidBody(d.body);
  }
}
