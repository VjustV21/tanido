import { Vector3 } from 'three';
import { clamp } from '../../core/math';
import type { Zone } from './ragdoll';

/** Lo más que se aparta el dibujo de su sitio, en metros. */
export const RECOIL_MAX = 0.26;

/** Cuánto se nota en cada parte, según dónde entra: inclinación desde los pies, cintura, cabeza y rodillas. */
const PARTS: Record<Zone, readonly [lean: number, fold: number, neck: number, knee: number]> = {
  cabeza: [0.85, 0.7, 2.1, 0], tronco: [1, 1, 1, 0.25], piernas: [-0.55, -0.6, -0.7, 1],
};

/**
 * Lo que un golpe le hace a un cuerpo, solo a la vista: lo aparta un palmo hacia donde iba, lo inclina
 * por los pies, lo dobla por la cintura y le echa atrás la cabeza, cada cosa un poco después que la anterior.
 * Todo vuelve solo. La simulación no se entera.
 */
export class Recoil {
  /** Rumbo del último golpe en el mundo y su fuerza (alrededor de 1, uno de los que pesan). */
  yaw = 0;
  force = 0;
  readonly offset = new Vector3();
  private readonly speed = new Vector3();
  /** Inclinación desde los pies, en radianes, hacia `yaw`. */
  lean = 0;
  private leanV = 0;
  /** Doblez de la cintura y de la cabeza hacia `yaw`, en grados. */
  private fold = 0;
  private foldV = 0;
  private neck = 0;
  private neckV = 0;
  /** Rodillas que ceden, en metros. */
  knee = 0;
  private kneeV = 0;
  /** El golpe respecto al frente: 1, por la espalda; -1, de cara. Y hacia su izquierda. */
  along = -1;
  aside = 0;
  /** Lo mismo, ya en cabeceo y alabeo del tronco y de la cabeza. */
  bend = 0;
  tilt = 0;
  readonly whip = { x: 0, z: 0 };

  take(yaw: number, force: number, zone: Zone = 'tronco'): void {
    const [lean, fold, neck, knee] = PARTS[zone];
    // Otro golpe desde otro lado: lo que quedaba del anterior no salta de dirección, se gasta.
    const keep = clamp(Math.cos(yaw - this.yaw), 0, 1);
    this.lean *= keep;
    this.leanV *= keep;
    this.fold *= keep;
    this.foldV *= keep;
    this.neck *= keep;
    this.neckV *= keep;
    this.yaw = yaw;
    this.force = force;
    this.leanV += 9 * force * lean;
    this.foldV += 420 * force * fold;
    this.neckV -= 260 * force * neck;
    this.kneeV += 2.4 * force * knee;
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    this.speed.x += s * 7 * force;
    this.speed.z += c * 7 * force;
    // Un poco ya en el mismo cuadro: durante la parada de impacto se ve el sitio al que va.
    this.offset.x += s * 0.05 * force;
    this.offset.z += c * 0.05 * force;
    this.offset.clampLength(0, RECOIL_MAX);
  }

  update(dt: number): void {
    // Pasos cortos: con un cuadro largo, unos muelles tan duros se dispararían.
    for (let left = Math.min(dt, 0.06); left > 1e-6; left -= 0.01) {
      const h = Math.min(0.01, left);
      this.speed.addScaledVector(this.offset, -190 * h).multiplyScalar(Math.exp(-15 * h));
      this.offset.addScaledVector(this.speed, h).clampLength(0, RECOIL_MAX);
      this.leanV += (-this.lean * 260 - this.leanV * 12) * h;
      this.lean = clamp(this.lean + this.leanV * h, -0.6, 0.6);
      this.foldV += (-this.fold * 210 - this.foldV * 15) * h;
      this.fold = clamp(this.fold + this.foldV * h, -30, 30);
      this.kneeV += (-this.knee * 240 - this.kneeV * 17) * h;
      this.knee = clamp(this.knee + this.kneeV * h, 0, 0.26);
      // La cabeza sigue al tronco con retraso: primero se queda atrás y luego se pasa.
      this.neckV += ((this.fold * 0.5 - this.neck) * 300 - this.neckV * 13) * h;
      this.neck = clamp(this.neck + this.neckV * h, -26, 26);
    }
  }

  /** Reparte el golpe según hacia dónde mira el cuerpo. */
  face(yaw: number): void {
    const a = this.yaw - yaw;
    this.along = Math.cos(a);
    this.aside = Math.sin(a);
    this.bend = this.fold * this.along;
    this.tilt = -this.fold * this.aside;
    this.whip.x = this.neck * this.along;
    this.whip.z = -this.neck * this.aside;
  }
}
