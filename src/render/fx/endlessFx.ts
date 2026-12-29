import { Matrix4, Quaternion, Vector3, type Object3D } from 'three';
import { damp } from '../../core/math';
import { ticks } from '../../core/time';
import { TRABA } from '../../sim/endless/modifiers';
import type { EndlessRun } from '../../sim/endless/run';
import { Batches, type Flash } from '../batch';
import { Geo } from '../geo';
import { stylized } from '../materials';
import { PAL } from '../palette';

/** Lo que las mejoras enseñan sobre el personaje: las esquirlas que giran y la piel de bronce. */
export class EndlessFx {
  private readonly parts: Batches<'shard' | 'plate' | 'rim' | 'ember'>;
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
        rim: new Geo().torus(1, 0.022, 40, PAL.coral, { rot: [Math.PI / 2, 0, 0], glow: 1.8 }).build(),
        ember: new Geo().ico(0.2, 1, PAL.coralHot, { glow: 2.2 }).build(),
      },
      stylized({ instanced: true, rim: 0.5, metalness: 0.4 }),
      32,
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
    // La Traca: el borde dice hasta dónde; el de dentro llega a él justo al reventar.
    if (run) {
      for (const f of run.fuses.slice(-24)) {
        const t = 1 - f.left / FUSE;
        flash.boost = t > 0.55 ? 0.8 : 0.1;
        v.set(f.pos.x, f.pos.y + 0.06, f.pos.z);
        this.parts.push('rim', m.compose(v, q.identity(), s.set(TRABA.traca.radius, 1, TRABA.traca.radius)), flash);
        const k = Math.max(0.05, t * TRABA.traca.radius);
        this.parts.push('rim', m.compose(v, q, s.set(k, 1, k)), flash);
        v.y += 0.35;
        this.parts.push('ember', m.compose(v, q, s.setScalar(0.6 + t * 1.5)), flash);
      }
    }
    this.parts.flush();
  }
}
const FUSE = ticks(TRABA.traca.delay);
const UP = new Vector3(0, 1, 0);
