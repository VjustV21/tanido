import { clamp, distXZ, v3, wrapAngle, yawTo, type Vec3 } from '../core/math';
import { DT, ticks } from '../core/time';
import { healFor } from './combat/damage';
import { ERUCTO } from './combat/eructo';
import type { AttackDef, CatOrder, HitWindow } from './combat/types';
import type { Enemy } from './enemies/enemy';
import type { Player } from './player/player';
import type { Simulation } from './sim';

/** Los que caben a la vez. */
export const MAX_CATS = 6;
/** `salta` va a su presa; `corre` en estampida; `agarra` cuelga de alguien; `cae`, ya sin nada que hacer; `posa`, de pie; `huye`, con la nariz tapada. */
export type CatAct = 'salta' | 'corre' | 'agarra' | 'cae' | 'posa' | 'huye';

const GRAVITY = 26;
const LEAP_SPEED = 24;
const RUN_SPEED = 17;
const FLEE_SPEED = 11;
/** Escalón que suben corriendo y bajada que siguen sin saltar. */
const STEP = 0.7;
const REACH = 11;
const CLING = ticks(4000);
/** Tan cerca de una gatera, los gatos la prefieren a cualquier Mudo. */
const GATERA_NEAR = 4;
const PAW = ticks(500);
const SIT = ticks(300);
/** Ningún gato dura más que esto: pase lo que pase, se va. */
export const CAT_LIFE = CLING + ticks(1500);
/** Toques que da una estampida a cada uno. */
const TRAMPLES = 3;

export interface Cat {
  id: number;
  /** Pelaje, de 0 a 3. */
  coat: number;
  act: CatAct;
  /** Ticks en lo que está haciendo, y en total. */
  t: number;
  age: number;
  pos: Vec3;
  prev: Vec3;
  vel: Vec3;
  yaw: number;
  /** De dónde sale, a dónde va, cuánto tarda y cuánto se eleva a medio camino. */
  from: Vec3;
  to: Vec3;
  dur: number;
  arch: number;
  target: Enemy | null;
  /** Último al que ha arrollado corriendo. */
  last: number;
  order: Order;
  /** Ticks que le quedan de huida; 0, si no huye de nada. */
  scared: number;
  /** Puesto dentro de su grupo. */
  n: number;
}
/** Lo que comparten los gatos de una misma llamada. */
interface Order {
  attack: string;
  serial: number;
  hit: HitWindow;
  mode: CatOrder['mode'];
  /** Toques que lleva cada enemigo. */
  done: Map<number, number>;
}

/**
 * Los gatos del Trigo. Su camino es una cuenta de tiempo, no un cuerpo que empuje: no hay esquina en la que
 * se puedan atascar. Al dar con una pared o quedarse sin suelo dejan lo que hacían, y nada les hace daño.
 */
export class CatField {
  readonly items: Cat[] = [];
  private next = 0;
  constructor(private readonly sim: Simulation) {}

  /** Cuántos cuelgan de alguien. */
  on(e: Enemy): number {
    let n = 0;
    for (const c of this.items) if (c.act === 'agarra' && c.target === e) n++;
    return n;
  }

