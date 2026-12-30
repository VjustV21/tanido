import { distXZ, yawTo, type Vec3 } from '../src/core/math';
import { ticks } from '../src/core/time';
import type { ActionName } from '../src/input/actions';
import type { GrietaRun } from '../src/sim/chapters/grieta';
import type { Difficulty } from '../src/sim/combat/damage';
import { GRIETA } from '../src/sim/level/grieta';
import type { Progress } from '../src/sim/level/types';
import { newProgress } from '../src/sim/region';
import { Simulation } from '../src/sim/sim';
import { Driver } from './helpers';
import { Pilot, type Skill } from './pilot';

const pt = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
export async function campanera(seed = 7, progress?: Partial<Progress>, skill: Skill = 'sabe', difficulty: Difficulty = 'normal'): Promise<Pilot> {
  const d = new Driver(await Simulation.create(GRIETA, seed, 'tanedora', { ...newProgress(GRIETA.region!), ...progress }));
  d.sim.setDifficulty(difficulty);
  d.run(5);
  return new Pilot(d, skill);
}
export const memory = (b: Pilot): GrietaRun => b.run.own as GrietaRun;

/** Para el tiempo, o lo suelta. */
export function halt(b: Pilot, on: boolean): void {
  // Con mando, dos toques seguidos del mismo botón necesitan soltarlo en medio.
  for (let i = 0; i < 6 && memory(b).halted !== on; i++) b.d.tick(...(i % 2 ? [] : (['burst'] as const)));
  if (memory(b).halted !== on) throw new Error(`el tiempo no ${on ? 'se para' : 'sigue'} en ${JSON.stringify(b.p.pos)}`);
}
/** Espera quieta a que las piezas estén donde hacen falta. */
function wait(b: Pilot, name: string, ok: () => boolean): void {
  halt(b, false);
  b.d.move = { x: 0, z: 0 };
  for (let n = 0; n < 1500; n++) {
    if (ok()) return;
    b.d.tick();
  }
  throw new Error(`no llega el momento: ${name}`);
}
/** Salta hacia `to` y, a la altura que haga falta, cambia el tiempo. */
function leap(b: Pilot, name: string, to: Vec3, when: () => boolean, on: boolean): void {
  const { d, p } = b;
  let jumps = 0;
  let done = false;
  for (let n = 0; n < 420; n++) {
    const y = yawTo(p.pos, to);
    const left = distXZ(p.pos, to);
    d.camYaw = y;
    d.move = left > 0.5 ? { x: Math.sin(y), z: Math.cos(y) } : { x: 0, z: 0 };
    const press: ActionName[] = [];
    const ahead = d.sim.physics.raycast(p.pos.x + Math.sin(y) * 0.8, p.pos.y + 0.5, p.pos.z + Math.cos(y) * 0.8, 0, -1, 0, 1.6);
    if (p.grounded && !ahead && jumps === 0) {
      press.push('jump');
      d.hold('jump');
      jumps = 1;
    }
    if (!done && jumps && !p.grounded && when()) {
      press.push('burst');
      done = true;
    }
    if (done && !p.grounded && jumps === 1 && p.vel.y < -3 && p.pos.y < to.y + 1.5) {
      press.push('jump');
      jumps = 2;
    }
    d.tick(...press);
    if (d.sim.events.some((e) => e.type === 'respawn')) {
      b.fell.push(name);
      if (b.fell.filter((x) => x === name).length > 5) throw new Error(`no llega a ${name}`);
      halt(b, !on);
      [jumps, done] = [0, false];
    }
    if (done && p.grounded && Math.abs(p.pos.y - to.y) < 0.5 && left < 2.5) {
      d.move = { x: 0, z: 0 };
      d.release('jump');
      d.run(4);
      if (memory(b).halted !== on) throw new Error(`${name}: el tiempo no está como debía`);
      return;
    }
  }
  throw new Error(`${name}: no llega, ${JSON.stringify(p.pos)}`);
}

