import { distXZ, yawTo, type Vec3 } from '../src/core/math';
import { ticks } from '../src/core/time';
import type { ActionName } from '../src/input/actions';
import type { RondaRun } from '../src/sim/chapters/ronda';
import type { Difficulty } from '../src/sim/combat/damage';
import { RONDA } from '../src/sim/level/ronda';
import type { Progress } from '../src/sim/level/types';
import { newProgress } from '../src/sim/region';
import { Simulation } from '../src/sim/sim';
import { Driver } from './helpers';
import { Pilot, type Skill } from './pilot';

const pt = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
export async function duelista(seed = 7, progress?: Partial<Progress>, skill: Skill = 'sabe', difficulty: Difficulty = 'normal'): Promise<Pilot> {
  const d = new Driver(await Simulation.create(RONDA, seed, 'ina', { ...newProgress(RONDA.region!), ...progress }));
  d.sim.setDifficulty(difficulty);
  d.run(5);
  return new Pilot(d, skill);
}
export const night = (b: Pilot): RondaRun => b.run.own as RondaRun;
const ANSWER: ActionName[] = ['light', 'light', 'light', 'light', 'light', 'heavy'];

/** Un duelo como se debe: quieta delante, responde al destello y solo pega en el hueco. */
export function duel(b: Pilot, limit = 300): void {
  const { d, p } = b;
  const { sim } = d;
  const id = b.run.fight?.def.id ?? 'oni';
  const t0 = sim.tick;
  const h0 = d.count('playerHit');
  const due: { at: number; act: ActionName }[] = [];
  let next = 0;
  let wait = 0;
  let idle = 0;
  for (let n = 0; n < limit * 60; n++) {
    if (!b.run.busy) {
      d.move = { x: 0, z: 0 };
      b.fights.push({ id, seconds: Math.round((sim.tick - t0) / 60), hits: d.count('playerHit') - h0 });
      return;
    }
    const e = night(b).rival ?? sim.enemies.find((o) => o.alive && o.def.id === 'oni') ?? null;
    let press: ActionName[] = [];
    d.move = { x: 0, z: 0 };
    if (e && p.alive) {
      const gap = distXZ(p.pos, e.pos);
      const y = yawTo(p.pos, e.pos);
      d.camYaw = y;
      const open = e.state === 'aturdido' || e.state === 'rendido' || night(b).ready;
      if (open || gap > 6) Object.assign(d.move, gap > 1.8 ? { x: Math.sin(y), z: Math.cos(y) } : {});
      idle = open ? 0 : idle + 1;
      // Quien no sabe, además, se impacienta.
      const rash = b.skill === 'novato' && idle > 150 && idle % 260 < 60;
      if (--wait <= 0 && (open || rash) && gap < 4.4) {
        if (p.weapon !== 'penultima' && next % 6 === 0) press = ['swap'];
        else press = [ANSWER[next % ANSWER.length]!];
        next++;
        wait = 8;
      }
      if (sim.repique.ready && p.hp < p.maxHp * 0.5) press.push('burst');
    } else if (p.alive && b.run.fight) {
      const { entry } = b.run.fight.def;
      if (distXZ(p.pos, entry) > 1.5) {
        const y = yawTo(p.pos, entry);
        d.camYaw = y;
        d.move = { x: Math.sin(y), z: Math.cos(y) };
      }
    }
    for (const ev of sim.events) {
      if (ev.type !== 'glint' || distXZ(ev.pos, p.pos) > 12 || sim.rng.next() < (b.skill === 'novato' ? 0.4 : 0.1)) continue;
      due.push({ at: sim.tick + 17, act: ev.parryable ? 'parry' : 'dodge' });
    }
    const now = due.findIndex((x) => x.at <= sim.tick);
    if (now >= 0) press = [due.splice(now, 1)[0]!.act];
    d.tick(...press);
  }
  const e = night(b).rival;
  throw new Error(`duelo sin final en ${id}: ${e?.def.id} ${e?.hp} ${e?.state} ${JSON.stringify(e?.pos)} tú ${JSON.stringify(p.pos)} ${b.run.boss.stage}`);
}
const meet = (b: Pilot, id: string): void => {
  if (b.run.progress.cleared.includes(id)) return;
  b.d.until(() => b.run.fight?.def.id === id, 240);
  duel(b);
  b.d.run(ticks(500));
};