  launch(p: Player, def: AttackDef, hit: HitWindow): void {
    const o = hit.cats!;
    const order: Order = { attack: def.id, serial: p.attackSerial, hit, mode: o.mode, done: new Map() };
    const n = this.room(o.n);
    const prey = this.prey(p, o);
    const side = Math.cos(p.yaw);
    const ahead = Math.sin(p.yaw);
    for (let i = 0; i < n; i++) {
      const k = n > 1 ? (i / (n - 1)) * 2 - 1 : (this.next % 2) * 2 - 1;
      /** Punto a esa distancia por delante y por la izquierda de Mario. */
      const spot = (z: number, x: number, y = 0): Vec3 => v3(p.pos.x + ahead * z + side * x, p.pos.y + y, p.pos.z + side * z - ahead * x);
      const target = prey[i % Math.max(1, prey.length)] ?? null;
      if (o.mode === 'estampida') {
        // De ida salen de detrás de Mario; de vuelta, de donde esté el enemigo más lejano.
        const back = o.back ? clamp(prey[0] ? distXZ(p.pos, prey[0].pos) + 2.5 : 0, o.back, REACH + 2) : 0;
        const c = this.add(order, i, this.clear(p.pos, spot(back ? back : -0.8 - (i % 2) * 0.7, k * 1.5)), target);
        c.act = 'corre';
        c.dur = ticks(((back ? back + 1.5 : (o.range ?? 12)) / RUN_SPEED) * 1000);
        c.yaw = back ? yawTo(c.pos, p.pos) : p.yaw;
        continue;
      }
      if (o.mode === 'corro') {
        const a = p.yaw + (i / n) * Math.PI * 2;
        const c = this.add(order, i, this.above(v3(p.pos.x + Math.sin(a) * 0.5, p.pos.y + 0.6, p.pos.z + Math.cos(a) * 0.5)), null);
        this.leap(c, this.clear(p.pos, v3(p.pos.x + Math.sin(a) * 3.8, p.pos.y + 0.3, p.pos.z + Math.cos(a) * 3.8)), 0.9);
        continue;
      }
      const goal = target ? this.chest(target) : spot(o.mode === 'llueve' ? 2.4 + (i % 3) * 0.9 : 5, k * 1.4, 0.2);
      let from: Vec3;
      if (o.mode === 'llueve') {
        // Desde lo alto, o desde donde deje el techo.
        const top = Math.max(goal.y, p.pos.y) - goal.y + 4 + (i % 3) * 0.9;
        const roof = this.sim.physics.raycast(goal.x, goal.y, goal.z, 0, 1, 0, top + 0.4);
        const h = roof ? Math.max(0.3, roof.dist - 0.4) : top;
        from = this.clear(goal, v3(goal.x + Math.sin(i * 2.4) * 0.8, goal.y + h, goal.z + Math.cos(i * 2.4) * 0.8), h);
      }
      else if (o.mode === 'aupa') {
        const a = (i / n) * Math.PI * 2 + 0.6;
        const r = (target?.radius ?? 0.4) + 0.5;
        from = this.above(this.clear(goal, v3(goal.x + Math.sin(a) * r, (target ? target.pos.y : p.pos.y) + 0.1, goal.z + Math.cos(a) * r)));
      } else from = this.clear(p.pos, spot(0.1, k * 0.9, 0.35));
      const c = this.add(order, i, from, target);
      this.leap(c, goal, o.mode === 'llueve' || o.mode === 'aupa' ? 0 : 0.7);
      if (o.mode === 'aupa') c.dur = ticks(60);
      // En grupo llegan uno detrás de otro: se oye cada zarpazo.
      else c.dur += i * 2;
    }
  }

  /** Quien suelta el Trigo, o se va lejos de golpe, se queda sin gatos. */
  dismiss(): void {
    for (const c of this.items) this.puff(c);
    this.items.length = 0;
  }

  /** Algo huele muy mal en `at`: sueltan lo que tuvieran y salen corriendo, cada uno por su lado. */
  scare(at: Vec3): void {
    for (const c of this.items) {
      c.yaw = distXZ(at, c.pos) > 0.3 ? yawTo(at, c.pos) : c.id * 2.4;
      c.scared = ticks(ERUCTO.flee);
      c.age = 0;
      if (c.act === 'corre' || c.act === 'posa') c.act = 'huye';
      else this.drop(c, Math.sin(c.yaw) * 5, Math.max(1, c.vel.y), Math.cos(c.yaw) * 5);
    }
  }

