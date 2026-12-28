import { distXZ, v3, yawTo } from '../core/math';
import { ticks } from '../core/time';
import { FRENETISMO, ONI_BULLET, oniCut, oniFinale } from './combat/frenetismo';
import { ECO } from './combat/tambor';
import type { Enemy } from './enemies/enemy';
import type { Simulation } from './sim';

/** Un corte por repetir. */
interface Cut {
  at: number;
  target: Enemy;
  damage: number;
  yaw: number;
}
const { wake, ms, blades, guns, finale } = FRENETISMO;

/** La definitiva de Ina: diez segundos con un Oni de cuatro brazos a la espalda, y un final. */
export class Oni {
  /** Ticks que quedan. */
  left = 0;
  /** Carga gastada en la aparición que aún no ha terminado. */
  private held = 0;
  /** La que gastó en total: de ella depende el final. */
  private spent = 0;
  private age = 0;
  /** Se ha acabado el tiempo y falta el final: espera a que Ina termine de esquivar o de caer herida. */
  private due = false;
  private ending = false;
  private side: 0 | 1 = 0;
  private readonly cuts: Cut[] = [];
  private readonly spare: Cut[] = [];
  constructor(private readonly sim: Simulation) {}

  get on(): boolean {
    return this.left > 0;
  }
  /** Se le ve: también mientras espera el final y durante él. */
  get out(): boolean {
    return this.on || this.due || this.ending;
  }

  /** Con el Oni ya fuera, adelanta el final: lo que quedara se pierde. */
  start(): void {
    const { player: p, repique } = this.sim;
    if (this.on) {
      if (this.age >= ticks(FRENETISMO.hold)) this.close();
      return;
    }
    if (this.out || p.state === 'frenetismo' || !repique.ready) return;
    this.held = this.spent = repique.charge;
    repique.charge = 0;
    p.freeze = 0;
    p.fsm.go('frenetismo');
    p.invuln = Math.max(p.invuln, ticks(wake) + 1);
    this.sim.emit({ type: 'oniStart', pos: v3(p.pos.x, p.pos.y, p.pos.z) });
  }

  wake(): void {
    this.left = Math.max(1, Math.round(ticks(ms) * this.held));
    this.held = this.age = 0;
    const { pos } = this.sim.player;
    this.sim.emit({ type: 'oni', on: true, pos: v3(pos.x, pos.y, pos.z) });
  }

  /** Ina ha cortado a alguien: las katanas de arriba lo repetirán. El golpe se para un instante, y ellas con él. */
  follow(target: Enemy, damage: number, yaw: number, hitstop: number): void {
    const c = this.spare.pop() ?? ({} as Cut);
    this.cuts.push(Object.assign(c, { at: this.sim.tick + ticks(blades.delay) + ticks(hitstop), target, damage: damage * blades.share, yaw }));
  }

  step(): void {
    this.repeat();
    if (this.due && /^(suelo|aire|ataque|parada)$/.test(this.sim.player.state)) this.begin();
    if (!this.on) return;
    // El medidor es el reloj: se vacía con él y los golpes no lo rellenan.
    this.sim.repique.charge = --this.left / ticks(ms);
    if (++this.age % ticks(guns.every) === 0) this.shoot();
    if (!this.on) this.close();
  }

  private repeat(): void {
    for (let i = 0; i < this.cuts.length; i++) {
      const c = this.cuts[i]!;
      if (c.at > this.sim.tick) continue;
      this.spare.push(...this.cuts.splice(i--, 1));
      const { target: e, damage, yaw } = c;
      if (!e.alive) continue;
      this.sim.emit({ type: 'oniCut', pos: v3(e.pos.x, e.pos.y + e.height * 0.55, e.pos.z), yaw });
      this.sim.hitEnemy(e, oniCut(damage), yaw, { source: 'eco' });
    }
  }

