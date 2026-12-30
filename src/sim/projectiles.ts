import { v3, type Vec3 } from '../core/math';
import { DT, ticks } from '../core/time';
import { GLINT_MS } from './enemies/defs';
import type { Enemy } from './enemies/enemy';
import type { HitWindow } from './combat/types';
import type { Simulation } from './sim';

export interface Projectile {
  id: number;
  pos: Vec3;
  prev: Vec3;
  vel: Vec3;
  radius: number;
  damage: number;
  push: number;
  /** Devuelto por la Tañedora: ahora daña a los Mudos. */
  friendly: boolean;
  owner: Enemy;
  life: number;
  glinted: boolean;
  /** Ya esquivado: no puede volver a acertar. */
  passed: boolean;
}

/** Lo que recibe un Mudo cuando le devuelven su propia cera. */
const LIFE = ticks(2600);
const RETURNED: HitWindow = {
  shape: { kind: 'sphere', radius: 0, offset: [0, 0, 0] }, damage: 55, guardDamage: 60, hitstop: 70, power: 'pesado', push: 8, lift: 6,
};

export class ProjectileField {
  readonly items: Projectile[] = [];
  private next = 1;
  constructor(private readonly sim: Simulation) {}

  fire(owner: Enemy, from: Vec3, at: Vec3, speed: number, radius: number, damage: number, push: number, turn = 0, warned = false): void {
    const d = Math.hypot(at.x - from.x, at.y - from.y, at.z - from.z) || 1;
    const k = speed / d;
    const [dx, dz] = [at.x - from.x, at.z - from.z];
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
    this.items.push({
      id: this.next++, pos: v3(from.x, from.y, from.z), prev: v3(from.x, from.y, from.z),
      vel: v3((dx * cos + dz * sin) * k, (at.y - from.y) * k, (dz * cos - dx * sin) * k),
      radius, damage, push, friendly: false, owner, life: LIFE, glinted: warned, passed: false,
    });
    this.sim.emit({ type: 'shot', pos: v3(from.x, from.y, from.z) });
  }

  /** De vuelta a quien lo lanzó; si ya no está, sale recto por donde vino. */
  reflect(p: Projectile): void {
    const o = p.owner;
    const speed = 30;
    let dx = -p.vel.x;
    let dy = -p.vel.y;
    let dz = -p.vel.z;
    if (o.alive) {
      dx = o.pos.x - p.pos.x;
      dy = o.pos.y + o.height * 0.55 - p.pos.y;
      dz = o.pos.z - p.pos.z;
    }
    const d = Math.hypot(dx, dy, dz) || 1;
    p.vel = v3((dx / d) * speed, (dy / d) * speed, (dz / d) * speed);
    p.friendly = true;
    p.life = ticks(1500);
    this.sim.emit({ type: 'reflect', pos: v3(p.pos.x, p.pos.y, p.pos.z) });
  }

  /** `hang`: con el mundo parado (`scale` 0), ticks que aún vuela lo recién tirado antes de quedarse en el aire. */
  step(scale: number, hang = 0): void {
    for (let i = this.items.length - 1; i >= 0; i--) {
      if (!scale) {
        const o = this.items[i]!;
        o.prev = v3(o.pos.x, o.pos.y, o.pos.z);
        if (o.friendly || o.life <= LIFE - hang) continue;
        if (!this.advance(o, 1)) this.items.splice(i, 1);
        continue;
      }
      if (!this.advance(this.items[i]!, this.items[i]!.friendly ? 1 : scale)) this.items.splice(i, 1);
    }
  }

  private advance(p: Projectile, scale: number): boolean {
    const { sim } = this;
    p.prev = v3(p.pos.x, p.pos.y, p.pos.z);
    p.life -= scale;
    const dt = DT * scale;
    const speed = Math.hypot(p.vel.x, p.vel.y, p.vel.z);
    const step = speed * dt;
    const wall = step > 0 ? sim.physics.raycast(p.pos.x, p.pos.y, p.pos.z, p.vel.x / speed, p.vel.y / speed, p.vel.z / speed, step + p.radius * 0.5) : null;
    p.pos.x += p.vel.x * dt;
    p.pos.y += p.vel.y * dt;
    p.pos.z += p.vel.z * dt;
    if (wall || p.life <= 0) return this.splash(p);

    if (p.friendly) {
      for (const e of sim.enemies) {
        if (!e.alive || e.def.brain === 'campana' || !this.near(p, e.pos, e.radius, e.height)) continue;
        sim.hitEnemy(e, RETURNED, Math.atan2(p.vel.x, p.vel.z), { source: 'devuelto' });
        return this.splash(p);
      }
      return true;
    }

    const pl = sim.player;
    if (!pl.alive || p.passed) return true;
    // Mismo pacto que cuerpo a cuerpo: el destello sale a la misma distancia temporal del golpe.
    const dx = pl.pos.x - p.pos.x;
    const dz = pl.pos.z - p.pos.z;
    const closing = (dx * p.vel.x + dz * p.vel.z) / speed;
    if (!p.glinted && closing > 0 && (closing - pl.radius - p.radius) / speed <= GLINT_MS / 1000) {
      p.glinted = true;
      sim.emit({ type: 'glint', enemyId: -1, pos: v3(p.pos.x, p.pos.y, p.pos.z), parryable: true });
    }
    if (!pl.hurtboxes().some((h) => this.near(p, h.pos, h.radius, h.height))) return true;
    const out = pl.receive(p.owner, p.damage, p.push, true, Math.atan2(p.vel.x, p.vel.z));
    if (out === 'parada') {
      this.reflect(p);
      return true;
    }
    if (out === 'perfecta' || out === 'evitado') {
      p.passed = true;
      return true;
    }
    return this.splash(p);
  }

  private near(p: Projectile, at: Vec3, radius: number, height: number): boolean {
    const y = Math.max(at.y, Math.min(at.y + height, p.pos.y));
    return Math.hypot(at.x - p.pos.x, at.z - p.pos.z) < radius + p.radius && Math.abs(y - p.pos.y) < p.radius;
  }
  private splash(p: Projectile): false {
    this.sim.emit({ type: 'splash', pos: v3(p.pos.x, p.pos.y, p.pos.z) });
    return false;
  }
}
