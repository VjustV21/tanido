import { distXZ, v3, yawTo, type Vec3 } from '../core/math';
import { ticks } from '../core/time';
import { LAST_CHORD, LAST_METEOR, LLUVIA, METEOR } from './combat/lluvia';
import type { Enemy } from './enemies/enemy';
import type { Simulation } from './sim';

interface Meteor {
  /** Ticks que le quedan para tocar el suelo. */
  left: number;
  n: number;
  big: boolean;
  pos: Vec3;
}
const WARN = ticks(LLUVIA.warn);
const FULL = ticks(LLUVIA.ms);
/** Aire bajo un techo, para que el meteorito nazca dentro de la sala. */
const UNDER = 0.8;
const CHEST = 1.1;

/** La definitiva de Yugen: una frase de saxofón abre el cielo, y seis segundos de notas caen de él. */
export class Rain {
  /** Ticks que quedan de lluvia. */
  left = 0;
  /** Carga gastada en la frase que aún no ha terminado. */
  private held = 0;
  private total = 0;
  private age = 0;
  private count = 0;
  private fallen = 0;
  private closing = false;
  private serial = 0;
  private readonly falling: Meteor[] = [];
  private readonly spare: Meteor[] = [];
  constructor(private readonly sim: Simulation) {}

  get on(): boolean {
    return this.left > 0;
  }
  /** Queda algo por caer. */
  get out(): boolean {
    return this.on || this.closing || this.falling.length > 0;
  }

  start(): void {
    const { player: p, repique } = this.sim;
    if (this.out || p.state === 'solo' || !repique.ready) return;
    this.held = repique.charge;
    repique.charge = 0;
    p.freeze = 0;
    p.fsm.go('solo');
    p.invuln = Math.max(p.invuln, ticks(LLUVIA.solo) + 1);
    this.sim.emit({ type: 'rainStart', pos: v3(p.pos.x, p.pos.y, p.pos.z), roof: this.roofOver(p.pos) });
  }

  wake(): void {
    this.count = Math.max(1, Math.round(LLUVIA.count * this.held));
    this.total = this.left = Math.max(WARN + this.count, Math.round(FULL * this.held));
    this.held = this.age = this.fallen = 0;
    this.closing = true;
    const { pos } = this.sim.player;
    this.sim.emit({ type: 'rain', on: true, pos: v3(pos.x, pos.y, pos.z) });
  }

  step(): void {
    for (let i = 0; i < this.falling.length; i++) {
      const m = this.falling[i]!;
      if (--m.left > 0) continue;
      this.falling.splice(i--, 1);
      this.spare.push(m);
      this.land(m);
      if (m.big) return this.end();
    }
    if (!this.on) return;
    // El primero avisa ya; el último toca suelo justo al acabarse el tiempo.
    while (this.fallen < this.count && this.age >= (this.fallen * (this.total - WARN)) / Math.max(1, this.count - 1)) this.drop();
    this.age++;
    // El medidor es el reloj: se vacía con ella y los golpes no lo rellenan.
    this.sim.repique.charge = --this.left / FULL;
    if (!this.on) this.dropLast();
  }

  private drop(): void {
    const n = this.fallen++;
    const target = n % 3 < LLUVIA.seek ? this.prey() : null;
    this.launch(target ? this.ahead(target) : this.anywhere(), n, false);
  }
  private dropLast(): void {
    this.sim.repique.charge = 0;
    const crowd = this.crowd();
    const { pos, yaw } = this.sim.player;
    this.launch(crowd ?? this.floorAt(pos.x + Math.sin(yaw) * 5, pos.y, pos.z + Math.cos(yaw) * 5) ?? v3(pos.x, pos.y, pos.z), this.count, true);
  }

  private launch(at: Vec3, n: number, big: boolean): void {
    const m = this.spare.pop() ?? { left: 0, n: 0, big: false, pos: v3() };
    m.left = big ? ticks(LLUVIA.finale.warn) : WARN;
    m.n = n;
    m.big = big;
    m.pos = at;
    this.falling.push(m);
    const roof = this.roofOver(at);
    const a = this.sim.viewYaw + this.sim.rng.range(-1.1, 1.1);
    const k = roof === null ? LLUVIA.slant : 0;
    const from = v3(at.x + Math.sin(a) * k, roof === null ? at.y + LLUVIA.sky : roof - UNDER, at.z + Math.cos(a) * k);
    this.sim.emit({ type: 'meteor', pos: at, from, radius: big ? LLUVIA.finale.radius : LLUVIA.radius, ticks: m.left, big });
  }

  private land(m: Meteor): void {
    const { sim } = this;
    const [radius, height] = m.big ? [LLUVIA.finale.radius, LLUVIA.finale.height] : [LLUVIA.radius, LLUVIA.height];
    sim.emit({ type: 'meteorHit', pos: m.pos, radius, n: m.n, big: m.big });
    const serial = --this.serial;
    const struck = sim.enemies
      .filter((e) => this.hurts(e) && distXZ(e.pos, m.pos) <= radius + e.radius && Math.abs(e.pos.y - m.pos.y) <= height && this.sees(m.pos, e))
      .sort((a, b) => distXZ(a.pos, m.pos) - distXZ(b.pos, m.pos));
    struck.forEach((e, i) => {
      const yaw = yawTo(distXZ(e.pos, m.pos) > 0.2 ? m.pos : sim.player.pos, e.pos);
      sim.hitEnemy(e, m.big ? LAST_METEOR : METEOR, yaw, { source: 'eco', mul: 1 / (1 + LLUVIA.share * i) });
      if (!m.big && e.alive && e.hp > 0 && e.addSeal(serial)) {
        sim.emit({ type: 'seal', targetId: e.id, pos: v3(e.pos.x, e.pos.y + e.height * 0.6, e.pos.z), count: e.seals });
      }
    });
    if (m.big) this.chord(m.pos);
  }

