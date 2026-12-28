import { describe, expect, it } from 'vitest';
import { distXZ } from '../src/core/math';
import { ticks } from '../src/core/time';
import { attackById } from '../src/sim/combat/arsenal';
import { FRENETISMO, oniFinale } from '../src/sim/combat/frenetismo';
import { CHARACTERS } from '../src/sim/characters';
import type { SimEvent } from '../src/sim/events';
import type { EnemyId } from '../src/sim/enemies/defs';
import { Driver, FLAT } from './helpers';

const { wake, ms, blades, guns, finale, haste } = FRENETISMO;

async function frenzy(charge = 1, dist = 2, kind: EnemyId = 'pabilo') {
  const d = await Driver.create(FLAT, 7, 'ina');
  d.sim.debug.freezeAi = true;
  const e = d.enemy(kind, 0, dist);
  d.run(50);
  e.hp = 9999;
  d.sim.repique.charge = charge;
  const p = d.sim.player;
  const of = <T extends SimEvent['type']>(t: T) => d.log.filter((x) => x.type === t) as unknown as Extract<SimEvent, { type: T }>[];
  const open = (): void => {
    d.tick('burst');
    d.until(() => d.sim.oni.on, 90);
  };
  return { d, e, p, of, open };
}

describe('Frenetismo', () => {
  it('tarda un segundo en salir, y en ese segundo nada toca a Ina', async () => {
    const { d, e, p } = await frenzy();
    d.tick('burst');
    expect(p.state).toBe('frenetismo');
    let n = 1;
    while (p.state === 'frenetismo') {
      p.receive(e, 30, 5, false, 0);
      d.tick();
      n++;
    }
    expect(n).toBe(ticks(wake));
    expect(p.hp).toBe(p.maxHp);
    expect(d.sim.oni.on).toBe(true);
    expect(d.sim.repique.active).toBe(false);
  });

  it('dura diez segundos lleno y en proporción si no; el medidor es el reloj', async () => {
    for (const k of [1, 0.5]) {
      const { d, open, p } = await frenzy(k, 30);
      open();
      const n = d.until(() => p.state === 'final', 700);
      expect(Math.abs(n - ticks(ms) * k)).toBeLessThanOrEqual(2);
      expect(d.sim.repique.charge).toBe(0);
    }
  });

  it('cada corte se repite 0,15 s después con el 40 % del daño', async () => {
    const { d, e, p, of, open } = await frenzy();
    open();
    e.pos.z = p.pos.z + 2;
    // Sin revólveres de por medio, para ver solo las katanas.
    d.log.length = 0;
    d.tick('light');
    d.until(() => of('oniCut').length === 1, 60);
    const mine = of('hit').find((h) => h.attack === 'k1')!;
    const rest = of('hit').filter((h) => !h.attack && h.damage === Math.round(mine.damage * blades.share));
    expect(rest).toHaveLength(1);
    const again = await frenzy();
    again.open();
    again.d.tick('light');
    const hit = again.d.until(() => again.of('hit').some((h) => h.attack === 'k1'), 40);
    const cut = again.d.until(() => again.of('oniCut').length > 0, 40);
    expect(hit).toBeGreaterThan(0);
    // El golpe se detiene un instante; el retardo se cuenta desde que sigue.
    expect(cut).toBe(ticks(blades.delay) + ticks(attackById('k1').hits[0]!.hitstop));
  });

  it('los revólveres disparan solos al más cercano cada 0,4 s, por turnos, y dejan ecos', async () => {
    const { d, e, p, of, open } = await frenzy(1, 6);
    const far = d.enemy('pabilo', 0, 12);
    open();
    d.run(ticks(guns.every) * 6 + 12);
    const shots = of('oniShot');
    expect(shots).toHaveLength(6);
    expect(new Set(shots.map((s) => s.side)).size).toBe(2);
    expect(shots[0]!.side).not.toBe(shots[1]!.side);
    expect(e.seals).toBe(6);
    expect(far.seals).toBe(0);
    expect(p.ammo).toBe(6);
  });
  it('sin nadie a tiro, o con un muro delante, no gastan pólvora', async () => {
    const { d, of, open } = await frenzy(1, 25);
    open();
    d.run(80);
    expect(of('oniShot')).toHaveLength(0);
  });

  it('Ina ataca un 20 % más deprisa', async () => {
    const time = async (oni: boolean): Promise<number> => {
      const { d, p, open } = await frenzy(1, 28);
      if (oni) open();
      let n = 0;
      for (let i = 0; i < 6; i++) {
        d.tick('heavy');
        n += 1 + d.until(() => p.state !== 'ataque', 120);
      }
      return n;
    };
    const [slow, fast] = [await time(false), await time(true)];
    expect(slow / fast).toBeGreaterThan(haste - 0.03);
    expect(slow / fast).toBeLessThan(haste + 0.03);
  });

  it('rompe guardias que sin él aguantan', async () => {
    const broken = async (oni: boolean): Promise<number> => {
      const { d, p, e, of, open } = await frenzy(1, 2, 'celador');
      if (oni) open();
      e.yaw = Math.PI;
      let n = 0;
      while (of('guardBreak').length === 0 && n < 12) {
        d.tick('light');
        d.until(() => p.state !== 'ataque' || p.fsm.t > 14, 60);
        n++;
      }
      return n;
    };
    const [without, withOni] = [await broken(false), await broken(true)];
    expect(withOni).toBeLessThanOrEqual(3);
    expect(without).toBeGreaterThan(withOni + 2);
  });

  it('al acabar envaina: los cuatro brazos alcanzan a todos y no queda ningún eco', async () => {
    const { d, e, p, of, open } = await frenzy(0.4, 4);
    const back = d.enemy('pabilo', 0, -5);
    const out = d.enemy('pabilo', 0, 14);
    for (const o of [back, out]) o.hp = 9999;
    open();
    d.until(() => p.state === 'final', 400);
    expect(p.blade).toBe(true);
    for (let i = 0; i < 3; i++) out.addSeal(-900 - i, 6);
    const before = [e.hp, back.hp, out.hp];
    d.until(() => of('oniStrike').length > 0, 60);
    expect(p.fsm.t).toBe(ticks(finale.strike));
    expect(p.blade).toBe(false);
    expect([e.seals, back.seals, out.seals]).toEqual([0, 0, 0]);
    const { damage } = oniFinale(0.4);
    expect(before[0]! - e.hp).toBeGreaterThanOrEqual(damage);
    expect(before[1]! - back.hp).toBeGreaterThanOrEqual(damage);
    // El lejano solo encaja sus ecos.
    expect(out.hp).toBeLessThan(before[2]!);
    d.until(() => p.state !== 'final', 60);
    expect(d.sim.oni.out).toBe(false);
    expect(of('oni').map((x) => x.on)).toEqual([true, false]);
  });

  it('otra pulsación adelanta el final, pero una doble no lo gasta', async () => {
    const { d, p, open } = await frenzy(1, 20);
    open();
    d.tick('burst');
    d.run(5);
    expect(d.sim.oni.on).toBe(true);
    d.run(ticks(FRENETISMO.hold));
    d.tick('burst');
    d.run(3);
    expect(p.state).toBe('final');
    expect(d.sim.repique.charge).toBe(0);
  });

  it('el final espera a que acabe la esquiva y vale en el aire y con el revólver', async () => {
    const { d, p, open } = await frenzy(1, 20);
    p.weapon = 'ultima';
    open();
    d.sim.oni.left = 4;
    d.tick('dodge');
    d.run(8);
    expect(p.state).toBe('esquiva');
    expect(d.sim.oni.out).toBe(true);
    d.until(() => p.state === 'final', 40);
    d.until(() => p.state !== 'final', 80);
    expect(p.weapon).toBe('ultima');
    const air = await frenzy(1, 20);
    air.open();
    air.d.tick('jump');
    air.d.run(12);
    air.d.sim.oni.left = 1;
    air.d.until(() => air.p.state === 'final', 6);
    expect(air.p.grounded).toBe(false);
    air.d.until(() => air.p.state !== 'final', 80);
    expect(air.d.count('oniStrike')).toBe(1);
  });

  it('morir o reaparecer se lo lleva, y la aparición cortada devuelve la carga', async () => {
    const { d, p, e, open } = await frenzy();
    d.tick('burst');
    d.run(10);
    d.sim.respawnPlayer(false);
    expect(d.sim.repique.charge).toBeCloseTo(1, 1);
    expect(d.sim.oni.out).toBe(false);
    d.run(30);
    open();
    d.run(5);
    d.sim.respawnPlayer(false);
    expect(d.sim.oni.out).toBe(false);
    expect(d.sim.repique.charge).toBe(0);
    d.sim.repique.charge = 1;
    d.run(30);
    open();
    d.sim.oni.left = 1;
    d.until(() => p.state === 'final', 6);
    d.sim.respawnPlayer(false);
    d.run(3);
    expect(d.sim.oni.out).toBe(false);
    d.sim.repique.charge = 1;
    open();
    d.run(20);
    p.hp = 1;
    p.invuln = 0;
    p.receive(e, 50, 5, false, 0);
    d.run(2);
    expect(p.state).toBe('muerta');
    expect(d.sim.oni.out).toBe(false);
    expect(d.count('oniStrike')).toBe(0);
  });

  it('solo es de Ina, y un corte lejano también se repite', async () => {
    expect(Object.values(CHARACTERS).filter((c) => c.oni).map((c) => c.id)).toEqual(['ina']);
    const { d, p, e, of, open } = await frenzy(1, 10);
    open();
    d.hold('heavy');
    d.tick('heavy');
    d.run(45);
    d.release('heavy');
    d.until(() => of('oniCut').length > 0, 60);
    expect(distXZ(p.pos, e.pos)).toBeGreaterThan(5);
    expect(of('oniCut').length).toBeGreaterThan(0);
  });
});
