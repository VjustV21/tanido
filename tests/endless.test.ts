import { describe, expect, it } from 'vitest';
import { CHARACTER_IDS } from '../src/sim/characters';
import { BOONS, BOON_IDS, boonOf, boonText, poolFor, topOf } from '../src/sim/endless/boons';
import { ARENA_IDS, BOSS, FORMATIONS, RUN, arenaOf } from '../src/sim/endless/data';
import { ALL_BOSSES, newRun, planWave } from '../src/sim/endless/run';
import { MODIFIERS, MODIFIER_IDS, TRABA, worthOf, type ModifierId } from '../src/sim/endless/modifiers';
import { resolveIncoming } from '../src/sim/combat/defense';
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

describe('trabas', () => {
  /** Mata al primer Mudo al lado de quien juega y deja pasar un segundo largo. */
  const bury = async (mods: ModifierId[], o = {}) => {
    const { d, run } = await start({ mods, ...o });
    d.run(200);
    run.phase = 'fin';
    const [e] = d.sim.enemies;
    for (const x of d.sim.enemies) if (x !== e) x.alive && x.die(0);
    run.fuses.length = 0;
    e!.pos.x = d.sim.player.pos.x + 1;
    e!.pos.y = d.sim.player.pos.y;
    e!.pos.z = d.sim.player.pos.z;
    d.log.length = 0;
    e!.die(0);
    d.run(75);
    return { d, run };
  };
  it('son diez, se suman y cada una sube los puntos', async () => {
    expect(MODIFIER_IDS).toHaveLength(10);
    for (const id of MODIFIER_IDS) expect(MODIFIERS[id].worth, id).toBeGreaterThan(0);
    const { run } = await start({ mods: MODIFIER_IDS });
    expect(run.tally.factor).toBeCloseTo(worthOf(MODIFIER_IDS));
    expect(worthOf([])).toBe(1);
  });
  it('Traca avisa 360 ms antes, y duele a quien se queda; a quien se aparta, no', async () => {
    const { d } = await bury(['traca']);
    const [glint, shock] = [d.log.findIndex((e) => e.type === 'glint' && e.enemyId === -1), d.log.findIndex((e) => e.type === 'shock')];
    expect(glint).toBeGreaterThanOrEqual(0);
    expect(shock).toBeGreaterThan(glint);
    expect(d.sim.player.hp).toBeLessThan(100);
    expect((await bury([])).d.sim.player.hp).toBe(100);
  });
  it('En ayunas no cura nada, ni salen las mejoras que solo curan', async () => {
    const { d, run } = await start({ mods: ['ayuno'], hp: 40 });
    beat(d);
    d.sim.player.heal(20);
    expect(d.sim.player.hp).toBe(40);
    expect(run.offer).not.toContain('sed');
  });
  it('Suelo tibio deja charco; Sin remate no carga; De vidrio duele más; Cera vieja aguanta más', async () => {
    expect((await bury(['tibio'])).d.sim.wax.pools.length).toBeGreaterThan(0);
    const { d } = await start({ mods: ['remate'] });
    d.sim.repique.gain(0.5);
    expect(d.sim.repique.charge).toBe(0);
    const [plain, glass, old] = [await start(), await start({ mods: ['vidrio'] }), await start({ mods: ['cera'] })];
    expect(glass.d.sim.difficulty.enemyDamage).toBeCloseTo(plain.d.sim.difficulty.enemyDamage * TRABA.vidrio.hurts);
    expect(glass.run.kit.force).toBe(TRABA.vidrio.deals);
    expect(old.run.toughen(ENEMIES.celador).hp).toBeGreaterThan(plain.run.toughen(ENEMIES.celador).hp * 1.3);
  });
  it('Aforo completo trae más y escolta a los jefes; Baraja corta da carta una oleada sí y otra no', async () => {
    const total = (w: number, crowd: boolean): number => planWave(4, w, crowd).squads.flatMap((s) => Object.values(s)).reduce((a, b) => a + b, 0);
    for (const w of [1, 7, 13, 5]) expect(total(w, true), `oleada ${w}`).toBeGreaterThan(total(w, false));
    const { d, run } = await start({ mods: ['baraja'] });
    beat(d);
    d.run(120);
    expect(run.phase).not.toBe('elige');
    for (let i = 0; i < 900 && run.state.wave < 2; i++) d.tick();
    beat(d);
    d.run(120);
    expect([run.state.wave, run.phase]).toEqual([2, 'elige']);
  });
  it('Oído corto estrecha la parada, sin quitarla', () => {
    const at = (t: number, keen?: number) => resolveIncoming({ dodgeT: null, parryT: t, invuln: 0 }, true, keen);
    expect([at(4, TRABA.oido.window), at(7, TRABA.oido.window), at(7)]).toEqual(['parada', 'golpe', 'parada']);
  });
  it('todas a la vez: se juega, y con la misma semilla sale lo mismo', async () => {
    const one = async () => {
      const { d } = await start({ mods: MODIFIER_IDS });
      d.run(1500);
      return [d.sim.player.hp, d.sim.enemies.length, d.sim.endless!.state.wave];
    };
    expect(await one()).toEqual(await one());
  }, 20000);
});

describe('contrarreloj', () => {
  it('todos los jefes, sin cartas; acaba al vencer al último y cuenta solo la pelea', async () => {
    const d = new Driver(await Simulation.create(ARENAS.brocal, 5, 'tanedora', undefined, newRun('jefes', 5, 'normal')));
    const run = d.sim.endless!;
    const met = new Set<string>();
    for (let i = 0; i < 4000 && run.phase !== 'fin'; i++) {
      for (const e of d.sim.enemies) if (e.alive) met.add(e.def.id), e.die(0);
      d.tick();
    }
    expect([...met].sort()).toEqual([...ALL_BOSSES].sort());
    expect([run.won, run.cleared, d.count('boonOffer')]).toEqual([true, ALL_BOSSES.length, 0]);
    expect(run.state.time).toBeLessThan(d.sim.tick);
  });
});
