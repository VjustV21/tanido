import { DEG, clamp, copy, distXZ, v3, wrapAngle, yawTo, type Vec3 } from '../core/math';
import { DT } from '../core/time';
import { healFor } from './combat/damage';
import type { AttackDef, HitWindow } from './combat/types';
import type { Enemy } from './enemies/enemy';
import type { Player } from './player/player';
import type { Simulation } from './sim';

/** Altura de la campana del saxofón: de ahí salen y a esa altura viajan. */
const MOUTH = 1.15;
/** Y la del cañón de Última. */
const MUZZLE = 1.35;
/** Una bala recorre más de un metro por tick: se mira varias veces por el camino. */
const SUB = 3;

export interface Wave {
  id: number;
  attack: string;
  serial: number;
  hit: HitWindow;
  pos: Vec3;
  prev: Vec3;
  yaw: number;
  /** Subida por metro recorrido, para alcanzar a quien vuela. */
  rise: number;
  /** Metros que le quedan, de cuántos. */
  left: number;
  range: number;
  target: Enemy | null;
  /** Bala del Oni: no es un golpe de Ina. */
  oni: boolean;
  /** Lo comparten las ondas de la misma nota. */
  done: Set<number>;
}

/** Ondas de Vigilia en vuelo. No las frena nadie: las gasta la distancia, una pared o un enemigo. */
export class NoteField {
  readonly items: Wave[] = [];
  /** Las gastadas se vuelven a usar. */
  private readonly spare: Wave[] = [];
  private next = 1;
  constructor(private readonly sim: Simulation) {}

  launch(p: Player, def: AttackDef, hit: HitWindow): void {
    const done = new Set<number>();
    const w = hit.wave!;
    for (const off of w.fan) {
      const yaw = p.yaw + off * DEG;
      const it = this.spare.pop() ?? ({ pos: v3(), prev: v3() } as Wave);
      const { pos } = it;
      pos.x = p.pos.x + Math.sin(p.yaw) * 0.5;
      pos.y = p.pos.y + (w.bullet ? MUZZLE : MOUTH);
      pos.z = p.pos.z + Math.cos(p.yaw) * 0.5;
      copy(it.prev, pos);
      this.items.push(Object.assign(it, { id: this.next++, attack: def.id, serial: p.attackSerial, hit, yaw, rise: 0, left: w.range, range: w.range, target: this.aim(p, yaw), oni: false, done }));
      // La bala ya se anuncia sola (`gunshot`).
      if (!w.bullet) this.sim.emit({ type: 'waveOut', pos: v3(pos.x, pos.y, pos.z), yaw, attack: def.id });
    }
  }

  /** Una bala que no dispara Ina, sino el Oni, desde donde tenga el revólver. */
  shoot(from: Vec3, yaw: number, hit: HitWindow, target: Enemy): void {
    const it = this.spare.pop() ?? ({ pos: v3(), prev: v3() } as Wave);
    copy(it.pos, from);
    copy(it.prev, from);
    const { range } = hit.wave!;
    this.items.push(Object.assign(it, { id: this.next++, attack: '', serial: 0, hit, yaw, rise: 0, left: range, range, target, oni: true, done: new Set<number>() }));
  }

  /** En abanico, cada onda busca a quien tenga más cerca de su rumbo; de frente, al objetivo. */
  private aim(p: Player, yaw: number): Enemy | null {
    if (p.target?.alive && Math.abs(wrapAngle(yaw - p.yaw)) < 0.05) return p.target;
    let best: Enemy | null = null;
    let score = 0.7;
    for (const e of this.sim.enemies) {
      if (!e.alive || e.def.brain === 'campana') continue;
      const off = Math.abs(wrapAngle(yawTo(p.pos, e.pos) - yaw));
      if (off < score && distXZ(p.pos, e.pos) < 12) {
        score = off;
        best = e;
      }
    }
    return best;
  }

  step(): void {
    for (let i = this.items.length - 1; i >= 0; i--) if (!this.advance(this.items[i]!)) this.spare.push(...this.items.splice(i, 1));
  }

  private advance(w: Wave): boolean {
    copy(w.prev, w.pos);
    const n = w.hit.wave!.bullet ? SUB : 1;
    for (let i = 0; i < n; i++) if (!this.move(w, DT / n)) return false;
    return true;
  }

  private move(w: Wave, dt: number): boolean {
    const { sim } = this;
    const def = w.hit.wave!;
    const step = def.speed * dt;
    const t = w.target;
    if (t?.alive) {
      const max = def.turn * DEG * dt;
      const off = wrapAngle(yawTo(w.pos, t.pos) - w.yaw);
      // Una vez rebasado no da la vuelta: seguimiento suave, no un misil.
      if (Math.abs(off) < 1.7) w.yaw += clamp(off, -max, max);
      const dy = t.pos.y + t.height * 0.55 - w.pos.y;
      w.rise = clamp(dy / Math.max(0.6, distXZ(w.pos, t.pos)), -0.9, 0.9);
    }
    const dx = Math.sin(w.yaw);
    const dz = Math.cos(w.yaw);
    if (sim.physics.raycast(w.pos.x, w.pos.y, w.pos.z, dx, 0, dz, step + 0.15)) return this.fade(w);
    w.pos.x += dx * step;
    w.pos.z += dz * step;
    w.pos.y += w.rise * step;
    w.left -= step;
    for (const e of sim.enemies) {
      if (!e.alive || e.immune || w.done.has(e.id) || !this.touches(w, e, def.radius)) continue;
      if (w.oni) {
        sim.oni.land(e, w.hit, w.yaw, w.id);
        return this.fade(w);
      }
      const p = sim.player;
      if (e.def.brain !== 'campana') p.heal(healFor(w.hit.power, w.done.size));
      w.done.add(e.id);
      if (p.attack?.id === w.attack && p.attackSerial === w.serial) p.connected = true;
      sim.hitEnemy(e, w.hit, w.yaw, { source: 'ataque', by: { id: w.attack, serial: w.serial } });
      if (!def.pierce) return this.fade(w);
    }
    return w.left > 0 || this.fade(w);
  }

  private touches(w: Wave, e: Enemy, r: number): boolean {
    if (w.pos.y + r < e.pos.y || w.pos.y - r > e.pos.y + e.height) return false;
    return distXZ(w.pos, e.pos) < r + e.radius;
  }
  private fade(w: Wave): false {
    this.sim.emit({ type: 'waveEnd', pos: v3(w.pos.x, w.pos.y, w.pos.z), yaw: w.yaw, ...(w.hit.wave!.rock && { rock: true }), ...(w.hit.wave!.bullet && { bullet: true }), ...(w.oni && { oni: true }) });
    return false;
  }
}
