import { clamp, distXZ, moveToward, v3, wrapAngle, yawTo, type Vec3 } from '../../core/math';
import { DT, ticks } from '../../core/time';
import { WEAPONS, attackById } from '../combat/arsenal';
import type { HitModifiers } from '../combat/damage';
import type { HitWindow } from '../combat/types';
import type { Enemy } from '../enemies/enemy';
import type { Spot } from '../level/types';
import type { RegionRun } from '../region';
import type { Own } from './own';

/** Pared floja, o bolsa de grisú: la lámpara la descubre y la Pala la abre. */
export interface Vein extends Spot {
  id: string;
  gas?: boolean;
  /** Palazos: un ligero cuenta uno; un fuerte, dos. */
  need?: number;
  moves?: readonly string[];
  /** El grisú vuelve a juntarse al cabo de estos ms. Sin esto, una sola vez. */
  rest?: number;
  /** Compañero que hay detrás. */
  frees?: string;
  /** Barril que baja Bruna con la grúa durante el jefe. */
  keg?: boolean;
}
export interface Mate {
  id: string;
  name: string;
  /** Atrapado, en el refugio y alrededor de la arena. */
  trapped: Spot;
  camp: Spot;
  post: Spot;
}
/** Carrera con el techo viniéndose abajo detrás, siempre hacia el norte. */
export interface Flight {
  id: string;
  from: number;
  to: number;
  speed: number;
  /** Ventaja con la que se empieza. */
  lead: number;
  start: Spot;
}
export interface MineDef {
  veins: readonly Vein[];
  mates: readonly Mate[];
  /** Aire malo: la lámpara casi no alumbra. Desde y hasta qué z. */
  foul: readonly [number, number];
  flight: Flight;
  /** Losas de la arena que se hunden. */
  slabs: readonly string[];
}
/** Lámpara: alcance, medio ángulo y corro que alumbra siempre. */
export const LAMP = { reach: 13, foul: 5, half: 0.72, halo: 3 } as const;
const SPOTTED = ticks(260);
const DARK = ticks(4200);
const FUSE = ticks(850);
const CAUGHT = ticks(500);
export const GAS_R = 4.6;
const GAS: HitWindow = { shape: { kind: 'sphere', radius: GAS_R, offset: [0, 1, 0] }, damage: 95, guardDamage: 190, hitstop: 90, power: 'pesado', push: 12, lift: 9, stun: 1400 };
const TREMBLE = ticks(1500);
const SLAB_EVERY = ticks(8200);
const KEG_EVERY = ticks(15_000);

export interface VeinState {
  readonly def: Vein;
  readonly body: Enemy;
  /** De 0 a 1: cuánto la ha descubierto la luz. */
  shown: number;
  blows: number;
  /** Tick en que estalla. */
  fuse: number;
  /** Tick en que vuelve a haber gas. */
  back: number;
}
interface Shade { seen: number; dark: number; hidden: boolean }

/** La mina: a oscuras, con una lámpara, una pala y tres compañeros por sacar. */
export class MineRun implements Own {
  readonly veins: readonly VeinState[];
  /** Alcance de la lámpara ahora mismo. */
  reach: number = LAMP.reach;
  /** Dónde va el derrumbe que persigue; `null`, si no hay. */
  front: number | null = null;
  private hold = 0;
  /** Losas hundidas, en orden, y la que tiembla. */
  readonly sunk: string[] = [];
  shaky: { id: string; at: number } | null = null;
  private slabAt = 0;
  private kegAt = 0;
  private keg = -1;
  private readonly shades = new Map<number, Shade>();
  /** El Derrumbe, escondido. */
  lair: { t: number; seen: number; told: boolean } | null = null;
  private calm = 0;

