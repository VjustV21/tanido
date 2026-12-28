import { describe, expect, it } from 'vitest';
import { distXZ } from '../src/core/math';
import { ticks } from '../src/core/time';
import { CHARACTERS, handlingOf } from '../src/sim/characters';
import { MANOS } from '../src/sim/combat/manos';
import { MERIDIANA } from '../src/sim/combat/meridiana';
import { OSO } from '../src/sim/combat/oso';
import { BURIED_MS, PALA } from '../src/sim/combat/pala';
import { reachOf } from '../src/sim/combat/types';
import type { LevelDef } from '../src/sim/level/types';
import { DUG_BONUS } from '../src/sim/player/player';
import { Driver, FLAT } from './helpers';

const calm = async (level: LevelDef = FLAT): Promise<Driver> => {
  const d = await Driver.create(level, 7, 'pano');
  d.sim.debug.freezeAi = true;
  return d;
};
const hits = (d: Driver, id: number) => d.log.flatMap((e) => (e.type === 'hit' && e.targetId === id ? [e] : []));
/** Una plataforma de 14 × 14 sin barandilla. */
const LEDGE: LevelDef = { ...FLAT, name: 'cornisa', solids: [{ kind: 'box', c: [0, -1, 0], h: [7, 1, 7], surface: 'losa' }], voidY: -12 };

describe('Pano: movimiento', () => {
  it('corre un 10 % menos que Yugen con Meridiana y aun así arranca y frena antes', async () => {
    const top: number[] = [];
    const go: number[] = [];
    const halt: number[] = [];
    for (const who of ['pano', 'yugen'] as const) {
      const d = await Driver.create(FLAT, 7, who);
      const v = (): number => Math.hypot(d.sim.player.vel.x, d.sim.player.vel.z);
      d.move.z = 1;
      d.run(90);
      top.push(v());
      const fast = v();
      d.move.z = 0;
      let n = 0;
      while (v() > 0.5 && n++ < 99) d.tick();
      halt.push(n);
      d.move.z = 1;
      n = 0;
      while (v() < fast * 0.9 && n++ < 99) d.tick();
      go.push(n);
    }
    expect(top[0]! / top[1]!).toBeCloseTo(0.9, 2);
    expect(go[0]!).toBeLessThan(go[1]!);
    expect(halt[0]!).toBeLessThan(halt[1]!);
    expect(go[0]!).toBeLessThanOrEqual(8);
  });

  it('la carga de hombro dura 0,38 s con 0,20 de invulnerabilidad', async () => {
    const d = await calm();
    d.run(30);
    const e = d.enemy('pabilo', 20, 20);
    d.tick('dodge');
    const p = d.sim.player;
    const outcome: string[] = [];
    let n = 1;
    while (p.state === 'esquiva') {
      const hp = p.hp;
      outcome.push(p.receive(e, 1, 0, true, 0));
      if (p.hp < hp) break;
      d.tick();
      n++;
    }
    expect(outcome.filter((o) => o !== 'golpe')).toHaveLength(ticks(200));
    while (p.state === 'esquiva') d.tick();
    const f = await calm();
    f.tick('dodge');
    for (n = 1; f.sim.player.state === 'esquiva'; n++) f.tick();
    expect(Math.abs(n - ticks(380))).toBeLessThanOrEqual(1);
  });

  it('salta igual de alto y de lejos que los demás', async () => {
    const jump = async (who: 'tanedora' | 'pano'): Promise<[number, number]> => {
      const d = await Driver.create(FLAT, 7, who);
      d.move.z = 1;
      d.run(60);
      const z = d.sim.player.pos.z;
      d.hold('jump');
      d.tick('jump');
      let top = 0;
      for (let i = 0; i < 20; i++) d.tick();
      d.tick('jump');
      d.until(() => ((top = Math.max(top, d.sim.player.pos.y)), d.sim.player.grounded));
      return [top, d.sim.player.pos.z - z];
    };
    const [a, b] = [await jump('tanedora'), await jump('pano')];
    expect(b[0]).toBeGreaterThan(a[0] - 0.05);
    expect(b[1]).toBeGreaterThan(a[1] * 0.97);
  });

  it('su gancho nunca trae a nadie: siempre va él', async () => {
    const d = await calm();
    const e = d.enemy('pabilo', 0, 10);
    d.tick('hook');
    d.run(60);
    expect(distXZ(d.sim.player.pos, e.pos)).toBeLessThan(2.2);
    expect(e.pos.z).toBeGreaterThan(9);
  });
});

