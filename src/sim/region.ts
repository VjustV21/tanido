import type RAPIER from '@dimforge/rapier3d-compat';
import { distXZ, v3, type Vec3 } from '../core/math';
import { ticks } from '../core/time';
import { BossRun } from './boss';
import type { HostileId, Squad } from './enemies/defs';
import type { Encounter, Goal, Lesson, Mover, Progress, RegionDef, Spot, Vent, Zone } from './level/types';
import type { Simulation } from './sim';

const FIRST = ticks(450);
const PAUSE = ticks(900);
/** Lejos del encuentro durante este rato, los Mudos se apagan y esperan a que vuelvas. */
const GIVE_UP = ticks(3500);
/** Empuje de un tiro de aire: con qué velocidad sale y a cuál llega. */
const DRAFT = { start: 8, rise: 15, accel: 1.6 } as const;

export const newProgress = (r: RegionDef): Progress => ({
  checkpoint: r.checkpoints[0]!.id, cleared: [], rung: [], echoes: [], learned: [], boss: 0, done: false, time: 0, deaths: 0,
});

/** Recompone lo guardado: lo que falte o no se entienda vuelve a su valor inicial. */
export function repairProgress(r: RegionDef, raw: unknown): Progress {
  const fresh = newProgress(r);
  if (!raw || typeof raw !== 'object') return fresh;
  const s = raw as Partial<Record<keyof Progress, unknown>>;
  const names = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  const count = (v: unknown, max: number): number => (typeof v === 'number' && v >= 0 ? Math.min(max, v) : 0);
  return {
    ...(raw as Progress),
    checkpoint: r.checkpoints.some((c) => c.id === s.checkpoint) ? (s.checkpoint as string) : fresh.checkpoint,
    cleared: names(s.cleared), rung: names(s.rung), echoes: names(s.echoes), learned: names(s.learned),
    boss: Math.floor(count(s.boss, 3)), done: s.done === true, time: count(s.time, 1e7), deaths: count(s.deaths, 1e6),
  };
}

export interface MoverState {
  readonly def: Mover;
  readonly col: RAPIER.Collider;
  /** 1 = en su sitio. */
  k: number;
  prev: number;
  goal: 0 | 1;
}
/** Recorrido: lo que cae acelera; las puertas van a velocidad constante. */
export function moverAt(m: MoverState, k: number): Vec3 {
  const e = 1 - (m.def.look === 'puerta' ? k : m.goal ? k * k : 1 - (1 - k) ** 2);
  const { c } = m.def.solid;
  return v3(c[0] + m.def.away[0] * e, c[1] + m.def.away[1] * e, c[2] + m.def.away[2] * e);
}

interface Fight {
  def: Encounter;
  /** Tanda en curso; -1 = la primera está por llegar. */
  wave: number;
  wait: number;
  away: number;
  /** Mudos apagados al alejarse, para devolverlos al volver. */
  asleep: Squad | null;
}

/** La región en marcha: encuentros, puertas, campanas, consejos, destino y jefe. */
export class RegionRun {
  readonly progress: Progress;
  readonly movers: readonly MoverState[];
  /** Puntos de reunión pisados en esta visita. */
  private readonly met = new Set<string>();
  readonly boss: BossRun;
  fight: Fight | null = null;
  lesson: Lesson | null = null;
  /** Qué hacer ahora y hacia dónde. */
  goal: { text: string; at: Vec3 } | null = null;
  /** El suelo del jefe sigue ahí. */
  floor: RAPIER.Collider[];
  private leg = 0;
  private goalDef: Goal | null = null;
  private route: readonly Vec3[] = [];
  private readonly safe: Spot;
  private readonly seen = new Map<string, number>();

  constructor(readonly sim: Simulation, readonly def: RegionDef, progress?: Progress) {
    this.progress = progress ? structuredClone(progress) : newProgress(def);
    this.floor = def.boss.floor.map((s) => sim.physics.addSolid(s));
    this.boss = new BossRun(this, def.boss);
    this.movers = def.movers.map((m) => {
      const goal = this.wanted(m);
      return { def: m, col: sim.physics.addSolid(m.solid), k: goal, prev: goal, goal };
    });
    for (const m of this.movers) this.place(m);
    this.met.add(this.checkpoint.id);
    for (const c of def.chimes) sim.spawn('campanilla', c, c.yaw, null, false, sim.home, c.id);
    const at = this.checkpoint;
    sim.player.respawnAt(at.x, at.y, at.z, at.yaw);
    this.safe = { x: at.x, y: at.y, z: at.z, yaw: at.yaw };
    sim.physics.step();
    this.aim();
  }