  constructor(readonly run: RegionRun, readonly def: MineDef) {
    this.veins = def.veins.map((v) => {
      const body = run.sim.spawn('diana', v, v.yaw, null, false, run.sim.home, v.id)!;
      body.immune = true;
      return { def: v, body, shown: 0, blows: 0, fuse: 0, back: 0 };
    });
  }

  freed(mate: string): boolean {
    return this.def.veins.some((v) => v.frees === mate && this.run.progress.rung.includes(v.id));
  }
  /** Le da la luz: dentro del corro o del haz, y sin roca por medio. */
  lit(p: Vec3, r = 0): boolean {
    const { player } = this.run.sim;
    const d = distXZ(player.pos, p) - r;
    if (Math.abs(p.y - player.pos.y) > 6 || d > this.reach) return false;
    if (d > LAMP.halo && Math.abs(wrapAngle(yawTo(player.pos, p) - player.yaw)) > LAMP.half) return false;
    const [dx, dz] = [p.x - player.pos.x, p.z - player.pos.z];
    const len = Math.hypot(dx, dz);
    return len < 1 || this.run.sim.physics.raycast(player.pos.x, player.pos.y + 1.5, player.pos.z, dx / len, 0, dz / len, Math.max(0.1, len - r - 0.8)) === null;
  }
  /** Lo que se ve de alguien que se esconde: 0, dos brasas; 1, entero. */
  shade(e: Enemy): number {
    const s = this.shades.get(e.id);
    return !s ? 1 : s.hidden ? clamp(s.seen / SPOTTED, 0, 1) * 0.6 : clamp((DARK - s.dark) / 40, 0, 1);
  }

  tick(): void {
    const { z } = this.run.sim.player.pos;
    const foul = z < this.def.foul[0] && z > this.def.foul[1];
    this.reach = moveToward(this.reach, foul ? LAMP.foul : LAMP.reach, 9 * DT);
    this.tickVeins();
    this.tickShades();
    this.tickFlight();
    this.tickBoss();
  }

  // --- Paredes y grisú ------------------------------------------------------

  private tell(v: VeinState, what: 'asoma' | 'golpe' | 'abre' | 'mecha' | 'estalla'): void {
    this.run.sim.emit({ type: 'vein', id: v.def.id, pos: v3(v.def.x, v.def.y + 1.2, v.def.z), what, gas: v.def.gas === true });
  }
  private tickVeins(): void {
    const { sim, progress } = this.run;
    for (const v of this.veins) {
      if (v.fuse) {
        if (sim.tick >= v.fuse) this.blast(v);
        continue;
      }
      const gone = progress.rung.includes(v.def.id) || v.back > sim.tick || (v.def.keg === true && this.veins.indexOf(v) !== this.keg);
      // Lo que ya no está, tampoco estorba.
      v.body.pos.y = v.body.prevPos.y = v.def.y + (gone ? 400 : 0);
      if (gone) {
        v.body.immune = true;
        v.shown = 0;
        continue;
      }
      if (v.shown < 1 && (v.def.keg || this.lit(v.def, 0.5))) {
        v.shown = Math.min(1, v.shown + 1 / ticks(420));
        if (v.shown === 1) this.tell(v, 'asoma');
      }
      v.body.immune = v.shown < 1;
    }
  }
  struck(e: Enemy, hit: HitWindow, mod: HitModifiers): void {
    const v = this.veins.find((o) => o.body === e);
    if (!v || v.fuse || (mod.source !== 'ataque' && mod.source !== 'choque')) return;
    const { sim } = this.run;
    const id = mod.by?.id ?? sim.player.attack?.id;
    const weapon = id ? attackById(id).weapon : null;
    if (mod.source === 'ataque' && weapon !== 'pala' && !v.def.gas) {
      // Con las manos se nota que suena a hueco, y poco más.
      v.blows += weapon && WEAPONS[weapon].close ? 0.5 : 0.34;
    } else v.blows += hit.power === 'ligero' ? 1 : 2;
    this.tell(v, 'golpe');
    if (v.def.gas) {
      v.fuse = sim.tick + FUSE;
      return this.tell(v, 'mecha');
    }
    if (v.blows < (v.def.need ?? 3)) return;
    v.body.immune = true;
    this.run.progress.rung.push(v.def.id);
    this.tell(v, 'abre');
    sim.emit({ type: 'progress' });
    if (v.def.frees) {
      sim.emit({ type: 'freed', id: v.def.frees, pos: v3(v.def.x, v.def.y, v.def.z) });
      this.run.say(v.def.frees);
    }
  }
  private blast(v: VeinState): void {
    const { sim } = this.run;
    const { player: p } = sim;
    v.fuse = 0;
    v.shown = v.blows = 0;
    v.body.immune = true;
    v.back = v.def.rest ? sim.tick + ticks(v.def.rest) : Infinity;
    if (v.def.keg) this.keg = -1;
    this.tell(v, 'estalla');
    for (const e of [...sim.enemies]) if (e.alive && e.foe && e !== v.body && distXZ(e.pos, v.def) < GAS_R + e.radius && Math.abs(e.pos.y - v.def.y) < 3) sim.hitEnemy(e, GAS, yawTo(v.def, e.pos), { source: 'choque' });
    if (distXZ(p.pos, v.def) < GAS_R - 1.2 && Math.abs(p.pos.y - v.def.y) < 2.5) p.receive(v.body, 14, 9, false);
    // Una bolsa enciende las de al lado.
    for (const o of this.veins) if (o !== v && o.def.gas && !o.fuse && !o.body.immune && distXZ(o.def, v.def) < GAS_R) o.fuse = sim.tick + ticks(220);
  }

