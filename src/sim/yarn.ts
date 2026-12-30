import { clamp, distXZ, v3, wrapAngle, yawTo, type Vec3 } from '../core/math';
import { DT, ticks } from '../core/time';
import { OVILLO } from './combat/premios';
import type { HitWindow } from './combat/types';
import type { Enemy } from './enemies/enemy';
import type { Player } from './player/player';
import type { Simulation } from './sim';

const GRAVITY = 26;
/** Escalón que sube rodando. */
const STEP = 0.7;
const LIFE = ticks(4200);
export const YARN_R = 0.9;

export interface Ball {
  id: number;
  pos: Vec3;
  prev: Vec3;
  vel: Vec3;
  yaw: number;
  /** Metros rodados: de ahí sale el giro. */
  roll: number;
  t: number;
  /** Lo ha soltado una gatera; si no, lo ha lanzado Mario. */
  loose: boolean;
  serial: number;
  hit: HitWindow;
  done: Set<number>;
}

/** Ovillos de lana del tamaño de un barril. Ruedan hacia quien tengan delante y arrollan lo que pillen. */
export class YarnField {
  readonly items: Ball[] = [];
  private next = 1;
  constructor(private readonly sim: Simulation) {}

  /** Cae desde lo alto y sale rodando a por el Mudo más cercano. */
  drop(at: Vec3): void {
    this.add(at, v3(0, 0, 0), 0, true, -1, OVILLO);
  }
  /** Mario lo echa a rodar. */
  bowl(p: Player, hit: HitWindow): void {
    const at = v3(p.pos.x + Math.sin(p.yaw) * 1.3, p.pos.y + 0.15, p.pos.z + Math.cos(p.yaw) * 1.3);
    // Pegado a un muro, sale desde donde quepa.
    if (this.sim.physics.raycast(p.pos.x, p.pos.y + 0.9, p.pos.z, Math.sin(p.yaw), 0, Math.cos(p.yaw), 1.3 + YARN_R)) Object.assign(at, { x: p.pos.x, z: p.pos.z });
    this.add(at, v3(Math.sin(p.yaw) * 15, 0, Math.cos(p.yaw) * 15), p.yaw, false, p.attackSerial, hit);
  }
  private add(at: Vec3, vel: Vec3, yaw: number, loose: boolean, serial: number, hit: HitWindow): void {
    this.items.push({ id: this.next++, pos: v3(at.x, at.y, at.z), prev: v3(at.x, at.y, at.z), vel, yaw, roll: 0, t: 0, loose, serial, hit, done: new Set() });
    this.sim.emit({ type: 'yarn', pos: v3(at.x, at.y, at.z), what: 'suelta' });
  }

  step(): void {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const b = this.items[i]!;
      b.prev = v3(b.pos.x, b.pos.y, b.pos.z);
      if (++b.t < (b.loose ? LIFE : ticks(1500)) && this.advance(b)) continue;
      this.sim.emit({ type: 'yarn', pos: v3(b.pos.x, b.pos.y + YARN_R, b.pos.z), what: 'fin' });
      this.items.splice(i, 1);
    }
  }

  private advance(b: Ball): boolean {
    const { physics } = this.sim;
    const floor = physics.raycast(b.pos.x, b.pos.y + STEP, b.pos.z, 0, -1, 0, STEP + Math.max(0.25, -b.vel.y * DT + 0.05));
    if (!floor || b.vel.y > 0) {
      b.vel.y -= GRAVITY * DT;
      b.pos.y += b.vel.y * DT;
    } else {
      if (b.vel.y < -6) this.sim.emit({ type: 'yarn', pos: v3(b.pos.x, b.pos.y, b.pos.z), what: 'bota' });
      b.pos.y += STEP - floor.dist;
      b.vel.y = b.vel.y < -7 ? -b.vel.y * 0.28 : 0;
      this.steer(b);
    }
    const flat = Math.hypot(b.vel.x, b.vel.z);
    if (flat > 0.1) {
      if (physics.raycast(b.pos.x, b.pos.y + YARN_R, b.pos.z, b.vel.x / flat, 0, b.vel.z / flat, flat * DT + YARN_R * 0.9)) return false;
      b.pos.x += b.vel.x * DT;
      b.pos.z += b.vel.z * DT;
      b.roll += flat * DT;
    }
    return this.touch(b) && b.pos.y > this.sim.level.voidY;
  }

  /** Los que caen de una gatera buscan a quien arrollar; los de Mario solo corrigen un poco. */
  private steer(b: Ball): void {
    let best: Enemy | null = null;
    let near = b.loose ? 40 : 9;
    for (const e of this.sim.enemies) {
      if (!e.alive || e.immune || !e.foe || b.done.has(e.id) || Math.abs(e.pos.y - b.pos.y) > 2.5) continue;
      const d = distXZ(e.pos, b.pos);
      if (!b.loose && Math.abs(wrapAngle(yawTo(b.pos, e.pos) - b.yaw)) > 0.5) continue;
      if (d < near) [near, best] = [d, e];
    }
    const speed = clamp(Math.hypot(b.vel.x, b.vel.z) + 26 * DT, 0, b.loose ? 13 : 15);
    if (best) {
      const turn = wrapAngle(yawTo(b.pos, best.pos) - b.yaw);
      b.yaw = b.loose && speed < 3 ? yawTo(b.pos, best.pos) : wrapAngle(b.yaw + clamp(turn, -0.09, 0.09) * (b.loose ? 1 : 0.35));
    }
    b.vel.x = Math.sin(b.yaw) * speed;
    b.vel.z = Math.cos(b.yaw) * speed;
  }

  /** `false`: se acaba aquí. */
  private touch(b: Ball): boolean {
    for (const e of [...this.sim.enemies]) {
      if (!e.alive || e.immune || !e.foe || b.done.has(e.id) || distXZ(e.pos, b.pos) > e.radius + YARN_R + 0.15) continue;
      if (e.pos.y > b.pos.y + YARN_R * 2 || b.pos.y > e.pos.y + e.height) continue;
      b.done.add(e.id);
      if (b.loose && e.def.feline) {
        e.play();
        return false;
      }
      this.sim.hitEnemy(e, b.hit, Math.atan2(b.vel.x, b.vel.z), b.loose ? { source: 'choque' } : { source: 'ataque', by: { id: 'tovillo', serial: b.serial } });
    }
    return true;
  }
}
