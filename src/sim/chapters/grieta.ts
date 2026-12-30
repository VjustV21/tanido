import type RAPIER from '@dimforge/rapier3d-compat';
import { v3, type Vec3 } from '../../core/math';
import { ticks } from '../../core/time';
import type { HitModifiers } from '../combat/damage';
import type { HitWindow } from '../combat/types';
import type { Enemy } from '../enemies/enemy';
import { TIME_BUTTON } from '../../textos/capitulos';
import type { V } from '../level/build';
import type { BoxSolid, Spot } from '../level/types';
import type { RegionRun } from '../region';
import type { Own } from './own';

/**
 * Lo que se mueve con el tiempo del recuerdo.
 * `monta`: lleva a quien tenga encima. `golpe`: en marcha pega; parado, es un muro. `onda`: el sonido, que solo se puede pisar parado.
 */
export interface Loop {
  id: string;
  kind: 'monta' | 'golpe' | 'onda';
  /** En su sitio de referencia: `at` da cuánto se aparta. */
  solid: BoxSolid;
  /** Desplazamiento según el momento de la vuelta, de 0 a 1. */
  at?: (k: number) => V;
  ms?: number;
  phase?: number;
  look: 'cascote' | 'trozo' | 'badajo' | 'onda' | 'teja';
}
export interface LoopState {
  readonly def: Loop;
  pos: Vec3;
  prev: Vec3;
  /** Hay algo que pisar o contra lo que chocar. */
  solid: boolean;
}
export interface GrietaDef {
  loops: readonly Loop[];
}

/** Aliento para sostener el instante en mitad de una pelea: lo que dura lleno y lo que tarda en volver. */
const HOLD = ticks(3600);
const REFILL = ticks(9500);
const LEAST = 0.15;
const PER_HIT = 0.022;
/** La Mano deshace una parada ajena al cabo de esto, en la segunda fase; y las suyas duran esto otro. */
const SHRUG = ticks(1300);
const STOLEN = ticks(4300);
/** Lo que avanza lo que tira la Mano antes de quedarse colgado. */
const HANG = ticks(330);
/** Hueco entre dos golpes guardados al soltarlos. */
const RATTLE = 3;
const GRIP = ticks(1500);
/** Por debajo del último suelo firme, esto ya es caerse. */
const DROP = 12;
const AWAY = -400;
const CLAPPER: HitWindow = { shape: { kind: 'sphere', radius: 1, offset: [0, 1, 0] }, damage: 85, guardDamage: 140, hitstop: 90, power: 'pesado', push: 10, lift: 6, stun: 900 };

/** El recuerdo de la noche en que se rompió la Campana. El tiempo lo lleva ella; a ratos. */
export class GrietaRun implements Own {
  /** El mundo está parado. */
  halted = false;
  /** Lo ha parado la Mano, y ella sigue moviéndose. */
  stolen = false;
  /** Tiempo del recuerdo, en ticks: solo corre en marcha. */
  tau = 0;
  /** Aliento, de 0 a 1. */
  breath = 1;
  readonly loops: readonly LoopState[];
  /** Golpes dados con el tiempo parado: suenan todos al soltarlo. */
  readonly kept: { e: Enemy; hit: HitWindow; yaw: number; mod: HitModifiers }[] = [];
  private loose: { at: number; e: Enemy; hit: HitWindow; yaw: number; mod: HitModifiers }[] = [];
  /** Ticks desde el último cambio. */
  since = 999;
  /** La tiene cogida. */
  grip = 0;
  private readonly cols: RAPIER.Collider[];
  private readonly body: Enemy;
  private readonly swept = new Map<number, number>();
  private sown = false;

  constructor(readonly run: RegionRun, readonly def: GrietaDef) {
    const { sim } = run;
    this.loops = def.loops.map((d) => ({ def: d, pos: v3(), prev: v3(), solid: false }));
    this.cols = def.loops.map((d) => sim.physics.addSolid(d.solid));
    // Quien firma los golpes del escenario: nadie lo ve ni lo toca.
    const s = sim.level.spawn;
    this.body = sim.spawn('diana', v3(s.x, s.y, s.z), 0, null, false, sim.home, 'recuerdo')!;
    this.body.immune = true;
    this.turn(true);
  }