  step(): void {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const c = this.items[i];
      // Un golpe puede cerrar la fase y despedirlos a todos a media vuelta.
      if (!c) continue;
      c.prev = v3(c.pos.x, c.pos.y, c.pos.z);
      c.t++;
      c.age++;
      if (c.age < CAT_LIFE && (c.scared === 0 || --c.scared > 0) && this.advance(c)) continue;
      this.puff(c);
      this.items.splice(i, 1);
    }
  }

  // --- Llamada ----------------------------------------------------------------

  /** Hace sitio para `n`: se van antes los que ya han acabado, y los colgados, los últimos. */
  private room(n: number): number {
    const rank = { posa: 0, cae: 1, agarra: 2, huye: 0, salta: 9, corre: 9 } as const;
    while (this.items.length + n > MAX_CATS) {
      const out = this.items.filter((c) => rank[c.act] < 9).sort((a, b) => rank[a.act] - rank[b.act] || b.age - a.age)[0];
      if (!out) break;
      this.puff(out);
      this.items.splice(this.items.indexOf(out), 1);
    }
    return Math.min(n, MAX_CATS - this.items.length);
  }

  private add(order: Order, n: number, at: Vec3, target: Enemy | null): Cat {
    const id = this.next++;
    const c: Cat = {
      id, coat: id % 4, act: 'salta', t: 0, age: 0, pos: at, prev: v3(at.x, at.y, at.z), vel: v3(0, 0, 0), yaw: target ? yawTo(at, target.pos) : this.sim.player.yaw,
      from: v3(at.x, at.y, at.z), to: v3(at.x, at.y, at.z), dur: 1, arch: 0, target, last: 0, order, scared: 0, n,
    };
    this.items.push(c);
    this.sim.emit({ type: 'cat', on: true, pos: v3(at.x, at.y, at.z), coat: c.coat });
    return c;
  }
  private puff(c: Cat): void {
    this.sim.emit({ type: 'cat', on: false, pos: v3(c.pos.x, c.pos.y, c.pos.z), coat: c.coat });
  }

  /** A quién van: primero a lo que se señala. En grupo, si se pide, cada uno a uno distinto. */
  private prey(p: Player, o: CatOrder): Enemy[] {
    const seen = this.sim.enemies
      .filter((e) => e.alive && !e.immune && distXZ(p.pos, e.pos) < REACH && Math.abs(e.pos.y - p.pos.y) < 7)
      .map((e) => ({ e, off: Math.abs(wrapAngle(yawTo(p.pos, e.pos) - p.yaw)), d: distXZ(p.pos, e.pos) }))
      .filter((q) => q.off < 0.9 || q.d < 2.5 || q.e === p.target)
      // Las campanas, al final: solo si se señalan o no hay nadie más.
      .map((q) => ({ ...q, score: q.off * 6 + q.d + (q.e.def.brain === 'campana' ? 9 : 0) }))
      .sort((a, b) => a.score - b.score);
    const list = seen.map((q) => q.e);
    // Junto a una gatera que espera gatos, van a ella: hasta en plena pelea.
    const hole = seen.find((q) => q.e.def.id === 'gatera' && q.d < GATERA_NEAR)?.e;
    if (hole) return [hole];
    if (p.target?.alive && list.includes(p.target)) list.unshift(...list.splice(list.indexOf(p.target), 1));
    if (!o.spread) return list.slice(0, 1);
    const foes = list.filter((e) => e.def.brain !== 'campana');
    return foes.length ? foes : list;
  }

  /** El punto pedido, o el último libre antes de la pared que haya de camino. */
  private clear(at: Vec3, to: Vec3, up = 0.6): Vec3 {
    const [x, y, z] = [at.x, at.y + up, at.z];
    const d = Math.hypot(to.x - x, to.z - z);
    if (d < 0.01) return to;
    const hit = this.sim.physics.raycast(x, y, z, (to.x - x) / d, 0, (to.z - z) / d, d + 0.3);
    if (!hit) return to;
    const k = Math.max(0, hit.dist - 0.35) / d;
    return v3(x + (to.x - x) * k, to.y, z + (to.z - z) * k);
  }

  /** Si ahí hay un escalón, encima de él. */
  private above(at: Vec3): Vec3 {
    const floor = this.sim.physics.raycast(at.x, at.y + 1.1, at.z, 0, -1, 0, 1.15);
    return floor && floor.dist > 0 ? v3(at.x, at.y + 1.1 - floor.dist + 0.05, at.z) : at;
  }

  private leap(c: Cat, to: Vec3, arch: number): void {
    c.to = to;
    c.arch = arch;
    c.dur = Math.round(clamp(Math.hypot(to.x - c.from.x, to.y - c.from.y, to.z - c.from.z) / LEAP_SPEED / DT, 5, 26));
  }
  private chest(e: Enemy): Vec3 {
    return v3(e.pos.x, e.pos.y + e.height * 0.6, e.pos.z);
  }

  // --- Cada tick ----------------------------------------------------------------

  private advance(c: Cat): boolean {
    switch (c.act) {
      case 'salta': return this.fly(c);
      case 'corre': return this.run(c, RUN_SPEED) && c.t < c.dur;
      case 'huye': return this.run(c, FLEE_SPEED);
      case 'agarra': return this.cling(c);
      case 'cae': return this.fall(c);
      case 'posa': return c.t < SIT;
    }
  }

  private fly(c: Cat): boolean {
    // Sigue a su presa hasta el último cuadro: si se mueve, llega igual.
    if (c.target?.alive) c.to = this.chest(c.target);
    const k = Math.min(1, c.t / c.dur);
    const want = v3(c.from.x + (c.to.x - c.from.x) * k, c.from.y + (c.to.y - c.from.y) * k + Math.sin(k * Math.PI) * c.arch, c.from.z + (c.to.z - c.from.z) * k);
    const [dx, dy, dz] = [want.x - c.pos.x, want.y - c.pos.y, want.z - c.pos.z];
    const d = Math.hypot(dx, dy, dz);
    if (d > 0.01 && this.sim.physics.raycast(c.pos.x, c.pos.y, c.pos.z, dx / d, dy / d, dz / d, d + 0.15)) {
      // Pared de por medio: rebota y se acabó.
      return this.drop(c, -dx * 6, 1.5, -dz * 6);
    }
    c.pos = want;
    if (Math.hypot(dx, dz) > 0.02) c.yaw = Math.atan2(dx, dz);
    if (k < 1) return true;
    const e = c.order.mode === 'corro' ? null : c.target?.alive ? c.target : this.near(c);
    if (e) {
      this.claw(c, e);
      // Dentro: ya no se le ve.
      if (e.def.id === 'gatera') return false;
      if (c.order.mode === 'agarra' && e.alive && !e.immune) {
        c.act = 'agarra';
        c.t = 0;
        c.target = e;
        return true;
      }
    }
    const up = c.order.mode === 'aupa' ? 9 : c.order.mode === 'llueve' ? 3 : 4.5;
    return this.drop(c, -Math.sin(c.yaw) * 3.2, up, -Math.cos(c.yaw) * 3.2);
  }

  /** Quien esté donde ha ido a caer sin nadie a quien buscar. */
  private near(c: Cat): Enemy | null {
    return this.sim.enemies.find((e) => e.alive && !e.immune && distXZ(e.pos, c.pos) < e.radius + 0.7 && c.pos.y > e.pos.y - 0.5 && c.pos.y < e.pos.y + e.height + 0.4) ?? null;
  }

  private run(c: Cat, speed: number): boolean {
    const step = speed * DT;
    const [sx, sz] = [Math.sin(c.yaw), Math.cos(c.yaw)];
    const { physics } = this.sim;
    if (physics.raycast(c.pos.x, c.pos.y + STEP + 0.05, c.pos.z, sx, 0, sz, step + 0.3)) return false;
    c.pos.x += sx * step;
    c.pos.z += sz * step;
    const floor = physics.raycast(c.pos.x, c.pos.y + STEP, c.pos.z, 0, -1, 0, STEP * 2 + 0.3);
    // Sin suelo saltan hacia delante: ya caerán de pie, si hay dónde.
    if (!floor) return this.drop(c, sx * 9, 5, sz * 9);
    c.pos.y += STEP - floor.dist;
    if (c.act === 'huye') return true;
    for (const e of this.sim.enemies) {
      const had = c.order.done.get(e.id) ?? 0;
      if (!e.alive || e.immune || had >= TRAMPLES || distXZ(e.pos, c.pos) > e.radius + 0.65) continue;
      if (e.pos.y > c.pos.y + 1.4 || e.pos.y + e.height < c.pos.y) continue;
      // Un toque por gato y víctima: los de atrás rematan.
      if (c.last === e.id) continue;
      c.last = e.id;
      this.claw(c, e);
      if (e.def.id === 'gatera') return false;
    }
    return true;
  }

  private cling(c: Cat): boolean {
    const e = c.target!;
    if (!e.alive || e.immune || c.t >= CLING) return this.drop(c, Math.sin(c.yaw) * -2, 3.5, Math.cos(c.yaw) * -2);
    const a = e.yaw + (c.n - 1.5) * 1.25;
    c.pos = v3(e.pos.x + Math.sin(a) * (e.radius + 0.08), e.pos.y + e.height * (0.42 + (c.n % 2) * 0.24), e.pos.z + Math.cos(a) * (e.radius + 0.08));
    c.yaw = wrapAngle(a + Math.PI);
    // Zarpazos por turnos, sin cortar lo que esté haciendo.
    if ((c.t + c.n * 7) % PAW === 0) e.scratch(c.order.hit.damage * 0.3);
    return true;
  }

  private drop(c: Cat, vx: number, vy: number, vz: number): boolean {
    c.act = 'cae';
    c.t = 0;
    c.vel = v3(vx, vy, vz);
    return true;
  }

  /** Parábola hasta el primer suelo que encuentre: siempre de pie. */
  private fall(c: Cat): boolean {
    const { physics } = this.sim;
    c.vel.y = Math.max(-26, c.vel.y - GRAVITY * DT);
    const flat = Math.hypot(c.vel.x, c.vel.z);
    if (flat > 0.05 && physics.raycast(c.pos.x, c.pos.y + 0.1, c.pos.z, c.vel.x / flat, 0, c.vel.z / flat, flat * DT + 0.2)) c.vel.x = c.vel.z = 0;
    c.pos.x += c.vel.x * DT;
    c.pos.z += c.vel.z * DT;
    const dy = c.vel.y * DT;
    if (dy < 0) {
      // Con el techo muy bajo se busca el suelo desde más cerca.
      const up = physics.raycast(c.pos.x, c.pos.y, c.pos.z, 0, 1, 0, 0.32) ? 0.02 : 0.3;
      const floor = physics.raycast(c.pos.x, c.pos.y + up, c.pos.z, 0, -1, 0, up - dy);
      if (floor) {
        c.pos.y += up - floor.dist;
        c.act = c.scared ? 'huye' : 'posa';
        c.t = 0;
        return true;
      }
    } else if (physics.raycast(c.pos.x, c.pos.y, c.pos.z, 0, 1, 0, dy + 0.35)) {
      // Techo: hasta aquí ha subido.
      c.vel.y = 0;
      return true;
    }
    c.pos.y += dy;
    return c.t < ticks(1400);
  }

  private claw(c: Cat, e: Enemy): void {
    if (e.def.id === 'gatera') return this.sim.region?.enter(e);
    const { order } = c;
    const p = this.sim.player;
    const had = order.done.get(e.id) ?? 0;
    order.done.set(e.id, had + 1);
    if (e.def.brain !== 'campana') p.heal(healFor(order.hit.power, order.done.size - 1) * (had ? 0.3 : 1));
    if (p.attack?.id === order.attack && p.attackSerial === order.serial) p.connected = true;
    this.sim.hitEnemy(e, order.hit, order.mode === 'llueve' || order.mode === 'aupa' ? yawTo(p.pos, e.pos) : c.yaw, { source: 'ataque', by: { id: order.attack, serial: order.serial } });
  }
}
