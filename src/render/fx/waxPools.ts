import { Matrix4, Quaternion, Vector3, type Object3D } from 'three';
import { SPREAD, type WaxField } from '../../sim/wax';
import { Batches, type Flash } from '../batch';
import { Geo } from '../geo';
import { stylized } from '../materials';
import { PAL } from '../palette';

/** Charcos y goterones de la Madre. El charco se dibuja con lo que mide de verdad; la sombra, donde va a caer. */
export class WaxPools {
  private readonly parts: Batches<'pool' | 'skin' | 'ring' | 'blob'>;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly p = new Vector3();
  private readonly s = new Vector3();
  private readonly flash: Flash = { r: 0, g: 0, b: 0, boost: 0 };

  constructor(parent: Object3D) {
    // Borde irregular: nunca pasa del radio real.
    const blot = (k: number, y: number) => [[0.02, y], [0.6 * k, y], [0.9 * k, y * 0.8], [0.97 * k, 0.005]] as const;
    this.parts = new Batches(
      parent,
      {
        pool: new Geo().shell(blot(1, 0.05), 22, PAL.wax, { folds: 5, depth: 0.05, dent: 0.03 }, { vary: 0.05, glow: 0.12 }).build(),
        skin: new Geo().shell(blot(0.72, 0.075), 18, PAL.gold, { folds: 4, depth: 0.12, dent: 0.05 }, { vary: 0.1, glow: 0.55 }).build(),
        ring: new Geo().torus(1, 0.05, 30, PAL.coral, { rot: [Math.PI / 2, 0, 0], glow: 1.7 }).build(),
        blob: new Geo().shell([[0.02, 1.5], [0.12, 0.9], [0.34, 0.25], [0.4, -0.08], [0.26, -0.36], [0.02, -0.44]], 12, PAL.gold, { dent: 0.04 }, { glow: 0.9, vary: 0.1 }).build(),
      },
      stylized({ instanced: true, rim: 0.2 }),
      24,
      false,
    );
  }

  update(wax: WaxField, alpha: number): void {
    const { parts, m, q, p, s, flash } = this;
    for (const w of wax.pools) {
      const r = wax.size(w);
      if (r <= 0.05) continue;
      q.setFromAxisAngle(UP, w.id * 2.1);
      // Se enfría: el centro caliente se va cerrando.
      const heat = Math.max(0, 1 - Math.max(0, w.age - SPREAD) / (w.life * 0.8));
      parts.push('pool', m.compose(p.set(w.pos.x, w.pos.y, w.pos.z), q, s.set(r, 1, r)));
      if (heat > 0.05) parts.push('skin', m.compose(p.setY(w.pos.y + 0.005), q, s.set(r * heat, 1, r * heat)));
    }
    for (const d of wax.drops) {
      const t = Math.max(0, d.left - alpha) / d.total;
      flash.boost = d.glinted ? 1.6 : 0;
      q.identity();
      parts.push('ring', m.compose(p.set(d.pos.x, d.pos.y + 0.06, d.pos.z), q, s.set(d.r, 1, d.r)), flash);
      // El de dentro crece: cuando se tocan, cae.
      const k = d.r * (1 - t);
      parts.push('ring', m.compose(p, q, s.set(k, 0.6, k)), flash);
      flash.boost = 0;
      parts.push('blob', m.compose(p.setY(d.pos.y + Math.min(26, (d.left / 60) * 24)), q, s.setScalar(1.25)));
    }
    parts.flush();
  }
}
const UP = new Vector3(0, 1, 0);