  private get fighting(): boolean {
    return this.run.fight !== null || this.run.boss.stage === 'duelo';
  }
  private get hand(): Enemy | null {
    return this.run.boss.stage === 'duelo' ? this.run.boss.enemy : null;
  }
  frozen(e: Enemy): boolean {
    return this.halted && !(this.stolen && e === this.run.boss.enemy) && e.state !== 'rito';
  }
  /** Ticks de vuelo antes de quedarse colgado, para lo que se tira con el tiempo parado. */
  get hang(): number {
    return this.stolen ? HANG : 0;
  }

  get button(): string {
    return this.breath < LEAST && !this.halted ? '' : TIME_BUTTON[this.halted ? 'hold' : 'run'];
  }

  // --- El botón -------------------------------------------------------------

  burst(): boolean {
    const { stage } = this.run.boss;
    if (stage === 'entrada' || stage === 'rito' || stage === 'rendido' || stage === 'remate') return true;
    if (this.halted) {
      this.flip(false, 'suya');
      return true;
    }
    // Dentro del puño vale siempre: con aliento o sin él, se abre.
    if (this.grip) {
      this.free();
      if (this.breath < LEAST) return true;
    }
    if (this.fighting && this.breath < LEAST) {
      this.tell('falta');
      return true;
    }
    this.flip(true, 'suya');
    return true;
  }
  private tell(what: 'para' | 'sigue' | 'falta' | 'chasquido' | 'suelta' | 'coge' | 'libre' | 'rebota' | 'cae' | 'tañe', at: Vec3 = this.run.sim.player.pos): void {
    this.run.sim.emit({ type: 'time', what, pos: v3(at.x, at.y + 1, at.z), n: this.kept.length });
  }
  private flip(on: boolean, who: 'suya' | 'mano'): void {
    const { sim } = this.run;
    this.halted = on;
    this.stolen = on && who === 'mano';
    this.since = 0;
    this.tell(on ? 'para' : 'sigue');
    if (on) this.set();
    else {
      let n = 0;
      for (const k of this.kept) this.loose.push({ ...k, at: sim.tick + 2 + n++ * RATTLE });
      this.kept.length = 0;
      if (this.grip) this.free();
    }
  }
  /** Al pararse, lo que ocupa el sitio de quien juega le hace hueco. */
  private set(): void {
    const { player: p } = this.run.sim;
    this.turn(true);
    for (const l of this.loops) {
      if (l.def.kind === 'monta') continue;
      const { h } = l.def.solid;
      const [dx, dz] = [p.pos.x - l.pos.x, p.pos.z - l.pos.z];
      const [ox, oz] = [h[0] + p.radius - Math.abs(dx), h[2] + p.radius - Math.abs(dz)];
      const top = l.pos.y + h[1];
      if (ox <= 0 || oz <= 0 || p.pos.y >= top || p.pos.y + p.height <= l.pos.y - h[1]) continue;
      if (l.def.kind === 'onda' && p.pos.y > top - 2.2) {
        p.pos.y = top + 0.04;
        p.vel.y = Math.max(0, p.vel.y);
      } else if (l.def.kind === 'golpe') {
        if (oz < ox || h[0] > 3) p.pos.z += (dz < 0 ? -1 : 1) * (oz + 0.05);
        else p.pos.x += (dx < 0 ? -1 : 1) * (ox + 0.05);
      }
      p.body.teleport(p.pos);
    }
  }

  // --- Golpes con el tiempo parado -------------------------------------------

  /** `null`: el golpe no llega ahora. */
  temper(e: Enemy, hit: HitWindow, yaw: number, mod: HitModifiers): HitWindow | null {
    if (this.frozen(e)) {
      const { attack, attackSerial } = this.run.sim.player;
      const by = mod.source === 'ataque' && attack ? { by: mod.by ?? { id: attack.id, serial: attackSerial } } : {};
      if (this.kept.length < 80) this.kept.push({ e, hit, yaw, mod: { ...mod, ...by } });
      this.run.sim.emit({ type: 'time', what: 'guarda', pos: v3(e.pos.x, e.pos.y + e.height * 0.6, e.pos.z), n: this.kept.length });
      return null;
    }
    if (this.fighting && mod.source === 'ataque') this.breath = Math.min(1, this.breath + PER_HIT);
    if (!e.def.hollow || mod.held) return hit;
    // En marcha suena, y el golpe se va en el sonido.
    this.tell('rebota', e.pos);
    return { ...hit, damage: hit.damage * 0.3, guardDamage: hit.guardDamage * 0.35 };
  }
  private release(): void {
    const { sim } = this.run;
    while (this.loose.length && this.loose[0]!.at <= sim.tick) {
      const { e, hit, yaw, mod } = this.loose.shift()!;
      if (!e.alive || e.immune || e.state === 'rendido') continue;
      sim.hitEnemy(e, { ...hit, hitstop: Math.min(hit.hitstop, 40) }, yaw, { ...mod, held: true });
    }
  }

