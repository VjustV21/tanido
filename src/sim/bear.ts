import { distXZ, v3, yawTo } from '../core/math';
import { ticks } from '../core/time';
import { OSO } from './combat/oso';
import type { Simulation } from './sim';

/** La definitiva de Pano: ruge un segundo y luego pelea diez envuelto en un oso. */
export class Bear {
  /** Ticks que quedan de oso. */
  left = 0;
  /** Carga gastada en el rugido que aún no ha terminado. */
  private held = 0;
  constructor(private readonly sim: Simulation) {}

  get on(): boolean {
    return this.left > 0;
  }

  /** Con el oso ya fuera, lo despide antes de tiempo: lo que quedara se pierde. */
  start(): void {
    const { player: p, repique } = this.sim;
    if (this.on) return this.end();
    if (p.state === 'rugido' || !repique.ready) return;
    this.held = repique.charge;
    repique.charge = 0;
    p.freeze = 0;
    p.fsm.go('rugido');
    p.invuln = Math.max(p.invuln, ticks(OSO.roar) + 1);
    this.sim.emit({ type: 'bearStart', pos: v3(p.pos.x, p.pos.y, p.pos.z) });
  }

  /** Mientras ruge: todos hacia él, menos los que no se mueven. */
  roar(): void {
    const { player: p, enemies } = this.sim;
    const { radius, height, speed, stop } = OSO.pull;
    for (const e of enemies) {
      const d = distXZ(e.pos, p.pos);
      if (!e.alive || e.immune || !e.foe || e.def.anchored || e.def.rooted || d > radius || Math.abs(e.pos.y - p.pos.y) > height) continue;
      if (e.state !== 'aturdido' && !this.hears(e.pos.x, e.pos.y + 1, e.pos.z)) continue;
      const left = ticks(OSO.roar) - p.fsm.t;
      e.lure(yawTo(e.pos, p.pos), Math.min(speed, Math.max(0, d - stop - e.radius) * 6), left + ticks(250));
    }
  }
  /** Un muro por medio lo libra. */
  private hears(x: number, y: number, z: number): boolean {
    const { pos } = this.sim.player;
    const [dx, dy, dz] = [x - pos.x, y - pos.y - 1, z - pos.z];
    const d = Math.hypot(dx, dy, dz);
    return d < 0.1 || this.sim.physics.raycast(pos.x, pos.y + 1, pos.z, dx / d, dy / d, dz / d, d) === null;
  }

  wake(): void {
    this.left = Math.max(1, Math.round(ticks(OSO.ms) * this.held));
    this.held = 0;
    const { pos } = this.sim.player;
    this.sim.emit({ type: 'bear', on: true, pos: v3(pos.x, pos.y, pos.z) });
  }

  step(): void {
    if (!this.on) return;
    // El medidor es el reloj: se vacía con él y los golpes no lo rellenan.
    this.sim.repique.charge = --this.left / ticks(OSO.ms);
    if (!this.on) this.end();
  }

  private end(): void {
    this.left = 0;
    this.sim.repique.charge = 0;
    const { pos } = this.sim.player;
    this.sim.emit({ type: 'bear', on: false, pos: v3(pos.x, pos.y, pos.z) });
  }

  /** Al morir, reaparecer o irse no queda oso. El rugido que no llegó a terminar se devuelve. */
  clear(): void {
    if (this.on) this.end();
    if (this.held > 0) this.sim.repique.charge = Math.max(this.sim.repique.charge, this.held);
    this.held = 0;
  }
}
