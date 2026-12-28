import { Matrix4, Vector3 } from 'three';
import { clamp, lerp } from '../../core/math';

/** Cómo pisa un cuerpo. Tiempos en segundos, distancias en metros. */
export interface Gait {
  /** Lo que dura un ciclo de dos pasos andando y corriendo. Más largo es más pesado. */
  cycle: readonly [walk: number, run: number];
  /** Velocidad a la que ya se corre del todo. */
  full: number;
  /** Lo que avanza el cuerpo, como mucho, sobre un pie plantado. */
  reach: number;
  /** Rebote vertical de la cadera a la carrera. */
  bob: number;
  /** Lo que sube el pie a la carrera; menos es más pesado. */
  lift?: number;
  /** Sus pasos solo suenan al andar, no al recolocarse en los golpes. */
  hush?: boolean;
}

const TAU = Math.PI * 2;
/** Parte del ciclo que un pie pasa en el suelo al andar. Al correr sale de `reach`. */
const DUTY = 0.62;
/** Fuera de la zancada: cuánto se aleja un pie de su sitio antes de dar un paso, y lo que tarda. */
const SLACK = 0.2;
const FAR = 0.62;
const STEP = 0.13;
/** Más lejos del cuerpo que esto no llega la pierna: el pie se suelta aunque el otro esté en el aire. */
const LEG = 0.74;
/** Más deprisa que esto no se puede plantar un pie: va por el aire. */
const GLIDE = 3.4;
const LIFTED = 0.045;

interface Foot {
  /** En el mundo: donde está plantado, y donde se dibuja. */
  readonly lock: Vector3;
  readonly at: Vector3;
  readonly was: Vector3;
  /** Lo que le falta para llegar a su sitio cuando va por el aire. */
  readonly off: Vector3;
  readonly from: Vector3;
  planted: boolean;
  k: number;
  lift: number;
  /** 1 = la suela plana contra el suelo. */
  flat: number;
}

export interface Stand {
  /** Zancada en radianes: en π/2 el pie derecho toca el suelo por delante. `null` = no va andando. */
  stride: number | null;
  speed: number;
  /** Rumbo de la marcha respecto al cuerpo. */
  heading: number;
  grounded: boolean;
}

/**
 * Pies que no patinan: cada uno se planta en un punto del mundo y se queda ahí hasta que toca dar un
 * paso. Andando manda el ciclo; en los golpes, la postura dice dónde debería estar y el pie da un paso
 * cuando se queda lejos.
 */
export class Footing {
  readonly feet: readonly [Foot, Foot] = [foot(), foot()];
  /** Pisadas dadas: con cada una suena y levanta polvo quien escuche. */
  steps = 0;
  /** Último pie en pisar. */
  last: 0 | 1 = 0;
  private readonly want = new Vector3();
  private readonly tmp = new Vector3();

  /** `size`: talla del cuerpo. La zancada se acorta con él y el tobillo queda más cerca del suelo. */
  constructor(readonly gait: Gait, private readonly size = 1) {}

  /** Radianes de zancada que avanza el ciclo en `dt`. */
  advance(speed: number, dt: number): number {
    return speed < 0.05 ? 0 : (dt / this.cycle(speed)) * TAU;
  }
  private cycle(speed: number): number {
    const [walk, run] = this.gait.cycle;
    return lerp(walk, run, clamp(speed / this.gait.full, 0, 1));
  }
  /** Metros sobre un pie y parte del ciclo que dura. */
  private stance(speed: number): readonly [number, number] {
    const lap = Math.max(0.05, speed * this.cycle(speed));
    const len = Math.min(lap * DUTY, this.gait.reach * this.size);
    return [len, len / lap];
  }
  /** Sube y baja con cada apoyo: lo más bajo, con el peso justo encima del pie. */
  sink(stride: number, speed: number): number {
    const [, duty] = this.stance(speed);
    const run = clamp(speed / this.gait.full, 0, 1);
    return -Math.cos(((stride / TAU - 0.25 - duty / 2) * 2) * TAU) * this.gait.bob * run;
  }

  /** `pose`: dónde quiere cada pie la postura, en espacio raíz. Escribe ahí mismo dónde queda. */
  update(pose: readonly [Vector3, Vector3], root: Matrix4, inv: Matrix4, dt: number, s: Stand): void {
    const floor = this.tmp.setFromMatrixPosition(root).y;
    for (const i of [0, 1] as const) {
      const f = this.feet[i];
      const w = this.want.copy(pose[i]);
      if (s.stride !== null && s.speed > 0.35) this.walk(f, i, w, root, dt, s, s.stride);
      else this.stand(f, i, w, root, dt, s.grounded);
      if (f.planted) f.at.y = floor + 0.06 * this.size;
      f.flat += clamp((f.planted && s.grounded ? 1 : 0) - f.flat, -dt * 9, dt * 14);
      pose[i].copy(f.at).applyMatrix4(inv);
    }
  }

