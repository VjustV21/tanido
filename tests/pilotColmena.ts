import { yawTo, type Vec3 } from '../src/core/math';
import type { CharacterId } from '../src/sim/characters';
import type { Difficulty } from '../src/sim/combat/damage';
import { COLMENA } from '../src/sim/level/colmena';
import type { Progress } from '../src/sim/level/types';
import { newProgress } from '../src/sim/region';
import { Simulation } from '../src/sim/sim';
import { Driver } from './helpers';
import { Pilot, type Skill } from './pilot';

const pt = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
export async function cerero(who: CharacterId, seed = 7, progress?: Partial<Progress>, skill: Skill = 'sabe', difficulty: Difficulty = 'normal'): Promise<Pilot> {
  const d = new Driver(await Simulation.create(COLMENA, seed, who, { ...newProgress(COLMENA.region!), ...progress }));
  d.sim.setDifficulty(difficulty);
  d.run(5);
  return new Pilot(d, skill);
}

/** Entra en un tiro de aire, sube y deriva hasta `to`. */
export function ride(b: Pilot, id: string, to: Vec3): void {
  const { d, p } = b;
  const v = COLMENA.region!.vents!.find((x) => x.id === id)!;
  b.goTo(`tiro ${id}`, v, 2.6);
  for (let n = 0; n < 200 && p.pos.y < v.top - 0.4; n++) {
    const y = yawTo(p.pos, v);
    const far = Math.hypot(v.x - p.pos.x, v.z - p.pos.z);
    d.move = far > 0.4 ? { x: Math.sin(y) * 0.5, z: Math.cos(y) * 0.5 } : { x: 0, z: 0 };
    d.tick();
  }
  if (p.pos.y < v.top - 0.5) throw new Error(`el tiro ${id} no sube: ${JSON.stringify(p.pos)}`);
  b.drift(`sobre ${id}`, to);
}
/** Al llegar puede que ya se haya peleado por el camino. */
const wake = (b: Pilot, id: string): void => {
  if (b.run.progress.cleared.includes(id)) return;
  b.d.until(() => b.d.sim.hostiles > 0, 400);
  b.fight();
};