describe('Pano: la Pala', () => {
  it('cada golpe de la serie tarda un 10 % más que el de Meridiana y llega menos lejos', () => {
    for (const [a, b] of [['p1', 'm1'], ['p2', 'm2'], ['p3', 'm3'], ['p4', 'm4']] as const) {
      const [p, m] = [PALA[a]!, MERIDIANA[b]!];
      expect(p.startup / m.startup, a).toBeCloseTo(1.1, 1);
      expect(p.cancel.attack / m.cancel.attack, a).toBeCloseTo(1.1, 1);
      expect(reachOf(p), a).toBeLessThan(reachOf(m));
      expect(p.hits[0]!.damage, a).toBeGreaterThan(m.hits.reduce((n, h) => n + h.damage, 0));
    }
    for (const [a, b] of [['n1', 'p1'], ['n2', 'p2'], ['n3', 'p3'], ['n4', 'p4']] as const) expect(MANOS[a]!.cancel.attack, a).toBeLessThan(PALA[b]!.cancel.attack);
  });

  it('el remate entierra tres segundos a ligeros y medianos; a los pesados, no', async () => {
    for (const [id, buried] of [['pabilo', true], ['goteron', true], ['celador', true], ['sacristan', false]] as const) {
      const d = await calm();
      const e = d.enemy(id, 0, 1.7, id === 'celador' ? 0 : Math.PI);
      e.hp = 5000;
      e.guard = 0;
      d.sim.player.startAttack('p4');
      d.run(ticks(PALA.p4!.startup) + 3);
      expect(e.state === 'enterrado', id).toBe(buried);
      if (!buried) continue;
      const at = { ...e.pos };
      let n = 0;
      while (e.state === 'enterrado' && n++ < 400) d.tick();
      expect(Math.abs(n - ticks(BURIED_MS)), id).toBeLessThan(20);
      expect(distXZ(at, e.pos), id).toBeLessThan(0.05);
      d.run(60);
      expect(e.state, id).toBe('acoso');
      expect(e.pos.y, id).toBeLessThan(0.1);
    }
  });

  it('enterrado no se mueve al golpearlo y un lanzador lo arranca', async () => {
    const d = await calm();
    const e = d.enemy('pabilo', 0, 1.6);
    e.hp = 5000;
    d.sim.player.startAttack('p4');
    d.until(() => e.state === 'enterrado');
    d.run(20);
    const z = e.pos.z;
    d.sim.player.startAttack('p1');
    d.run(25);
    expect(hits(d, e.id)).toHaveLength(2);
    expect(e.state).toBe('enterrado');
    expect(e.pos.z).toBeCloseTo(z, 1);
    d.sim.player.startAttack('plaunch');
    d.run(ticks(PALA.plaunch!.startup) + 12);
    expect(e.pos.y).toBeGreaterThan(0.5);
  });

  it('la pedrada cruza el aire, da a uno y se rompe', async () => {
    const d = await calm();
    const e = d.enemy('pabilo', 0, 9);
    const f = d.enemy('pabilo', 0, 11);
    d.tick('heavy');
    d.run(70);
    expect(hits(d, e.id)).toHaveLength(1);
    expect(hits(d, f.id)).toHaveLength(0);
    expect(d.log.some((x) => x.type === 'waveEnd' && x.rock)).toBe(true);
  });
});