  // --- Cada tick ------------------------------------------------------------

  tick(): void {
    const { sim, boss } = this.run;
    const { player: p } = sim;
    this.since++;
    if (!this.halted) this.tau++;
    if (!p.alive || boss.stage === 'entrada' || boss.stage === 'rito' || boss.stage === 'rendido' || boss.stage === 'remate') {
      if (this.halted) {
        this.kept.length = 0;
        this.flip(false, 'suya');
      }
      this.loose.length = 0;
      this.breath = 1;
    }
    if (this.fighting) {
      if (this.halted && !this.stolen) this.breath -= 1 / HOLD;
      else this.breath = Math.min(1, this.breath + 1 / REFILL);
      if (this.breath <= 0) {
        this.breath = 0;
        this.flip(false, 'suya');
      }
    } else this.breath = 1;
    // El medidor de Repique enseña el aliento.
    sim.repique.charge = this.breath;
    this.turn(false);
    this.crush();
    this.release();
    this.fingers();
    // Caerse desde muy arriba no puede ser esperar a llegar abajo.
    if (p.alive && p.pos.y < this.run.firm.y - DROP) sim.respawnPlayer(false);
  }

  /** Coloca las piezas en su momento de la vuelta. */
  private turn(first: boolean): void {
    const { player: p } = this.run.sim;
    for (const [i, l] of this.loops.entries()) {
      const { def } = l;
      const { c, h } = def.solid;
      const k = def.at ? ((this.tau / ticks(def.ms!) + (def.phase ?? 0)) % 1 + 1) % 1 : 0;
      const [x, y, z] = def.at?.(k) ?? [0, 0, 0];
      l.prev = first ? v3(c[0] + x, c[1] + y, c[2] + z) : l.pos;
      l.pos = v3(c[0] + x, c[1] + y, c[2] + z);
      // De abajo del todo a arriba del todo, sin pasar por el medio.
      const jump = Math.abs(l.pos.y - l.prev.y) > 2;
      if (def.kind === 'monta' && !first && !jump && p.alive && p.vel.y <= 0.5) {
        const top = l.prev.y + h[1];
        if (Math.abs(p.pos.x - l.prev.x) < h[0] + 0.25 && Math.abs(p.pos.z - l.prev.z) < h[2] + 0.25 && Math.abs(p.pos.y - top) < 0.16) {
          p.pos.x += l.pos.x - l.prev.x;
          p.pos.y += l.pos.y - l.prev.y;
          p.pos.z += l.pos.z - l.prev.z;
          p.body.teleport(p.pos);
        }
      }
      if (jump) l.prev = l.pos;
      if (!first && !this.halted) this.sound(l);
      l.solid = def.kind === 'monta' || this.halted;
      this.cols[i]!.setTranslation({ x: l.pos.x, y: l.solid ? l.pos.y : AWAY, z: l.pos.z });
    }
  }
  /** Lo que pega avisa con su ruido: el cascote al caer, el badajo al pasar por abajo. */
  private sound(l: LoopState): void {
    const { player: p } = this.run.sim;
    if (l.def.kind !== 'golpe' || Math.hypot(p.pos.x - l.pos.x, p.pos.y - l.pos.y, p.pos.z - l.pos.z) > 26) return;
    const foot = v3(l.pos.x, l.def.solid.c[1] - l.def.solid.h[1], l.pos.z);
    if (l.def.look === 'cascote' && l.prev.y > l.pos.y && l.pos.y === l.def.solid.c[1]) this.tell('cae', foot);
    else if (l.def.look === 'badajo' && l.prev.x * l.pos.x < 0) this.tell('tañe', foot);
  }
  /** Lo que cae y lo que se balancea, en marcha, se lleva a quien pille: a quien sea. */
  private crush(): void {
    if (this.halted) return;
    const { sim } = this.run;
    const p = sim.player;
    for (const l of this.loops) {
      if (l.def.kind !== 'golpe') continue;
      const v = Math.hypot(l.pos.x - l.prev.x, l.pos.y - l.prev.y, l.pos.z - l.prev.z);
      const { h } = l.def.solid;
      const inside = (at: Vec3, r: number, tall: number): boolean =>
        Math.abs(at.x - l.pos.x) < h[0] + r && Math.abs(at.z - l.pos.z) < h[2] + r && at.y < l.pos.y + h[1] - 0.1 && at.y + tall > l.pos.y - h[1];
      const side = l.def.look === 'badajo' ? Math.atan2(l.pos.x - l.prev.x, 0.001) : 0;
      if (p.alive && p.invuln <= 0 && inside(p.pos, p.radius * 0.6, p.height)) {
        p.receive(this.body, l.def.look === 'badajo' ? 12 : 9, l.def.look === 'badajo' ? 13 : 10, false, l.def.look === 'badajo' ? side : p.pos.z > l.pos.z - 0.2 ? 0 : Math.PI);
      }
      if (v < 0.03) continue;
      for (const e of [...sim.enemies]) {
        if (!e.alive || !e.foe || e.immune || (this.swept.get(e.id) ?? 0) > sim.tick || !inside(e.pos, e.radius * 0.7, e.height)) continue;
        this.swept.set(e.id, sim.tick + ticks(900));
        sim.hitEnemy(e, CLAPPER, side, { source: 'choque', held: true });
      }
    }
  }

