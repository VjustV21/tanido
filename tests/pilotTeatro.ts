import { distXZ, yawTo, type Vec3 } from '../src/core/math';
import type { CueState, TeatroRun } from '../src/sim/chapters/teatro';
import type { Difficulty } from '../src/sim/combat/damage';
import { TEATRO } from '../src/sim/level/teatro';
import type { Progress } from '../src/sim/level/types';
import { newProgress } from '../src/sim/region';
import { Simulation } from '../src/sim/sim';
import { Driver } from './helpers';
import { Pilot, type Skill } from './pilot';

const pt = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
export async function solista(seed = 7, progress?: Partial<Progress>, skill: Skill = 'sabe', difficulty: Difficulty = 'normal'): Promise<Pilot> {
  const d = new Driver(await Simulation.create(TEATRO, seed, 'yugen', { ...newProgress(TEATRO.region!), ...progress }));
  d.sim.setDifficulty(difficulty);
  d.run(5);
  return new Pilot(d, skill);
}
const hall = (b: Pilot): TeatroRun => b.run.own as TeatroRun;
export const cue = (b: Pilot, id: string): CueState => hall(b).cues.find((c) => c.def.id === id)!;

/** Encara algo del teatro y le toca su nota hasta que despierte. */
export function play(b: Pilot, id: string): void {
  const { d, p } = b;
  const s = cue(b, id);
  d.move = { x: 0, z: 0 };
  d.release('heavy');
  if (p.weapon !== 'vigilia') d.tick('swap');
  d.until(() => p.state === 'suelo', 200);
  const fresh = (): boolean => d.log.slice(from).some((e) => e.type === 'cue' && e.id === id && e.what === 'despierta');
  const from = d.log.length;
  for (let n = 0; n < 900 && !fresh(); n++) {
    const y = yawTo(p.pos, s.def);
    const far = distXZ(p.pos, s.def);
    const want = s.def.voice === 'grave' ? 3 : 7;
    d.camYaw = y;
    d.move = far > want || n < 6 ? { x: Math.sin(y) * 0.5, z: Math.cos(y) * 0.5 } : { x: 0, z: 0 };
    if (s.def.voice === 'larga') {
      if (n > 6 && far <= want) d.hold('heavy');
      d.tick(...(n > 6 && far <= want && p.state === 'suelo' ? (['heavy'] as const) : []));
    } else d.tick(...(n > 6 && far <= want + 0.5 && n % 45 === 10 ? ([s.def.voice === 'grave' ? 'heavy' : 'light'] as const) : []));
  }
  d.release('heavy');
  d.move = { x: 0, z: 0 };
  if (!fresh()) throw new Error(`no despierta ${id} desde ${JSON.stringify(p.pos)}: ${s.k}`);
  d.until(() => p.state === 'suelo', 200);
}
const clear = (b: Pilot, id: string): void => {
  if (b.run.progress.cleared.includes(id)) return;
  b.d.until(() => b.d.sim.hostiles > 0);
  b.fight();
};

