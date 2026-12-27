import { Vector3 } from 'three';
import { clamp } from '../../core/math';

/** Tramo ideal de cuerda: más corto no se nota a la distancia de la cámara. */
const SEG = 0.2;
export const MAX_SEGS = 46;
export const ROPE_RADIUS = 0.028;
/** Ningún nudo pasa de 130 m/s: por encima solo se vería un salto. */
const MAX_STEP = 130;

/**
 * Cuerda suelta como cadena de puntos (Verlet). El nudo 0 es la raíz (mano o enganche) y el último,
 * la pesa. Siempre mide lo que dice medir: la guía propone y las distancias mandan.
 */
export class Lash {
  readonly p = Array.from({ length: MAX_SEGS + 1 }, () => new Vector3());
  private readonly q = Array.from({ length: MAX_SEGS + 1 }, () => new Vector3());
  /** Dónde quiere la animación cada nudo. Lo rellena quien la conduce antes de `step`. */
  readonly guide = Array.from({ length: MAX_SEGS + 1 }, () => new Vector3());
  /** Cuántos tramos hay en uso. */
  m = 2;
  length = 0.3;
  private readonly d = new Vector3();

  get seg(): number {
    return this.length / this.m;
  }
  get tip(): Vector3 {
    return this.p[this.m]!;
  }
  /** Duración del paso anterior: con cámara lenta los pasos encogen y la velocidad debe ir con ellos. */
  private last = 0;
  /** Metros por segundo de la punta en el último paso. */
  tipSpeed = 0;

  reset(root: Vector3): void {
    for (let i = 0; i <= MAX_SEGS; i++) {
      this.p[i]!.set(root.x, root.y - this.seg * Math.min(i, this.m), root.z);
      this.q[i]!.copy(this.p[i]!);
    }
    this.tipSpeed = 0;
  }

  /** Suelta o recoge cuerda por la raíz: la punta ni se entera. */
  setLength(length: number, root: Vector3): void {
    this.length = Math.max(0.12, length);
    const want = clamp(Math.ceil(this.length / SEG), 2, MAX_SEGS);
    const add = want - this.m;
    if (add > 0) {
      const next = this.p[1]!.clone();
      const vel = this.d.subVectors(this.p[1]!, this.q[1]!).clone();
      for (let k = 0; k < add; k++) {
        for (const list of [this.p, this.q]) list.splice(1, 0, list.pop()!);
        const s = 1 - (k + 1) / (add + 1);
        this.p[1]!.lerpVectors(root, next, s);
        this.q[1]!.copy(this.p[1]!).addScaledVector(vel, -s);
      }
    } else {
      for (let k = 0; k < -add; k++) for (const list of [this.p, this.q]) list.push(list.splice(1, 1)[0]!);
    }
    this.m = want;
  }

