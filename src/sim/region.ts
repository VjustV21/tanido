import type RAPIER from '@dimforge/rapier3d-compat';
import { distXZ, v3, type Vec3 } from '../core/math';
import { ticks } from '../core/time';
import { BossRun } from './boss';
import type { Own } from './chapters/own';
import { WEAPONS, attackById } from './combat/arsenal';
import type { HitModifiers } from './combat/damage';
import type { HostileId, Squad } from './enemies/defs';
import type { Enemy } from './enemies/enemy';
import type { Encounter, Gatera, Goal, Lesson, Mover, Progress, RegionDef, Spot, Vent, Zone } from './level/types';
import type { SimEvent } from './events';
import type { Simulation } from './sim';

const FIRST = ticks(450);
const PAUSE = ticks(900);
/** Lejos del encuentro durante este rato, los Mudos se apagan y esperan a que vuelvas. */
const GIVE_UP = ticks(3500);
/** Empuje de un tiro de aire: con qué velocidad sale y a cuál llega. */
/** Un gato solo dentro de una gatera, si faltan más: cuánto espera. */
const BORED = ticks(5200);
/** Aviso de que se están durmiendo. */
const YAWN = ticks(1800);
/** Cada cuánto maúlla el gato que se busca, y cuánto dura la pista. */
const MEOW = ticks(4600);
export const HEARD = ticks(2100);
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
/** Una gatera en marcha: quién hay dentro y hasta cuándo. */
export interface GateraState {
  readonly def: Gatera;
  readonly body: Enemy;
  /** Tick en que se aburre cada gato que ha entrado. */
  readonly cats: number[];
  /** Llena: tick en que se duermen. */
  until: number;
  /** Tick en que vuelve a servir. */
  back: number;
}
/** El gato al que se sigue. */
export interface Wanderer {
  /** En qué sitio está, o a cuál va. */
  i: number;
  /** De 0 a 1, camino de ese sitio. */
  k: number;
  /** Ticks que quedan viendo de dónde vino el último maullido. */
  heard: number;
  /** De dónde: el bueno o uno de los otros. */
  at: Vec3;
  other: boolean;
}