export const LEGS: Record<string, (b: Pilot) => void> = {
  calle(b) {
    b.goTo('portal', pt(0, 4, 2));
    b.goTo('calle', pt(0, 4, -13.4));
    meet(b, 'sereno');
    b.d.run(90);
    b.goTo('verja', pt(0, 4, -33));
    b.goTo('plaza', pt(0, 4, -48));
  },
  canal(b) {
    b.goTo('muelle', pt(-22.4, 4, -62));
    b.goTo('barca 1', pt(-31, 3.4, -58.4), 0.9);
    b.goTo('barca 2', pt(-35.4, 3.6, -64.6), 0.9);
    b.goTo('puente', pt(-40.6, 4.6, -62), 1);
    meet(b, 'canal');
    b.goTo('vuelve', pt(-40, 4.6, -63), 1);
    b.goTo('barca de vuelta', pt(-35.4, 3.6, -64.6), 0.9);
    b.goTo('otra', pt(-31, 3.4, -58.4), 0.9);
    b.goTo('muelle otra vez', pt(-22.4, 4, -62));
    b.goTo('plaza', pt(-12, 4, -62));
  },
  casino(b) {
    b.goTo('desde la plaza', pt(12, 4, -62), 2);
    b.goTo('pasillo', pt(21.6, 4, -62));
    b.goTo('sala', pt(29.6, 4, -62), 1);
    meet(b, 'casino');
    b.goTo('sale', pt(28, 4, -62));
    b.goTo('plaza', pt(12, 4, -62));
  },
  hotel(b) {
    b.goTo('desde la plaza', pt(10, 4, -62), 2);
    b.goTo('portal', pt(9.8, 4, -84));
    b.goTo('escalinata', pt(11.8, 4.4, -90.2));
    b.goTo('rellano', pt(15, 9, -103), 1);
    meet(b, 'hotel');
    b.d.run(90);
    b.goTo('recepción', pt(15, 9, -122));
    b.goTo('sale', pt(15, 9, -112));
    b.goTo('baja', pt(14, 9, -102));
    b.goTo('portal otra vez', pt(9.8, 4, -84));
    b.goTo('plaza', pt(8, 4, -74));
  },
  azotea(b) {
    b.goTo('desde la plaza', pt(-10, 4, -62), 2);
    b.goTo('patio', pt(-9.8, 4, -84));
    b.goTo('patio de luces', pt(-11, 4, -91));
    b.goTo('toldo 1', pt(-14.4, 6.2, -90.6), 0.9);
    b.goTo('toldo 2', pt(-8, 8.4, -92.4), 0.9);
    b.goTo('toldo 3', pt(-13.6, 10.6, -95.4), 0.9);
    b.goTo('azotea', pt(-11, 12.6, -102));
    b.goTo('borde', pt(-13.6, 12.6, -107.6), 1);
    b.goTo('otra azotea', pt(-13.6, 13, -117.6), 1);
    meet(b, 'azotea');
    b.goTo('borde de vuelta', pt(-13.6, 13, -116.2), 1);
    b.goTo('azotea de vuelta', pt(-12, 12.6, -106));
    b.goTo('al patio', pt(-10.4, 12.6, -99));
    b.goTo('abajo', pt(-10.4, 4, -91), 2);
    b.goTo('portal', pt(-9.8, 4, -84));
    b.goTo('plaza', pt(-8, 4, -74));
  },
  jefe(b) {
    for (let n = 0; n < 700 && !b.run.boss.active; n++) {
      b.d.camYaw = yawTo(b.p.pos, pt(0, 4, -58));
      b.d.move = { x: Math.sin(b.d.camYaw), z: Math.cos(b.d.camYaw) };
      b.d.tick();
    }
    b.d.move = { x: 0, z: 0 };
    b.d.until(() => b.run.boss.stage === 'duelo', 700);
    duel(b, 500);
    b.d.until(() => b.run.progress.done, 1500);
  },
};
export const ORDER = ['calle', 'canal', 'casino', 'hotel', 'azotea', 'jefe'] as const;
export const AT_BOSS: Partial<Progress> = { checkpoint: 'plaza', cleared: ['sereno', 'canal', 'casino', 'hotel', 'azotea'] };
