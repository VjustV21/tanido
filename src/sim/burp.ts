import { distXZ, v3, yawTo, type Vec3 } from '../core/math';
import { ticks } from '../core/time';
import { ERUCTO, cloudRadius } from './combat/eructo';
import type { Enemy } from './enemies/enemy';
import type { Simulation } from './sim';

/** Direcciones en que se mide hasta dónde llega la nube, y puntos de suelo en cada una. */
export const RAYS = 48;
export const RUNGS = 5;
const CHEST = 1.1;
const SPREAD = ticks(ERUCTO.spread);

/** El Repique de Mario: una nube que crece, contagia una vez a cada enemigo y se para en los muros. */
export class Burp {
  /** Carga gastada en el que está por salir. */
  private held = 0;
  /** Veces que se ha limpiado todo: el dibujo lo mira para apagar el humo aunque el aviso se pierda en un menú. */
  wipes = 0;
  /** Lo que llevaba el último. */
  private dose = 0;
  private cloud: { pos: Vec3; t: number; charge: number; done: Set<number> } | null = null;
  constructor(private readonly sim: Simulation) {}

  start(): void {
    const { player: p, repique } = this.sim;
    if (p.state === 'eructo' || !repique.ready) return;
    this.held = repique.charge;
    repique.charge = 0;
    p.freeze = 0;
    p.fsm.go('eructo');
    p.invuln = Math.max(p.invuln, ticks(ERUCTO.ms));
    this.sim.emit({ type: 'burpStart', pos: v3(p.pos.x, p.pos.y, p.pos.z) });
  }

  release(): void {
    const { pos } = this.sim.player;
    const at = v3(pos.x, pos.y, pos.z);
    this.cloud = { pos: at, t: 0, charge: this.held, done: new Set() };
    this.dose = this.held;
    this.held = 0;
    this.sim.cats.scare(at);
    this.sim.emit({ type: 'burp', pos: at, ...this.survey(at) });
  }

  /** Otra nube, desde donde esté y con media dosis. Solo la pide «Sin Campana». */
  repeat(): void {
    const { player: p } = this.sim;
    if (!p.alive || this.cloud || this.held > 0) return;
    const at = v3(p.pos.x, p.pos.y, p.pos.z);
    this.cloud = { pos: at, t: 0, charge: this.dose / 2, done: new Set() };
    this.sim.emit({ type: 'burp', pos: at, ...this.survey(at) });
  }

  step(): void {
    const c = this.cloud;
    if (!c) return;
    const r = cloudRadius(++c.t);
    for (const e of [...this.sim.enemies]) {
      if (c.done.has(e.id) || !e.alive || e.immune || e.def.brain === 'campana' || !this.reaches(c.pos, r, e)) continue;
      c.done.add(e.id);
      e.gas(yawTo(c.pos, e.pos), ERUCTO.push, ticks(ERUCTO.stun));
      const count = e.seals;
      e.infect(c.charge);
      this.sim.emit({ type: 'poisoned', targetId: e.id, pos: v3(e.pos.x, e.pos.y + e.height * 0.6, e.pos.z), count });
    }
    if (c.t >= SPREAD) this.cloud = null;
  }

  /** Al morir, reaparecer o irse a otro sitio no queda ni nube ni veneno. Lo que no llegó a salir se devuelve. */
  clear(): void {
    if (this.held > 0) this.sim.repique.charge = Math.max(this.sim.repique.charge, this.held);
    this.held = 0;
    this.wipes++;
    this.cloud = null;
    for (const e of this.sim.enemies) e.poison = null;
  }

  /** A tiro si se le ve el pecho o la cabeza desde Mario: un bordillo no lo protege, un muro sí. */
  private reaches(from: Vec3, r: number, e: Enemy): boolean {
    if (distXZ(from, e.pos) > r || Math.abs(e.pos.y - from.y) > ERUCTO.height) return false;
    return this.sees(from, e, CHEST, 0.6) || this.sees(from, e, CHEST + 0.5, 0.95);
  }
  private sees(from: Vec3, e: Enemy, up: number, k: number): boolean {
    const [dx, dy, dz] = [e.pos.x - from.x, e.pos.y + e.height * k - from.y - up, e.pos.z - from.z];
    const d = Math.hypot(dx, dy, dz);
    return d < 0.05 || this.sim.physics.raycast(from.x, from.y + up, from.z, dx / d, dy / d, dz / d, d) === null;
  }

  /** Hasta dónde llega en cada dirección y qué suelo pisa: el dibujo enseña el radio de verdad. */
  private survey(at: Vec3): { reach: number[]; floor: number[] } {
    const { physics } = this.sim;
    const reach: number[] = [];
    const floor: number[] = [];
    for (let i = 0; i < RAYS; i++) {
      const a = (i / RAYS) * Math.PI * 2;
      const [s, c] = [Math.sin(a), Math.cos(a)];
      const wall = physics.raycast(at.x, at.y + CHEST, at.z, s, 0, c, ERUCTO.radius);
      const far = wall ? Math.max(0.2, wall.dist - 0.05) : ERUCTO.radius;
      reach.push(far);
      let y = at.y;
      for (let k = 1; k <= RUNGS; k++) {
        const d = (far * k) / RUNGS;
        const hit = physics.raycast(at.x + s * d, y + 1.4, at.z + c * d, 0, -1, 0, 4);
        if (hit && hit.dist > 0) y += 1.4 - hit.dist;
        floor.push(y);
      }
    }
    return { reach, floor };
  }
}