  // --- Los que se esconden --------------------------------------------------

  private tickShades(): void {
    const { sim } = this.run;
    for (const e of sim.enemies) {
      if (!e.def.lurks || !e.alive) continue;
      let s = this.shades.get(e.id);
      if (!s) this.shades.set(e.id, (s = { seen: 0, dark: DARK, hidden: true }));
      const lit = this.lit(e.pos, e.radius);
      if (s.hidden) {
        s.seen = lit ? s.seen + 1 : Math.max(0, s.seen - 0.5);
        if (s.seen < SPOTTED && e.sinceHit > 3) continue;
        s.hidden = false;
        s.dark = 0;
        // Pillado de lleno: se queda deslumbrado.
        if (s.seen >= SPOTTED) e.daze(ticks(1300));
        sim.emit({ type: 'spotted', pos: v3(e.pos.x, e.pos.y + e.height * 0.6, e.pos.z), big: false });
      } else {
        s.dark = lit || e.sinceHit < 90 || e.state !== 'acoso' ? 0 : s.dark + 1;
        if (s.dark > DARK) Object.assign(s, { hidden: true, seen: 0 });
      }
    }
    if (sim.tick % 600 === 0) for (const id of this.shades.keys()) if (!sim.enemies.some((e) => e.id === id)) this.shades.delete(id);
  }

  // --- La huida -------------------------------------------------------------

