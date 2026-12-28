import { type Matrix4, Vector3 } from 'three';
import { clamp, damp } from '../../core/math';

/** Holgura de una prenda: cuánto se queda atrás cuando el cuerpo cambia de velocidad. */
export interface Give {
  /** Punto de la pieza que se sigue, en su altura. */
  at: number;
  /** Lo más que se separa, en metros. */
  max: number;
  /** Cuánto se hincha al caer y al correr, en metros. */
  puff: number;
  /** Con qué fuerza vuelve a su sitio y cuánto le dura el vaivén: menos de cada, más suelto. Por defecto, tela. */
  stiff?: number;
  brake?: number;
}
/** Desplazamiento en el espacio de la pieza y lo que se hincha hacia fuera. */
export interface Sway {
  x: number;
  y: number;
  z: number;
  puff: number;
}

/**
 * Tela ancha sobre un hueso: una masa atada con un muelle al punto que sigue. Tira hacia atrás al
 * arrancar, se pasa de largo al frenar y se llena de aire al caer. La deforma la gráfica, vértice a vértice.
 */
export class Slack implements Sway {
  x = 0;
  y = 0;
  z = 0;
  puff = 0;
  private readonly at = new Vector3();
  private readonly was = new Vector3();
  private readonly speed = new Vector3();
  private readonly off = new Vector3();
  private readonly v = new Vector3();
  private readonly tmp = new Vector3();
  private puffV = 0;
  private ready = false;

  constructor(private readonly give: Give) {}

  update(m: Matrix4, dt: number): this {
    const { at, was, speed, off, v, tmp, give } = this;
    at.set(0, give.at, 0).applyMatrix4(m);
    const far = at.distanceTo(was) > 1.5;
    if (!this.ready || far) {
      // Aparece en otro sitio: la tela va con él.
      this.ready = true;
      was.copy(at);
      speed.set(0, 0, 0);
      off.set(0, 0, 0);
      v.set(0, 0, 0);
    } else if (dt > 0) {
      const h = Math.min(dt, 0.033);
      tmp.subVectors(at, was).divideScalar(dt);
      const pull = speed.sub(tmp).multiplyScalar(0.55);
      v.add(pull.clampLength(0, 4));
      speed.copy(tmp);
      was.copy(at);
      v.addScaledVector(off, -(give.stiff ?? 210) * h).multiplyScalar(Math.exp(-(give.brake ?? 10.5) * h));
      off.addScaledVector(v, h).clampLength(0, give.max);
      const goal = clamp(-speed.y * 0.16 + Math.hypot(speed.x, speed.z) * 0.05, -0.35, 1) * give.puff;
      this.puffV = damp(this.puffV, (goal - this.puff) * 26, 18, h);
      this.puff += this.puffV * h;
    }
    // Al espacio de la pieza: la inversa de un giro es su traspuesta.
    const e = m.elements;
    this.x = off.x * e[0]! + off.y * e[1]! + off.z * e[2]!;
    this.y = off.x * e[4]! + off.y * e[5]! + off.z * e[6]!;
    this.z = off.x * e[8]! + off.y * e[9]! + off.z * e[10]!;
    return this;
  }
}