  private shoot(): void {
    const { player: p, enemies, notes } = this.sim;
    let best: Enemy | null = null;
    let near: number = guns.range;
    for (const e of enemies) {
      const d = distXZ(e.pos, p.pos);
      if (d >= near || !e.alive || e.immune || !e.foe || Math.abs(e.pos.y - p.pos.y) > guns.height || !this.sees(e)) continue;
      [near, best] = [d, e];
    }
    if (!best) return;
    this.side = this.side ? 0 : 1;
    const s = this.side ? guns.side : -guns.side;
    const from = v3(p.pos.x + Math.cos(p.yaw) * s, p.pos.y + guns.up, p.pos.z - Math.sin(p.yaw) * s);
    // Con un muro pegado al costado, dispara desde encima de Ina.
    if (this.sim.physics.raycast(p.pos.x, from.y, p.pos.z, (from.x - p.pos.x) / guns.side, 0, (from.z - p.pos.z) / guns.side, guns.side)) (from.x = p.pos.x), (from.z = p.pos.z);
    const yaw = yawTo(from, best.pos);
    notes.shoot(from, yaw, ONI_BULLET, best);
    this.sim.emit({ type: 'oniShot', pos: from, yaw, side: this.side });
  }
  private sees(e: Enemy): boolean {
    const { pos } = this.sim.player;
    const [dx, dy, dz] = [e.pos.x - pos.x, e.pos.y + e.height * 0.55 - pos.y - guns.up, e.pos.z - pos.z];
    const d = Math.hypot(dx, dy, dz);
    return d < 0.1 || this.sim.physics.raycast(pos.x, pos.y + guns.up, pos.z, dx / d, dy / d, dz / d, d) === null;
  }
  /** Llega una bala suya: también deja eco. */
  land(e: Enemy, hit: typeof ONI_BULLET, yaw: number, serial: number): void {
    this.sim.hitEnemy(e, hit, yaw, { source: 'eco' });
    if (e.alive && e.hp > 0 && e.def.brain !== 'campana' && e.addSeal(-serial, ECO.max)) {
      this.sim.emit({ type: 'seal', targetId: e.id, pos: v3(e.pos.x, e.pos.y + e.height * 0.6, e.pos.z), count: e.seals, echo: true });
    }
  }

  private close(): void {
    this.left = 0;
    this.sim.repique.charge = 0;
    this.due = true;
  }
  private begin(): void {
    const { player: p } = this.sim;
    this.due = false;
    p.freeze = 0;
    p.fsm.go('final');
    this.ending = true;
    p.invuln = Math.max(p.invuln, ticks(finale.ms));
    this.sim.emit({ type: 'oniFinale', pos: v3(p.pos.x, p.pos.y, p.pos.z) });
  }
  /** El chasquido de la vaina: los cuatro brazos a la vez y todos los ecos. */
  strike(): void {
    const { sim } = this;
    const { player: p } = sim;
    sim.emit({ type: 'oniStrike', pos: v3(p.pos.x, p.pos.y, p.pos.z), radius: finale.radius });
    p.sheathe();
    sim.slow(0.3, 9);
    const hit = oniFinale(this.spent);
    for (const e of [...sim.enemies]) {
      if (!e.alive || e.immune || distXZ(e.pos, p.pos) > finale.radius || Math.abs(e.pos.y - p.pos.y) > finale.height) continue;
      sim.hitEnemy(e, hit, yawTo(p.pos, e.pos), { source: 'eco' });
    }
  }
  /** Se deshace. */
  leave(): void {
    this.ending = false;
    const { pos } = this.sim.player;
    this.sim.emit({ type: 'oni', on: false, pos: v3(pos.x, pos.y, pos.z) });
  }

  /** Al morir, reaparecer o irse no queda Oni. La aparición que no llegó a terminar se devuelve. */
  clear(): void {
    const seen = this.out;
    if (seen) this.sim.repique.charge = 0;
    this.left = 0;
    this.due = false;
    this.spare.push(...this.cuts.splice(0));
    if (seen) this.leave();
    if (this.held > 0) this.sim.repique.charge = Math.max(this.sim.repique.charge, this.held);
    this.held = 0;
  }
}