describe('Pano: las manos', () => {
  const bare = async (level?: LevelDef): Promise<Driver> => {
    const d = await calm(level);
    d.sim.player.weapon = 'manos';
    return d;
  };
  it('agarra a uno y lo estrella contra otro; arrancado del suelo duele más', async () => {
    const dealt: number[] = [];
    const crash: number[] = [];
    for (const buried of [false, true]) {
      const d = await bare();
      const a = d.enemy('pabilo', 0, 1.6);
      const b = d.enemy('pabilo', 0, 6);
      a.hp = b.hp = 5000;
      if (buried) {
        d.sim.player.startAttack('p4');
        d.until(() => a.state === 'enterrado');
        d.run(30);
      }
      const n = hits(d, a.id).length;
      d.sim.player.startAttack('nh1');
      let high = 0;
      for (let i = 0; i < 100; i++) {
        d.tick();
        if (d.sim.player.carried) high = Math.max(high, a.pos.y);
      }
      expect(d.log.find((x) => x.type === 'grab')).toMatchObject({ targetId: a.id, dug: buried });
      expect(high).toBeGreaterThan(1.3);
      dealt.push(hits(d, a.id)[n]!.damage);
      crash.push(hits(d, b.id)[0]!.damage);
      expect(a.pos.z).toBeGreaterThan(3);
      expect(['aire', 'agarrado', 'arrastrado']).not.toContain(a.state);
    }
    expect(dealt[1]! / dealt[0]!).toBeCloseTo(DUG_BONUS, 1);
    expect(crash[1]!).toBeGreaterThan(crash[0]! * 1.4);
  });

  it('a un élite y a un jefe no los agarra: cabezazo', async () => {
    for (const id of ['sacristan', 'campanero'] as const) {
      const d = await bare();
      const e = d.enemy(id, 0, 1.9);
      d.sim.player.startAttack('nh1');
      d.run(60);
      expect(d.count('grab'), id).toBe(0);
      expect(d.log.some((x) => x.type === 'swing' && x.attack === 'ncabeza'), id).toBe(true);
      expect(hits(d, e.id).length, id).toBe(1);
    }
  });

  it('si lo interrumpen, suelta al que lleva y el enemigo vuelve a pisar suelo', async () => {
    const d = await bare();
    const e = d.enemy('pabilo', 0, 1.6);
    d.sim.player.startAttack('nh1');
    d.until(() => d.sim.player.carried !== null);
    d.run(8);
    d.tick('dodge');
    expect(d.sim.player.carried).toBeNull();
    d.run(120);
    expect(e.grounded).toBe(true);
    expect(e.state).toBe('acoso');
  });
});

