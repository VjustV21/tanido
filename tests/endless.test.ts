import { describe, expect, it } from 'vitest';
import { CHARACTER_IDS } from '../src/sim/characters';
import { BOONS, BOON_IDS, boonOf, boonText, poolFor, topOf } from '../src/sim/endless/boons';
import { ARENA_IDS, BOSS, FORMATIONS, RUN, arenaOf } from '../src/sim/endless/data';
import { ALL_BOSSES, newRun, planWave } from '../src/sim/endless/run';
import { ENEMIES } from '../src/sim/enemies/defs';
import { ARENAS } from '../src/sim/level/arenas';
import { LEVELS, isArena, isRegion } from '../src/sim/level';
import { Simulation } from '../src/sim/sim';
import { Driver } from './helpers';

const start = async (o = {}, who: (typeof CHARACTER_IDS)[number] = 'tanedora') => {
  const d = new Driver(await Simulation.create(ARENAS.brocal, 5, who, undefined, { ...newRun('oleadas', 5, 'normal'), ...o }));
  return { d, run: d.sim.endless! };
};
/** Vence la oleada en curso sin pelearla. */
const beat = (d: Driver, max = 900): void => {
  const run = d.sim.endless!;
  const { wave } = run.state;
  for (let i = 0; i < max && !(run.state.wave > wave && run.phase !== 'pelea'); i++) {
    for (const e of d.sim.enemies) if (e.alive) e.die(0);
    d.tick();
  }
};

describe('Sin Campana: datos', () => {
  it('hay 30 mejoras de partida: 15 para cualquiera y 3 por personaje', () => {
    const base = BOON_IDS.filter((id) => !boonOf(id).shop);
    expect(base).toHaveLength(30);
    expect(base.filter((id) => !boonOf(id).who)).toHaveLength(15);
    for (const who of CHARACTER_IDS) expect(base.filter((id) => boonOf(id).who === who), who).toHaveLength(3);
  });
  it('cada mejora explica lo que hace, con sus valores puestos, y subir de nivel cambia algo', () => {
    for (const id of BOON_IDS) {
      const texts = Array.from({ length: topOf(id) }, (_, i) => boonText(id, i + 1));
      for (const t of texts) expect(t, id).not.toMatch(/[{}]|undefined|NaN/);
      expect(new Set(texts).size, id).toBe(texts.length);
    }
    expect(new Set(BOON_IDS.map((id) => BOONS[id].name)).size).toBe(BOON_IDS.length);
  });
  it('las de otro personaje y las que no se han comprado no salen', () => {
    for (const who of CHARACTER_IDS) {
      const pool = poolFor(who, []);
      expect(pool).toHaveLength(18);
      expect(pool.every((id) => !boonOf(id).shop && (!boonOf(id).who || boonOf(id).who === who))).toBe(true);
      expect(poolFor(who, ['vuelta'])).toContain('vuelta');
    }
  });
  it('un jefe cada cinco oleadas y otra arena cada diez', () => {
    for (let w = 1; w <= 60; w++) expect(planWave(9, w).boss !== null, `oleada ${w}`).toBe(w % 5 === 0);
    expect([1, 10, 11, 20, 21, 31, 41].map(arenaOf)).toEqual(['brocal', 'brocal', 'aljibe', 'aljibe', 'cereria', 'corona', 'brocal']);
    expect(ALL_BOSSES).toEqual(expect.arrayContaining([...BOSS.order]));
  });
  it('aprieta por la mezcla: cada vez más clases de Mudo y más formaciones a la vez', () => {
    const kinds = (w: number): number => {
      const seen = new Set<string>();
      for (let s = 1; s <= 12; s++) for (const q of planWave(s, w).squads) for (const k of Object.keys(q)) seen.add(k);
      return seen.size;
    };
    expect(kinds(1)).toBe(1);
    expect(kinds(4)).toBeGreaterThan(kinds(1));
    expect(kinds(12)).toBe(5);
    expect([1, 6, 13].map((w) => planWave(3, w).names.length)).toEqual([1, 2, 3]);
    for (const f of FORMATIONS) expect(planWave(77, f.from).names.length).toBeGreaterThan(0);
    for (let w = 1; w <= 40; w++) for (const q of planWave(4, w).squads) expect(Object.values(q).reduce((a, n) => a + n, 0)).toBeLessThanOrEqual(RUN.batch);
  });
  it('la misma semilla trae la misma partida', () => {
    for (let w = 1; w < 30; w++) expect(planWave(21, w)).toEqual(planWave(21, w));
  });
  it('las arenas son niveles, pero no regiones: la historia no las ve', () => {
    for (const id of ARENA_IDS) {
      expect(isArena(id) && !isRegion(id) && LEVELS[id].solids.length > 1).toBe(true);
      expect(LEVELS[id].residents).toEqual([]);
    }
  });
});

