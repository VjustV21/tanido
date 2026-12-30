import { describe, expect, it } from 'vitest';
import { v3 } from '../src/core/math';
import { Driver } from './helpers';
import type { Skill } from './pilot';
import { AT_BOSS, LEGS, ORDER, gatero } from './pilotTejados';

describe('«¿Dónde está el gato?»', () => {
  it.each<[number, Skill, boolean]>([[7, 'sabe', false], [21, 'novato', true]])('se puede terminar sin quedarse a medias (semilla %i, %s)', async (seed, skill, wrong) => {
    const b = await gatero(seed, undefined, skill);
    for (const n of ORDER) LEGS[wrong && n === 'tejados' ? 'falsos' : n]!(b);
    expect(b.run.progress.done).toBe(true);
    expect(b.d.count('regionDone')).toBe(1);
    const said = b.d.log.flatMap((e) => (e.type === 'talk' ? [e.id] : []));
    expect(said).toEqual(expect.arrayContaining(['inicio', 'mercado', 'porton', 'entrada', 'enfado', 'rendida', 'final']));
    // El remate no la mata: la rasca.
    expect(b.d.log.some((e) => e.type === 'finale' && e.tender)).toBe(true);
  }, 90000);

  it('un ovillo tumba a la Marquesa', async () => {
    const b = await gatero(7, AT_BOSS);
    b.goTo('dentro', v3(0, 16, -231), 2);
    b.d.until(() => b.run.boss.stage === 'duelo', 600);
    const e = b.run.boss.enemy!;
    b.d.sim.yarn.drop(v3(e.pos.x + 5, 16.1, e.pos.z));
    b.d.until(() => b.d.count('belly') > 0, 300);
    expect(e.state).toBe('aturdido');
  });
  it('los gatos no se duermen con quien cruza a medio puente sin que vuelva cerca', async () => {
    const b = await gatero(7, { checkpoint: 'contrapesos', cleared: ['palomar'], rung: ['postigo', 'tabla'] });
    b.goTo('ante la gatera', v3(3.4, 5, -106.5));
    (await import('./pilotTejados')).send(b, 'contrapeso1');
    b.goTo('orilla', v3(2, 5, -108.4));
    b.d.run(20);
    b.goTo('medio tablón', v3(2, 5, -115));
    b.d.until(() => b.d.count('respawn') > 0, 1500);
    expect(b.p.pos.z).toBeGreaterThan(-112);
    expect(b.p.pos.z).toBeLessThan(-98);
    expect(b.p.alive).toBe(true);
  });
  it('el ovillo solo sale si se ha ganado', async () => {
    for (const won of [false, true]) {
      const d = await Driver.create(undefined, 7, 'mario');
      if (won) d.sim.learned.add('ovillo');
      d.tick('swap');
      d.run(30);
      d.tick('dodge');
      d.run(12);
      d.tick('heavy');
      d.run(20);
      expect(d.sim.yarn.items.length > 0, String(won)).toBe(won);
    }
  });
});
