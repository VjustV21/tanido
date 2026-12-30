import { distXZ, v3 } from '../../core/math';
import { ticks } from '../../core/time';
import { GUARD_LEAK } from '../combat/damage';
import type { HitWindow } from '../combat/types';
import type { Enemy } from '../enemies/enemy';
import type { RegionRun } from '../region';
import type { Own } from './own';

/** Quieta delante de alguien: cuánto tarda en llenarse el temple. */
const FILL = ticks(2300);
/** Distancia a la que cuenta estar delante. */
const FACE = 15;
/** Lo que queda abierto quien falla ante alguien con temple, y lo que dura la ocasión de responder. */
const OPEN = ticks(1150);
const CHANCE = ticks(1900);
/** Cuánto quita la respuesta, en parte de la vida del rival. */
const ANSWER = { duel: 0.09, boss: 0.03 } as const;
/** Sin que nadie haga nada durante este rato, el Oni desenvaina primero. */
const STILL = ticks(2600);
/** Una copia que no encuentra su distancia se olvida. */
const STALE = ticks(2600);
/** En qué ms se corta el amago de la Sombra: siempre antes del destello. */
export const FEINT = ticks(470);
const BREATH = 34;
const CUT: HitWindow = { shape: { kind: 'sphere', radius: 1, offset: [0, 1, 0] }, damage: 0, guardDamage: 0, hitstop: 150, power: 'pesado', push: 3, lift: 0 };

/** Qué ataque suyo repite el Oni según el que haya usado Ina: con dos brazos y con cuatro. */
const COPIES: readonly (readonly [RegExp, string, string])[] = [
  [/^(kh1|kcarga|klh|kcuatro)$/, 'linea', 'doslineas'],
  [/^(ka|kplunge|klaunch|krelift|ra|rlaunch|rrelift)/, 'caida', 'tormenta'],
  [/^r/, 'tiro', 'abanico'],
  [/^k/, 'tres', 'cinco'],
];
export function copyOf(attack: string, phase: number): string | null {
  const c = COPIES.find(([r]) => r.test(attack));
  return c ? c[phase >= 2 ? 2 : 1] : null;
}

/** La ronda: en cada duelo, esperar llena el temple, y responder con él lleno es lo que gana. */
export class RondaRun implements Own {
  /** De 0 a 1. */
  temple = 0;
  /** Tick hasta el que dura la ocasión de responder. */
  chance = 0;
  /** Lo que ha hecho Ina y el Oni piensa repetir. */
  echo: string | null = null;
  private echoAt = 0;
  private still = 0;
  /** Ataque del rival en curso: para saber si falla. */
  private from: Enemy['attack'] = null;
  private touched = false;
  private judged = false;
  private struck_ = -1;

  constructor(readonly run: RegionRun) {}

  /** Con quien se está peleando. */
  get rival(): Enemy | null {
    return this.run.sim.enemies.find((e) => e.alive && e.foe && e.duel) ?? null;
  }
  /** Duelos ganados: las horas que ha dado el reloj. */
  get hours(): number {
    return this.run.def.encounters.filter((e) => this.run.progress.cleared.includes(e.id)).length;
  }
  get ready(): boolean {
    return this.chance > this.run.sim.tick;
  }
  private tell(what: 'lleno' | 'hueco' | 'respuesta' | 'prisa' | 'amago' | 'nadie' | 'hora', at?: Enemy | null): void {
    const { pos } = at ?? this.run.sim.player;
    this.run.sim.emit({ type: 'temple', what, pos: v3(pos.x, pos.y + 1.2, pos.z), n: this.hours });
  }
  private fill(k: number): void {
    if (this.temple >= 1) return;
    this.temple = Math.min(1, this.temple + k);
    if (this.temple >= 1) this.tell('lleno');
  }

  /** Tira de la cuerda y no viene nadie: la carga se queda en un respiro. */
  burst(): boolean {
    const { sim, progress } = this.run;
    if (progress.done) return false;
    const { repique, player: p } = sim;
    if (!repique.ready || !p.alive || p.state === 'herida') return true;
    p.hp = Math.min(p.maxHp, p.hp + BREATH * repique.charge);
    repique.charge = 0;
    this.tell('nadie');
    this.run.say('cuerda');
    this.fill(1);
    return true;
  }