  /** El último acorde: suenan todos los sellos que haya, estén donde estén. */
  private chord(from: Vec3): void {
    const { sim } = this;
    sim.slow(0.35, 9);
    for (const e of [...sim.enemies]) {
      const n = e.seals;
      if (!e.alive || n === 0) continue;
      e.seals = 0;
      if (!this.hurts(e)) continue;
      const yaw = yawTo(from, e.pos);
      sim.emit({ type: 'detonate', pos: v3(e.pos.x, e.pos.y + e.height * 0.55, e.pos.z), count: n, radius: 0, yaw, last: true });
      sim.hitEnemy(e, LAST_CHORD[Math.min(n, LAST_CHORD.length) - 1]!, yaw, { source: 'eco' });
    }
  }

  private end(): void {
    this.closing = false;
    const { pos } = this.sim.player;
    this.sim.emit({ type: 'rain', on: false, pos: v3(pos.x, pos.y, pos.z) });
  }

  // --- Dónde caen ---------------------------------------------------------

  private hurts(e: Enemy): boolean {
    return e.alive && !e.immune && e.def.brain !== 'campana';
  }
  private near(e: Enemy): boolean {
    const { pos } = this.sim.player;
    return this.hurts(e) && e.foe && distXZ(e.pos, pos) <= LLUVIA.range && Math.abs(e.pos.y - pos.y) < 8 && this.sees(pos, e);
  }
  /** Uno al azar entre los que tiene a tiro. */
  private prey(): Enemy | null {
    const list = this.sim.enemies.filter((e) => this.near(e));
    return list.length ? this.sim.rng.pick(list) : null;
  }
  private ahead(e: Enemy): Vec3 {
    const k = (LLUVIA.warn / 1000) * LLUVIA.lead;
    const { pos } = this.sim.player;
    let [x, z] = [e.pos.x + e.vel.x * k, e.pos.z + e.vel.z * k];
    const far = Math.hypot(x - pos.x, z - pos.z);
    if (far > LLUVIA.range) [x, z] = [e.pos.x, e.pos.z];
    return this.floorAt(x, e.pos.y, z) ?? this.floorAt(e.pos.x, e.pos.y, e.pos.z) ?? v3(e.pos.x, e.pos.y, e.pos.z);
  }
  private anywhere(): Vec3 {
    const { rng, physics, player: { pos } } = this.sim;
    for (let i = 0; i < 6; i++) {
      const a = rng.range(0, Math.PI * 2);
      const [s, c] = [Math.sin(a), Math.cos(a)];
      let d = Math.sqrt(rng.range(0.03, 1)) * LLUVIA.range;
      // No se cuela en la sala de al lado.
      const wall = physics.raycast(pos.x, pos.y + CHEST, pos.z, s, 0, c, d + 0.6);
      if (wall) d = Math.max(0, wall.dist - 0.6);
      const at = this.floorAt(pos.x + s * d, pos.y, pos.z + c * d);
      if (at) return at;
    }
    return this.floorAt(pos.x, pos.y, pos.z) ?? v3(pos.x, pos.y, pos.z);
  }
  /** Donde más enemigos coja el grande. */
  private crowd(): Vec3 | null {
    let best: Enemy | null = null;
    let most = 0;
    const list = this.sim.enemies.filter((e) => this.near(e));
    for (const e of list) {
      let n = e.seals * 0.1;
      for (const o of list) if (distXZ(o.pos, e.pos) < LLUVIA.finale.radius) n++;
      if (n > most) [most, best] = [n, e];
    }
    return best && (this.floorAt(best.pos.x, best.pos.y, best.pos.z) ?? v3(best.pos.x, best.pos.y, best.pos.z));
  }
  private floorAt(x: number, y: number, z: number): Vec3 | null {
    const hit = this.sim.physics.raycast(x, y + 1.6, z, 0, -1, 0, 9);
    return hit && hit.dist > 0 ? v3(x, y + 1.6 - hit.dist, z) : null;
  }
  private roofOver(at: Vec3): number | null {
    const hit = this.sim.physics.raycast(at.x, at.y + 1.6, at.z, 0, 1, 0, LLUVIA.sky);
    return hit && hit.dist > UNDER ? at.y + 1.6 + hit.dist : null;
  }
  private sees(from: Vec3, e: Enemy): boolean {
    const [dx, dy, dz] = [e.pos.x - from.x, e.pos.y + e.height * 0.6 - from.y - CHEST, e.pos.z - from.z];
    const d = Math.hypot(dx, dy, dz);
    return d < 0.1 || this.sim.physics.raycast(from.x, from.y + CHEST, from.z, dx / d, dy / d, dz / d, d) === null;
  }

  /** Al morir, reaparecer o irse no cae nada más. La frase que no llegó a terminar se devuelve. */
  clear(): void {
    const seen = this.out;
    if (seen) this.sim.repique.charge = 0;
    this.left = 0;
    this.spare.push(...this.falling.splice(0));
    if (seen) this.end();
    if (this.held > 0) this.sim.repique.charge = Math.max(this.sim.repique.charge, this.held);
    this.held = 0;
  }
}
