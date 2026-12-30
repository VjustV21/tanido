import { describe, expect, it } from 'vitest';
import { distXZ, v3, yawTo } from '../src/core/math';
import type { MineRun } from '../src/sim/chapters/mina';
import { Driver } from './helpers';
import type { Pilot, Skill } from './pilot';
import { AT_BOSS, LEGS, ORDER, dig, minero } from './pilotMina';

const mine = (b: Pilot): MineRun => b.run.own as MineRun;
const AT = { checkpoint: 'huida', cleared: ['entrada', 'pozo', 'vias', 'lago'], rung: ['primera', 'telmo', 'vias', 'bruna'] };

describe('«El fondo de la mina»', () => {
  it.each<[number, Skill]>([[7, 'sabe'], [21, 'novato']])('se puede terminar sin quedarse a medias (semilla %i, %s)', async (seed, skill) => {
    const b = await minero(seed, undefined, skill);
    for (const n of ORDER) LEGS[n]!(b);
    expect(b.run.progress.done).toBe(true);
    expect(b.d.count('regionDone')).toBe(1);
    const said = b.d.log.flatMap((e) => (e.type === 'talk' ? [e.id] : []));
    expect(said).toEqual(expect.arrayContaining(['inicio', 'telmo', 'bruna', 'nico', 'refugio', 'entrada', 'hundimiento', 'rendido', 'final']));
    // Se esconde, y con la lámpara se le encuentra.
    expect(b.d.log.some((e) => e.type === 'spotted' && e.big)).toBe(true);
  }, 90000);

  it('la pared floja no se abre sin haberla visto', async () => {
    const b = await minero(7, { cleared: ['entrada'] });
    b.goTo('lejos aún', v3(0, 24, -13));
    const v = mine(b).veins[0]!;
    // De espaldas no le da la luz.
    b.p.yaw = 0;
    b.d.run(60);
    expect(v.shown).toBe(0);
    expect(v.body.immune).toBe(true);
    dig(b, 'primera');
    expect(b.run.progress.rung).toContain('primera');
  });
  it('a oscuras no se ven; a la luz, se quedan deslumbrados', async () => {
    const b = await minero(7);
    b.goTo('dentro', v3(0, 24, -17), 1.6);
    b.d.until(() => b.d.sim.hostiles > 0);
    const e = b.d.sim.enemies.find((o) => o.def.id === 'tiznado')!;
    b.d.until(() => e.state === 'acoso' || e.state === 'aturdido', 300);
    for (let i = 0; i < 90 && !b.d.count('spotted'); i++) {
      b.d.camYaw = yawTo(b.p.pos, e.pos);
      b.d.move = { x: Math.sin(b.d.camYaw) * 0.3, z: Math.cos(b.d.camYaw) * 0.3 };
      b.d.tick();
    }
    expect(b.d.count('spotted')).toBeGreaterThan(0);
  });
  it('en la huida, si alcanza el derrumbe se vuelve al principio de la carrera y no más atrás', async () => {
    const b = await minero(7, AT);
    b.goTo('empieza', v3(-4, 8, -160));
    b.d.until(() => b.d.count('respawn') > 0, 900);
    b.d.run(80);
    expect(b.p.alive).toBe(true);
    expect(distXZ(b.p.pos, mine(b).def.flight.start)).toBeLessThan(3);
    // Y desde ahí se llega.
    b.goTo('corre', v3(-4, 8, -178), 1.4);
    dig(b, 'huida');
    b.goTo('más', v3(-4, 7.6, -216.5), 1.4);
    expect(b.run.progress.rung).toContain('carrera');
  });
  it('caerse por una losa hundida devuelve al centro, que no se hunde nunca', async () => {
    const b = await minero(7, AT_BOSS);
    b.goTo('cantera', v3(0, 4, -252), 2);
    b.d.until(() => b.run.boss.stage === 'duelo', 600);
    const m = mine(b);
    m.sunk.push('losaE');
    b.d.run(80);
    Object.assign(b.p.pos, { x: 13, y: 3, z: -264 });
    b.p.body.teleport(b.p.pos);
    b.d.until(() => b.d.count('respawn') > 0, 400);
    b.d.run(10);
    expect(b.p.alive).toBe(true);
    expect(Math.abs(b.p.pos.y - 4)).toBeLessThan(0.6);
  });
  it('el Barreno solo sale si se ha ganado', async () => {
    for (const won of [false, true]) {
      const d = await Driver.create(undefined, 7, 'pano');
      if (won) d.sim.learned.add('barreno');
      if (d.sim.player.weapon !== 'pala') d.tick('swap');
      d.run(30);
      d.tick('dodge');
      d.run(14);
      d.tick('heavy');
      let out = false;
      for (let i = 0; i < 30; i++) {
        d.tick();
        out ||= d.sim.player.attack?.id === 'pbarreno';
      }
      expect(out, String(won)).toBe(won);
    }
  });
});
