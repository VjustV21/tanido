import { Matrix4, Quaternion, Vector3, type Object3D } from 'three';
import { lerp } from '../../core/math';
import type { GroundRing } from '../../sim/rings';
import { Batches, type Flash } from '../batch';
import { Geo } from '../geo';
import { stylized } from '../materials';
import { PAL } from '../palette';

/** Ondas por el suelo: una corona de esquirlas coral que avanza. Su altura es la que hay que saltar. */
export class GroundRings {
  private readonly parts: Batches<'shard' | 'crest'>;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly tilt = new Quaternion();
  private readonly v = new Vector3();
  private readonly s = new Vector3();
  private readonly flash: Flash = { r: 0, g: 0, b: 0, boost: 0 };

  constructor(scene: Object3D) {
    this.parts = new Batches(
      scene,
      {
        shard: new Geo().cone(0.2, 0.75, 4, PAL.coralDeep, { at: [0, 0.3, 0], glow: 1.1, vary: 0.25 }).build(),
        crest: new Geo().box(0.62, 0.08, 0.14, PAL.coralHot, { at: [0, 0.05, 0], glow: 1.8 }).build(),
      },
      stylized({ instanced: true, rim: 0.2 }),
      420,
      false,
    );
  }

  update(items: readonly GroundRing[], alpha: number, now: number): void {
    const { m, q, v, s, tilt, flash } = this;
    for (const w of items) {
      const r = lerp(w.prev, w.r, alpha);
      const z = w.owner.zone;
      // Nace y muere hundida: no aparece de golpe.
      const k = Math.min(1, (r - 0.4) / 0.9, (w.max - r) / 1.2);
      if (k <= 0) continue;
      const n = Math.min(130, Math.round(r * 9));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + w.id;
        v.set(w.pos.x + Math.sin(a) * r, w.pos.y, w.pos.z + Math.cos(a) * r);
        if (Math.hypot(v.x - z.x, v.z - z.z) > z.r + 1.6) continue;
        q.setFromAxisAngle(UP, a);
        flash.boost = 0.5 + Math.sin(now * 24 + i * 1.7) * 0.4;
        this.parts.push('crest', m.compose(v, q, s.set(1, 1, 1)), flash);
        if (i % 2) continue;
        const h = k * (0.75 + 0.35 * Math.sin(i * 2.3 + now * 13));
        tilt.setFromAxisAngle(SIDE, 0.45);
        this.parts.push('shard', m.compose(v, q.multiply(tilt), s.set(1, h, 1)), flash);
      }
    }
    this.parts.flush();
  }
}
const UP = new Vector3(0, 1, 0);
const SIDE = new Vector3(1, 0, 0);
