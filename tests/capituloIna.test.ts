import { describe, expect, it } from 'vitest';
import { distXZ, v3 } from '../src/core/math';
import { ticks } from '../src/core/time';
import { FEINT, copyOf } from '../src/sim/chapters/ronda';
import { ENEMIES, glintAt } from '../src/sim/enemies/defs';
import type { Enemy } from '../src/sim/enemies/enemy';
import { DUELS } from '../src/sim/level/ronda';
import { Driver } from './helpers';
import type { Pilot, Skill } from './pilot';
import { AT_BOSS, LEGS, ORDER, duelista, night } from './pilotRonda';

const temple = (b: Pilot, what: string): number => b.d.log.filter((e) => e.type === 'temple' && e.what === what).length;
/** Delante del Sereno, ya despierto. */
const meet = async (): Promise<{ b: Pilot; r: Enemy }> => {
  const b = await duelista(7);
  b.goTo('calle', v3(0, 4, -13.4));
  b.d.until(() => !!night(b).rival, 240);
  return { b, r: night(b).rival! };
};
const near = (b: Pilot, r: Enemy, d: number): void => {
  Object.assign(b.p.pos, { x: r.pos.x, y: r.pos.y, z: r.pos.z + d });
  b.p.body.teleport(b.p.pos);
  b.p.yaw = b.d.camYaw = Math.PI;
};

