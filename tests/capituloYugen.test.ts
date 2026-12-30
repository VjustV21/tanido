import { describe, expect, it } from 'vitest';
import { distXZ, v3, yawTo } from '../src/core/math';
import type { CueState, TeatroRun } from '../src/sim/chapters/teatro';
import type { HitWindow } from '../src/sim/combat/types';
import { Driver } from './helpers';
import type { Pilot, Skill } from './pilot';
import { AT_BOSS, LEGS, ORDER, solista } from './pilotTeatro';

const stage = (b: Pilot): TeatroRun => b.run.own as TeatroRun;
const cue = (b: Pilot, id: string): CueState => stage(b).cues.find((c) => c.def.id === id)!;
const NOTE: HitWindow = { shape: { kind: 'sphere', radius: 1, offset: [0, 0, 0] }, damage: 10, guardDamage: 0, hitstop: 0, power: 'ligero', push: 0, lift: 0 };
/** Le da una nota, con el ataque que se diga. */
const note = (b: Pilot, id: string, attack: string, o: Partial<HitWindow> = {}): void => {
  b.d.sim.hitEnemy(cue(b, id).body, { ...NOTE, ...o }, 0, { source: 'ataque', by: { id: attack } } as never);
  b.d.tick();
};
const phase2 = async (b: Pilot): Promise<void> => {
  b.goTo('telón', v3(0, 10, -196));
  b.goTo('escena', v3(0, 10, -203), 2);
  b.d.until(() => b.run.boss.stage === 'duelo', 900);
  const e = b.run.boss.enemy!;
  e.immune = false;
  e.hp = e.hpFloor + 5;
  b.d.sim.hitEnemy(e, { ...NOTE, damage: 400, guardDamage: 900 }, 0, { source: 'choque' });
  b.d.until(() => b.run.boss.phase === 2 && b.run.boss.stage === 'duelo', 600);
  b.d.tick();
};

describe('«Concierto para nadie»', () => {
  it.each<[number, Skill]>([[7, 'sabe'], [21, 'novato'], [3, 'sabe']])('se puede terminar sin quedarse a medias (semilla %i, %s)', async (seed, skill) => {
    const b = await solista(seed, undefined, skill);
    for (const n of ORDER) LEGS[n]!(b);
    expect(b.run.progress.done).toBe(true);
    expect(b.d.count('regionDone')).toBe(1);
    const said = b.d.log.flatMap((e) => (e.type === 'talk' ? [e.id] : []));
    expect(said).toEqual(expect.arrayContaining(['inicio', 'ensayo', 'telar', 'mar', 'bosque', 'camerino', 'entrada', 'silencio', 'rendido', 'final']));
    expect(b.d.log.some((e) => e.type === 'hush' && e.on)).toBe(true);
    // Al acabar, la sala vuelve a sonar.
    expect(b.d.log.filter((e) => e.type === 'hush').at(-1)).toMatchObject({ on: false });
  }, 90000);

  it('cada cosa responde solo a su voz', async () => {
    const b = await solista(7);
    note(b, 'lampara1', 'vh1', { power: 'pesado' });
    note(b, 'lampara1', 'm1');
    expect(b.run.progress.rung).not.toContain('lampara1');
    note(b, 'lampara1', 'v1');
    expect(b.run.progress.rung).toContain('lampara1');
    note(b, 'timbal1', 'v1');
    expect(cue(b, 'timbal1').k).toBe(0);
    note(b, 'timbal1', 'vh1', { power: 'pesado' });
    expect(cue(b, 'timbal1').k).toBe(1);
  });
  it('una tarima no se va con alguien encima, y se va al bajarse', async () => {
    const b = await solista(7, { cleared: ['ensayo', 'telar'] });
    note(b, 'timbal2', 'vh1', { power: 'pesado' });
    b.d.run(140);
    const { c, h } = b.run.def.movers.find((m) => m.id === 'tarima3')!.solid;
    const top = v3(c[0], c[1] + h[1] + 0.02, c[2]);
    const stand = (p: typeof top): void => {
      Object.assign(b.p.pos, p);
      b.p.body.teleport(b.p.pos);
    };
    stand(top);
    b.d.run(900);
    expect(cue(b, 'timbal2').k).toBe(1);
    expect(b.p.pos.y).toBeGreaterThan(top.y - 0.4);
    stand(v3(0, 14, -80));
    b.d.run(30);
    expect(cue(b, 'timbal2').k).toBe(0);
  });
  it('la marea cambia unas olas por otras, y se puede deshacer', async () => {
    const b = await solista(7);
    const [even, odd] = stage(b).def.tides;
    const up = (ids: readonly string[]): boolean => ids.every((id) => stage(b).moved(id));
    expect([up(even), up(odd)]).toEqual([true, false]);
    note(b, 'caracola1', 'vh1', { power: 'pesado' });
    expect([up(even), up(odd)]).toEqual([false, true]);
    b.d.run(90);
    note(b, 'caracola2', 'vh1', { power: 'pesado' });
    expect([up(even), up(odd)]).toEqual([true, false]);
  });
  it('caerse al foso devuelve cerca y no hace daño', async () => {
    const b = await solista(7, { checkpoint: 'mar', cleared: ['ensayo', 'telar'] });
    b.goTo('orilla', v3(0, 12, -113), 1.4);
    b.d.run(20);
    const [hp, from] = [b.p.hp, { ...b.p.pos }];
    Object.assign(b.p.pos, { x: 9, y: 2, z: -128 });
    b.p.body.teleport(b.p.pos);
    b.d.until(() => b.d.count('respawn') > 0, 400);
    b.d.run(10);
    expect(b.p.hp).toBe(hp);
    expect(distXZ(b.p.pos, from)).toBeLessThan(12);
    expect(b.p.grounded).toBe(true);
  });
  it('en la segunda fase calla la sala, y la nota larga se la devuelve', async () => {
    const b = await solista(7, AT_BOSS);
    await phase2(b);
    expect(stage(b).hushed).toBe(true);
    const e = b.run.boss.enemy!;
    if (b.p.weapon !== 'vigilia') b.d.tick('swap');
    b.d.run(40);
    b.d.hold('heavy');
    for (let i = 0; i < 1500 && stage(b).hushed; i++) {
      // Sin que le molesten: aquí se prueba la nota, no el combate.
      e.attack = null;
      b.p.hp = b.p.maxHp;
      b.p.yaw = b.d.camYaw = yawTo(b.p.pos, e.pos);
      if (b.p.state !== 'ataque') b.d.tick('heavy');
      else b.d.tick();
    }
    expect(stage(b).hushed).toBe(false);
    expect(e.state).toBe('aturdido');
  });
  it('la Coda solo sale si se ha ganado', async () => {
    for (const won of [false, true]) {
      const d = await Driver.create(undefined, 7, 'yugen');
      if (won) d.sim.learned.add('coda');
      if (d.sim.player.weapon !== 'meridiana') d.tick('swap');
      d.run(30);
      d.tick('dodge');
      d.run(14);
      d.tick('heavy');
      let out = false;
      for (let i = 0; i < 30; i++) {
        d.tick();
        out ||= d.sim.player.attack?.id === 'mcoda';
      }
      expect(out, String(won)).toBe(won);
    }
  });
});
