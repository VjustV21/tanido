import { distXZ, yawTo, type Vec3 } from '../src/core/math';
import type { ActionName } from '../src/input/actions';
import type { Difficulty } from '../src/sim/combat/damage';
import { TEJADOS } from '../src/sim/level/tejados';
import type { Progress } from '../src/sim/level/types';
import { newProgress } from '../src/sim/region';
import { Simulation } from '../src/sim/sim';
import { Driver } from './helpers';
import { Pilot, type Skill } from './pilot';

const pt = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
export async function gatero(seed = 7, progress?: Partial<Progress>, skill: Skill = 'sabe', difficulty: Difficulty = 'normal'): Promise<Pilot> {
  const d = new Driver(await Simulation.create(TEJADOS, seed, 'mario', { ...newProgress(TEJADOS.region!), ...progress }));
  d.sim.setDifficulty(difficulty);
  d.run(5);
  return new Pilot(d, skill);
}

/** Saca Habladurías y manda gatos a una gatera desde donde esté, hasta llenarla. */
export function send(b: Pilot, id: string, act: ActionName = 'light'): void {
  const { d, p } = b;
  const g = b.run.gateras.find((x) => x.def.id === id)!;
  const done = (): boolean => b.run.progress.rung.includes(id) || g.until > d.sim.tick;
  if (p.weapon !== 'trigo') d.tick('swap');
  for (let n = 0; n < 500 && !done(); n++) {
    const y = yawTo(p.pos, g.def);
    d.camYaw = y;
    d.move = n < 8 ? { x: Math.sin(y) * 0.3, z: Math.cos(y) * 0.3 } : { x: 0, z: 0 };
    d.tick(...(n % 14 === 8 ? [act] : []));
  }
  if (!done()) throw new Error(`la gatera ${id} no se llena desde ${JSON.stringify(p.pos)}: ${g.cats.length} de ${g.def.need}`);
  d.move = { x: 0, z: 0 };
}