/** De la onda alta al segundo tiro: suelta el tiempo en pleno salto y lo vuelve a parar arriba. */
function rise(b: Pilot): void {
  const { d, p } = b;
  const own = memory(b);
  b.goTo('filo de la onda', pt(0, 26, -164.6), 0.7);
  d.camYaw = Math.PI;
  d.move = { x: 0, z: -1 };
  d.hold('jump');
  d.tick('jump');
  d.run(10);
  d.tick('burst');
  for (let n = 0; n < 420; n++) {
    const to = pt(0, 34, own.halted ? -177.6 : -171.4);
    const y = yawTo(p.pos, to);
    d.camYaw = y;
    d.move = distXZ(p.pos, to) > 0.6 ? { x: Math.sin(y), z: Math.cos(y) } : { x: 0, z: 0 };
    d.tick(...(!own.halted && p.pos.y > 34.8 ? (['burst'] as const) : own.halted && !p.grounded && p.vel.y < -3 && n % 14 === 0 ? (['jump'] as const) : []));
    if (d.sim.events.some((e) => e.type === 'respawn')) throw new Error(`cae al subir por el segundo tiro: ${JSON.stringify(p.pos)}`);
    if (own.halted && p.grounded && p.pos.y > 33.5) return void d.release('jump');
  }
  throw new Error(`no sube por el segundo tiro: ${JSON.stringify(p.pos)}`);
}

const PLAN: ActionName[] = ['light', 'light', 'heavy', 'light', 'light', 'swap', 'heavy', 'heavy', 'swap'];
/** Pelea parando el tiempo cuando hay aliento, y pegando mientras dura. */
export function brawl(b: Pilot, limit = 400): void {
  const { d, p } = b;
  const { sim } = d;
  const own = memory(b);
  const t0 = sim.tick;
  const hits0 = d.count('playerHit');
  const id = b.run.fight?.def.id ?? 'jefe';
  let next = 0;
  let rest = 0;
  for (let n = 0; n < limit * 60; n++) {
    if (!b.run.busy) {
      halt(b, false);
      d.move = { x: 0, z: 0 };
      b.fights.push({ id, seconds: Math.round((sim.tick - t0) / 60), hits: d.count('playerHit') - hits0 });
      return;
    }
    const foe = sim.enemies.filter((e) => e.alive && e.foe && !e.immune).sort((x, y) => distXZ(x.pos, p.pos) - distXZ(y.pos, p.pos))[0];
    if (own.grip > 20 && b.skill === 'sabe') d.tick(n % 30 === 0 ? 'burst' : 'dodge');
    else if (own.halted && !own.stolen && foe) {
      const y = yawTo(p.pos, foe.pos);
      const gap = distXZ(p.pos, foe.pos) - foe.radius;
      d.camYaw = y;
      d.move = gap > 1.2 ? { x: Math.sin(y), z: Math.cos(y) } : { x: 0, z: 0 };
      d.tick(...(--rest <= 0 && gap < 2.4 ? ((rest = 9), [PLAN[next++ % PLAN.length]!]) : []));
    } else b.beat();
  }
  throw new Error(`pelea sin final en ${id}: quedan ${sim.hostiles}, ${b.run.boss.stage} ${b.run.boss.enemy?.hp}`);
}
const clear = (b: Pilot, id: string): void => {
  if (b.run.progress.cleared.includes(id)) return;
  b.d.until(() => b.run.fight?.def.id === id, 200);
  brawl(b);
  b.d.run(ticks(1900));
};
const at = (b: Pilot, id: string): Vec3 => memory(b).loop(id).pos;

