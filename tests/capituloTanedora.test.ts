import { describe, expect, it } from 'vitest';
import { distXZ, v3, yawTo } from '../src/core/math';
import { ticks } from '../src/core/time';
import type { HitWindow } from '../src/sim/combat/types';
import type { Enemy } from '../src/sim/enemies/enemy';
import { Driver } from './helpers';
import type { Pilot, Skill } from './pilot';
import { AT_BOSS, LEGS, ORDER, campanera, halt, memory } from './pilotGrieta';

const TAP: HitWindow = { shape: { kind: 'sphere', radius: 1, offset: [0, 0, 0] }, damage: 20, guardDamage: 0, hitstop: 0, power: 'ligero', push: 0, lift: 0 };
let serial = 1000;
const tap = (b: Pilot, e: Enemy, damage = 20): void => void b.d.sim.hitEnemy(e, { ...TAP, damage }, 0, { source: 'ataque', by: { id: 'l1', serial: ++serial } } as never);
const foes = (b: Pilot): Enemy[] => b.d.sim.enemies.filter((e) => e.foe && e.alive && !e.immune);
/** Entre las esquirlas, con la primera oleada en pie. */
const amid = async (): Promise<Pilot> => {
  const b = await campanera(7, { checkpoint: 'torre' });
  b.p.respawnAt(0, 18, -92, Math.PI);
  b.d.until(() => b.run.fight !== null && foes(b).length === 3 && foes(b).every((e) => e.state !== 'aparecer'), 600);
  return b;
};
const duel = async (phase: 1 | 2): Promise<{ b: Pilot; e: Enemy }> => {
  const b = await campanera(7, AT_BOSS);
  b.goTo('campana', v3(0, 42, -243));
  b.d.until(() => b.run.boss.stage === 'duelo', 900);
  const e = b.run.boss.enemy!;
  if (phase === 2) {
    e.immune = false;
    e.hp = e.hpFloor + 5;
    b.d.sim.hitEnemy(e, { ...TAP, damage: 400, guardDamage: 900 }, 0, { source: 'choque' });
    b.d.until(() => b.run.boss.phase === 2 && b.run.boss.stage === 'duelo', 900);
  }
  b.d.tick();
  return { b, e };
};

