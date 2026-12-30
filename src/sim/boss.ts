import { distXZ, v3, yawTo } from '../core/math';
import { ticks } from '../core/time';
import { attackById } from './combat/arsenal';
import type { Enemy } from './enemies/enemy';
import type { BossDef } from './level/types';
import type { RegionRun } from './region';

/** Vida con la que acaba cada fase, en parte de la total. La última acaba de rodillas. */
const FLOORS = [0.66, 0.32] as const;
const ENTER = ticks(700);
/** Aparición: del salto desde la campana al primer paso. */
const LANDING = ticks(1900);
const RITE = ticks(2700);
const RITE_TOLL = ticks(1300);
const DYING = ticks(1500);
const AFTER = ticks(4200);
/** La última fase de un jefe que no diga cuántas tiene. */
export const LAST_PHASE = FLOORS.length + 1;
/** Con uno que se queda dormido, lo que tarda en acabar la escena. */
const HUSH = ticks(1400);

type Stage = 'dormido' | 'entrada' | 'duelo' | 'rito' | 'rendido' | 'remate' | 'vencido';

/** El combate contra el jefe: entrada, fases, suelo que se hunde y remate. */
export class BossRun {
  stage: Stage = 'dormido';
  enemy: Enemy | null = null;
  private t = 0;

  constructor(private readonly run: RegionRun, readonly def: BossDef) {
    if (run.progress.done) this.stage = 'vencido';
    // Se guardó tras el hundimiento: el suelo ya no está.
    if (run.progress.boss >= 2 || run.progress.done) run.collapse();
  }

  private get floors(): readonly number[] {
    return this.def.floors ?? FLOORS;
  }
  /** La última fase. */
  get last(): number {
    return this.floors.length + 1;
  }
  get phase(): number {
    return Math.max(1, this.run.progress.boss);
  }
  /** Peleando o a punto: la puerta se cierra y se vuelve aquí al morir. */
  get active(): boolean {
    return this.stage !== 'dormido' && this.stage !== 'vencido';
  }
  get zone() {
    return this.def.zones[Math.min(this.phase, this.def.zones.length) - 1]!;
  }
  get entry() {
    return this.def.entries[Math.min(this.phase, this.def.entries.length) - 1]!;
  }

  private go(s: Stage): void {
    this.stage = s;
    this.t = 0;
  }

  tick(): void {
    const { sim } = this.run;
    const p = sim.player;
    const e = this.enemy;
    this.t++;
    switch (this.stage) {
      case 'dormido': {
        const z = this.zone;
        if (this.def.after?.some((id) => !this.run.progress.cleared.includes(id))) break;
        if (p.alive && p.grounded && Math.abs(p.pos.y - z.y) < 2 && distXZ(p.pos, z) < z.r - 1) this.go('entrada');
        break;
      }
      case 'entrada':
        if (this.t === ENTER) this.enter();
        if (e && this.t === ENTER + ticks(620)) {
          sim.emit({ type: 'enemyShock', pos: v3(e.pos.x, e.pos.y, e.pos.z), radius: 5 });
          sim.emit({ type: 'bossEnter', pos: v3(e.pos.x, e.pos.y, e.pos.z) });
          this.talk('enter');
        }
        if (e && this.t >= ENTER + LANDING) {
          e.immune = false;
          e.fsm.go('acoso');
          this.go('duelo');
        }
        break;
      case 'duelo':
        if (!e || e.hp > e.hpFloor) break;
        if (this.phase < this.last) this.rite(e);
        else this.kneel(e);
        break;
      case 'rito':
        if (e) this.performRite(e);
        break;
      case 'rendido':
        if (!e || !p.alive) break;
        if (this.def.tender) {
          // Cualquier golpe a su lado vale: no llega a darle.
          if (p.state === 'ataque' && p.fsm.t <= 2 && distXZ(p.pos, e.pos) < e.radius + 4) this.finish();
        } else if (distXZ(p.pos, e.pos) < 7) p.openCounter(e);
        break;
      case 'remate':
        if (e && this.def.tender) {
          e.face(yawTo(e.pos, p.pos), 2, 1);
          if (this.t < ticks(this.def.tender.ms)) break;
          if (this.def.tender.falls) this.fall(e);
          else e.tame = true;
          this.go('vencido');
          this.talk('end');
          break;
        }
        if (e && this.t === DYING) {
          this.fall(e);
          this.go('vencido');
        }
        break;
      case 'vencido':
        if (this.run.progress.done || this.t < (this.def.tender ? HUSH : AFTER)) break;
        this.run.progress.done = true;
        // Se sigue desde junto al jefe, aunque se llegara a él sin pisar el último punto de reunión.
        this.run.progress.checkpoint = this.run.def.checkpoints.at(-1)!.id;
        sim.emit({ type: 'regionDone' });
        sim.emit({ type: 'progress' });
        break;
    }
  }