  private get flying(): boolean {
    return this.front !== null && !this.run.progress.rung.includes(this.def.flight.id);
  }
  respawn(died: boolean): Spot | null {
    if (!this.flying) return null;
    this.front = this.def.flight.from + this.def.flight.lead;
    this.hold = ticks(died ? 2200 : 1100);
    return this.def.flight.start;
  }
  private tickFlight(): void {
    const { sim, progress } = this.run;
    const { flight: f } = this.def;
    const p = sim.player;
    if (progress.rung.includes(f.id)) return void (this.front = null);
    if (this.front === null) {
      if (p.pos.z > f.from || p.pos.z < f.to - 8 || !p.alive) return;
      this.front = f.from + f.lead;
      this.hold = ticks(500);
      sim.emit({ type: 'flight', what: 'empieza', pos: v3(p.pos.x, p.pos.y, this.front) });
    }
    if (p.pos.z < f.to) {
      progress.rung.push(f.id);
      sim.emit({ type: 'flight', what: 'acaba', pos: v3(p.pos.x, p.pos.y, this.front) });
      sim.emit({ type: 'progress' });
      return;
    }
    if (this.hold > 0) return void this.hold--;
    // Si se le saca mucho, aprieta; si está encima, afloja un poco.
    const gap = this.front - p.pos.z;
    this.front -= f.speed * clamp(0.74 + gap * 0.03, 0.78, 1.6) * DT;
    if (sim.tick % 20 === 0) sim.emit({ type: 'flight', what: 'sigue', pos: v3(p.pos.x, p.pos.y, this.front) });
    if (gap > 0.4 || !p.alive || this.hold < -CAUGHT) return;
    // Alcanza: duele y se vuelve al principio de la carrera, nunca más atrás.
    if (p.hp > 14) p.hp -= 12;
    sim.emit({ type: 'playerHit', pos: v3(p.pos.x, p.pos.y + 1, p.pos.z), yaw: 0, damage: 12, staggered: true });
    sim.respawnPlayer(false);
  }

  // --- El Derrumbe ----------------------------------------------------------

