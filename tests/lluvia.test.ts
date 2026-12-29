import { describe, expect, it } from 'vitest';
import { STEPS, STEPS_PER_BAR, chordAt } from '../src/audio/score';
import { rainCall, rainChord, rainNote } from '../src/audio/phrases';
import { distXZ } from '../src/core/math';
import { ticks } from '../src/core/time';
import { LLUVIA } from '../src/sim/combat/lluvia';
import type { SimEvent } from '../src/sim/events';
import type { LevelDef } from '../src/sim/level/types';
import { Driver, FLAT } from './helpers';

type Of<T extends SimEvent['type']> = Extract<SimEvent, { type: T }> & { tick: number };
const all = <T extends SimEvent['type']>(d: Driver, type: T): Of<T>[] => d.log.filter((e) => e.type === type) as unknown as Of<T>[];

/** Yugen con el medidor lleno y nadie que ataque. */
async function ready(level?: LevelDef, charge = 1): Promise<Driver> {
  const d = await Driver.create(level, 7, 'yugen');
  d.sim.debug.freezeAi = true;
  d.sim.repique.charge = charge;
  return d;
}
const SOLO = ticks(LLUVIA.solo);
const ALL = SOLO + ticks(LLUVIA.ms) + ticks(LLUVIA.finale.warn) + 5;