export const LEGS: Record<string, (b: Pilot) => void> = {
  muelle(b) {
    b.goTo('escalón', pt(0, 4, -8));
    b.goTo('muelle', pt(0, 2, -21), 2);
    wake(b, 'muelle');
  },
  oeste(b) {
    b.goTo('borde oeste', pt(-15.6, 2, -35));
    b.goTo('piedra 1', pt(-21.5, 3.2, -36));
    b.goTo('piedra 2', pt(-28, 4.8, -43));
    b.goTo('velerías', pt(-41, 6, -58), 1.5);
    wake(b, 'velas');
    b.ring('velas');
  },
  /** De las velerías al obrador, por la pared. */
  pared(b) {
    b.goTo('norte de las velerías', pt(-42, 6, -74), 2);
    b.goTo('ménsula', pt(-43, 6, -79));
    b.wall('muro corrido', pt(-43.9, 6, -80.5), pt(-43.9, 6, -104), 1, pt(-41, 6, -104));
    b.goTo('piedra a', pt(-34, 5.4, -115));
    b.goTo('piedra b', pt(-25.2, 4.8, -122));
    b.goTo('obrador', pt(-14, 4, -129), 2);
  },
  atajoOeste(b) {
    b.goTo('sale', pt(-34, 6, -73.4));
    b.goTo('trozo a', pt(-28.5, 4.7, -74));
    b.goTo('trozo b', pt(-24, 3.2, -78.5));
    b.goTo('pie del cirio', pt(-17, 2, -76), 2);
  },
  este(b) {
    b.goTo('borde este', pt(15.6, 2, -26));
    b.goTo('piedra', pt(22, 1, -26));
    b.goTo('pozo', pt(29, 0, -26));
    b.goTo('sale del pozo', pt(39, 0, -38), 2);
    ride(b, 'panal', pt(42, 10, -57));
    wake(b, 'panal');
    b.ring('panal');
  },
  /** Del panal al obrador, con el gancho. */
  gancho(b) {
    b.goTo('norte del panal', pt(40, 10, -80));
    b.hook(pt(40, 17.5, -93));
    b.hook(pt(36, 21, -101.5));
    b.drift('ménsula', pt(32, 8, -110));
    b.goTo('piedra a', pt(26.5, 6.6, -118.6));
    b.goTo('piedra b', pt(21.5, 5.2, -124.5));
    b.goTo('obrador', pt(14, 4, -129), 2);
  },
  atajoEste(b) {
    b.goTo('sale', pt(33.4, 10, -75));
    b.goTo('escalera a', pt(28.3, 8.2, -75.6));
    b.goTo('escalera b', pt(28.2, 6.1, -81));
    b.goTo('escalera c', pt(26.4, 4, -86.2));
    b.goTo('pie del cirio', pt(20.6, 2, -86.4), 2);
  },
  subeEste(b) {
    b.goTo('pie del cirio', pt(20.6, 2, -86.4), 1.4);
    b.goTo('escalera c', pt(26.4, 4, -86.2));
    b.goTo('escalera b', pt(28.2, 6.1, -81));
    b.goTo('escalera a', pt(28.3, 8.2, -75.6));
    b.goTo('panal', pt(35, 10, -73), 2);
  },
  obrador(b) {
    b.goTo('obrador, centro', pt(0, 4, -133), 2);
    wake(b, 'obrador');
    b.ring('obrador');
  },
  atajoNorte(b) {
    b.goTo('sale', pt(0, 4, -127));
    b.goTo('puente', pt(0, 3, -121.5));
    b.goTo('espalda', pt(0, 2, -114));
  },
  mechas(b) {
    b.goTo('borde este', pt(15.6, 2, -26));
    b.goTo('piedra', pt(22, 1, -26));
    b.goTo('pozo', pt(29, 0, -24));
    b.ring('mechas');
    b.fight();
    b.goTo('eco', pt(38, 0, -26));
    b.goTo('vuelve', pt(29, 0, -26));
    b.goTo('piedra', pt(22, 1, -26));
    b.goTo('muelle', pt(15, 2, -26));
  },
  celda(b) {
    b.goTo('norte de las velerías', pt(-52, 6, -74), 2);
    ride(b, 'celda', pt(-57, 14, -92));
    b.ring('celda');
    b.fight();
    b.goTo('eco', pt(-60, 14, -98));
    b.goTo('borde', pt(-51.6, 14, -89.6));
    b.goTo('baja', pt(-42, 6, -80), 2);
  },
  /** Por el pie del Cirio hasta su puerta. */
  puerta(b) {
    const a = Math.atan2(b.p.pos.x, b.p.pos.z + 92);
    const s = Math.sign(a) || 1;
    for (let k = Math.abs(a); k > 0.35; k -= 0.35) b.goTo('rodea', pt(Math.sin(k * s) * 20.8, 2, -92 + Math.cos(k * s) * 20.8), 2);
    b.goTo('ante la puerta', pt(0, 2, -70), 1.5);
  },
  jefa(b) {
    b.goTo('dentro', pt(0, 2, -83), 2);
    b.d.until(() => b.run.boss.stage === 'duelo', 400);
    b.fight(600);
  },
};

/** Las dos vueltas posibles. */
export const TOURS: readonly (readonly string[])[] = [
  ['muelle', 'mechas', 'oeste', 'celda', 'pared', 'obrador', 'atajoNorte', 'puerta', 'esteDesdeElPie', 'atajoEste', 'puerta', 'jefa'],
  ['muelle', 'este', 'gancho', 'obrador', 'atajoNorte', 'puerta', 'oesteDesdeElPie', 'atajoOeste', 'puerta', 'jefa'],
];
/** Volver al muelle por la calzada y salir hacia la otra orilla. */
LEGS['esteDesdeElPie'] = (b) => {
  b.goTo('calzada', pt(0, 2, -50), 2);
  b.goTo('muelle', pt(9, 2, -30), 2);
  LEGS['este']!(b);
};
LEGS['oesteDesdeElPie'] = (b) => {
  b.goTo('calzada', pt(0, 2, -50), 2);
  b.goTo('muelle', pt(-9, 2, -32), 2);
  LEGS['oeste']!(b);
};

export const SEALS: Partial<Progress> = { checkpoint: 'calzada', cleared: ['muelle', 'velas', 'panal', 'obrador'], rung: ['velas', 'panal', 'obrador'] };
/** Solo el duelo, desde la calzada. */
export async function duel(who: CharacterId, skill: Skill, seed: number, difficulty: Difficulty = 'normal') {
  const b = await cerero(who, seed, SEALS, skill, difficulty);
  LEGS['jefa']!(b);
  const { d } = b;
  return { seconds: b.fights.at(-1)!.seconds, hits: d.count('playerHit'), deaths: b.run.progress.deaths, parries: d.count('parry'), breaks: d.count('guardBreak'), returned: d.count('reflect') };
}