  get checkpoint(): Spot & { id: string; name: string } {
    return this.def.checkpoints.find((c) => c.id === this.progress.checkpoint) ?? this.def.checkpoints[0]!;
  }
  /** Zona de lo que se esté peleando, para invocar dentro. */
  get zone(): Zone {
    return this.fight?.def.zone ?? (this.boss.active ? this.boss.zone : { ...this.sim.player.pos, r: 8 });
  }
  /** Se está peleando algo que cierra el paso. */
  get busy(): boolean {
    return this.fight !== null || this.boss.active;
  }

  tick(): void {
    const { sim, progress } = this;
    if (!progress.done) progress.time += 1 / 60;
    this.moveMovers();
    if (sim.player.alive) {
      this.walk();
      this.blow();
    }
    this.tickFight();
    this.boss.tick();
    this.learn();
    if (sim.tick % 10 === 0) this.aim();
  }

  // --- Sitios ---------------------------------------------------------------

  private walk(): void {
    const { sim, progress, def } = this;
    const p = sim.player;
    if (p.grounded && sim.tick % 6 === 0) this.rememberGround();
    if (!this.busy) {
      for (const c of def.checkpoints) {
        if (c.id === progress.checkpoint || distXZ(c, p.pos) > (c.r ?? 3.2) || Math.abs(c.y - p.pos.y) > 2.5) continue;
        const first = def.loose ? !this.met.has(c.id) : def.checkpoints.indexOf(c) > def.checkpoints.indexOf(this.checkpoint);
        this.met.add(c.id);
        progress.checkpoint = c.id;
        if (first) p.hp = p.maxHp;
        sim.emit({ type: 'checkpoint', pos: v3(c.x, c.y, c.z), name: c.name, first });
        sim.emit({ type: 'progress' });
      }
      for (const e of def.encounters) if (e.wake !== undefined && !progress.cleared.includes(e.id) && this.within(e.zone, e.wake)) this.start(e);
    }
    for (const e of def.echoes) {
      if (progress.echoes.includes(e.id) || (e.after && !progress.cleared.includes(e.after)) || distXZ(e, p.pos) > 2.2 || Math.abs(e.y - p.pos.y) > 2.5) continue;
      progress.echoes.push(e.id);
      sim.emit({ type: 'echoHeard', id: e.id, text: e.text, pos: v3(e.x, e.y, e.z) });
      sim.emit({ type: 'progress' });
    }
  }
  /** Un tiro sin campana arde siempre; los demás, cuando suene la suya. */
  lit(v: Vent): boolean {
    return v.chime === undefined || this.progress.rung.includes(v.chime);
  }
  private blow(): void {
    const { sim, def } = this;
    const p = sim.player;
    if (p.state !== 'suelo' && p.state !== 'aire') return;
    for (const v of def.vents ?? []) {
      if (!this.lit(v) || distXZ(v, p.pos) > v.r || p.pos.y < v.y - 0.6 || p.pos.y > v.top) continue;
      if (p.grounded || p.vel.y < DRAFT.start) {
        if (p.vel.y < 1) sim.emit({ type: 'draft', pos: v3(v.x, v.y, v.z) });
        p.soar(DRAFT.start);
      }
      p.vel.y = Math.min(DRAFT.rise, p.vel.y + DRAFT.accel);
    }
  }
  private within(z: Zone, r: number): boolean {
    const { pos } = this.sim.player;
    return distXZ(z, pos) < r && Math.abs(z.y - pos.y) < 3.5;
  }

  /** Último sitio firme: a donde devuelve una caída. Con suelo a los cuatro lados, no en un borde. */
  private rememberGround(): void {
    const { pos, yaw } = this.sim.player;
    const firm = (x: number, z: number): boolean => this.sim.physics.raycast(pos.x + x, pos.y + 0.4, pos.z + z, 0, -1, 0, 0.9) !== null;
    if (firm(1, 0) && firm(-1, 0) && firm(0, 1) && firm(0, -1)) Object.assign(this.safe, { x: pos.x, y: pos.y + 0.05, z: pos.z, yaw });
  }

