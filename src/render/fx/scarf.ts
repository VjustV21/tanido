import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, Vector3, type Material, type Object3D } from 'three';
import type { Cloth } from '../look';

const N = 11;
/** Pasada más larga, en segundos, y vueltas para repartir el tirón entre los nudos. */
const STEP = 1 / 90;
const PASSES = 6;
/** Lo más que el aire sostiene el pelo al caer, en m/s²; la gravedad tira con 11. */
const HAIR = 8;

/**
 * Tela que cuelga de la nuca. Es la firma del movimiento de cada personaje. Cada unión reparte su tirón
 * entre los dos nudos y solo actúa si se estira: así la tela pierde impulso, pero nunca lo gana.
 */
export class Scarf {
  private readonly p = Array.from({ length: N }, () => new Vector3());
  private readonly q = Array.from({ length: N }, () => new Vector3());
  private readonly v = Array.from({ length: N }, () => new Vector3());
  private readonly geo = new BufferGeometry();
  private readonly pos = new Float32Array(N * 6);
  private readonly tmp = new Vector3();
  private readonly side = new Vector3();
  private readonly root = new Vector3();
  private ready = false;
  /** De 0 a 1, lo rápido que va quien la lleva. */
  private pace = 0;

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
        this.v[i]!.set(0, 0, 0);
      }
      this.root.copy(anchor);
    }
    if (dt > 0) {
      this.pace += (Math.min(1, this.root.distanceTo(anchor) / dt / 9) - this.pace) * (1 - Math.exp(-8 * dt));
      const span = Math.min(dt, 0.05);
      const steps = Math.ceil(span / STEP - 1e-6);
      for (let k = 1; k <= steps; k++) {
        this.p[0]!.lerpVectors(this.root, anchor, k / steps);
        this.step(span / steps, yaw, ground + 0.05, SEG, drag, now + phase / 3.1);
      }
      this.root.copy(anchor);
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

  private step(h: number, yaw: number, floor: number, seg: number, drag: number, now: number): void {
    const { p, q, v, tmp } = this;
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    const keep = drag ** (h * 90);
    for (let i = 1; i < N; i++) {
      // Brisa de siempre y, a la carrera, una onda que baja por la tela.
      const gust = Math.sin(now * 3.1 + i * 0.7) * 3.2 + Math.sin(now * 13 - i * 1.1) * 12 * this.pace;
      const u = v[i]!;
      u.x += (gust * cos - sin * 4.4) * h;
      u.z += (-gust * sin - cos * 4.4) * h;
      u.y -= 11 * h;
      const fall = u.y;
      u.multiplyScalar(keep);
      // El aire levanta la tela al caer; el pelo pesa y solo se queda flotando.
      if (this.cloth.knot) u.y = Math.min(u.y, Math.max(fall, fall + HAIR * h));
      q[i]!.copy(p[i]!);
      p[i]!.addScaledVector(u, h);
    }
    for (let k = 0; k < PASSES; k++) {
      for (let i = 1; i < N; i++) {
        this.pull(i - 1, i, seg, Infinity, 1);
        // Un pliegue, sí; doblarse sobre sí misma, no.
        if (i > 1) this.pull(i - 2, i, 0, seg * 1.1, 0.2);
      }
    }
    for (let i = 1; i < N; i++) {
      const b = p[i]!;
      // Nunca más lejos de la nuca que su largo, por fuerte que sea el tirón.
      tmp.subVectors(b, p[0]!);
      const far = tmp.length();
      if (far > seg * i) b.addScaledVector(tmp, (seg * i) / far - 1);
      if (b.y < floor) {
        // El suelo la para y la arrastra; no la empuja.
        b.y = floor;
        q[i]!.y = Math.max(q[i]!.y, floor);
        b.x += (q[i]!.x - b.x) * 0.2;
        b.z += (q[i]!.z - b.z) * 0.2;
      }
      v[i]!.subVectors(b, q[i]!).divideScalar(h);
    }
  }

  /** Acerca dos nudos si pasan de `max` (o los separa si no llegan a `min`), a medias; la raíz no cede. */
  private pull(a: number, b: number, max: number, min: number, k: number): void {
    const [u, w] = [this.p[a]!, this.p[b]!];
    this.tmp.subVectors(w, u);
    const d = this.tmp.length();
    if (d < 1e-5) return;
    const want = max > 0 && d > max ? max : min < Infinity && d < min ? min : d;
    this.tmp.multiplyScalar(((want - d) / d) * k * (a === 0 ? 1 : 0.5));
    w.add(this.tmp);
    if (a > 0) u.sub(this.tmp);
  }
}
