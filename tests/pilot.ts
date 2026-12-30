import { distXZ, yawTo, type Vec3 } from '../src/core/math';
import { ticks } from '../src/core/time';
import type { ActionName } from '../src/input/actions';
import { Act } from '../src/input/actions';
import type { Difficulty } from '../src/sim/combat/damage';
import { MAIN, type CharacterId } from '../src/sim/characters';
import type { WeaponId } from '../src/sim/combat/types';
import { CAIDA } from '../src/sim/level/caida';
import type { Progress } from '../src/sim/level/types';
import { Simulation } from '../src/sim/sim';
import { Driver } from './helpers';

const REACH: Record<WeaponId, number> = { badajo: 3.6, cuerdas: 5, meridiana: 4, vigilia: 7, barra: 3.6, trigo: 6.5, pala: 3, manos: 2.6, penultima: 3.4, ultima: 7 };
const PLAN: ActionName[] = ['light', 'light', 'heavy', 'swap', 'light', 'heavy', 'light', 'light', 'swap', 'light', 'light', 'light', 'heavy', 'heavy', 'launcher', 'light', 'light', 'swap', 'light', 'heavy'];

/** `sabe`: responde a los destellos. `novato`: falla casi la mitad y tarda más. `machaca`: solo pega. */
export type Skill = 'sabe' | 'novato' | 'machaca';

/** Alguien que juega La Caída con pulsaciones: corre, salta, engancha y pelea. */
export class Pilot {
  private next = 0;
  private wait = 0;
  readonly fell: string[] = [];
  readonly fights: { id: string; seconds: number; hits: number }[] = [];

  constructor(readonly d: Driver, readonly skill: Skill = 'sabe') {}

  static async create(who: CharacterId = MAIN, seed = 7, progress?: Partial<Progress>, skill: Skill = 'sabe', difficulty: Difficulty = 'normal'): Promise<Pilot> {
    const fresh: Progress = { checkpoint: 'descansillo', cleared: [], rung: [], echoes: [], learned: [], boss: 0, done: false, time: 0, deaths: 0 };
    const d = new Driver(await Simulation.create(CAIDA, seed, who, { ...fresh, ...progress }));
    d.sim.setDifficulty(difficulty);
    d.run(5);
    return new Pilot(d, skill);
  }

  get p() {
    return this.d.sim.player;
  }
  get run() {
    return this.d.sim.region!;
  }

  private aim(to: Vec3, run = 1): number {
    const y = yawTo(this.p.pos, to);
    this.d.move = { x: Math.sin(y) * run, z: Math.cos(y) * run };
    this.d.camYaw = y;
    return distXZ(this.p.pos, to);
  }
  private stop(): void {
    this.d.move = { x: 0, z: 0 };
  }

  /** Corre hasta `to` saltando los huecos y los escalones que encuentre. */
  goTo(name: string, to: Vec3, near = 1.3): void {
    const { p, d } = this;
    let second = 0;
    for (let n = 0; n < 900; n++) {
      if (this.run.busy && this.d.sim.hostiles) this.fight();
      const left = this.aim(to, p.grounded && distXZ(p.pos, to) < 3 ? 0.6 : 1);
      if (left < near && Math.abs(p.pos.y - to.y) < 1.2 && p.grounded) return void (this.stop(), d.release('jump'), d.run(6));
      const press: ActionName[] = [];
      const ray = d.sim.physics;
      const [sx, sz] = [d.move.x / Math.hypot(d.move.x, d.move.z), d.move.z / Math.hypot(d.move.x, d.move.z)];
      if (p.grounded) {
        second = 0;
        d.release('jump');
        const floor = ray.raycast(p.pos.x + sx * 0.9, p.pos.y + 0.5, p.pos.z + sz * 0.9, 0, -1, 0, 1.6);
        const step = ray.raycast(p.pos.x, p.pos.y + 0.6, p.pos.z, sx, 0, sz, 1.5);
        if ((!floor && left > 1) || step) {
          press.push('jump');
          d.hold('jump');
        }
      } else if (second === 0 && p.vel.y < 1.5 && (p.pos.y < to.y + 0.6 || left > 3)) {
        second = 1;
        press.push('jump');
      }
      d.tick(...press);
      if (d.sim.events.some((e) => e.type === 'respawn')) {
        this.fell.push(name);
        if (this.fell.filter((x) => x === name).length > 5) throw new Error(`no llega a ${name}: ${JSON.stringify(p.pos)}`);
      }
    }
    throw new Error(`atascado hacia ${name}: ${JSON.stringify(p.pos)}`);
  }

