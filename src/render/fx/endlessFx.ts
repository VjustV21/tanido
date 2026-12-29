import { Matrix4, Quaternion, Vector3, type Object3D } from 'three';
import { damp } from '../../core/math';
import type { EndlessRun } from '../../sim/endless/run';
import { Batches, type Flash } from '../batch';
import { Geo } from '../geo';
import { stylized } from '../materials';
import { PAL } from '../palette';

/** Lo que las mejoras enseñan sobre el personaje: las esquirlas que giran y la piel de bronce. */
export class EndlessFx {
  private readonly parts: Batches<'shard' | 'plate'>;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly v = new Vector3();
  private readonly s = new Vector3();
  private readonly flash: Flash = { r: 0, g: 0, b: 0, boost: 0 };
  private plateK = 0;

  constructor(scene: Object3D) {
    this.parts = new Batches(
      scene,
      {
        shard: new Geo().cone(0.17, 0.62, 3, PAL.bronze, { rot: [Math.PI / 2, 0, 0], vary: 0.2 }).box(0.05, 0.05, 0.5, PAL.coral, { at: [0, 0.06, 0], glow: 1.6 }).build(),
        plate: new Geo().box(0.3, 0.42, 0.035, PAL.bronze, { vary: 0.25 }).box(0.2, 0.03, 0.05, PAL.coralHot, { glow: 0.8 }).build(),
      },
      stylized({ instanced: true, rim: 0.5, metalness: 0.4 }),
      16,
      false,
    );
  }

  update(run: EndlessRun | null, root: Vector3, dt: number): void {
    const { m, q, v, s, flash } = this;
    const kit = run?.kit;
    const n = kit?.shards ?? 0;
    for (let i = 0; i < n; i++) {
      const a = kit!.spin + (i / n) * Math.PI * 2;
      v.set(root.x + Math.sin(a) * 2.1, root.y + 1.05 + Math.sin(a * 2) * 0.16, root.z + Math.cos(a) * 2.1);
      flash.boost = 0.25;
      this.parts.push('shard', m.compose(v, q.setFromAxisAngle(UP, a + Math.PI / 2), s.setScalar(1)), flash);
    }
    this.plateK = damp(this.plateK, kit?.shield ? 1 : 0, 9, dt);
    if (this.plateK > 0.02) {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 - (run!.state.time + 1) * 0.012;
        const r = 0.78 + (1 - this.plateK) * 0.9;
        v.set(root.x + Math.sin(a) * r, root.y + 0.75 + (i % 2) * 0.55, root.z + Math.cos(a) * r);
        flash.boost = 0;
        this.parts.push('plate', m.compose(v, q.setFromAxisAngle(UP, a), s.setScalar(0.62 * this.plateK)), flash);
      }
    }
    this.parts.flush();
  }
}
const UP = new Vector3(0, 1, 0);