  tick(): void {
    const { sim } = this.run;
    const { player: p, events } = sim;
    if (events.some((e) => e.type === 'encounter' && !e.on)) this.tell('hora');
    const r = this.rival;
    if (!r || !p.alive || r.immune) {
      this.temple = Math.max(0, this.temple - 1 / ticks(1500));
      this.from = null;
      this.chance = this.still = 0;
      this.echo = null;
      return;
    }
    const boss = r === this.run.boss.enemy;
    this.watch(r);
    for (const e of events) {
      if (e.type === 'parry') this.fill(1);
      else if (e.type === 'perfect') this.fill(0.6);
      else if (e.type === 'playerHit') {
        this.temple = 0;
        this.touched = true;
      } else if (e.type === 'swing') {
        this.still = 0;
        const c = boss ? copyOf(e.attack, this.run.boss.phase) : null;
        if (c && !this.echo) {
          this.echo = c;
          this.echoAt = sim.tick;
        }
      } else if (e.type === 'hit' && e.targetId === r.id && e.attack) this.landed(r, boss, e.yaw, e.reaction === 'guardia');
    }
    // Lo que llena es no hacer nada, delante de alguien.
    const calm = p.state !== 'ataque' && p.state !== 'herida' && distXZ(p.pos, r.pos) < FACE;
    if (calm) this.fill(1 / FILL);
    this.still = calm ? this.still + 1 : 0;
    if (boss) this.mimic(r);
  }

  /** Un golpe suyo. A destiempo, contra quien está cubierto, se pierde el temple; en la ocasión, es la respuesta. */
  private landed(r: Enemy, boss: boolean, yaw: number, covered: boolean): void {
    const { sim } = this.run;
    const serial = sim.player.attackSerial;
    if (this.ready) {
      this.chance = 0;
      this.temple = 0;
      this.struck_ = serial;
      this.tell('respuesta', r);
      // La guardia que le quede no la frena.
      const damage = (r.def.hp * (boss ? ANSWER.boss : ANSWER.duel)) / (r.guard > 0 ? GUARD_LEAK : 1);
      sim.hitEnemy(r, { ...CUT, damage }, yaw, { source: 'choque' });
      return;
    }
    if (!covered || serial === this.struck_) return;
    this.struck_ = serial;
    if (this.temple >= 1) this.tell('prisa');
    this.temple = Math.max(0, this.temple - 0.34);
  }

  /** Mira si el ataque del rival ha dado en alguien. */
  private watch(r: Enemy): void {
    const a = r.state === 'ataque' ? r.attack : null;
    if (a !== this.from) {
      // Lo han parado: eso también es una respuesta.
      if (this.from && !this.judged && r.state === 'aturdido' && this.temple >= 1) this.open(r);
      this.from = a;
      this.touched = this.judged = false;
    }
    if (!a) return;
    if (a.id === 'amago' && r.fsm.t >= FEINT) {
      this.tell('amago', r);
      this.from = null;
      r.interrupt();
      r.fsm.go('acoso');
      // Detrás de la mentira viene la verdad, casi siempre.
      r.duel!.hasten(ticks(120), this.run.sim.rng.next() < 0.7 ? 'tajo' : null);
      return;
    }
    // Con lo que vuela se espera a que haya llegado.
    if (this.judged || r.fsm.t <= ticks(a.strikes.at(-1)!.to + (a.shot ? 620 : 70))) return;
    this.judged = true;
    if (!this.touched && this.temple >= 1) this.open(r);
  }
  private open(r: Enemy): void {
    this.judged = true;
    this.chance = this.run.sim.tick + CHANCE;
    if (r.state !== 'aturdido') r.daze(OPEN);
    this.tell('hueco', r);
  }

  /** El Oni hace lo que hace ella. Si ella no hace nada, espera; y si nadie hace nada, desenvaina. */
  private mimic(r: Enemy): void {
    const { tick } = this.run.sim;
    if (r.state === 'ataque' && this.echo === r.attack?.id) this.echo = null;
    if (this.echo && tick - this.echoAt > STALE) this.echo = null;
    r.duel!.want = this.echo ?? (this.still > STILL ? 'silencio' : null);
  }
}