  /** Salta, engancha la argolla y sale disparado. */
  hook(at: Vec3): void {
    const { d, p } = this;
    this.aim(at);
    if (p.grounded) {
      d.hold('jump');
      d.tick('jump');
      d.run(8);
    }
    for (let k = 0; k < 3; k++) {
      this.aim(at);
      d.tick('hook');
      for (let n = 0; n < 60; n++) {
        this.aim(at);
        d.tick();
        if (d.sim.events.some((e) => e.type === 'hookGrab')) {
          d.until(() => p.state !== 'gancho', 120);
          d.release('jump');
          return;
        }
        if (p.state !== 'gancho' && n > 3) break;
      }
    }
    throw new Error(`el gancho no muerde ${JSON.stringify(at)} desde ${JSON.stringify(p.pos)}`);
  }
  /** Deriva por el aire hasta pisar cerca de `to`. */
  drift(name: string, to: Vec3): void {
    const { d, p } = this;
    d.hold('jump');
    for (let n = 0; n < 240 && !p.grounded; n++) {
      this.aim(to);
      d.tick(...(p.vel.y < -2 && n % 12 === 0 && p.pos.y < to.y + 1.5 ? (['jump'] as const) : []));
      if (d.sim.events.some((e) => e.type === 'respawn')) throw new Error(`cae hacia ${name}`);
    }
    d.release('jump');
    this.goTo(name, to, 2);
  }

  /** Pelea hasta que no quede nadie. */
  fight(limit = 240): void {
    const { d } = this;
    const { sim } = d;
    this.due.length = 0;
    d.release('jump');
    const id = this.run.fight?.def.id ?? 'jefe';
    const t0 = sim.tick;
    const hits0 = d.count('playerHit');
    for (let n = 0; n < limit * 60; n++) {
      if (!this.run.busy) {
        this.stop();
        this.fights.push({ id, seconds: Math.round((sim.tick - t0) / 60), hits: d.count('playerHit') - hits0 });
        return;
      }
      this.beat();
    }
    throw new Error(`pelea sin final en ${id}: quedan ${sim.hostiles}, fase ${this.run.progress.boss}, ${this.run.boss.stage}`);
  }

