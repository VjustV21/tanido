import { Matrix4, Vector3 } from 'three';
import { clamp } from '../../core/math';
import { Spring } from './life';

/** Dónde ha entrado un golpe: decide qué parte cede y hacia dónde gira el cuerpo. */
export type Zone = 'cabeza' | 'tronco' | 'piernas';
/** `h`: altura del golpe sobre los pies, de 0 a 1. */
export const zoneOf = (h: number): Zone => (h > 0.72 ? 'cabeza' : h < 0.34 ? 'piernas' : 'tronco');

const GRAVITY = 17;
/** Tumbado del todo, en grados. */
const FLAT = 88;

/**
 * Cuerpo que cae con peso. Mientras vuela gira con el impulso del golpe y los brazos van sueltos, cada
 * mano con su inercia; al tocar el suelo se tiende por el lado que le toque y rebota; y al levantarse, los
 * músculos vuelven a mandar poco a poco. Solo dibujo: la simulación dice dónde está y qué le pasa.
 */
export class Ragdoll {
  /** Cabeceo y alabeo del cuerpo entero, en grados. */
  tumble = 0;
  roll = 0;
  private tumbleV = 0;
  private rollV = 0;
  /** 1 = la postura manda; 0 = trapo. */
  muscle = 1;
  private readonly hand = [new Vector3(), new Vector3()] as const;
  private readonly was = [new Vector3(), new Vector3()] as const;
  private ready = false;
  private down = false;
  private readonly t = new Vector3();
  private readonly inv = new Matrix4();
  /** La cabeza cuelga y llega tarde. */
  readonly neck = new Spring();

  /** Un golpe: `along` y `aside` dicen hacia dónde empuja respecto al frente. */
  knock(along: number, aside: number, force: number, zone: Zone): void {
    // En la cabeza vuelca; en las piernas se las quita de debajo y gira al revés.
    const k = zone === 'cabeza' ? 420 : zone === 'tronco' ? 230 : -330;
    this.tumbleV = clamp(this.tumbleV * 0.4 + along * k * force, -620, 620);
    this.rollV = clamp(this.rollV * 0.4 - aside * Math.abs(k) * 0.8 * force, -420, 420);
    this.muscle = Math.min(this.muscle, 0.25);
    this.neck.v -= along * 260 * force;
  }
  /** Choca con un muro: el giro se invierte y se queda sin aire. */
  slam(): void {
    this.tumbleV *= -0.55;
    this.rollV *= -0.6;
    this.muscle = 0;
    this.neck.v += Math.sign(this.tumbleV || 1) * 300;
  }

  /** `limp`: en el aire o en el suelo sin mandar. `floor`: altura del suelo, o muy abajo. */
  turn(dt: number, limp: boolean, grounded: boolean): void {
    if (dt <= 0) return;
    this.muscle = clamp(this.muscle + (limp ? -4 : 2.6) * dt, 0, 1);
    for (let left = Math.min(dt, 0.06); left > 1e-6; left -= 0.012) {
      const h = Math.min(0.012, left);
      if (limp && !grounded) {
        // En el aire apenas se frena; pasada la vuelta de campana, tira hacia tumbado.
        const over = Math.abs(this.tumble) > 115 ? (Math.sign(this.tumble) * 115 - this.tumble) * 30 : 0;
        this.tumbleV += (over - this.tumbleV * 0.7) * h;
        this.rollV += (-this.roll * 14 - this.rollV * 1.4) * h;
        this.down = false;
      } else {
        if (limp && !this.down) {
          this.down = true;
          // Lo que traía de caída se gasta en un bote.
          this.tumbleV *= -0.3;
          this.muscle = 0;
        }
        const lie = Math.abs(this.tumble) > 25 || Math.abs(this.tumbleV) > 40 ? Math.sign(Math.abs(this.tumble) > 8 ? this.tumble : this.tumbleV) : -1;
        const goal = limp ? lie * FLAT : 0;
        const [k, c] = limp ? [230, 17] : [95, 17];
        this.tumbleV += ((goal - this.tumble) * k - this.tumbleV * c) * h;
        this.rollV += (-this.roll * 160 - this.rollV * 15) * h;
      }
      this.tumble += this.tumbleV * h;
      this.roll = clamp(this.roll + this.rollV * h, -75, 75);
    }
    this.neck.to(clamp(-this.tumbleV * 0.05, -28, 28) * (1 - this.muscle), 16, 0.35, dt);
  }

  /**
   * Las manos sueltas. `root`: el cuerpo en el mundo; `shoulder` y `pose`, en su espacio, para cada lado.
   * Escribe en `pose` dónde quedan.
   */
  arms(dt: number, root: Matrix4, shoulder: readonly [Vector3, Vector3], pose: readonly [Vector3, Vector3], reach: number, size: number, floor: number): void {
    const loose = 1 - this.muscle;
    if (loose < 0.02) {
      this.ready = false;
      return;
    }
    this.inv.copy(root).invert();
    for (const i of [0, 1] as const) {
      const [now, was] = [this.hand[i], this.was[i]];
      const goal = this.t.copy(pose[i]).applyMatrix4(root);
      if (!this.ready || now.distanceTo(goal) > 4) {
        now.copy(goal);
        was.copy(goal);
      } else if (dt > 0) {
        const keep = Math.exp(-1.6 * dt);
        const [vx, vy, vz] = [(now.x - was.x) * keep, (now.y - was.y) * keep, (now.z - was.z) * keep];
        was.copy(now);
        now.x += vx;
        now.y += vy - GRAVITY * dt * dt;
        now.z += vz;
        // Lo que queda de fuerza tira de la mano hacia su sitio.
        now.lerp(goal, 1 - Math.exp(-(1.5 + this.muscle * 22) * dt));
      }
      const from = this.t.copy(shoulder[i]).applyMatrix4(root);
      const far = now.distanceTo(from);
      const [least, most] = [0.22 * size, reach * size * 0.97];
      if (far > most) now.sub(from).multiplyScalar(most / far).add(from);
      else if (far < least) now.sub(from).multiplyScalar(least / Math.max(1e-3, far)).add(from);
      if (now.y < floor + 0.07) {
        now.y = floor + 0.07;
        // El suelo frena lo que arrastra.
        was.x += (now.x - was.x) * 0.4;
        was.z += (now.z - was.z) * 0.4;
      }
      pose[i].lerp(this.t.copy(now).applyMatrix4(this.inv), loose);
    }
    this.ready = true;
  }
}