export const LEGS: Record<string, (b: Pilot) => void> = {
  calle(b) {
    b.goTo('bajo los cascotes', pt(0, 6, -6.4));
    wait(b, 'cascotes en alto', () => at(b, 'cascote1').y > 13.3);
    halt(b, true);
    b.goTo('al borde', pt(0, 6, -19.4), 1);
    wait(b, 'trozo abajo', () => at(b, 'trozo1').y < 5.6 && b.d.sim.tick % 2 === 0);
    b.goTo('trozo', pt(0, at(b, 'trozo1').y + 0.6, -25.4), 1);
    wait(b, 'trozo arriba', () => at(b, 'trozo1').y > 11.1);
    b.goTo('repisa', pt(0, 12, -33));
  },
  torre(b) {
    b.goTo('borde', pt(0, 12, -35), 1);
    halt(b, true);
    b.goTo('onda 1', pt(0, 12, -41.4), 1);
    b.goTo('onda 2', pt(0.6, 12.4, -48.6), 1);
    b.goTo('onda 3', pt(0, 12.8, -55.8), 1);
    b.goTo('rellano', pt(0, 13, -62.6));
    b.goTo('borde del rellano', pt(-2.4, 13, -64.6), 0.8);
    wait(b, 'trozo a la izquierda', () => at(b, 'trozo2').x < -3.4 && at(b, 'trozo2').x > -5.4 && memory(b).loop('trozo2').pos.x > memory(b).loop('trozo2').prev.x);
    halt(b, true);
    b.goTo('trozo 2', pt(at(b, 'trozo2').x, at(b, 'trozo2').y + 0.6, -71), 1);
    wait(b, 'trozo a la derecha', () => at(b, 'trozo2').x > 5.9);
    halt(b, true);
    b.goTo('onda 4', pt(6.4, 17, -77.4), 1);
    b.goTo('onda 5', pt(2.8, 18, -83), 1);
    b.goTo('plataforma', pt(0, 18, -87.6), 1);
    halt(b, false);
  },
  esquirlas(b) {
    b.goTo('entre esquirlas', pt(0, 18, -91), 1);
    clear(b, 'esquirlas');
    b.goTo('salida', pt(0, 18, -101.4), 1);
  },
  badajos(b) {
    const clearAt = (z: string): boolean => Math.abs(at(b, z).x) > 4;
    b.goTo('al puente', pt(0, 18, -103), 0.8);
    wait(b, 'badajo 1', () => clearAt('badajo1'));
    halt(b, true);
    b.goTo('onda larga', pt(0, 18, -121), 1);
    if (!clearAt('badajo2')) {
      // En medio: hay que volver a tierra y probar otra vez.
      b.goTo('atrás', pt(0, 18, -103), 1);
      wait(b, 'los dos', () => clearAt('badajo1') && clearAt('badajo2'));
      halt(b, true);
    }
    b.goTo('islote', pt(0, 18, -130.4), 0.9);
    if (!clearAt('badajo3')) {
      b.goTo('al filo', pt(0, 18, -124.4), 0.7);
      wait(b, 'badajo 3', () => clearAt('badajo3') && clearAt('badajo2'));
      halt(b, true);
    }
    b.goTo('respiradero', pt(0, 18, -146));
    halt(b, false);
  },
  aire(b) {
    b.goTo('borde', pt(0, 18, -150), 0.8);
    leap(b, 'onda alta', pt(0, 26, -162.4), () => b.p.pos.y > 26.6, true);
    rise(b);
    b.goTo('campanario', pt(0, 34, -184.4));
    halt(b, false);
  },
  campanario(b) {
    b.goTo('entre badajos', pt(0, 34, -186.4), 1);
    clear(b, 'campanario');
    for (let n = 0; n < 6 && b.p.pos.z > -199; n++) {
      wait(b, 'badajo grande', () => Math.abs(at(b, 'badajo4').x) > 5);
      halt(b, true);
      b.goTo('al otro lado', pt(b.p.pos.x < 0 ? -2 : 2, 34, -199.4), 1);
    }
    b.d.run(100);
    halt(b, false);
  },
  tejas(b) {
    b.goTo('borde', pt(-1.6, 34, -200.8), 0.8);
    wait(b, 'escalera', () => at(b, 'teja1').y > 34.6 && at(b, 'teja1').y < 36);
    halt(b, true);
    for (const id of ['teja1', 'teja2', 'teja3', 'teja4']) b.goTo(id, pt(at(b, id).x, at(b, id).y + 0.4, at(b, id).z), 1);
    b.goTo('labio', pt(0, 42, -230));
    halt(b, false);
  },
  jefe(b) {
    for (let n = 0; n < 900 && !b.run.boss.active; n++) {
      b.d.camYaw = yawTo(b.p.pos, pt(0, 42, -254));
      b.d.move = { x: Math.sin(b.d.camYaw), z: Math.cos(b.d.camYaw) };
      b.d.tick();
    }
    b.d.move = { x: 0, z: 0 };
    b.d.until(() => b.run.boss.stage === 'duelo', 700);
    brawl(b, 600);
    b.d.until(() => b.run.progress.done, 900);
  },
};
export const ORDER = ['calle', 'torre', 'esquirlas', 'badajos', 'aire', 'campanario', 'tejas', 'jefe'] as const;
export const AT_BOSS: Partial<Progress> = { checkpoint: 'labio', cleared: ['esquirlas', 'campanario'] };