export const LEGS: Record<string, (b: Pilot) => void> = {
  gateras(b) {
    b.goTo('tejado', pt(0, 0.6, -17));
    b.goTo('gatera', pt(2.4, 0.6, -21.5));
    send(b, 'postigo');
    b.d.run(50);
    b.goTo('postigo', pt(0, 0.6, -24.5));
    b.goTo('detrás', pt(0, 0.6, -30));
    b.goTo('borde', pt(1, 0.6, -37.5));
    send(b, 'tabla');
    b.d.run(55);
    b.goTo('tabla', pt(0, 1, -44));
  },
  palomar(b) {
    b.goTo('azotea', pt(0, 1.2, -54), 2);
    b.d.until(() => b.d.sim.hostiles > 0);
    b.fight();
    b.d.run(60);
    b.goTo('cancela', pt(0, 1.2, -67));
    b.goTo('tras la cancela', pt(0, 1.2, -73.5));
  },
  tejados(b) {
    b.goTo('este', pt(4.2, 1.2, -76));
    b.goTo('tejado bueno', pt(11, 1.8, -80));
    b.goTo('sube', pt(13.6, 1.8, -84));
    b.goTo('tejado alto', pt(13.6, 3.4, -90));
    b.goTo('orilla', pt(10, 3.4, -96.5));
    b.goTo('contrapesos', pt(4, 5, -102));
  },
  /** Los dos que no son. */
  falsos(b) {
    b.goTo('oeste', pt(-4.2, 1.2, -76));
    b.goTo('impostor', pt(-14, 1.8, -81));
    b.goTo('vuelve', pt(-9.4, 1.8, -78));
    b.goTo('de vuelta', pt(-2, 1.2, -75));
    b.goTo('este', pt(4.2, 1.2, -76));
    b.goTo('tejado bueno', pt(11, 1.8, -80));
    b.goTo('sube', pt(13.6, 1.8, -84));
    b.goTo('tejado alto', pt(13.6, 3.4, -91));
    b.goTo('orilla este', pt(18.2, 3.4, -94));
    b.goTo('impostora', pt(28, 3.8, -97));
    b.goTo('vuelve', pt(23.8, 3.8, -95));
    b.goTo('de vuelta', pt(16, 3.4, -94));
    b.goTo('orilla', pt(10, 3.4, -96.5));
    b.goTo('contrapesos', pt(4, 5, -102));
  },
  contrapesos(b) {
    b.goTo('ante la gatera', pt(3.4, 5, -106.5));
    send(b, 'contrapeso1');
    b.goTo('orilla', pt(2, 5, -108.4));
    b.d.run(20);
    b.goTo('tablón', pt(2, 5, -121.8));
    b.goTo('lavadero', pt(2, 5, -127), 2);
    if (!b.run.progress.cleared.includes('lavadero')) {
      b.d.until(() => b.d.sim.hostiles > 0);
      b.fight();
    }
    b.goTo('la segunda', pt(3, 5, -134));
    send(b, 'contrapeso2');
    b.goTo('orilla', pt(2, 5, -137));
    b.d.run(20);
    b.goTo('isla', pt(2, 5.6, -150));
  },
  toldos(b) {
    b.goTo('ante los toldos', pt(2.4, 5.6, -150.6));
    send(b, 'toldos');
    b.goTo('orilla', pt(4.6, 5.6, -152.6), 1);
    b.goTo('toldo 1', pt(7.2, 7.5, -155.6), 1);
    b.goTo('toldo 2', pt(7.2, 9.3, -159.8), 1);
    b.goTo('toldo 3', pt(7.2, 11.1, -163.8), 1);
    b.goTo('mercado', pt(4, 12.6, -167.4), 1.6);
  },
  mercado(b) {
    b.goTo('dentro', pt(0, 12.6, -172), 2);
    b.d.until(() => b.d.sim.hostiles > 0);
    b.fight();
    b.d.run(60);
    b.goTo('verja', pt(0, 12.6, -183));
    b.goTo('tras la verja', pt(0, 12.6, -190));
  },
  palacio(b) {
    b.goTo('orilla', pt(0, 12.6, -195));
    b.hook(pt(0, 21.5, -205));
    b.drift('tejado del palacio', pt(0, 16, -213));
    b.goTo('portón', pt(2, 16, -217.5));
    send(b, 'porton', 'heavy');
    b.d.run(50);
  },
  jefa(b) {
    b.goTo('umbral', pt(0, 16, -220.5));
    b.goTo('dentro', pt(0, 16, -231), 2);
    b.d.until(() => b.run.boss.stage === 'duelo', 600);
    duel(b);
    b.d.until(() => b.run.progress.done, 1200);
  },
};
export const ORDER = ['gateras', 'palomar', 'tejados', 'contrapesos', 'toldos', 'mercado', 'palacio', 'jefa'] as const;

/** Cuando hay una torre lista y ella está lejos, va a por el ovillo; si no, pelea. */
function duel(b: Pilot): void {
  const { d, p } = b;
  const { boss } = b.run;
  const t0 = d.sim.tick;
  const h0 = d.count('playerHit');
  while (boss.stage !== 'remate' && boss.stage !== 'vencido') {
    if (d.sim.tick - t0 > 60 * 600) throw new Error(`duelo sin final: ${boss.stage}, fase ${boss.phase}, vida ${boss.enemy?.hp}`);
    const e = boss.enemy!;
    if (boss.stage === 'duelo' && p.alive && b.skill !== 'machaca' && e.state === 'acoso') {
      const ready = b.run.gateras.filter((g) => g.def.drop && !g.body.immune).sort((x, y) => distXZ(x.def, p.pos) - distXZ(y.def, p.pos))[0];
      if (ready && distXZ(ready.def, p.pos) < 9 && distXZ(e.pos, p.pos) > 5) {
        if (p.weapon !== 'trigo') d.tick('swap');
        for (let n = 0; n < 150 && !ready.body.immune && p.alive && boss.stage === 'duelo'; n++) {
          const y = yawTo(p.pos, ready.def);
          const far = distXZ(ready.def, p.pos);
          d.camYaw = y;
          d.move = far > 3.2 ? { x: Math.sin(y), z: Math.cos(y) } : { x: 0, z: 0 };
          d.tick(...(far < 3.6 && n % 14 === 0 ? (['light'] as const) : []));
        }
        continue;
      }
    }
    b.beat();
  }
  b.fights.push({ id: 'marquesa', seconds: Math.round((d.sim.tick - t0) / 60), hits: d.count('playerHit') - h0 });
}

export const AT_BOSS: Partial<Progress> = { checkpoint: 'antesala', cleared: ['palomar', 'mercado'], rung: ['postigo', 'tabla', 'porton'] };