  private walk(f: Foot, i: 0 | 1, w: Vector3, root: Matrix4, dt: number, s: Stand, stride: number): void {
    const [far, duty] = this.stance(s.speed);
    // Aquí todo va en el espacio del cuerpo.
    const len = far / this.size;
    const phase = (((stride / TAU - 0.25 + i * 0.5) % 1) + 1) % 1;
    const side = i ? 0.1 : -0.1;
    const sin = Math.sin(s.heading);
    const cos = Math.cos(s.heading);
    const down = phase < duty;
    if (down && !f.planted) {
      // Pisa donde le toca; si entra a mitad de apoyo, en el punto que ya llevaría recorrido.
      const z = len * (0.5 - phase / duty);
      w.set(side + sin * z, 0.06, cos * z).applyMatrix4(root);
      f.off.copy(f.at).sub(w).setY(0);
      if (f.off.length() > 0.3) f.off.setLength(0.3);
      f.lock.copy(w).add(f.off);
      this.plant(f, i);
    } else if (!down && f.planted) {
      f.planted = false;
      f.from.copy(f.lock).applyMatrix4(this.inverse(root));
    }
    if (f.planted) {
      f.at.copy(f.lock);
      return;
    }
    const k = clamp((phase - duty) / (1 - duty), 0, 1);
    const run = clamp(s.speed / this.gait.full, 0, 1);
    const e = k * k * (3 - 2 * k);
    // Al correr el talón sube por detrás antes de que la rodilla lo lleve adelante.
    const high = Math.sin(Math.PI * k ** 0.75) * (0.07 + (this.gait.lift ?? 0.3) * run) * (k < 0.5 ? 1 : 1 - run * 0.3);
    w.set(lerp(f.from.x, side + sin * len * 0.5, e), 0.06 + high, lerp(f.from.z, cos * len * 0.5 + 0.06 * run * Math.sin(Math.PI * k), e)).applyMatrix4(root);
    this.fly(f, w, dt);
  }

  private stand(f: Foot, i: 0 | 1, w: Vector3, root: Matrix4, dt: number, grounded: boolean): void {
    const raised = w.y - 0.06;
    w.applyMatrix4(root);
    const pace = dt > 0 ? this.flatDistance(w, f.was) / dt : 0;
    f.was.copy(w);
    if (dt === 0) return;
    // Aparece en otro sitio: no hay paso que dar.
    if (this.flatDistance(w, f.at) > 4) {
      f.planted = false;
      f.off.set(0, 0, 0);
    }
    if (f.planted) {
      const gap = this.flatDistance(w, f.lock);
      const other = this.feet[i ? 0 : 1];
      const go = !grounded || raised > LIFTED || gap > FAR || this.flatDistance(f.lock, this.tmp) > LEG || (gap > SLACK && (other.planted || !grounded));
      if (!go) {
        f.at.copy(f.lock);
        return;
      }
      f.planted = false;
      f.off.copy(f.lock).sub(w);
      f.k = 0;
    }
    f.k = Math.min(1, f.k + dt / STEP);
    const fast = pace > GLIDE;
    const arc = grounded ? Math.max(Math.sin(Math.PI * Math.min(1, f.k)) * clamp(f.off.length() * 0.35, 0.03, 0.14), fast ? 0.07 : 0) : 0;
    f.lift += (Math.max(0, arc) - f.lift) * Math.min(1, dt * 30);
    const left = f.off.length();
    f.off.multiplyScalar(Math.exp(-dt * 17));
    if (left > 1.1) f.off.setLength(1.1);
    f.at.copy(w).add(f.off);
    f.at.y += f.lift;
    if (grounded && raised < LIFTED && !fast && f.off.length() < 0.07) {
      f.lock.copy(f.at);
      f.at.y = w.y;
      this.plant(f, i);
    }
  }

  private plant(f: Foot, i: 0 | 1): void {
    f.planted = true;
    f.lift = 0;
    f.at.copy(f.lock);
    this.steps++;
    this.last = i;
  }
  private fly(f: Foot, w: Vector3, dt: number): void {
    f.was.copy(w);
    f.off.set(0, 0, 0);
    // Cerca del final va exacto; al despegar, sigue sin salto desde donde estaba.
    if (this.flatDistance(w, f.at) > 1.5) f.at.copy(w);
    else f.at.lerp(w, 1 - Math.exp(-dt * 60));
  }
  private readonly m = new Matrix4();
  private inverse(root: Matrix4): Matrix4 {
    return this.m.copy(root).invert();
  }
  private flatDistance(a: Vector3, b: Vector3): number {
    return Math.hypot(a.x - b.x, a.z - b.z);
  }
}

const foot = (): Foot => ({
  lock: new Vector3(), at: new Vector3(), was: new Vector3(), off: new Vector3(), from: new Vector3(), planted: false, k: 1, lift: 0, flat: 0,
});
