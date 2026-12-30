import { distXZ, v3, wrapAngle, yawTo, type Vec3 } from '../../core/math';
import { ticks } from '../../core/time';
import { attackById } from '../combat/arsenal';
import type { HitModifiers } from '../combat/damage';
import type { HitWindow } from '../combat/types';
import type { Enemy } from '../enemies/enemy';
import type { Mover, Spot } from '../level/types';
import type { RegionRun } from '../region';
import type { Own } from './own';

/** Las tres voces de Vigilia, cada una con lo suyo: las notas sueltas dan luz, las graves mueven tarimas y la larga corre decorados. */
export type Voice = 'clara' | 'grave' | 'larga';
export interface Cue extends Spot {
  id: string;
  voice: Voice;
  /** Piezas que despierta. */
  moves?: readonly string[];
  /** Cuánto le dura el sonido, en ms. Sin esto, para siempre. */
  hold?: number;
  /** Cambia la marea: suben unas olas y bajan las otras. */
  tide?: boolean;
  /** Foco: quien pille dentro del corro se queda deslumbrado. */
  beam?: { x: number; y: number; z: number; r: number };
  /** Contrapeso: cae ahí. */
  weight?: { x: number; y: number; z: number; r: number };
  rest?: number;
}
export interface TeatroDef {
  cues: readonly Cue[];
  /** Olas pintadas: arriba con la marea par y con la impar. */
  tides: readonly [readonly string[], readonly string[]];
  /** Piezas que esperan a varias voces a la vez. */
  together: Readonly<Record<string, readonly string[]>>;
}
export interface CueState {
  readonly def: Cue;
  readonly body: Enemy;
  /** De 0 a 1: lo que ha sonado. */
  k: number;
  /** Tick hasta el que sigue despierto. */
  until: number;
  /** Tick en que se le puede volver a tocar. */
  back: number;
  /** Último toque, para la larga. */
  last: number;
}
/** Nota larga que hace falta para despertar un tubo, y para devolverle la voz a la sala. */
const LONG = ticks(1050);
const FREE = ticks(1250);
const LOUD = ticks(11_000);
const GRACE = ticks(700);
const BEAM_ON = ticks(2600);
const FALL = ticks(620);
export const WEIGHT_R = 3.6;
const DAZE = ticks(1700);
const BEAM: HitWindow = { shape: { kind: 'sphere', radius: 4, offset: [0, 1, 0] }, damage: 12, guardDamage: 70, hitstop: 40, power: 'ligero', push: 0, lift: 0 };
const WEIGHT: HitWindow = { shape: { kind: 'sphere', radius: WEIGHT_R, offset: [0, 1, 0] }, damage: 90, guardDamage: 150, hitstop: 100, power: 'pesado', push: 8, lift: 6, stun: 1200 };

/** Qué voz es un ataque de Vigilia; de otra arma, ninguna. */
export function voiceOf(id: string | undefined, hit: Pick<HitWindow, 'wave' | 'power'>): Voice | null {
  if (!id || attackById(id).weapon !== 'vigilia') return null;
  return id === 'vlarga' ? 'larga' : hit.wave || hit.power === 'ligero' ? 'clara' : 'grave';
}

/** El teatro: todo está parado hasta que alguien le toca su nota. */
export class TeatroRun implements Own {
  readonly cues: readonly CueState[];
  tide = 0;
  /** La sala, sin sonido. */
  hushed = false;
  private loudUntil = 0;
  /** Nota larga acumulada sobre el Director, de 0 a 1. */
  freed = 0;
  private readonly drops: { cue: CueState; at: number }[] = [];
  private readonly glared = new Set<number>();