  private fall(e: Enemy): void {
    const { sim } = this.run;
    this.enemy = null;
    sim.rings.items.length = 0;
    e.die(yawTo(sim.player.pos, e.pos));
    for (let i = 0; i < 4; i++) sim.debris.burst(e.pos, (i * Math.PI) / 2, 9, ['bronce', 'bronce', 'tela', 'bronce', 'cera']);
    sim.slow(0.2, 26);
    sim.emit({ type: 'crash', pos: v3(e.pos.x, e.pos.y, e.pos.z) });
  }

  /** Cae desde lo alto en el centro. */
  private enter(): void {
    const { sim, progress } = this.run;
    const z = this.zone;
    const e = sim.spawn(this.def.id, v3(z.x, z.y + 9, z.z), yawTo(z, sim.player.pos), null, false, z);
    if (!e) return;
    this.enemy = e;
    e.fsm.go('rito');
    e.immune = true;
    e.vel.y = -6;
    progress.boss = Math.max(1, progress.boss);
    // Se retoma en la fase alcanzada.
    const from = this.phase >= 2 ? this.floors[this.phase - 2]! : 1;
    e.hp = Math.round(e.def.hp * from);
    this.setPhase(e);
    sim.emit({ type: 'progress' });
  }

  private setPhase(e: Enemy): void {
    e.duel!.phase = this.phase;
    e.hpFloor = this.phase < this.last ? Math.round(e.def.hp * this.floors[this.phase - 1]!) : 1;
    e.zone = this.zone;
    e.guard = e.def.guard;
  }

  private rite(e: Enemy): void {
    this.go('rito');
    e.interrupt();
    e.immune = true;
    e.fsm.go('rito');
    this.run.sim.rings.items.length = 0;
    this.run.sim.wax.drops.length = 0;
    this.run.sim.emit({ type: 'telegraph', enemyId: e.id, pos: v3(e.pos.x, e.pos.y + e.height, e.pos.z) });
  }

  /** Alza la pértiga, dobla la campana y todo lo que sostenía el instante cede. */
  private performRite(e: Enemy): void {
    const { sim, progress } = this.run;
    const p = sim.player;
    e.face(yawTo(e.pos, p.pos), 5, 1);
    if (this.t === RITE_TOLL) {
      progress.boss = this.phase + 1;
      this.setPhase(e);
      sim.emit({ type: 'enemyShock', pos: v3(e.pos.x, e.pos.y, e.pos.z), radius: 7 });
      sim.emit({ type: 'bossPhase', phase: this.phase, pos: v3(e.pos.x, e.pos.y, e.pos.z) });
      sim.emit({ type: 'progress' });
      p.invuln = Math.max(p.invuln, ticks(900));
      sim.slow(0.4, 12);
      if (this.phase === 2 && this.def.floor.length) this.dropFloor();
      this.talk('rite');
      const brood = this.def.brood?.[this.phase - 2];
      if (brood) sim.summon(brood, this.zone);
    }
    // Espera a que los dos hayan llegado abajo.
    if (this.t >= RITE && e.grounded && Math.abs(e.pos.y - this.zone.y) < 1.5) {
      e.immune = false;
      e.fsm.go('acoso');
      this.go('duelo');
    }
  }

  private dropFloor(): void {
    this.run.collapse();
    const z = this.def.zones[0]!;
    this.run.sim.emit({ type: 'crumble', pos: v3(z.x, z.y, z.z) });
  }

  private kneel(e: Enemy): void {
    this.go('rendido');
    const { sim } = this.run;
    e.interrupt();
    e.guard = 0;
    e.fsm.go('rendido');
    this.hush();
    sim.slow(0.25, 14);
    sim.emit({ type: 'bossKneel', pos: v3(e.pos.x, e.pos.y, e.pos.z) });
    this.talk('kneel');
  }

  private talk(when: keyof NonNullable<BossDef['talks']>): void {
    const id = this.def.talks?.[when];
    if (id) this.run.say(id);
  }

  /** Con él de rodillas, todo lo suyo se apaga. */
  private hush(): void {
    const { sim } = this.run;
    sim.rings.items.length = sim.projectiles.items.length = sim.yarn.items.length = 0;
    sim.wax.clear();
    for (const o of [...sim.enemies]) if (o.foe && o.alive && o !== this.enemy) o.die(yawTo(this.enemy!.pos, o.pos));
  }

  /** El golpe de gracia: lo último que oye es su propia campana. */
  finish(): void {
    const e = this.enemy;
    if (this.stage !== 'rendido' || !e) return;
    this.go('remate');
    e.immune = true;
    const { sim } = this.run;
    const { tender } = this.def;
    sim.player.invuln = ticks(4000);
    if (tender) {
      const p = sim.player;
      sim.cats.dismiss();
      p.invuln = p.rapt = ticks(tender.ms + 800);
      const { weapon } = attackById(tender.attack);
      if (p.weapon !== weapon) {
        p.weapon = weapon;
        sim.emit({ type: 'swap', weapon, combo: false });
      }
      p.lock = e;
      p.startAttack(tender.attack);
      p.lock = null;
    } else sim.slow(0.14, 34);
    sim.emit({ type: 'finale', pos: v3(e.pos.x, e.pos.y, e.pos.z), ...(tender && { tender: true }) });
  }
}
