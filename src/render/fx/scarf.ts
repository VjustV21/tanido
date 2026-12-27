import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, Vector3, type Material, type Object3D } from 'three';
import type { Cloth } from '../look';

const N = 11;

/** Tela que cuelga de la nuca: cadena de Verlet. Es la firma del movimiento de cada personaje. */
export class Scarf {
  private readonly p = Array.from({ length: N }, () => new Vector3());
  private readonly q = Array.from({ length: N }, () => new Vector3());
  private readonly geo = new BufferGeometry();
  private readonly pos = new Float32Array(N * 6);
  private readonly tmp = new Vector3();
  private readonly side = new Vector3();
  private ready = false;
  private acc = 0;

  constructor(scene: Object3D, mat: Material, private readonly cloth: Cloth) {
    const col = new Float32Array(N * 6);
    const glow = new Float32Array(N * 2).fill(cloth.glow);
    const idx: number[] = [];
    for (let i = 0; i < N; i++) {
      const c = cloth.from.clone().lerp(cloth.to, i / N);
      col.set([c.r, c.g, c.b, c.r, c.g, c.b], i * 6);
      if (i < N - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    this.geo.setIndex(idx);
    this.geo.setAttribute('position', new BufferAttribute(this.pos, 3).setUsage(DynamicDrawUsage));
    this.geo.setAttribute('normal', new BufferAttribute(new Float32Array(N * 6).fill(0.577), 3));
    this.geo.setAttribute('color', new BufferAttribute(col, 3));
    this.geo.setAttribute('glow', new BufferAttribute(glow, 1));
    const mesh = new Mesh(this.geo, mat);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    scene.add(mesh);
  }

  update(anchor: Vector3, yaw: number, ground: number, dt: number, now: number): void {
    const { length: SEG, phase, width, flare, drag = 0.965 } = this.cloth;
    if (!this.ready || this.p[0]!.distanceTo(anchor) > 4) {
      this.ready = true;
      for (let i = 0; i < N; i++) {
        this.p[i]!.set(anchor.x - Math.sin(yaw) * SEG * i * 0.6, anchor.y - SEG * i * 0.7, anchor.z - Math.cos(yaw) * SEG * i * 0.6);
        this.q[i]!.copy(this.p[i]!);
      }
    }
    // Paso fijo propio: la tela no debe depender de los fps.
    this.acc = Math.min(this.acc + dt, 0.05);
    const h = 1 / 90;
    while (this.acc >= h) {
      this.acc -= h;
      this.p[0]!.copy(anchor);
      for (let i = 1; i < N; i++) {
        const p = this.p[i]!;
        const q = this.q[i]!;
        this.tmp.subVectors(p, q).multiplyScalar(drag);
        q.copy(p);
        const gust = Math.sin(now * 3.1 + i * 0.7 + phase) * 1.6;
        p.add(this.tmp);
        p.x += (gust * Math.cos(yaw) - Math.sin(yaw) * 2.2) * h * h * 2;
        p.z += (-gust * Math.sin(yaw) - Math.cos(yaw) * 2.2) * h * h * 2;
        p.y -= 11 * h * h;
        if (p.y < ground + 0.05) p.y = ground + 0.05;
      }
      for (let k = 0; k < 3; k++) {
        for (let i = 1; i < N; i++) {
          const a = this.p[i - 1]!;
          const b = this.p[i]!;
          this.tmp.subVectors(b, a);
          const d = this.tmp.length() || 1e-4;
          b.copy(a).addScaledVector(this.tmp, SEG / d);
        }
      }
    }
    for (let i = 0; i < N; i++) {
      const p = this.p[i]!;
      const a = this.p[Math.max(0, i - 1)]!;
      const b = this.p[Math.min(N - 1, i + 1)]!;
      this.tmp.subVectors(b, a);
      this.side.set(this.tmp.z, 0.25, -this.tmp.x);
      if (this.side.lengthSq() < 0.07) this.side.set(Math.cos(yaw), 0, -Math.sin(yaw));
      this.side.normalize().multiplyScalar(width + flare * (i / N));
      this.pos.set([p.x + this.side.x, p.y + this.side.y, p.z + this.side.z, p.x - this.side.x, p.y - this.side.y, p.z - this.side.z], i * 6);
    }
    this.geo.getAttribute('position').needsUpdate = true;
  }
}