  constructor(readonly run: RegionRun, readonly def: TeatroDef) {
    this.cues = def.cues.map((c) => {
      const body = run.sim.spawn('diana', c, c.yaw, null, false, run.sim.home, c.id)!;
      return { def: c, body, k: this.kept(c) ? 1 : 0, until: 0, back: 0, last: -99 };
    });
  }
  private kept(c: Cue): boolean {
    return this.run.progress.rung.includes(c.id);
  }
  awake(s: CueState): boolean {
    return this.kept(s.def) || s.until > this.run.sim.tick;
  }
  private tell(s: CueState, what: 'toca' | 'despierta' | 'duerme' | 'sordo' | 'foco' | 'suelta' | 'cae', pos: Vec3 = v3(s.def.x, s.def.y + 1.3, s.def.z)): void {
    this.run.sim.emit({ type: 'cue', id: s.def.id, voice: s.def.voice, what, pos });
  }

  struck(e: Enemy, hit: HitWindow, mod: HitModifiers): void {
    const s = this.cues.find((o) => o.body === e);
    if (!s || mod.source !== 'ataque') return;
    const { tick, player } = this.run.sim;
    const voice = voiceOf(mod.by?.id ?? player.attack?.id, hit);
    if (this.kept(s.def) || s.back > tick) return;
    if (voice !== s.def.voice) {
      if (tick - s.last > 20) this.tell(s, 'sordo');
      s.last = tick;
      return;
    }
    if (voice === 'larga') {
      if (this.awake(s) && s.k >= 1) return void (s.until = tick + ticks(s.def.hold ?? 0));
      s.k = Math.min(1, s.k + Math.min(10, tick - s.last) / LONG);
      s.last = tick;
      if (s.k < 1) return this.tell(s, 'toca');
    }
    s.k = 1;
    s.last = tick;
    this.tell(s, 'despierta');
    this.wake(s);
  }
  private wake(s: CueState): void {
    const { sim, progress } = this.run;
    const { def } = s;
    if (def.rest) s.back = sim.tick + ticks(def.rest);
    if (def.tide) {
      this.tide++;
      s.back = sim.tick + ticks(900);
      s.until = sim.tick + ticks(1200);
    } else if (def.beam) {
      s.until = sim.tick + BEAM_ON;
      this.glared.clear();
      this.tell(s, 'foco', v3(def.beam.x, def.beam.y, def.beam.z));
    } else if (def.weight) {
      s.until = sim.tick + ticks(1200);
      this.drops.push({ cue: s, at: sim.tick + FALL });
      this.tell(s, 'suelta', v3(def.weight.x, def.weight.y, def.weight.z));
    } else if (def.hold) s.until = sim.tick + ticks(def.hold);
    else {
      progress.rung.push(def.id);
      sim.emit({ type: 'progress' });
    }
  }

  tick(): void {
    const { sim } = this.run;
    for (const s of this.cues) {
      if (this.kept(s.def)) {
        s.k = 1;
        s.body.immune = true;
        continue;
      }
      if (s.def.voice === 'larga' && s.k < 1 && sim.tick - s.last > GRACE) s.k = Math.max(0, s.k - 1 / ticks(2200));
      if (s.k >= 1 && s.until <= sim.tick && s.back <= sim.tick) {
        // Con alguien encima, espera.
        if (s.def.moves?.some((id) => this.under(id))) continue;
        s.k = 0;
        this.tell(s, 'duerme');
      }
    }
    this.light();
    this.lift();
    this.silence();
  }

  // --- Decorados ------------------------------------------------------------