  /** Al morir, junto a la pelea; al caer, donde se pisó por última vez. */
  respawnSpot(died: boolean): Spot {
    if (died) {
      this.progress.deaths++;
      this.sim.emit({ type: 'progress' });
    }
    if (this.boss.active) return this.boss.entry;
    if (!died) return this.safe;
    return this.fight?.def.entry ?? this.checkpoint;
  }
  /** Vuelta voluntaria al último punto de reunión. */
  retreat(): void {
    const s = this.boss.active ? this.boss.entry : this.checkpoint;
    this.sim.player.respawnAt(s.x, s.y, s.z, s.yaw);
    Object.assign(this.safe, { x: s.x, y: s.y, z: s.z, yaw: s.yaw });
    this.sim.emit({ type: 'respawn', pos: v3(s.x, s.y, s.z), yaw: s.yaw });
  }

  /** Depuración: da por hecho lo anterior al siguiente punto de reunión y salta a él. */
  skip(): void {
    const { checkpoints, encounters, chimes } = this.def;
    const next = checkpoints[Math.min(checkpoints.length - 1, checkpoints.indexOf(this.checkpoint as (typeof checkpoints)[number]) + 1)]!;
    if (this.fight || this.boss.active) return;
    const last = next === checkpoints.at(-1);
    const add = (list: string[], id: string): void => void (list.includes(id) || list.push(id));
    for (const e of encounters) if (e.wake !== undefined && (last || e.zone.z - e.zone.r > next.z)) add(this.progress.cleared, e.id);
    for (const c of chimes) if (!c.wakes && (last || c.z > next.z)) add(this.progress.rung, c.id);
    this.progress.checkpoint = next.id;
    this.retreat();
  }

  // --- Encuentros -----------------------------------------------------------

  private start(def: Encounter): void {
    this.fight = { def, wave: -1, wait: FIRST, away: 0, asleep: null };
    this.sim.style.resetPeak();
    this.sim.emit({ type: 'encounter', id: def.id, on: true, pos: v3(def.zone.x, def.zone.y, def.zone.z) });
  }

  private tickFight(): void {
    const f = this.fight;
    if (!f) return;
    const { sim } = this;
    if (f.asleep) {
      if (!this.within(f.def.zone, f.def.zone.r)) return;
      sim.summon(f.asleep, f.def.zone);
      f.asleep = null;
      f.away = 0;
      return;
    }
    f.away = this.within(f.def.zone, f.def.zone.r + 14) ? 0 : f.away + 1;
    if (f.away > GIVE_UP) return this.lull(f);
    if (f.wait > 0) {
      if (--f.wait === 0) sim.summon(f.def.waves[++f.wave]!, f.def.zone);
      return;
    }
    if (sim.hostiles > 0) return;
    if (f.wave + 1 < f.def.waves.length) {
      f.wait = PAUSE;
      return;
    }
    this.fight = null;
    this.progress.cleared.push(f.def.id);
    sim.emit({ type: 'encounter', id: f.def.id, on: false, pos: v3(f.def.zone.x, f.def.zone.y, f.def.zone.z) });
    sim.emit({ type: 'progress' });
  }

  /** Se aleja: los que quedan se apagan sin contar como vencidos. */
  private lull(f: Fight): void {
    const left: Squad = {};
    for (const e of this.sim.enemies) {
      if (!e.foe || !e.alive) continue;
      const k = e.def.id as HostileId;
      left[k] = (left[k] ?? 0) + 1;
      this.sim.director.release(e.id);
      e.body.dispose();
    }
    this.sim.enemies = this.sim.enemies.filter((e) => !e.foe);
    f.asleep = left;
  }

  ringChime(id: string): void {
    const c = this.def.chimes.find((x) => x.id === id);
    if (!c || this.progress.rung.includes(id)) return;
    this.progress.rung.push(id);
    this.sim.emit({ type: 'chime', id, pos: v3(c.x, c.y + 1.4, c.z) });
    this.sim.emit({ type: 'progress' });
    const e = this.def.encounters.find((x) => x.id === c.wakes);
    if (e && !this.fight && !this.progress.cleared.includes(e.id)) this.start(e);
  }

  // --- Lo que se mueve ------------------------------------------------------