  moved(id: string): boolean {
    const { rung } = this.run.progress;
    return this.sunk.includes(id) || this.def.veins.some((v) => v.moves?.includes(id) && rung.includes(v.id));
  }
  private tickBoss(): void {
    const { boss, sim } = this.run;
    const e = boss.enemy;
    if (!e || !boss.active || boss.stage !== 'duelo') {
      if (boss.stage === 'rendido' || boss.stage === 'dormido') this.sunk.length = 0;
      this.shaky = null;
      if (this.lair && e) this.surface(e);
      this.calm = 0;
      this.slabAt = sim.tick + ticks(2600);
      if (boss.stage !== 'rito') this.kegAt = sim.tick + ticks(7000);
      if (boss.stage === 'remate' || boss.stage === 'rendido') this.keg = -1;
      return;
    }
    if (this.keg < 0 && sim.tick > this.kegAt) this.lower();
    if (boss.phase >= 2) this.sink();
    // Se ha ido por un hueco: vuelve a salir por el centro.
    if (e.pos.y < boss.zone.y - 1.2) this.rise(e, boss.zone);
    if (this.lair) return this.lurk(e);
    this.calm++;
    if (this.calm > ticks(boss.phase >= 2 ? 9000 : 10_000) && e.state === 'acoso' && sim.player.alive) this.hide(e);
  }
  /** Bruna baja un barril. */
  private lower(): void {
    const { sim } = this.run;
    const free = this.veins.flatMap((v, i) => (v.def.keg && distXZ(v.def, sim.player.pos) > 3 ? [i] : []));
    this.kegAt = sim.tick + KEG_EVERY;
    if (!free.length || !this.freed('bruna')) return;
    this.keg = sim.rng.pick(free);
    const v = this.veins[this.keg]!;
    v.back = 0;
    sim.emit({ type: 'keg', pos: v3(v.def.x, v.def.y, v.def.z) });
  }
  private sink(): void {
    const { sim } = this.run;
    if (this.shaky) {
      if (sim.tick < this.shaky.at) return;
      this.sunk.push(this.shaky.id);
      this.shaky = null;
      return;
    }
    if (sim.tick < this.slabAt) return;
    this.slabAt = sim.tick + SLAB_EVERY;
    // Con tres hundidas, Nico recupera la primera.
    if (this.sunk.length >= 3) this.sunk.shift();
    const left = this.def.slabs.filter((s) => !this.sunk.includes(s));
    const id = sim.rng.pick(left);
    this.shaky = { id, at: sim.tick + TREMBLE };
    const m = this.run.movers.find((o) => o.def.id === id)!;
    const [x, y, z] = m.def.solid.c;
    sim.emit({ type: 'slab', id, pos: v3(x, y + m.def.solid.h[1], z) });
  }
  private hide(e: Enemy): void {
    const { sim } = this.run;
    e.interrupt();
    e.immune = true;
    e.vel.x = e.vel.z = 0;
    e.fsm.go('rito');
    this.lair = { t: 0, seen: 0, told: false };
    sim.emit({ type: 'lair', pos: v3(e.pos.x, e.pos.y, e.pos.z), what: 'esconde' });
  }
  /** Cambia de sitio sin que se vea, a un lado de donde se mira. */
  private slink(e: Enemy): void {
    const { boss, sim } = this.run;
    const p = sim.player;
    const z = boss.zone;
    let [best, score] = [v3(z.x, z.y, z.z), -1];
    for (let i = 0; i < 10; i++) {
      const a = sim.rng.range(0, Math.PI * 2);
      const r = sim.rng.range(3, z.r - 2);
      const at = v3(z.x + Math.sin(a) * r, z.y + 0.05, z.z + Math.cos(a) * r);
      if (!e.footed(at.x, at.z, z.y)) continue;
      const s = Math.min(10, distXZ(at, p.pos)) + Math.abs(wrapAngle(yawTo(p.pos, at) - p.yaw)) * 2;
      if (s > score) [best, score] = [at, s];
    }
    this.put(e, best);
  }
  private put(e: Enemy, at: Vec3): void {
    Object.assign(e.pos, { x: at.x, y: at.y, z: at.z });
    Object.assign(e.prevPos, e.pos);
    e.vel.x = e.vel.y = e.vel.z = 0;
    e.body.teleport(e.pos);
  }
  private lurk(e: Enemy): void {
    const { boss, sim } = this.run;
    const l = this.lair!;
    const p = sim.player;
    l.t++;
    if (l.t === ticks(650)) this.slink(e);
    if (l.t < ticks(650)) return;
    e.face(yawTo(e.pos, p.pos), 4, 1);
    // Telmo apunta con el foco cuando pasa un rato.
    if (!l.told && l.t > ticks(2600) && this.freed('telmo')) {
      l.told = true;
      sim.emit({ type: 'lair', pos: v3(e.pos.x, e.pos.y, e.pos.z), what: 'foco' });
    }
    if (l.t % ticks(900) === 0) sim.emit({ type: 'lair', pos: v3(e.pos.x, e.pos.y, e.pos.z), what: 'gruñe' });
    l.seen = this.lit(e.pos, e.radius) ? l.seen + 1 : Math.max(0, l.seen - 0.4);
    if (l.seen > ticks(330)) {
      this.surface(e);
      e.guard = 0;
      e.daze(ticks(e.def.opening ?? 3000));
      sim.emit({ type: 'spotted', pos: v3(e.pos.x, e.pos.y + e.height * 0.6, e.pos.z), big: true });
    } else if (l.t > ticks(boss.phase >= 2 ? 6200 : 7600) && p.alive) this.rise(e, p.pos);
  }
  private surface(e: Enemy): void {
    this.lair = null;
    this.calm = 0;
    if (this.run.boss.stage === 'duelo') e.immune = false;
    else if (this.run.boss.stage === 'rito') return;
    if (e.state === 'rito' && this.run.boss.stage === 'duelo') e.fsm.go('acoso');
  }
  /** Brota del suelo: avisa, y quien siga ahí se lo lleva. */
  private rise(e: Enemy, at: Vec3): void {
    const z = this.run.boss.zone;
    const safe = e.footed(at.x, at.z, z.y) ? at : z;
    this.put(e, v3(safe.x, z.y + 0.05, safe.z));
    this.surface(e);
    this.run.sim.emit({ type: 'lair', pos: v3(e.pos.x, z.y, e.pos.z), what: 'brota' });
    e.beginAttack(e.def.attacks.find((a) => a.id === 'brota')!);
  }
}