/** Recorrido: lo que cae acelera; las puertas van a velocidad constante. */
export function moverAt(m: MoverState, k: number): Vec3 {
  const e = 1 - (m.def.look === 'puerta' || m.def.look === 'portillo' ? k : m.goal ? k * k : 1 - (1 - k) ** 2);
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
  readonly gateras: readonly GateraState[];
  readonly cat: Wanderer | null;
  /** La mecánica del capítulo, si la tiene. */
  readonly own: Own | null;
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
    this.gateras = (def.gateras ?? []).map((g) => {
      const body = sim.spawn('gatera', g, g.yaw, null, false, sim.home, g.id)!;
      body.immune = this.progress.rung.includes(g.id);
      return { def: g, body, cats: [], until: 0, back: 0 };
    });
    const from = def.checkpoints.indexOf(this.checkpoint as (typeof def.checkpoints)[number]);
    const spots = def.trail?.spots;
    const first = spots ? Math.max(0, spots.findIndex((s) => def.checkpoints.findIndex((c) => c.id === s.from) >= from)) : 0;
    this.cat = spots ? { i: first, k: 1, heard: 0, at: spots[first]!, other: false } : null;
    this.own = def.own?.(this) ?? null;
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
    this.own?.tick();
    this.tendGateras();
    this.follow();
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
    for (const t of def.talks ?? []) if (!progress.learned.includes(t.id) && (!t.after || progress.cleared.includes(t.after)) && this.within({ ...t }, t.r)) this.say(t.id);
    for (const e of def.echoes) {
      if (progress.echoes.includes(e.id) || (e.after && !progress.cleared.includes(e.after)) || distXZ(e, p.pos) > 2.2 || Math.abs(e.y - p.pos.y) > 2.5) continue;
      progress.echoes.push(e.id);
      sim.emit({ type: 'echoHeard', id: e.id, text: e.text, pos: v3(e.x, e.y, e.z) });
      sim.emit({ type: 'progress' });
    }
  }
  /** Empieza una conversación, si no se ha tenido ya. */
  say(id: string): void {
    if (this.progress.learned.includes(id)) return;
    this.progress.learned.push(id);
    this.sim.emit({ type: 'talk', id });
    this.sim.emit({ type: 'progress' });
  }

  // --- Gatos ----------------------------------------------------------------

  private gatera(e: Enemy): GateraState | undefined {
    return this.gateras.find((g) => g.body === e);
  }
  private tell(g: GateraState, what: Extract<SimEvent, { type: 'gatera' }>['what']): void {
    const { x, y, z } = g.def;
    this.sim.emit({ type: 'gatera', id: g.def.id, pos: v3(x, y + 0.5, z), what, in: g.cats.length, need: g.def.need });
  }
  /** Un golpe en una gatera: con lo que no sea un gato, nada. */
  paw(e: Enemy, mod: HitModifiers): void {
    const g = this.gatera(e);
    if (!g || g.back > this.sim.tick || (mod.by && WEAPONS[attackById(mod.by.id).weapon].seals === 'araña')) return;
    g.back = this.sim.tick + ticks(700);
    this.tell(g, 'no');
  }
  /** Entra un gato. Con los que hacen falta, se mueve lo que tenga que moverse. */
  enter(e: Enemy): void {
    const g = this.gatera(e);
    if (!g || e.immune) return;
    const { def, cats } = g;
    const { tick } = this.sim;
    g.cats.push(tick + BORED);
    this.tell(g, 'entra');
    if (cats.length < def.need) return;
    e.immune = true;
    this.tell(g, 'llena');
    if (def.drop) {
      this.sim.yarn.drop(def.drop);
      g.until = tick + ticks(900);
      g.back = tick + ticks(def.rest ?? 12_000);
    } else if (def.hold) g.until = tick + ticks(def.hold);
    else {
      this.progress.rung.push(def.id);
      this.sim.emit({ type: 'progress' });
    }
  }
  /** Está llena y nadie se ha dormido. */
  full(id: string): boolean {
    const g = this.gateras.find((x) => x.def.id === id);
    return g !== undefined && g.until > this.sim.tick && !g.def.drop;
  }
  private tendGateras(): void {
    const { tick } = this.sim;
    for (const g of this.gateras) {
      if (this.progress.rung.includes(g.def.id)) continue;
      if (g.until) {
        if (g.def.hold && tick === g.until - YAWN) this.tell(g, 'sueño');
        if (tick < g.until) continue;
        g.until = 0;
        g.cats.length = 0;
        this.tell(g, 'vacía');
      }
      if (g.cats.length && g.cats[0]! <= tick) {
        g.cats.length = 0;
        this.tell(g, 'vacía');
      }
      g.body.immune = g.def.drop !== undefined && g.back > tick;
    }
  }

  /** El gato que se busca: maúlla de vez en cuando y se escapa cuando casi lo tienes. */
  private follow(): void {
    const { cat, def, sim } = this;
    const trail = def.trail;
    if (!cat || !trail) return;
    const p = sim.player.pos;
    if (cat.heard > 0) cat.heard--;
    if (cat.k < 1) cat.k = Math.min(1, cat.k + 1 / ticks(900));
    const s = trail.spots[cat.i]!;
    const d = distXZ(s, p);
    if (cat.k === 1 && s.flee > 0 && d < s.flee && Math.abs(s.y - p.y) < 6 && cat.i < trail.spots.length - 1) {
      cat.i++;
      cat.k = 0;
      this.meow(trail.spots[cat.i]!, false);
      return;
    }
    if (this.busy || this.boss.stage === 'vencido' || sim.tick % MEOW !== 0) return;
    // Uno que no es se cuela si está más cerca, y nada más: la siguiente vez vuelve a oírse al bueno.
    const fake = trail.others.find((o) => !this.progress.echoes.includes(o.id) && distXZ(o, p) < o.near && Math.abs(o.y - p.y) < 6);
    if (fake && (sim.tick / MEOW) % 2 === 0) this.meow(fake, true);
    else this.meow(s, false);
  }
  private meow(at: Vec3, other: boolean): void {
    Object.assign(this.cat!, { heard: HEARD, at, other });
    this.sim.emit({ type: 'meow', pos: v3(at.x, at.y, at.z), other });
  }

  /** Un tiro sin campana arde siempre; los demás, cuando suene la suya. */
  lit(v: Vent): boolean {
    return !this.own?.halted && (v.chime === undefined || this.progress.rung.includes(v.chime));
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
    // Sobre algo que se va a ir, no: volvería al vacío.
    if (this.movers.some(({ def: { id, solid: s } }) => this.def.gateras?.some((g) => g.hold && g.moves.includes(id)) && Math.abs(pos.x - s.c[0]) < s.h[0] + 0.6 && Math.abs(pos.z - s.c[2]) < s.h[2] + 0.6 && Math.abs(pos.y - s.c[1] - s.h[1]) < 1)) return;
    if (this.own?.fleeting?.(pos)) return;
    if (firm(1, 0) && firm(-1, 0) && firm(0, 1) && firm(0, -1)) Object.assign(this.safe, { x: pos.x, y: pos.y + 0.05, z: pos.z, yaw });
  }

  /** Donde se pisó por última vez en firme. */
  get firm(): Vec3 {
    return this.safe;
  }
  /** Al morir, junto a la pelea; al caer, donde se pisó por última vez. */
  respawnSpot(died: boolean): Spot {
    if (died) {
      this.progress.deaths++;
      this.sim.emit({ type: 'progress' });
    }
    if (this.boss.active) return this.boss.entry;
    const own = this.own?.respawn?.(died);
    if (own) return own;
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
    for (const g of this.def.gateras ?? []) if (!g.hold && !g.drop && (last || g.z > next.z)) add(this.progress.rung, g.id);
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
      this.call(f.asleep, f.def);
      f.asleep = null;
      f.away = 0;
      return;
    }
    f.away = this.within(f.def.zone, f.def.zone.r + 14) ? 0 : f.away + 1;
    if (f.away > GIVE_UP) return this.lull(f);
    if (f.wait > 0) {
      if (--f.wait === 0) this.call(f.def.waves[++f.wave]!, f.def);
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

  /** Salen los de la tanda: alrededor o, en un duelo, en su sitio. */
  private call(squad: Squad, { at, zone }: Encounter): void {
    const { sim } = this;
    if (!at) return sim.summon(squad, zone);
    const p = v3(at.x, at.y, at.z);
    sim.spawn(Object.keys(squad)[0] as HostileId, p, at.yaw, null, false, zone);
    sim.emit({ type: 'spawn', pos: p });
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
      def.chimes.some((c) => c.moves.includes(m.id) && progress.rung.includes(c.id)) ||
      (this.own?.moved?.(m.id) ?? false) ||
      (def.gateras?.some((g) => g.moves.includes(m.id) && (progress.rung.includes(g.id) || (this.gateras !== undefined && this.full(g.id)))) ?? false);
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
    // Aquí no se marca el camino: se marca de dónde viene el maullido.
    if (this.cat) this.goal = { text: next.text, at: this.cat.at };
    else this.goal = { text: next.text, at: route[this.leg]! };
  }

  private learn(): void {
    const { sim, progress } = this;
    const p = sim.player.pos;
    const open = this.def.lessons.filter((l) => !progress.learned.includes(l.id) && this.boss.phase >= (l.phase ?? 0));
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