  private due: { at: number; act: ActionName }[] = [];
  /** Un tick de pelea: elige a quién, responde a los destellos y pulsa. */
  beat(): void {
    const { d, p, due } = this;
    const { sim } = d;
    const near = sim.enemies.filter((e) => e.alive && e.foe).sort((a, b) => distXZ(a.pos, p.pos) - distXZ(b.pos, p.pos));
    const foe = near.find((e) => e.pos.y < p.pos.y + 2) ?? near[0];
    let press: ActionName[] = [];
    this.stop();
    if (foe) {
      const gap = distXZ(p.pos, foe.pos);
      const y = yawTo(p.pos, foe.pos);
      d.camYaw = y;
      // No se tira al vacío detrás de nadie.
      const floor = sim.physics.raycast(p.pos.x + Math.sin(y) * 1.4, p.pos.y + 0.5, p.pos.z + Math.cos(y) * 1.4, 0, -1, 0, 3);
      if (gap > 2 && (floor || !p.grounded)) this.aim(foe.pos);
      const open = !foe.duel || this.skill !== 'sabe' || foe.state === 'aturdido' || foe.state === 'rendido' || (foe.state === 'ataque' && foe.fsm.t > ticks(foe.attack!.strikes.at(-1)!.to));
      if (--this.wait <= 0 && open) {
        if (gap < REACH[p.weapon] && foe.pos.y < p.pos.y + 2) {
          press.push(this.skill === 'machaca' ? 'light' : PLAN[this.next++ % PLAN.length]!);
          this.wait = 9;
        } else if (gap < 14 && this.skill !== 'machaca' && !foe.duel) {
          press.push('hook');
          this.wait = 40;
        } else if (gap < 3) {
          press.push(p.grounded ? 'jump' : 'light');
          this.wait = 9;
        }
      }
      if (sim.repique.charge >= 1 && this.skill !== 'machaca') press.push('burst');
    } else if (this.run.fight) {
      // Se ha alejado y los Mudos se han dormido: hay que volver a por ellos, y entrar.
      const { entry, zone } = this.run.fight.def;
      const back = this.run.fight.asleep && Math.abs(p.pos.y - zone.y) < 3.5 ? zone : entry;
      if (distXZ(p.pos, back) > 1.5) this.aim(back);
    }
    if (this.skill !== 'machaca') {
      for (const e of sim.events) {
        if (e.type !== 'glint' || Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) > 9 || sim.rng.next() < (this.skill === 'novato' ? 0.45 : 0.18)) continue;
        due.push({ at: sim.tick + 17, act: e.parryable ? 'parry' : 'dodge' });
      }
      const now = due.findIndex((x) => x.at <= sim.tick);
      if (now >= 0) press = [due.splice(now, 1)[0]!.act];
    }
    d.tick(...press);
  }

  /** Golpea una campana hasta que suene. */
  ring(id: string): void {
    const { d } = this;
    const c = this.run.def.chimes.find((x) => x.id === id)!;
    this.goTo(`campana ${id}`, c, 2.2);
    for (let n = 0; n < 200 && !this.run.progress.rung.includes(id); n++) {
      this.aim(c, 0.4);
      d.tick(...(n % 20 === 0 ? (['light'] as const) : []));
    }
    if (!this.run.progress.rung.includes(id)) throw new Error(`no suena ${id}`);
    this.stop();
    d.run(ticks(2200));
  }

  /** Corre por la pared norte del ala oeste. */
  wall(name: string, from: Vec3, along: Vec3, into: number, to: Vec3): void {
    const { d, p } = this;
    this.goTo(`${name}: arranque`, from, 0.8);
    const y = yawTo(from, along);
    const lean = (k: number): void => {
      d.move = { x: Math.sin(y + into * k), z: Math.cos(y + into * k) };
      d.camYaw = y;
    };
    for (let n = 0; n < 200; n++) {
      lean(p.grounded ? 0.12 : 0.5);
      const ahead = d.sim.physics.raycast(p.pos.x + Math.sin(y) * 0.8, p.pos.y + 0.5, p.pos.z + Math.cos(y) * 0.8, 0, -1, 0, 1.6);
      if (p.grounded && !ahead) {
        d.hold('jump');
        d.tick('jump');
        break;
      }
      d.tick();
    }
    for (let n = 0; n < 60 && p.state !== 'pared'; n++) {
      lean(0.5);
      d.tick();
    }
    if (p.state !== 'pared') throw new Error(`${name}: no se engancha a la pared en ${JSON.stringify(p.pos)}`);
    let t = 0;
    while (p.state === 'pared' && t++ < 48) d.tick();
    if (p.state === 'pared') d.tick('jump');
    this.drift(name, to);
  }
  /** Todos los botones sueltos. */
  rest(n: number): void {
    this.stop();
    for (const a of Object.keys(Act) as ActionName[]) this.d.release(a);
    this.d.run(n);
  }
}

const pt = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