  /** Sitio de cada pieza según lo conseguido: no se guarda, se deduce. */
  private wanted(m: Mover): 0 | 1 {
    const { progress, def } = this;
    if (this.fight?.def.gates.includes(m.id) || (def.boss.gates.includes(m.id) && (this.boss?.active || def.boss.seals?.some((c) => !this.progress.rung.includes(c))))) return 1;
    const moved =
      (progress.done && def.boss.moves.includes(m.id)) ||
      def.encounters.some((e) => e.moves.includes(m.id) && progress.cleared.includes(e.id)) ||
      def.chimes.some((c) => c.moves.includes(m.id) && progress.rung.includes(c.id));
    return (m.placed ?? false) !== moved ? 1 : 0;
  }

  private moveMovers(): void {
    for (const m of this.movers) {
      const goal = this.wanted(m.def);
      m.prev = m.k;
      if (goal !== m.goal) {
        m.goal = goal;
        this.announce(m, false);
      }
      if (m.k === goal) continue;
      const step = 1 / ticks(m.def.ms);
      m.k = goal ? Math.min(1, m.k + step) : Math.max(0, m.k - step);
      this.place(m);
      if (m.k === goal) this.announce(m, true);
    }
  }
  private announce(m: MoverState, end: boolean): void {
    this.sim.emit({ type: 'mover', id: m.def.id, pos: moverAt(m, m.k), look: m.def.look, end });
  }
  private place(m: MoverState): void {
    m.col.setTranslation(moverAt(m, m.k));
  }
  collapse(): void {
    for (const c of this.floor) this.sim.physics.removeSolid(c);
    this.floor = [];
  }

  // --- Guía -----------------------------------------------------------------

  private aim(): void {
    const { pos } = this.sim.player;
    const next = this.def.goals.find((g) => !g.done(this.progress)) ?? null;
    if (!next || this.boss.stage === 'vencido' || this.boss.stage === 'remate') {
      this.goal = this.goalDef = null;
      return;
    }
    const far = (a: Vec3): number => Math.hypot(a.x - pos.x, (a.y - pos.y) * 1.5, a.z - pos.z);
    const nearest = (p: readonly Vec3[]): number => p.reduce((best, a, i) => (far(a) < far(p[best]!) ? i : best), 0);
    // Metros de histéresis: a medio camino entre los dos, la marca no baila.
    const roads = next.roads?.filter((r) => !r.done(this.progress)).map((r) => r.path) ?? (next.alt ? [next.path, next.alt] : [next.path]);
    const reach = (r: readonly Vec3[]): number => far(r[nearest(r)]!);
    const best = roads.reduce((a, b) => (reach(b) < reach(a) ? b : a));
    const stale = next !== this.goalDef || !roads.includes(this.route);
    if (stale || (best !== this.route && reach(best) < reach(this.route) - 4)) {
      this.route = stale && !next.roads ? next.path : best;
      this.goalDef = next;
      this.leg = nearest(this.route);
    }
    const { route } = this;
    // Llegar a cualquier punto posterior también cuenta: hay atajos.
    for (let i = route.length - 1; i >= this.leg; i--) {
      if (far(route[i]!) < 6) {
        this.leg = Math.min(i + 1, route.length - 1);
        break;
      }
    }
    this.goal = { text: next.text, at: route[this.leg]! };
  }

  private learn(): void {
    const { sim, progress } = this;
    const p = sim.player.pos;
    const open = this.def.lessons.filter((l) => !progress.learned.includes(l.id));
    for (const l of open) {
      if (l !== this.lesson && !this.seen.has(l.id)) continue;
      for (const e of sim.events) if (l.until(e)) this.seen.set(l.id, (this.seen.get(l.id) ?? 0) + 1);
      if ((this.seen.get(l.id) ?? 0) < (l.times ?? 1)) continue;
      progress.learned.push(l.id);
      sim.emit({ type: 'learned', id: l.id });
    }
    this.lesson =
      open.find(
        (l) => !progress.learned.includes(l.id) && distXZ(l, p) < l.r && Math.abs(l.y - p.y) < 5 && (l.during === undefined || l.during === this.fight?.def.id || (l.during === 'jefe' && this.boss.stage === 'duelo')),
      ) ?? null;
    if (this.lesson && !this.seen.has(this.lesson.id)) this.seen.set(this.lesson.id, 0);
  }
}