  // --- La Mano --------------------------------------------------------------

  private fingers(): void {
    const { boss } = this.run;
    const e = this.hand;
    if (!e) return void (this.grip = 0);
    if (boss.phase >= 2) {
      // Chasquea los dedos y el tiempo deja de ser de quien juega.
      if (e.state === 'ataque' && e.attack?.id === 'chasquido' && Math.abs(e.fsm.t - ticks(e.attack.windup)) < 0.6 && !this.stolen) {
        this.tell('chasquido', e.pos);
        this.flip(true, 'mano');
        this.sown = false;
      }
      if (this.halted && !this.stolen && this.since > SHRUG) {
        this.tell('chasquido', e.pos);
        this.flip(false, 'mano');
      }
      if (this.stolen) {
        if (e.state === 'acoso' && !this.sown) e.duel!.hasten(8, 'siembra');
        if (this.since > STOLEN) {
          this.tell('suelta', e.pos);
          this.flip(false, 'mano');
        }
      }
    }
    this.clutch(e);
  }
  /** Lo que agarra lo aprieta un momento y lo tira. Cambiar el tiempo, o esquivar, la abre. */
  private clutch(e: Enemy): void {
    const { sim } = this.run;
    const { player: p } = sim;
    if (!this.grip) {
      if (e.state !== 'ataque' || e.attack?.id !== 'agarra' || !p.alive || !sim.events.some((o) => o.type === 'playerHit')) return;
      this.grip = GRIP;
      this.tell('coge', e.pos);
      return;
    }
    if (!p.alive || e.state !== 'ataque') return void (this.grip = 0);
    if (p.state === 'esquiva') return this.free();
    const ahead = e.radius + 0.9;
    const k = Math.min(1, (GRIP - this.grip) / 14);
    const to = v3(e.pos.x + Math.sin(e.yaw) * ahead, e.pos.y + 1.7, e.pos.z + Math.cos(e.yaw) * ahead);
    p.pos.x += (to.x - p.pos.x) * k;
    p.pos.y += (to.y - p.pos.y) * k;
    p.pos.z += (to.z - p.pos.z) * k;
    p.vel.x = p.vel.y = p.vel.z = 0;
    p.body.teleport(p.pos);
    if (--this.grip) return;
    p.invuln = 0;
    p.receive(e, 13, 13, false, e.yaw);
  }
  private free(): void {
    const e = this.hand;
    this.grip = 0;
    const { player: p } = this.run.sim;
    p.invuln = Math.max(p.invuln, ticks(500));
    p.vel.y = 5;
    this.tell('libre');
    e?.daze(ticks(1700));
  }

  respawn(): Spot | null {
    this.kept.length = this.loose.length = 0;
    this.grip = 0;
    if (this.halted) this.flip(false, 'suya');
    this.breath = 1;
    return null;
  }
  /** Esto no va a estar ahí luego: no sirve para volver. */
  fleeting(at: Vec3): boolean {
    return this.loops.some(({ pos, def: { solid: { h } } }) => Math.abs(at.x - pos.x) < h[0] + 1.2 && Math.abs(at.z - pos.z) < h[2] + 1.2 && Math.abs(at.y - pos.y - h[1]) < 1.2);
  }
  /** Hacia dónde está lo que falta para el siguiente paso, para quien pilota las pruebas. */
  loop(id: string): LoopState {
    return this.loops.find((l) => l.def.id === id)!;
  }
}