export const LEGS: Record<string, (b: Pilot) => void> = {
  vestibulo(b) {
    b.goTo('vestíbulo', pt(0, 6, -10));
    play(b, 'lampara1');
    play(b, 'lampara2');
    b.d.run(90);
    b.goTo('sala de ensayo', pt(0, 6, -21.5));
  },
  ensayo(b) {
    b.goTo('centro', pt(0, 6, -26), 1.6);
    clear(b, 'ensayo');
    b.goTo('timbal', pt(1.6, 6, -37.4));
    play(b, 'timbal1');
    b.goTo('tarima 1', pt(-4.6, 8.7, -40.6), 1);
    b.goTo('tarima 2', pt(0.6, 11.4, -43.4), 1);
    b.goTo('palco', pt(0, 14, -50));
  },
  telar(b) {
    b.goTo('pasarela', pt(0, 14, -57));
    play(b, 'tubo1');
    b.d.run(50);
    b.goTo('nube', pt(0, 14, -66), 1);
    b.goTo('pasarela larga', pt(0, 14, -73.4), 1.4);
    clear(b, 'telar');
    b.goTo('junto al timbal', pt(2.6, 14, -80));
    play(b, 'timbal2');
    b.d.run(40);
    b.goTo('tarima', pt(0, 14, -88.4), 1);
    b.goTo('islote', pt(0.6, 14, -95));
    play(b, 'tubo2');
    b.d.run(50);
    b.goTo('otra nube', pt(0, 14, -103), 1);
    b.goTo('orilla', pt(0, 12, -110));
  },
  mar(b) {
    b.goTo('ola 1', pt(0, 10.8, -115.6), 0.9);
    b.goTo('islote 1', pt(-4.6, 10.4, -121), 1);
    play(b, 'caracola1');
    b.d.run(50);
    b.goTo('ola 2', pt(0.4, 10.8, -125.6), 0.9);
    b.goTo('islote 2', pt(4.6, 10.4, -130.4), 1);
    play(b, 'caracola2');
    b.d.run(50);
    b.goTo('ola 3', pt(0.4, 10.8, -136), 0.9);
    b.goTo('islote 3', pt(-3.6, 10.4, -141), 1);
    play(b, 'luna');
    b.d.run(20);
    b.goTo('reflejo', pt(-1.6, 10.3, -147), 1);
    b.goTo('tercer acto', pt(0, 10, -154.4));
  },
  bosque(b) {
    b.goTo('claro', pt(0, 10, -160), 1.6);
    clear(b, 'bosque');
    b.goTo('las tres voces', pt(-2, 10, -177));
    for (const id of ['llave1', 'llave3', 'llave2']) play(b, id);
    b.d.run(100);
    b.goTo('camerino', pt(0, 10, -188.6));
  },
  jefe(b) {
    b.goTo('telón', pt(0, 10, -196));
    b.goTo('escenario', pt(0, 10, -203), 2);
    b.d.until(() => b.run.boss.stage === 'duelo', 600);
    duel(b);
    b.d.until(() => b.run.progress.done, 1500);
  },
};
export const ORDER = ['vestibulo', 'ensayo', 'telar', 'mar', 'bosque', 'jefe'] as const;

/** Pelea como siempre; si le quitan el sonido, de vez en cuando se lo quita con la nota larga. */
function duel(b: Pilot): void {
  const { d, p } = b;
  const { boss } = b.run;
  const t0 = d.sim.tick;
  const h0 = d.count('playerHit');
  let since = 0;
  while (boss.stage !== 'remate' && boss.stage !== 'vencido') {
    if (d.sim.tick - t0 > 60 * 600) throw new Error(`duelo sin final: ${boss.stage}, fase ${boss.phase}, vida ${boss.enemy?.hp}`);
    const e = boss.enemy;
    since = hall(b).hushed ? since + 1 : 0;
    if (boss.stage === 'duelo' && p.alive && e && since > 420 && b.skill === 'sabe' && p.state === 'suelo' && distXZ(p.pos, e.pos) < 9) {
      if (p.weapon !== 'vigilia') d.tick('swap');
      d.camYaw = yawTo(p.pos, e.pos);
      d.move = { x: 0, z: 0 };
      d.hold('heavy');
      d.tick('heavy');
      for (let n = 0; n < 130 && p.alive && (n < 4 || p.attack); n++) d.tick();
      d.release('heavy');
      since = 200;
      continue;
    }
    b.beat();
  }
  b.fights.push({ id: 'director', seconds: Math.round((d.sim.tick - t0) / 60), hits: d.count('playerHit') - h0 });
}
export const AT_BOSS: Partial<Progress> = { checkpoint: 'camerino', cleared: ['ensayo', 'telar', 'bosque'], rung: ['lampara1', 'lampara2', 'llave1', 'llave2', 'llave3'] };