describe('Sin Campana: la marcha', () => {
  it('tras cada oleada ofrece tres mejoras distintas, y la elegida se queda', async () => {
    const { d, run } = await start();
    beat(d);
    d.run(80);
    expect(run.phase).toBe('elige');
    expect(new Set(run.offer).size).toBe(3);
    const [, id] = run.offer;
    run.choose(1);
    d.run(2);
    expect(run.state.boons).toEqual({ [id!]: 1 });
    expect(d.count('boon')).toBe(1);
    expect(run.phase).toBe('calma');
  });
  it('a la oleada diez le sigue otra arena, con la vida, las mejoras y la carga puestas', async () => {
    const { d, run } = await start({ wave: 9, boons: { filo: 2 } });
    beat(d);
    d.sim.player.hp = 41;
    d.run(80);
    run.choose(0);
    d.run(3);
    expect(run.phase).toBe('mudanza');
    expect(d.sim.enemies.filter((e) => e.alive)).toHaveLength(0);
    const next = await Simulation.create(ARENAS.aljibe, 6, 'tanedora', undefined, run.carry());
    expect(next.player.hp).toBe(41);
    expect(next.endless!.state).toMatchObject({ wave: 10, boons: run.state.boons });
  });
  it('caer termina la partida: no se reaparece, y cuenta las oleadas vencidas', async () => {
    const { d, run } = await start({ wave: 6 });
    d.run(200);
    expect(run.phase).toBe('pelea');
    d.sim.player.hp = 0.5;
    for (let i = 0; i < 2400 && run.phase !== 'fin'; i++) d.tick();
    expect(run.phase).toBe('fin');
    expect(run.cleared).toBe(6);
    expect(d.count('endlessOver')).toBe(1);
  });
  it('la dificultad queda fijada al empezar', async () => {
    const { d } = await start();
    const before = d.sim.difficulty;
    d.sim.setDifficulty('historia');
    expect(d.sim.difficulty).toBe(before);
  });
  it('el contrarreloj saca a todos los jefes, sin mejoras, y termina ganado', async () => {
    const { d, run } = await start({ mode: 'jefes' });
    for (const boss of ALL_BOSSES) {
      for (let i = 0; i < 900 && !run.boss; i++) d.tick();
      expect(run.boss!.def.id).toBe(boss);
      expect(run.boss!.def.hp).toBeLessThan(ENEMIES[boss].hp);
      for (let i = 0; i < 300 && run.boss; i++) {
        run.boss.hp = 0;
        run.boss.die(0);
        d.tick();
      }
    }
    for (let i = 0; i < 300 && run.phase !== 'fin'; i++) d.tick();
    expect(d.log.find((e) => e.type === 'endlessOver')).toMatchObject({ won: true });
    expect(d.count('boonOffer')).toBe(0);
  });
  it('fuera del modo no hay rastro de él', async () => {
    const d = await Driver.create();
    expect(d.sim.endless).toBeNull();
    expect(d.sim.repique.gift).toBe(1);
  });
});

describe('la definitiva de maestro', () => {
  /** Suelta la definitiva entre seis Mudos y dice qué ha pasado hasta que se apaga. */
  const ultimate = async (who: (typeof CHARACTER_IDS)[number], encore: boolean) => {
    const { d, run } = await start({ encore }, who);
    run.phase = 'fin';
    d.sim.debug.invincible = true;
    d.sim.summon({ celador: 6 });
    d.run(150);
    d.sim.repique.charge = who === 'tanedora' || who === 'pano' ? 0.4 : 1;
    d.log.length = 0;
    d.tick('burst');
    d.run(who === 'mario' ? 260 : who === 'yugen' ? 170 : 900);
    const buried = d.log.filter((e) => e.type === 'buried' && e.on).length;
    const shocks = d.log.filter((e) => e.type === 'shock' && e.power === 'devastador').length;
    return { burps: d.count('burp'), seals: d.count('seal'), shocks, buried };
  };
  it('la Tañedora cierra el Repique con otra onda', async () => {
    expect((await ultimate('tanedora', false)).shocks).toBe(0);
    expect((await ultimate('tanedora', true)).shocks).toBe(1);
  });
  it('las notas de Yugen dejan más sellos', async () => {
    expect((await ultimate('yugen', true)).seals).toBeGreaterThan((await ultimate('yugen', false)).seals);
  });
  it('Mario repite una vez, y solo una', async () => {
    expect((await ultimate('mario', false)).burps).toBe(1);
    expect((await ultimate('mario', true)).burps).toBe(2);
  });
  it('el oso de Pano se va hundiendo el suelo', async () => {
    expect((await ultimate('pano', true)).shocks).toBe(1);
  });
  it('el final de Ina llega dos veces', async () => {
    const [plain, twice] = [await ultimate('ina', false), await ultimate('ina', true)];
    expect(twice.shocks).toBe(plain.shocks + 1);
  });
});
