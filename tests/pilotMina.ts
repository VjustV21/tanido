import { distXZ, yawTo, type Vec3 } from '../src/core/math';
import type { MineRun } from '../src/sim/chapters/mina';
import type { Difficulty } from '../src/sim/combat/damage';
import { MINA } from '../src/sim/level/mina';
import type { Progress } from '../src/sim/level/types';
import { newProgress } from '../src/sim/region';
import { Simulation } from '../src/sim/sim';
import { Driver } from './helpers';
import { Pilot, type Skill } from './pilot';

const pt = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
export async function minero(seed = 7, progress?: Partial<Progress>, skill: Skill = 'sabe', difficulty: Difficulty = 'normal'): Promise<Pilot> {
  const d = new Driver(await Simulation.create(MINA, seed, 'pano', { ...newProgress(MINA.region!), ...progress }));
  d.sim.setDifficulty(difficulty);
  d.run(5);
  return new Pilot(d, skill);
}
const mine = (b: Pilot): MineRun => b.run.own as MineRun;

/** Alumbra una pared hasta que se descubra y la abre con la Pala. */
export function dig(b: Pilot, id: string): void {
  const { d, p } = b;
  const v = mine(b).veins.find((x) => x.def.id === id)!;
  if (p.weapon !== 'pala') d.tick('swap');
  for (let n = 0; n < 700 && !b.run.progress.rung.includes(id); n++) {
    const y = yawTo(p.pos, v.def);
    const far = distXZ(p.pos, v.def);
    d.camYaw = y;
    d.move = far > 2.2 || n < 8 ? { x: Math.sin(y) * 0.7, z: Math.cos(y) * 0.7 } : { x: 0, z: 0 };
    d.tick(...(v.shown === 1 && far < 2.7 && n % 12 === 0 ? (['heavy'] as const) : []));
  }
  d.move = { x: 0, z: 0 };
  if (!b.run.progress.rung.includes(id)) throw new Error(`no abre ${id} desde ${JSON.stringify(p.pos)}: vista ${v.shown}, golpes ${v.blows}`);
  d.run(40);
}
const clear = (b: Pilot, id: string): void => {
  if (b.run.progress.cleared.includes(id)) return;
  b.d.until(() => b.d.sim.hostiles > 0);
  b.fight();
};

export const LEGS: Record<string, (b: Pilot) => void> = {
  entrada(b) {
    b.goTo('bocamina', pt(0, 24, -10));
    b.goTo('galería', pt(0, 24, -17), 1.6);
    clear(b, 'entrada');
    b.goTo('ante la pared', pt(0, 24, -26));
    dig(b, 'primera');
    b.goTo('pozo', pt(0, 24, -34));
  },
  pozo(b) {
    b.goTo('repisa 1', pt(8, 21, -40), 1.6);
    b.goTo('repisa 2', pt(6.6, 18.4, -49.5), 1.8);
    b.goTo('repisa 3', pt(-2.6, 16.4, -53.6), 1.8);
    b.goTo('repisa 4', pt(-8.8, 14.4, -47), 1.8);
    b.goTo('fondo', pt(0, 9, -44), 2.4);
    clear(b, 'pozo');
    b.goTo('nicho', pt(9, 9, -42.2));
    dig(b, 'telmo');
    b.d.run(90);
    b.goTo('compuerta', pt(0, 9, -56));
    b.goTo('vías', pt(0, 9, -63));
  },
  vias(b) {
    b.goTo('vías', pt(0, 9, -73), 1.6);
    clear(b, 'vias');
    b.d.run(40);
    b.goTo('al fondo', pt(3.6, 9, -93));
    dig(b, 'vias');
    b.goTo('por el hueco', pt(4.9, 9, -97.4), 0.8);
    b.goTo('orilla', pt(4, 9, -101.6));
  },
  lago(b) {
    b.goTo('piedra 1', pt(3, 8.6, -108), 1.2);
    b.goTo('piedra 2', pt(-1.6, 8.2, -113.4), 1.2);
    b.goTo('piedra 3', pt(-5.4, 8, -119), 1.2);
    b.goTo('isla', pt(-4, 8, -126.5), 1.6);
    clear(b, 'lago');
    b.goTo('ante Bruna', pt(-9, 8, -131.2));
    dig(b, 'bruna');
    b.d.run(100);
    b.goTo('pasarela', pt(-4, 8, -136));
    b.goTo('al otro lado', pt(-4, 8, -152.6));
  },
  huida(b) {
    // Si lo alcanza, vuelve al principio y lo intenta otra vez.
    for (let n = 0; !b.run.progress.rung.includes('carrera'); n++) {
      try {
        b.goTo('corre', pt(-4, 8, -178), 1.4);
        if (!b.run.progress.rung.includes('huida')) dig(b, 'huida');
        b.goTo('sigue', pt(-4, 7.6, -193));
        b.goTo('más', pt(-4, 7.6, -216.5), 1.4);
      } catch (e) {
        if (n > 3) throw e;
      }
    }
    dig(b, 'nico');
    b.goTo('refugio', pt(-2, 7, -227));
    b.goTo('la lumbre', pt(0, 7, -231));
  },
  jefe(b) {
    b.goTo('umbral', pt(0, 7, -236));
    b.goTo('cantera', pt(0, 4, -252), 2);
    b.d.until(() => b.run.boss.stage === 'duelo', 600);
    duel(b);
    b.d.until(() => b.run.progress.done, 1500);
  },
};
export const ORDER = ['entrada', 'pozo', 'vias', 'lago', 'huida', 'jefe'] as const;

/** Cuando se esconde, gira con la lámpara hasta dar con él; si una losa se hunde, al centro. */
function duel(b: Pilot): void {
  const { d, p } = b;
  const { boss } = b.run;
  const t0 = d.sim.tick;
  const h0 = d.count('playerHit');
  while (boss.stage !== 'remate' && boss.stage !== 'vencido') {
    if (d.sim.tick - t0 > 60 * 600) throw new Error(`duelo sin final: ${boss.stage}, fase ${boss.phase}, vida ${boss.enemy?.hp}`);
    const m = mine(b);
    const z = boss.zone;
    if (boss.stage === 'duelo' && p.alive && p.grounded && boss.phase >= 2 && Math.max(Math.abs(p.pos.x - z.x), Math.abs(p.pos.z - z.z)) > 7.4) {
      const y = yawTo(p.pos, z);
      d.move = { x: Math.sin(y), z: Math.cos(y) };
      d.tick();
      continue;
    }
    if (boss.stage === 'duelo' && p.alive && m.lair && b.skill !== 'machaca') {
      const y = yawTo(p.pos, boss.enemy!.pos);
      d.camYaw = y;
      const far = distXZ(p.pos, boss.enemy!.pos) > 9;
      d.move = m.lair.t > 100 ? { x: Math.sin(y) * (far ? 1 : 0.2), z: Math.cos(y) * (far ? 1 : 0.2) } : { x: 0, z: 0 };
      d.tick();
      continue;
    }
    b.beat();
  }
  b.fights.push({ id: 'derrumbe', seconds: Math.round((d.sim.tick - t0) / 60), hits: d.count('playerHit') - h0 });
}
export const AT_BOSS: Partial<Progress> = { checkpoint: 'refugio', cleared: ['entrada', 'pozo', 'vias', 'lago'], rung: ['primera', 'telmo', 'vias', 'bruna', 'huida', 'carrera', 'nico'] };