  /**
   * Un paso de `h` segundos. `stiff(s)` dice cuánto manda la guía en cada punto (0 = suelta,
   * 1 = clavada), con `s` de 0 en la mano a 1 en la punta.
   */
  step(h: number, root: Vector3, stiff: ((s: number) => number) | null, floor: number, body: Vector3 | null, drag = 1.1): void {
    const { p, q, guide, m, d } = this;
    const damp = Math.exp(-drag * h) * (this.last > 0 ? h / this.last : 1);
    this.last = h;
    const cap = MAX_STEP * h;
    const tx = p[m]!.x;
    const ty = p[m]!.y;
    const tz = p[m]!.z;
    for (let i = 1; i <= m; i++) {
      const a = p[i]!;
      d.subVectors(a, q[i]!).multiplyScalar(damp);
      const v = d.length();
      if (v > cap) d.multiplyScalar(cap / v);
      q[i]!.copy(a);
      a.add(d);
      // La pesa cae más que el cordel: mantiene la punta viva.
      a.y -= (i === m ? 26 : 17) * h * h;
      const k = stiff ? stiff(i / m) : 0;
      if (k > 0) a.lerp(guide[i]!, k);
    }
    p[0]!.copy(root);
    q[0]!.copy(root);
    // Una soga gruesa no hace zigzag: alisa las arrugas cortas y deja vivas las ondas largas.
    for (let i = 1; i < m; i++) {
      d.addVectors(p[i - 1]!, p[i + 1]!).multiplyScalar(0.5).sub(p[i]!).multiplyScalar(0.14);
      p[i]!.add(d);
      q[i]!.add(d);
    }
    const seg = this.seg;
    for (let it = 0; it < 7; it++) {
      for (let i = 1; i <= m; i++) {
        const a = p[i - 1]!;
        const b = p[i]!;
        d.subVectors(b, a);
        const l = d.length();
        if (l < 1e-6) {
          b.y -= seg;
          continue;
        }
        const e = (l - seg) / l;
        if (i === 1) b.addScaledVector(d, -e);
        else {
          a.addScaledVector(d, e * 0.5);
          b.addScaledVector(d, -e * 0.5);
        }
      }
      // La trenza no se dobla en ángulo vivo.
      if (it % 3 === 2) {
        for (let i = 2; i <= m; i++) {
          const a = p[i - 2]!;
          const b = p[i]!;
          d.subVectors(b, a);
          const l = d.length();
          if (l >= seg * 1.45 || l < 1e-6) continue;
          const e = ((seg * 1.45 - l) / l) * 0.3;
          if (i > 2) a.addScaledVector(d, -e);
          b.addScaledVector(d, e);
        }
      }
      for (let i = 1; i <= m; i++) this.collide(p[i]!, q[i]!, i * seg, floor, body);
    }
    // Último repaso desde la raíz: longitud exacta, sin estirones.
    for (let i = 1; i <= m; i++) {
      const a = p[i - 1]!;
      const b = p[i]!;
      d.subVectors(b, a);
      const l = d.length() || 1e-6;
      b.copy(a).addScaledVector(d, seg / l);
      if (b.y < floor) this.slide(a, b, seg, floor);
    }
    this.tipSpeed = Math.hypot(p[m]!.x - tx, p[m]!.y - ty, p[m]!.z - tz) / h;
  }

  private collide(a: Vector3, last: Vector3, arc: number, floor: number, body: Vector3 | null): void {
    if (a.y < floor) {
      a.y = floor;
      last.x += (a.x - last.x) * 0.06;
      last.z += (a.z - last.z) * 0.06;
    }
    // Cilindro del cuerpo: la cuerda lo rodea en vez de cruzarlo.
    if (!body || arc < 0.25 || a.y < body.y || a.y > body.y + 1.75) return;
    const dx = a.x - body.x;
    const dz = a.z - body.z;
    const r = Math.hypot(dx, dz);
    const min = a.y > body.y + 1.45 ? 0.2 : 0.3;
    if (r >= min) return;
    if (r < 1e-4) a.x += min;
    else {
      a.x = body.x + (dx / r) * min;
      a.z = body.z + (dz / r) * min;
    }
  }

  /** Lleva `b` al suelo conservando la distancia a `a`. */
  slide(a: Vector3, b: Vector3, seg: number, floor: number): void {
    const dy = floor - a.y;
    const flat = Math.sqrt(Math.max(0, seg * seg - dy * dy));
    let dx = b.x - a.x;
    let dz = b.z - a.z;
    const l = Math.hypot(dx, dz);
    if (l < 1e-5) dx = flat;
    else {
      dx *= flat / l;
      dz *= flat / l;
    }
    b.set(a.x + dx, Math.max(floor, a.y - seg), a.z + dz);
  }

  /** Empujón a la mitad final: el chasquido de la recogida. */
  flick(x: number, y: number, z: number, h: number): void {
    for (let i = 1; i <= this.m; i++) {
      const k = (i / this.m) ** 2 * h;
      this.q[i]!.x -= x * k;
      this.q[i]!.y -= y * k;
      this.q[i]!.z -= z * k;
    }
  }
}