describe('«La primera grieta»', () => {
  it.each<[number, Skill]>([[7, 'sabe'], [21, 'novato'], [3, 'sabe']])('se puede terminar sin quedarse a medias (semilla %i, %s)', async (seed, skill) => {
    const b = await campanera(seed, undefined, skill);
    for (const n of ORDER) LEGS[n]!(b);
    expect(b.run.progress.done).toBe(true);
    expect(b.fell.length).toBeLessThan(6);
  }, 90000);

  it('parado, no se mueve nada: ni piezas ni enemigos; y la campanada se puede pisar', async () => {
    const b = await amid();
    const own = memory(b);
    expect(own.loop('onda1').solid).toBe(false);
    halt(b, true);
    b.d.run(20);
    const before = [...own.loops.map((l) => ({ ...l.pos })), ...foes(b).map((e) => ({ ...e.pos }))];
    b.d.run(60);
    expect([...own.loops.map((l) => ({ ...l.pos })), ...foes(b).map((e) => ({ ...e.pos }))]).toEqual(before);
    expect(own.loop('onda1').solid).toBe(true);
    halt(b, false);
    b.d.run(30);
    expect(own.loop('badajo1').pos).not.toEqual(before[own.def.loops.findIndex((l) => l.id === 'badajo1')]);
  });
  it('los golpes se guardan y suenan todos al soltarlo', async () => {
    const b = await amid();
    const e = foes(b)[0]!;
    halt(b, true);
    for (let i = 0; i < 3; i++) tap(b, e);
    b.d.run(10);
    expect(e.hp).toBe(e.def.hp);
    expect(memory(b).kept).toHaveLength(3);
    halt(b, false);
    b.d.run(16);
    expect(e.hp).toBeLessThanOrEqual(e.def.hp - 60);
  });
  it('en la pelea el aliento se acaba y hay que recuperarlo; fuera, no', async () => {
    const b = await amid();
    halt(b, true);
    b.d.run(ticks(3800));
    expect(memory(b).halted).toBe(false);
    b.d.tick('burst');
    expect(memory(b).halted).toBe(false);
    const c = await campanera(7);
    halt(c, true);
    c.d.run(ticks(12000));
    expect(memory(c).halted).toBe(true);
  });
  it('al Yunque solo le duele parado', async () => {
    const b = await campanera(7);
    const hurt = (still: boolean): number => {
      const e = b.d.sim.spawn('yunque', v3(0, 6, -3), 0)!;
      e.guard = 0;
      if (still) halt(b, true);
      tap(b, e, 100);
      if (still) halt(b, false);
      b.d.run(12);
      const lost = e.def.hp - e.hp;
      e.hp = 0;
      e.die(0);
      b.d.run(4);
      return lost;
    };
    expect(hurt(false)).toBeLessThan(hurt(true) * 0.4);
  });
  it('caerse devuelve cerca, a suelo firme, y no hace daño', async () => {
    const b = await campanera(7, { checkpoint: 'torre' });
    b.d.run(20);
    const hp = b.p.hp;
    halt(b, true);
    b.p.body.teleport(Object.assign(b.p.pos, { x: 9, y: 8, z: -66 }));
    b.d.until(() => b.d.count('respawn') > 0, 400);
    b.d.run(20);
    expect(b.p.hp).toBe(hp);
    expect(b.p.grounded).toBe(true);
    expect(distXZ(b.p.pos, v3(0, 13, -62.6))).toBeLessThan(6);
    expect(memory(b).halted).toBe(false);
  });
  it('en la segunda fase el tiempo también es suyo: lo para, y suelta el que le paren', async () => {
    const { b, e } = await duel(2);
    const own = memory(b);
    b.d.run(10);
    halt(b, true);
    b.d.until(() => !own.halted, ticks(1600));
    b.d.until(() => {
      b.p.hp = b.p.maxHp;
      return own.stolen;
    }, 60 * 60);
    expect(own.frozen(e)).toBe(false);
    // Y se lo puede quitar quien juega.
    b.d.run(5);
    b.d.tick('burst');
    expect(own.halted).toBe(false);
  });
  it('si coge, cambiar el tiempo le abre los dedos y la deja aturdida', async () => {
    const { b, e } = await duel(1);
    const own = memory(b);
    for (let i = 0; i < 60 * 60 && !own.grip; i++) {
      b.p.hp = b.p.maxHp;
      b.p.invuln = 0;
      if (e.state === 'acoso') e.duel!.hasten(1, 'agarra');
      const y = yawTo(b.p.pos, e.pos);
      const near = distXZ(b.p.pos, e.pos) > 4.4;
      b.d.move = { x: near ? Math.sin(y) : 0, z: near ? Math.cos(y) : 0 };
      b.d.tick();
    }
    expect(own.grip).toBeGreaterThan(0);
    b.d.move = { x: 0, z: 0 };
    b.d.run(12);
    b.d.tick('burst');
    b.d.run(3);
    expect(own.grip).toBe(0);
    expect(e.state).toBe('aturdido');
  });
  it('se guarda en el labio y la Mano está lista', async () => {
    const b = await campanera(7, AT_BOSS);
    b.goTo('campana', v3(0, 42, -243));
    b.d.until(() => b.run.boss.stage === 'duelo', 900);
    expect(b.run.boss.enemy!.def.id).toBe('mano');
  });
  it('«El instante» solo sale si se ha ganado', async () => {
    for (const won of [false, true]) {
      const d = await Driver.create(undefined, 7, 'tanedora');
      if (won) d.sim.learned.add('instante');
      d.run(30);
      d.tick('dodge');
      d.run(14);
      d.tick('heavy');
      let out = false;
      for (let i = 0; i < 30; i++) {
        d.tick();
        out ||= d.sim.player.attack?.id === 'binstante';
      }
      expect(out, String(won)).toBe(won);
    }
  });
});