/** La región entera, de la primera pisada al remate. */
export const LEGS: Record<string, (b: Pilot) => void> = {
  patio(b) {
    b.goTo('calle', pt(0, 0, -13));
    b.goTo('escalón', pt(0, 3, -26));
    b.goTo('patio', pt(0, 2, -44), 4);
    b.d.until(() => b.d.sim.hostiles > 0);
    b.fight();
  },
  gradas(b) {
    b.ring('gradas');
    b.goTo('borde', pt(0, 2, -71));
    b.goTo('grada 1', pt(0, 3.6, -76));
    b.goTo('grada 2', pt(1, 5.2, -82));
    b.goTo('grada 3', pt(-0.4, 6.8, -88));
    b.goTo('plaza', pt(0, 8, -96));
    b.goTo('centro', pt(0, 8, -101), 2);
    b.d.until(() => b.d.sim.hostiles > 0);
    b.fight();
    b.d.run(90);
  },
  oeste(b) {
    b.goTo('sale al oeste', pt(-6, 8, -105), 3);
    b.goTo('puerta oeste', pt(-20, 8, -116));
    b.goTo('ménsula oeste', pt(-27, 8, -117));
    b.wall('muro corrido', pt(-26, 8, -118.6), pt(-50, 8, -118.6), -1, pt(-51, 8, -117));
    b.d.until(() => b.d.sim.hostiles > 0);
    b.fight();
    b.ring('oeste');
    b.goTo('vuelve', pt(-50, 8, -114));
    b.goTo('puente', pt(-40, 8, -113.6));
    b.goTo('ménsula de vuelta', pt(-28, 8, -114.5));
    b.goTo('plaza otra vez', pt(-17, 8, -115), 3);
  },
  este(b) {
    b.goTo('rodea', pt(0, 8, -108), 3);
    b.goTo('sale al este', pt(8, 8, -110), 3);
    b.goTo('puerta este', pt(20, 8, -116));
    b.goTo('ménsula este', pt(29, 8, -116));
    b.hook(pt(40, 15.5, -116));
    b.hook(pt(51, 20, -119));
    b.drift('tendederos', pt(60, 14, -119));
    // Quien cae más adentro los despierta al llegar, y ya los ha vencido por el camino.
    b.d.until(() => b.d.sim.hostiles > 0 || b.run.progress.cleared.includes('telas'));
    b.fight();
    b.ring('este');
    b.goTo('vuelve', pt(58, 14, -116));
    b.goTo('puente a', pt(51, 12, -116));
    b.goTo('puente b', pt(39.5, 10, -116));
    b.goTo('ménsula de vuelta', pt(29, 8, -116));
    b.goTo('plaza otra vez', pt(18, 8, -116), 3);
  },
  corro(b) {
    b.goTo('pretil', pt(15.5, 8, -103));
    b.goTo('corro', pt(28, 3, -92), 2);
    b.ring('corro');
    b.fight();
    b.goTo('eco', pt(36, 3, -86));
    b.goTo('vuelve', pt(26, 3, -96));
    b.hook(pt(22, 13.5, -100));
    b.drift('plaza', pt(12, 8, -108));
  },
  atrio(b) {
    b.goTo('norte', pt(9, 8, -124), 3);
    b.goTo('puerta de la torre', pt(0, 8, -136), 2);
    b.goTo('escalinata', pt(0, 8, -143));
    b.goTo('atrio', pt(0, 10, -159), 3);
    b.d.until(() => b.d.sim.hostiles > 0);
    b.fight();
    b.d.run(90);
  },
  subida(b) {
    b.goTo('puerta norte', pt(0, 10, -184));
    b.goTo('repisa 1', pt(3, 11, -189.5));
    b.goTo('repisa 2', pt(9.5, 13.2, -193.3));
    b.goTo('repisa 3', pt(18.5, 15.5, -199));
    b.wall('pared de la torre', pt(18, 15.5, -198), pt(18, 15.5, -220), 1, pt(18.5, 17, -221));
    b.goTo('argolla', pt(18, 17, -223));
    b.hook(pt(17.6, 27.5, -231.4));
    b.drift('repisa alta', pt(8, 26.5, -230.8));
    b.goTo('repisa alta 2', pt(-7, 28.5, -230.8));
    b.goTo('repisa alta 3', pt(-18.5, 31, -226));
    b.goTo('antesala', pt(-20.5, 34, -211));
  },
  jefe(b) {
    b.goTo('cima', pt(-9, 34, -211), 3);
    b.d.until(() => b.run.boss.stage === 'duelo', 400);
    b.fight(600);
  },
};
/** Terminado el duelo, se sale del pozo por el vano y se vuelve al atrio. */
export function leave(b: Pilot): void {
  b.d.until(() => b.run.progress.done, 900);
  // Al volver a entrar tras el resumen se aparece arriba, en la antesala: primero, al pozo.
  if (b.d.sim.player.pos.y > 30) b.goTo('pozo', pt(-6, 20, -211), 3);
  b.goTo('vano', pt(0, 20, -198.5));
  b.goTo('atrio', pt(0, 10, -183), 3);
}
export const ORDER = ['patio', 'gradas', 'oeste', 'este', 'corro', 'atrio', 'subida', 'jefe'] as const;

export const DUEL: Partial<Progress> = { checkpoint: 'cima', cleared: ['patio', 'plaza', 'cera', 'telas', 'atrio'], rung: ['gradas', 'oeste', 'este'] };
/** Solo el duelo, desde la antesala. */
export async function duel(who: CharacterId, skill: Skill, seed: number, difficulty: Difficulty = 'normal') {
  const b = await Pilot.create(who, seed, DUEL, skill, difficulty);
  LEGS.jefe!(b);
  const { d } = b;
  return { seconds: b.fights.at(-1)!.seconds, hits: d.count('playerHit'), deaths: b.run.progress.deaths, parries: d.count('parry'), breaks: d.count('guardBreak') };
}