describe('«La última ronda»', () => {
  it.each<[number, Skill, readonly string[]]>([
    [7, 'sabe', ORDER], [21, 'novato', ORDER], [3, 'sabe', ['calle', 'azotea', 'hotel', 'casino', 'canal', 'jefe']],
  ])('se puede terminar en cualquier orden (semilla %i, %s)', async (seed, skill, order) => {
    const b = await duelista(seed, undefined, skill);
    for (const n of order) LEGS[n]!(b);
    console.info(JSON.stringify([Math.round(b.d.sim.tick / 60), b.fights, b.run.progress.deaths]));
    expect(b.run.progress.done).toBe(true);
    expect(b.fell).toEqual([]);
    expect([...b.run.progress.cleared].sort()).toEqual([...DUELS].sort());
    const said = b.d.log.flatMap((e) => (e.type === 'talk' ? [e.id] : []));
    expect(said).toEqual(expect.arrayContaining(['inicio', 'sereno', 'serenoFin', 'canal', 'casino', 'hotel', 'azotea', 'entrada', 'cuatro', 'rendido', 'final']));
    // El reloj da una hora por duelo.
    expect(b.d.log.flatMap((e) => (e.type === 'temple' && e.what === 'hora' ? [e.n] : []))).toEqual([1, 2, 3, 4, 5]);
  }, 90000);

  it('esperar llena el temple; pegar en la guardia lo gasta', async () => {
    const { b, r } = await meet();
    r.duel!.hasten(9999, null);
    b.d.until(() => night(b).temple >= 1, 400);
    expect(temple(b, 'lleno')).toBeGreaterThan(0);
    near(b, r, 1.7);
    b.d.tick('light');
    b.d.run(24);
    expect(night(b).temple).toBeLessThan(0.9);
    expect(temple(b, 'prisa')).toBe(1);
  });
  it('si falla ante alguien con temple, queda abierto, y la respuesta duele', async () => {
    const { b, r } = await meet();
    night(b).temple = 1;
    near(b, r, 4.2);
    r.duel!.hasten(1, 'pertiga');
    b.d.until(() => r.state === 'ataque', 60);
    // Se aparta: el golpe da en el suelo.
    b.d.run(ticks(1100));
    Object.assign(b.p.pos, { x: r.pos.x + 3.4 });
    b.p.body.teleport(b.p.pos);
    b.d.until(() => night(b).ready || r.state !== 'ataque', 300);
    expect(night(b).ready).toBe(true);
    expect(r.state).toBe('aturdido');
    const hp = r.hp;
    near(b, r, 1.6);
    b.d.tick('light');
    b.d.run(20);
    expect(temple(b, 'respuesta')).toBe(1);
    expect(hp - r.hp).toBeGreaterThan(r.def.hp * 0.09);
    expect(night(b).temple).toBeLessThan(0.5);
  });
  it('la Sombra miente con el cuerpo, nunca con el destello', () => {
    const lie = ENEMIES.sombra.attacks.find((a) => a.id === 'amago')!;
    expect(FEINT).toBeLessThan(ticks(glintAt(lie, 0)));
  });
  it('tirar de la cuerda no trae a nadie, pero no se pierde', async () => {
    const { b } = await meet();
    b.d.sim.repique.charge = 1;
    b.p.hp = 40;
    b.d.tick('burst');
    b.d.run(3);
    expect(b.d.sim.oni.on).toBe(false);
    expect(b.p.hp).toBeGreaterThan(60);
    expect(b.d.sim.repique.charge).toBeLessThan(0.1);
    expect(temple(b, 'nadie')).toBe(1);
  });
  it('el Oni no baja a la plaza hasta que dan las doce', async () => {
    const b = await duelista(7, { checkpoint: 'plaza', cleared: DUELS.slice(0, 4) });
    b.goTo('centro', v3(0, 4, -62));
    b.d.run(120);
    expect(b.run.boss.stage).toBe('dormido');
    b.run.progress.cleared.push(DUELS[4]);
    b.d.until(() => b.run.boss.stage === 'duelo', 900);
  });
  it('copia lo que hace Ina: con dos brazos y con cuatro', () => {
    expect([copyOf('k2', 1), copyOf('k2', 2)]).toEqual(['tres', 'cinco']);
    expect([copyOf('kh1', 1), copyOf('kh1', 2)]).toEqual(['linea', 'doslineas']);
    expect([copyOf('r2', 1), copyOf('rfan', 2)]).toEqual(['tiro', 'abanico']);
    expect([copyOf('ka1', 1), copyOf('kplunge', 2)]).toEqual(['caida', 'tormenta']);
    const has = new Set(ENEMIES.oni.attacks.map((a) => a.id));
    for (const a of ['k1', 'kh1', 'r1', 'ka1']) for (const f of [1, 2]) expect(has.has(copyOf(a, f)!)).toBe(true);
  });
  it('perder un duelo repite solo ese', async () => {
    const b = await duelista(7, { checkpoint: 'canal', cleared: ['sereno'] });
    Object.assign(b.p.pos, { x: -41, y: 4.65, z: -62 });
    b.p.body.teleport(b.p.pos);
    b.d.until(() => b.run.fight?.def.id === 'canal' && !!night(b).rival, 200);
    b.p.hp = 1;
    b.p.receive(night(b).rival!, 50, 3, false);
    b.d.until(() => b.run.progress.deaths === 1 && b.p.alive && b.run.fight?.def.id === 'canal' && night(b).rival?.hp === ENEMIES.esgrimista.hp, 900);
    expect(distXZ(b.p.pos, v3(-41, 4.6, -62))).toBeLessThan(3);
    expect(b.run.progress.cleared).toEqual(['sereno']);
  });
  it('se guarda en la plaza y el jefe está listo', async () => {
    const b = await duelista(5, AT_BOSS);
    LEGS['jefe']!(b);
    expect(b.run.progress.done).toBe(true);
  }, 60000);
  it('«A cuatro manos» solo sale si se ha ganado', async () => {
    for (const won of [false, true]) {
      const d = await Driver.create(undefined, 7, 'ina');
      if (won) d.sim.learned.add('cuatro');
      if (d.sim.player.weapon !== 'penultima') d.tick('swap');
      d.run(30);
      d.tick('dodge');
      d.run(14);
      d.tick('heavy');
      let out = false;
      for (let i = 0; i < 30; i++) {
        d.tick();
        out ||= d.sim.player.attack?.id === 'kcuatro';
      }
      expect(out, String(won)).toBe(won);
    }
  });
});
