import { PerspectiveCamera, Vector3 } from 'three';
import { clamp, damp, dampAngle, wrapAngle } from '../core/math';
import type { Physics } from '../sim/physics';

const DIST = 6.4;
const MIN_PITCH = -0.55;
const MAX_PITCH = 1.15;

/** Cámara orbital en tercera persona. `yaw` es hacia dónde mira, con la convención del simulador. */
export class FollowCamera {
  readonly cam: PerspectiveCamera;
  yaw: number;
  pitch = 0.26;
  private dist = DIST;
  private readonly focus = new Vector3();
  private readonly want = new Vector3();
  private readonly dir = new Vector3();
  private trauma = 0;
  private fovKick = 0;
  private roll = 0;
  private clock = 0;
  /** Segundos desde que el jugador tocó la cámara: solo entonces se permite recolocarla. */
  private idle = 9;
  /** 0..1 opción de accesibilidad. */
  shakeScale = 1;
  baseFov = 62;

  constructor(aspect: number, yaw: number) {
    this.cam = new PerspectiveCamera(62, aspect, 0.1, 420);
    this.yaw = yaw;
  }

  shake(n: number): void {
    // Suma con techo: veinte impactos seguidos no convierten la pantalla en un terremoto.
    this.trauma = Math.min(0.75, Math.max(this.trauma, n) + n * 0.15);
  }
  kick(f: number): void {
    this.fovKick = Math.abs(f) > Math.abs(this.fovKick) ? f : this.fovKick;
  }
  snap(p: Vector3, yaw: number): void {
    this.focus.set(p.x, p.y + 1.35, p.z);
    this.yaw = yaw;
    this.pitch = 0.26;
  }

  look(dx: number, dy: number): void {
    if (dx === 0 && dy === 0) return;
    this.yaw = wrapAngle(this.yaw - dx);
    this.pitch = clamp(this.pitch + dy, MIN_PITCH, MAX_PITCH);
    this.idle = 0;
  }

  update(dt: number, player: Vector3, vel: { x: number; y: number; z: number }, target: Vector3 | null, wallSide: number, phys: Physics): void {
    this.idle += dt;
    this.clock += dt;
    this.want.set(player.x, player.y + 1.35, player.z);
    let dist = DIST;

    if (target) {
      const dx = target.x - player.x;
      const dz = target.z - player.z;
      const flat = Math.hypot(dx, dz);
      // Encuadra a los dos: el foco se adelanta hacia el objetivo y la cámara abre plano.
      const k = clamp(flat * 0.36, 0, 4) / Math.max(flat, 0.01);
      this.want.x += dx * k;
      this.want.z += dz * k;
      this.want.y += clamp((target.y - player.y) * 0.4, -1, 2);
      dist += clamp(flat * 0.2, 0, 3);
      if (flat > 1.2) {
        const pull = this.idle < 0.35 ? 0 : clamp((flat - 1.2) / 3, 0.15, 1) * 5.5;
        this.yaw = wrapAngle(dampAngle(this.yaw, Math.atan2(dx, dz) + 0.16, pull, dt));
      }
      if (this.idle > 0.35) this.pitch = damp(this.pitch, clamp(0.3 - (target.y - player.y) * 0.05, 0, 0.5), 3, dt);
    } else if (this.idle > 0.9) {
      // Sin tocar la cámara, acompaña despacio al correr de lado; nunca pelea con el jugador.
      const sp = Math.hypot(vel.x, vel.z);
      if (sp > 6) {
        const off = wrapAngle(Math.atan2(vel.x, vel.z) - this.yaw);
        if (Math.abs(off) < 2.3) this.yaw = wrapAngle(this.yaw + Math.sin(off) * dt * 0.95);
      }
    }

    const lam = 13;
    this.focus.x = damp(this.focus.x, this.want.x, lam, dt);
    this.focus.z = damp(this.focus.z, this.want.z, lam, dt);
    this.focus.y = damp(this.focus.y, this.want.y, vel.y < -14 ? 18 : 8, dt);

    const cp = Math.cos(this.pitch);
    this.dir.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
    const hit = phys.raycast(this.focus.x, this.focus.y, this.focus.z, this.dir.x, this.dir.y, this.dir.z, dist + 0.3);
    const free = hit ? Math.max(1.1, hit.dist - 0.3) : dist;
    // Acercarse es inmediato (no atravesar paredes); alejarse, suave.
    this.dist = free < this.dist ? free : damp(this.dist, free, 5, dt);
    this.cam.position.copy(this.focus).addScaledVector(this.dir, this.dist);

    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    const s = this.trauma * this.trauma * this.shakeScale;
    const c = this.clock;
    const nx = Math.sin(c * 71) * 0.6 + Math.sin(c * 113 + 1) * 0.4;
    const ny = Math.sin(c * 83 + 2) * 0.6 + Math.sin(c * 127 + 4) * 0.4;
    const nr = Math.sin(c * 67 + 5);
    this.roll = damp(this.roll, wallSide * 0.07, 7, dt);
    this.cam.up.set(0, 1, 0);
    this.cam.lookAt(this.focus);
    this.cam.rotateX(ny * s * 0.09);
    this.cam.rotateY(nx * s * 0.09);
    this.cam.rotateZ(this.roll + nr * s * 0.07);

    this.fovKick = damp(this.fovKick, 0, 7, dt);
    this.cam.fov = this.baseFov + this.fovKick * (0.35 + 0.65 * this.shakeScale);
    this.cam.updateProjectionMatrix();
  }
}
