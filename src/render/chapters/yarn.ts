import { Color, Matrix4, Quaternion, Vector3, type BufferGeometry, type Object3D } from 'three';
import { YARN_R, type Ball } from '../../sim/yarn';
import { Batches } from '../batch';
import { Geo, cached } from '../geo';
import { stylized } from '../materials';

const [WOOL, DARK] = [new Color('#d93a4e'), new Color('#a4243c')];
/** Un ovillo de radio uno. */
export function yarnGeo(): BufferGeometry {
  const g = new Geo({ bevel: 0, crease: 1.4 }).ico(0.93, 3, DARK);
  for (let i = 0; i < 15; i++) g.torus(0.955, 0.052, 22, i % 3 ? WOOL : DARK, { rot: [i * 0.42, i * 1.13, i * 0.77], vary: 0.06 });
  return g.build(true);
}

/** Los ovillos que ruedan, en los tejados o donde Mario los eche. */
export class YarnBalls {
  private parts: Batches<'ovillo'> | null = null;
  private readonly m = new Matrix4();
  private readonly at = new Vector3();
  private readonly axis = new Vector3();
  private readonly size = new Vector3();
  private readonly q = new Quaternion();
  constructor(private readonly parent: Object3D) {}

  draw(items: readonly Ball[], alpha: number): void {
    // Sin ovillos no hay nada que preparar: casi nadie los tiene.
    if (!items.length && !this.parts) return;
    this.parts ??= new Batches(this.parent, cached('ovillos', () => ({ ovillo: yarnGeo() })), stylized({ instanced: true, rim: 0.5, roughness: 0.95 }), 8);
    for (const b of items) {
      this.at.set(b.prev.x + (b.pos.x - b.prev.x) * alpha, b.prev.y + (b.pos.y - b.prev.y) * alpha + YARN_R, b.prev.z + (b.pos.z - b.prev.z) * alpha);
      this.q.setFromAxisAngle(this.axis.set(Math.cos(b.yaw), 0, -Math.sin(b.yaw)), b.roll / YARN_R);
      this.parts.push('ovillo', this.m.compose(this.at, this.q, this.size.setScalar(YARN_R * Math.min(1, 0.4 + b.t / 9))));
    }
    this.parts.flush();
  }
}