describe('Pano: aura de Oso', () => {
  const roar = async (level = FLAT): Promise<Driver> => {
    const d = await calm(level);
    d.sim.repique.charge = 1;
    return d;
  };
  it('ruge un segundo sin poder ser herido, atrae a los cercanos y dura diez', async () => {
    const d = await roar();
    const near = [d.enemy('pabilo', 0, 7), d.enemy('celador', -6, 0, Math.PI / 2), d.enemy('polilla', 4, 4), d.enemy('sacristan', 0, -7)];
    const far = d.enemy('pabilo', 0, 16);
    const from = near.map((e) => distXZ(e.pos, d.sim.player.pos));
    d.tick('burst');
    const p = d.sim.player;
    expect(p.state).toBe('rugido');
    let n = 1;
    while (p.state === 'rugido') {
      expect(p.receive(near[0]!, 50, 5, false, 0)).toBe('evitado');
      d.tick();
      n++;
    }
    expect(Math.abs(n - 60)).toBeLessThanOrEqual(2);
    for (const [i, e] of near.entries()) expect(distXZ(e.pos, p.pos), e.def.id).toBeLessThan(Math.min(from[i]! - 1, 3.6));
    expect(distXZ(far.pos, p.pos)).toBeGreaterThan(15);
    n = 0;
    while (d.sim.bear.on) {
      d.tick();
      n++;
    }
    expect(Math.abs(n - ticks(OSO.ms))).toBeLessThanOrEqual(1);
    expect(d.sim.repique.charge).toBe(0);
    d.run(60);
    expect(d.sim.repique.charge).toBeLessThan(0.05);
  });

  it('anda a la mitad, no se le interrumpe y recibe la mitad', async () => {
    const d = await roar();
    const p = d.sim.player;
    d.move.z = 1;
    d.run(80);
    const v = p.vel.z;
    p.hp = 100;
    const e = d.enemy('pabilo', 30, 30);
    p.receive(e, 20, 5, false, 0);
    const plain = 100 - p.hp;
    d.run(80);
    d.tick('burst');
    d.run(130);
    expect(p.vel.z / v).toBeCloseTo(OSO.speed, 1);
    p.hp = 100;
    p.invuln = 0;
    p.receive(e, 20, 5, false, 0);
    expect((100 - p.hp) / plain).toBeCloseTo(0.5, 1);
    expect(p.state).toBe('suelo');
  });

  it('todos vuelan y chocan, también los pesados; las zarpas llegan más lejos', async () => {
    const d = await roar();
    const p = d.sim.player;
    d.tick('burst');
    d.run(70);
    const e = d.enemy('sacristan', 0, 3.4);
    const o = d.enemy('pabilo', 0, 7.5);
    e.hp = o.hp = 5000;
    p.yaw = 0;
    d.sim.player.startAttack('n4');
    d.run(ticks(MANOS.n4!.startup) + 4);
    expect(e.state).toBe('aire');
    d.run(60);
    expect(e.pos.z).toBeGreaterThan(6);
    expect(hits(d, o.id).length).toBeGreaterThan(0);
  });

  it('un jefe no vuela: se tambalea y no queda en bucle', async () => {
    const d = await roar();
    const p = d.sim.player;
    d.tick('burst');
    d.run(70);
    const e = d.enemy('campanero', 0, 2);
    e.hp = 1e6;
    e.guard = 0;
    d.sim.debug.freezeAi = false;
    d.sim.debug.invincible = true;
    let reeling = 0;
    let top = 0;
    let n = 0;
    while (d.sim.bear.on) {
      d.tick(...(n++ % 10 === 0 ? (['light'] as const) : []));
      top = Math.max(top, e.pos.y);
      if (e.state === 'retroceso' || e.state === 'aturdido') reeling++;
    }
    expect(top).toBeLessThan(0.3);
    expect(reeling).toBeGreaterThan(5);
    expect(reeling / n).toBeLessThan(0.4);
    expect(p.alive).toBe(true);
  });

  it('en una cornisa sin barandilla nadie sale despedido fuera ni queda atascado', async () => {
    const d = await roar(LEDGE);
    const p = d.sim.player;
    const all = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const e = d.enemy(i % 3 === 0 ? 'celador' : 'pabilo', Math.sin(a) * 6, Math.cos(a) * 6);
      e.hp = 1e6;
      all.push(e);
    }
    p.weapon = 'manos';
    d.tick('burst');
    d.until(() => p.state !== 'rugido');
    let n = 0;
    while (d.sim.bear.on) {
      d.camYaw += 0.03;
      const near = all.reduce((a, b) => (distXZ(a.pos, p.pos) < distXZ(b.pos, p.pos) ? a : b));
      const y = Math.atan2(near.pos.x - p.pos.x, near.pos.z - p.pos.z);
      d.move = distXZ(near.pos, p.pos) > 2 ? { x: Math.sin(y), z: Math.cos(y) } : { x: 0, z: 0 };
      d.tick(...(n++ % 12 === 0 ? ([(['light', 'light', 'heavy', 'launcher'] as const)[(n / 12 | 0) % 4]!]) : []));
      for (const e of all) expect(e.pos.y, `${e.def.id} ${e.state}`).toBeGreaterThan(-0.5);
    }
    d.run(150);
    for (const e of all) {
      expect(e.grounded, e.state).toBe(true);
      expect(Math.max(Math.abs(e.pos.x), Math.abs(e.pos.z))).toBeLessThan(7.6);
    }
  });

  it('morir o reaparecer se lleva el oso, y el rugido cortado devuelve la carga', async () => {
    const d = await roar();
    d.tick('burst');
    d.run(10);
    d.sim.respawnPlayer(false);
    expect(d.sim.repique.charge).toBeCloseTo(1, 1);
    expect(d.sim.bear.on).toBe(false);
    d.run(30);
    d.tick('burst');
    d.run(120);
    expect(d.sim.bear.on).toBe(true);
    d.sim.respawnPlayer(false);
    expect(d.sim.bear.on).toBe(false);
    d.run(30);
    d.sim.repique.charge = 1;
    d.tick('burst');
    d.run(120);
    d.sim.player.hp = 1;
    d.sim.player.invuln = 0;
    d.sim.player.receive(d.enemy('pabilo', 20, 20), 50, 5, false, 0);
    d.run(2);
    expect(d.sim.player.state).toBe('muerta');
    expect(d.sim.bear.on).toBe(false);
  });
});

it('lo que ya había no cambia: solo Pano ruge, y solo Ina y él van siempre con el gancho', () => {
  expect(Object.values(CHARACTERS).filter((c) => c.bear).map((c) => c.id)).toEqual(['pano']);
  // Ina tampoco trae a nadie: aparece junto a ellos.
  expect(Object.values(CHARACTERS).filter((c) => c.hauls).map((c) => c.id)).toEqual(['pano', 'ina']);
  expect(handlingOf(CHARACTERS.pano, 'pala').speed).toBeCloseTo(handlingOf(CHARACTERS.yugen, 'meridiana').speed * 0.9, 3);
});