  private piece(id: string): Mover {
    return this.run.def.movers.find((m) => m.id === id)!;
  }
  /** El jugador está encima de esa pieza, ya colocada. */
  private under(id: string): boolean {
    const { c, h } = this.piece(id).solid;
    const { pos } = this.run.sim.player;
    return Math.abs(pos.x - c[0]) < h[0] + 0.5 && Math.abs(pos.z - c[2]) < h[2] + 0.5 && pos.y > c[1] + h[1] - 0.6 && pos.y < c[1] + h[1] + 3.5;
  }
  moved(id: string): boolean {
    const [even, odd] = this.def.tides;
    const mine = even.includes(id) ? 0 : odd.includes(id) ? 1 : -1;
    if (mine >= 0) return this.tide % 2 === mine || this.under(id);
    const all = this.def.together[id];
    if (all) return all.every((c) => this.run.progress.rung.includes(c));
    return this.cues.some((s) => s.def.moves?.includes(id) && s.k >= 1);
  }
  /** Una tarima que sube se lleva a quien tenga encima. */
  private lift(): void {
    const { player: p } = this.run.sim;
    for (const m of this.run.movers) {
      if (m.k >= 1 || m.goal !== 1 || m.def.away[1] >= -0.5) continue;
      const { c, h } = m.def.solid;
      if (Math.abs(p.pos.x - c[0]) > h[0] + 0.3 || Math.abs(p.pos.z - c[2]) > h[2] + 0.3) continue;
      const top = c[1] + h[1] + m.def.away[1] * (1 - m.k) ** 2;
      if (p.pos.y > top + 0.05 || p.pos.y < top - 1.6) continue;
      p.pos.y = top + 0.03;
      p.vel.y = Math.max(0, p.vel.y);
      p.body.teleport(p.pos);
    }
  }

  // --- Focos y contrapesos --------------------------------------------------

  private light(): void {
    const { sim } = this.run;
    for (const s of this.cues) {
      const b = s.def.beam;
      if (!b || s.until <= sim.tick) continue;
      for (const e of [...sim.enemies]) {
        if (!e.alive || !e.foe || e.immune || this.glared.has(e.id) || distXZ(e.pos, b) > b.r + e.radius * 0.5 || Math.abs(e.pos.y - b.y) > 3) continue;
        this.glared.add(e.id);
        sim.hitEnemy(e, BEAM, e.yaw, { source: 'choque' });
        // Pillado en el foco: se queda en blanco. Al Director solo le cansa.
        if (!e.duel) e.daze(DAZE);
        else e.interrupt();
      }
    }
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i]!;
      if (sim.tick < d.at) continue;
      this.drops.splice(i, 1);
      const w = d.cue.def.weight!;
      this.tell(d.cue, 'cae', v3(w.x, w.y, w.z));
      for (const e of [...sim.enemies]) if (e.alive && e.foe && distXZ(e.pos, w) < w.r + e.radius && Math.abs(e.pos.y - w.y) < 3) sim.hitEnemy(e, WEIGHT, yawTo(w, e.pos), { source: 'choque' });
      if (sim.player.grounded && distXZ(sim.player.pos, w) < 1.4) sim.player.receive(d.cue.body, 10, 7, false);
    }
  }

  // --- El silencio ----------------------------------------------------------

  private silence(): void {
    const { boss, sim } = this.run;
    const e = boss.enemy;
    const on = boss.active && boss.phase >= 2 && (boss.stage === 'duelo' || boss.stage === 'rito') && sim.tick >= this.loudUntil && e !== null;
    if (on !== this.hushed) {
      this.hushed = on;
      this.freed = 0;
      sim.emit({ type: 'hush', on, pos: e ? v3(e.pos.x, e.pos.y + e.height * 0.6, e.pos.z) : v3(sim.player.pos.x, sim.player.pos.y + 1, sim.player.pos.z) });
    }
    if (boss.stage === 'dormido') this.loudUntil = 0;
    if (!on || !e || boss.stage !== 'duelo') return;
    // La nota larga, sostenida sobre él, le arranca lo robado.
    const { player: p } = sim;
    const plays = p.state === 'ataque' && p.attack?.id === 'vlarga' && p.sustained > 0;
    if (plays && distXZ(p.pos, e.pos) - e.radius < p.beam && Math.abs(wrapAngle(yawTo(p.pos, e.pos) - p.yaw)) < 0.3) this.freed += 1 / FREE;
    else this.freed = Math.max(0, this.freed - 1 / ticks(9000));
    if (this.freed < 1) return;
    this.loudUntil = sim.tick + LOUD;
    e.interrupt();
    e.guard = 0;
    e.daze(ticks(e.def.opening ?? 3000));
  }
}
