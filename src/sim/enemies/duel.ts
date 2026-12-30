import { distXZ, wrapAngle, yawTo } from '../../core/math';
import { ticks } from '../../core/time';
import type { EnemyAttackDef } from './defs';
import type { Enemy } from './enemy';

/** Pausa entre ataques según la fase, en ms. */
const REST: readonly (readonly [number, number])[] = [[760, 1250], [560, 1000], [340, 720]];
/** Golpes seguidos contra su guardia que aguanta antes de quitarse de encima. */
const PATIENCE = 7;
export const HOP = ticks(420);

/** Cabeza de un duelista: ronda a dos pasos, elige según la distancia y no se deja machacar. */
export class DuelMind {
  phase = 1;
  /** Golpes encajados con la guardia en pie desde la última vez que se apartó. */
  pressed = 0;
  /** Con quien prefiere la distancia: ya ha pegado de cerca y le toca apartarse. */
  private near = false;
  /** Acaba de apartarse: lo siguiente es a distancia, esté donde esté. */
  private hurl = false;
  private last = '';
  private wait = ticks(900);
  private side: 1 | -1 = 1;
  hopYaw = 0;
  /** Lo que quiere hacer ahora, si alguien se lo dicta. */
  want: string | null = null;
  /** Lo siguiente, enseguida. */
  hasten(n: number, what: string | null): void {
    this.wait = n;
    this.want = what;
  }

  rest(e: Enemy): void {
    const [a, b] = REST[Math.min(this.phase, REST.length) - 1]!;
    this.wait = ticks(e.sim.rng.range(a, b) * e.sim.director.rules.patience);
    if (e.sim.rng.next() < 0.5) this.side = -this.side as 1 | -1;
  }

  think(e: Enemy, scale: number): void {
    const { player: p, debug } = e.sim;
    const d = distXZ(e.pos, p.pos);
    e.face(yawTo(e.pos, p.pos), 11, scale);
    if (debug.freezeAi || !p.alive) return e.brake(30, scale);
    // Fuera de su torre nadie lleva las fases: las dicta la vida que le queda.
    if (!e.sim.region) this.phase = e.hp > e.def.hp * 0.66 ? 1 : e.hp > e.def.hp * 0.32 ? 2 : 3;
    if (this.pressed >= PATIENCE && d < 3.6) return this.hop(e);

    this.wait -= scale;
    // Lo que no se ve no se puede parar: espera a estar en plano, pero no para siempre.
    const ready = this.wait <= 0 && (e.sim.inView(e.pos) || this.wait < -ticks(1300));
    if (ready && this.near && d < 5) {
      this.near = false;
      this.hop(e);
      this.hurl = true;
      this.wait = 0;
      return;
    }
    if (ready && Math.abs(p.pos.y - e.pos.y) < 2.8) {
      const atk = this.choose(e, d);
      // Con compañía, sus golpes también respetan el hueco de los demás.
      const fly = atk?.shot ? (d / atk.shot.speed) * 1000 : 0;
      if (atk && (!e.sim.region || e.sim.director.reserve(e.id, atk.strikes.map((s) => ({ from: s.from + fly }))))) {
        this.last = atk.id;
        this.hurl = false;
        this.near = e.def.aloof === true && !atk.shot && !atk.rain;
        return e.beginAttack(atk);
      }
      return e.steer(yawTo(e.pos, p.pos), e.def.run, scale);
    }
    const [near, far] = e.def.ring ?? [3.4, 5];
    const to = yawTo(e.pos, p.pos);
    if (d > far + 2) return e.steer(to, e.def.run * 0.8, scale);
    // Ronda de lado, corrigiendo la distancia.
    const lean = d > far ? 0.7 : d < near ? 2.3 : 1.5;
    this.keepInside(e);
    e.steer(wrapAngle(to + this.side * lean), e.def.walk, scale);
  }

  private keepInside(e: Enemy): void {
    const z = e.zone;
    if (Math.hypot(e.pos.x - z.x, e.pos.z - z.z) < z.r - 1.5) return;
    const inward = yawTo(e.pos, z);
    const to = yawTo(e.pos, e.sim.player.pos);
    this.side = wrapAngle(inward - to) > 0 ? 1 : -1;
  }

  private choose(e: Enemy, d: number): EnemyAttackDef | null {
    const { rng } = e.sim;
    const asked = this.want !== null && e.def.attacks.find((a) => a.id === this.want);
    if (asked) {
      // Si le falta sitio, lo busca: acercándose, o con otra cosa.
      if (d > asked.range) return null;
      if (d >= (asked.minRange ?? 0)) {
        this.want = null;
        return asked;
      }
    }
    const known = e.def.attacks.filter((a) => {
      const [from, to] = a.phase ?? [1, 9];
      if (this.hurl) return (a.shot !== undefined || a.rain !== undefined) && this.phase >= from && this.phase <= to;
      return this.phase >= from && this.phase <= to && d <= a.range && d >= (a.minRange ?? 0) && a.id !== this.last;
    });
    if (!known.length) return null;
    // De lejos, a veces prefiere acercarse andando a repetir la embestida.
    if (d > 4.6 && rng.next() < 0.02) this.last = '';
    let r = rng.next() * known.reduce((n, a) => n + (a.weight ?? 1), 0);
    for (const a of known) if ((r -= a.weight ?? 1) <= 0) return a;
    return known[0]!;
  }

  /** Salto atrás, hacia donde haya sitio. */
  private hop(e: Enemy): void {
    this.pressed = 0;
    const z = e.zone;
    const away = yawTo(e.sim.player.pos, e.pos);
    const [x, zz] = [e.pos.x + Math.sin(away) * 5, e.pos.z + Math.cos(away) * 5];
    this.hopYaw = Math.hypot(x - z.x, zz - z.z) < z.r - 0.5 ? away : wrapAngle(yawTo(e.pos, z) + this.side * 0.5);
    this.wait = Math.min(this.wait, ticks(260));
    e.fsm.go('zafarse');
    e.sim.emit({ type: 'hop', pos: { ...e.pos }, yaw: this.hopYaw });
  }
}