describe('Lluvia de Notas', () => {
  it('toca 1,2 segundos sin que nada lo alcance, y al volver el control ya llueve', async () => {
    const d = await ready();
    const p = d.sim.player;
    const e = d.enemy('pabilo', 0, 2);
    d.tick('burst');
    let t = 0;
    while (p.state === 'solo') {
      expect(p.receive(e, 30, 5, true)).toBe('evitado');
      d.tick('light');
      expect(++t).toBeLessThan(100);
    }
    expect(t + 1).toBe(SOLO);
    expect(p.hp).toBe(p.maxHp);
    expect(d.sim.rain.on).toBe(true);
  });

  it('veinticuatro en seis segundos, a menos de 14 m, y cada uno avisa medio segundo antes', async () => {
    const d = await ready();
    for (const x of [-6, 0, 6]) d.enemy('muneco', x, 7).hp = 1e6;
    d.tick('burst');
    let marks = 0;
    for (let i = 0; i < ALL; i++) {
      d.move = { x: Math.sin(i / 40), z: Math.cos(i / 40) };
      d.tick();
      const now = all(d, 'meteor');
      for (const m of now.slice(marks)) expect(distXZ(m.pos, d.sim.player.pos)).toBeLessThan(LLUVIA.range + 0.2);
      marks = now.length;
    }
    const falls = all(d, 'meteor').filter((m) => !m.big);
    const hits = all(d, 'meteorHit').filter((m) => !m.big);
    expect([falls.length, hits.length]).toEqual([24, 24]);
    falls.forEach((m, i) => {
      expect(hits[i]!.pos).toEqual(m.pos);
      expect(hits[i]!.tick - m.tick).toBe(ticks(LLUVIA.warn));
    });
    const on = all(d, 'rain')[0]!.tick;
    expect(hits[23]!.tick - on).toBeLessThanOrEqual(ticks(LLUVIA.ms) + 1);
    expect(hits[23]!.tick - on).toBeGreaterThan(ticks(LLUVIA.ms) - 20);
    expect(all(d, 'meteor').filter((m) => m.big)).toHaveLength(1);
    expect(d.sim.rain.out).toBe(false);
  });

  it('dos de cada tres buscan enemigos', async () => {
    const d = await ready();
    const foes = [d.enemy('pabilo', -9, 3), d.enemy('pabilo', 9, 3)];
    for (const e of foes) e.hp = 1e6;
    d.tick('burst');
    let seen = 0;
    let near = 0;
    for (let i = 0; i < ALL; i++) {
      d.tick();
      for (const e of d.sim.events) {
        if (e.type !== 'meteor' || e.big) continue;
        if (seen++ % 3 < 2) near += Math.min(...foes.map((f) => distXZ(f.pos, e.pos))) < 1.6 ? 1 : 0;
      }
    }
    expect(near).toBe(16);
  });

  it('alcanza 2,5 m, empuja, deja sellos y el último los detona todos', async () => {
    const d = await ready();
    const e = d.enemy('pabilo', 0, 4);
    e.hp = 1e6;
    d.tick('burst');
    let most = 0;
    let shoved = 0;
    for (let i = 0; i < ALL; i++) {
      d.tick();
      most = Math.max(most, e.seals);
      shoved = Math.max(shoved, Math.hypot(e.vel.x, e.vel.z));
      for (const h of d.sim.events) if (h.type === 'meteorHit' && !h.big && distXZ(h.pos, e.pos) > LLUVIA.radius + e.radius + 0.2) expect(d.sim.events.some((x) => x.type === 'hit')).toBe(false);
    }
    expect(most).toBe(3);
    expect(shoved).toBeGreaterThan(2);
    expect(e.seals).toBe(0);
    const [end] = all(d, 'detonate');
    expect(end).toMatchObject({ count: 3, last: true, tick: all(d, 'meteorHit').find((m) => m.big)!.tick });
  });

  it('no lo daña a él, y puede andar, atacar y esquivar mientras cae', async () => {
    const d = await ready();
    const p = d.sim.player;
    d.tick('burst');
    d.run(SOLO + 2);
    const at = { ...p.pos };
    d.move = { x: 0, z: 1 };
    d.run(30);
    expect(distXZ(p.pos, at)).toBeGreaterThan(2);
    d.tick('light');
    d.run(3);
    expect(p.state).toBe('ataque');
    d.run(40);
    d.tick('dodge');
    d.run(2);
    expect(p.state).toBe('esquiva');
    d.move = { x: 0, z: 0 };
    d.run(ALL);
    expect(p.hp).toBe(p.maxHp);
    expect(all(d, 'playerHit')).toHaveLength(0);
  });

  it('a un jefe no lo interrumpe una y otra vez', async () => {
    const d = await ready();
    for (const id of ['campanero', 'madre'] as const) {
      d.sim.enemies.length = 0;
      const boss = d.enemy(id, 0, 6);
      boss.hp = 1e6;
      d.sim.repique.charge = 1;
      d.tick('burst');
      let was = boss.state;
      let cuts = 0;
      for (let i = 0; i < ALL; i++) {
        d.tick();
        if (boss.state !== was && /retroceso|aire|aturdido|arrastrado/.test(boss.state)) cuts++;
        was = boss.state;
      }
      expect(cuts, id).toBeLessThanOrEqual(1);
    }
  });

  it('bajo techo nacen dentro de la sala, y no atraviesan las paredes', async () => {
    const room: LevelDef = {
      ...FLAT,
      solids: [...FLAT.solids, { kind: 'box', c: [0, 6, 0], h: [30, 0.5, 30], look: 'stone' }, ...([[8, 0], [-8, 0]] as const).map(([x, z]) => ({ kind: 'box' as const, c: [x, 3, z] as const, h: [0.5, 3, 30] as const, look: 'stone' as const }))],
    } as LevelDef;
    const d = await ready(room);
    const out = d.enemy('pabilo', 11, 0);
    d.tick('burst');
    d.run(ALL);
    const falls = all(d, 'meteor');
    expect(falls).toHaveLength(25);
    for (const m of falls) {
      expect(m.from.y).toBeLessThan(5.5);
      expect(m.from.y).toBeGreaterThan(m.pos.y + 2);
      expect(Math.abs(m.pos.x)).toBeLessThan(7.5);
      expect(m.pos.y).toBeCloseTo(0, 1);
    }
    expect(all(d, 'hit')).toHaveLength(0);
    expect(out.seals).toBe(0);
  });

  it('con medio medidor cae media lluvia; mientras dura, el botón no hace nada', async () => {
    const d = await ready(undefined, 0.5);
    d.tick('burst');
    d.run(SOLO + 30);
    d.tick('burst');
    d.run(ALL);
    expect(all(d, 'meteor').filter((m) => !m.big)).toHaveLength(12);
    expect(all(d, 'rainStart')).toHaveLength(1);
    expect(d.sim.repique.charge).toBe(0);
  });

  it('una frase cortada devuelve el medidor; reaparecer en plena lluvia la apaga', async () => {
    const d = await ready();
    d.tick('burst');
    d.run(20);
    d.sim.player.respawnAt(0, 0.05, 0, 0);
    expect(d.sim.repique.charge).toBe(1);
    d.tick('burst');
    d.run(SOLO + 90);
    d.sim.player.respawnAt(0, 0.05, 0, 0);
    const n = all(d, 'meteorHit').length;
    d.run(120);
    expect(all(d, 'meteorHit')).toHaveLength(n);
    expect([d.sim.rain.out, d.sim.repique.charge]).toEqual([false, 0]);
  });

  it('todo lo que suena cae en el acorde de la música', () => {
    for (let bar = 0; bar < STEPS / STEPS_PER_BAR; bar++) {
      const chord = chordAt(bar * STEPS_PER_BAR);
      const drops = Array.from({ length: 24 }, (_, n) => rainNote(chord, n));
      const call = rainCall(() => chord);
      for (const n of [...drops, ...rainChord(chord), ...call]) {
        expect(chord.some((c) => (57 + c - n.midi) % 12 === 0)).toBe(true);
        expect(n.midi).toBeGreaterThanOrEqual(44);
        expect(n.midi).toBeLessThanOrEqual(82);
      }
      const last = call[call.length - 1]!;
      expect(last.at + last.len).toBeLessThan(LLUVIA.solo / 1000 + 0.1);
    }
  });
});
