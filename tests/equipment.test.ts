import { ownerOf } from '../src/sim/characters';
import { describe, expect, it } from 'vitest';
import { NO_INPUT, type ActionName } from '../src/input/actions';
import { Demo } from '../src/render/showroom/demo';
import { BELL_FLOOR } from '../src/render/showroom/bellRoom';
import { WEAPONS } from '../src/sim/combat/arsenal';
import { weaponProfile } from '../src/sim/combat/profile';
import type { WeaponId } from '../src/sim/combat/types';
import { Simulation } from '../src/sim/sim';
import { CAST, type Character } from '../src/characters';
import { moveList, movesOf, roomMoves } from '../src/ui/moves';

const IDS = Object.keys(WEAPONS) as WeaponId[];

describe('Ficha del arma', () => {
  it('las cifras salen de los ataques: si cambia un dato, cambian', () => {
    const w = WEAPONS.badajo;
    const base = weaponProfile(w);
    const l1 = w.attacks['l1']!;
    const strong = { ...w, attacks: { ...w.attacks, l1: { ...l1, hits: l1.hits.map((h) => ({ ...h, damage: h.damage * 3 })) } } };
    expect(weaponProfile(strong).damage).toBeGreaterThan(base.damage);
    const slow = { ...w, attacks: { ...w.attacks, l1: { ...l1, cancel: { ...l1.cancel, attack: l1.cancel.attack * 2 } } } };
    expect(weaponProfile(slow).speed).toBeLessThan(base.speed);
  });
  it('dicen lo que se nota jugando: el Badajo pega más y las Cuerdas llegan más lejos', () => {
    const [b, c] = [weaponProfile(WEAPONS.badajo), weaponProfile(WEAPONS.cuerdas)];
    expect(b.damage).toBeGreaterThan(c.damage);
    expect(c.reach).toBeGreaterThan(b.reach);
    expect(c.area).toBeGreaterThan(b.area);
  });
});

describe('Demostraciones', () => {
  it('entre todas enseñan todos los ataques de cada arma', async () => {
    for (const id of IDS) {
      const sim = await Simulation.create(BELL_FLOOR, 7, ownerOf(id).id);
      const p = sim.player;
      p.weapon = id;
      for (let i = 0; i < 30; i++) sim.step(NO_INPUT);
      const seen = new Set<string>();
      for (const m of movesOf(id)) {
        if (!m.combo) continue;
        const demo = new Demo(p, m.combo, m.from ?? id, () => {});
        let n = 0;
        while (!demo.done && n++ < 600) {
          sim.step(demo.next());
          if (p.attack?.weapon === id) seen.add(p.attack.id);
          // Al relevar acaba con la otra: la siguiente empieza donde toca.
          if (demo.done) p.weapon = id;
        }
        expect(demo.done, `${m.name} termina y vuelve`).toBe(true);
        expect(Math.hypot(p.pos.x, p.pos.z), m.name).toBeLessThan(0.5);
      }
      // El golpe de cerca y lo que sigue a un agarrón necesitan a alguien pegado: se explican, no se enseñan.
      const grabs = Object.values(WEAPONS[id].attacks).flatMap((a) => a.hits.flatMap((h) => (h.grab ? [h.grab.into, h.grab.heavy] : [])));
      const shown = Object.keys(WEAPONS[id].attacks).filter((a) => a !== WEAPONS[id].close?.id && !grabs.includes(a));
      expect([...seen].sort(), id).toEqual(shown.sort());
    }
  });
  it('el eructo se puede ver tocado aquí; y el oso; el Repique que es solo un rato, no', async () => {
    const find = (c: Character) => moveList(c).flatMap((g) => g.moves).find((m) => m.name === 'Repique')!;
    expect(find(CAST.tanedora).combo).toBeUndefined();
    const pano = await Simulation.create(BELL_FLOOR, 7, 'pano');
    const oso = new Demo(pano.player, find(CAST.pano).combo!, 'pala', () => {});
    let hits = 0;
    for (let i = 0; i < 500 && !oso.done; i++) {
      pano.step(oso.next());
      if (pano.bear.on && pano.player.attack) hits++;
    }
    expect([oso.done, pano.bear.on, hits > 10]).toEqual([true, false, true]);
    expect(find(CAST.mario).note).toMatch(/envenena/);
    expect(roomMoves(CAST.mario, 'trigo').at(-1)!.note).toBe(find(CAST.mario).note);
    expect(roomMoves(CAST.yugen, 'vigilia')).toEqual(movesOf('vigilia'));
    const sim = await Simulation.create(BELL_FLOOR, 7, 'mario');
    const demo = new Demo(sim.player, find(CAST.mario).combo!, 'barra', () => {});
    let out = 0;
    for (let i = 0; i < 600 && !demo.done; i++) {
      sim.step(demo.next());
      out += sim.events.filter((e) => e.type === 'burp').length;
    }
    expect(demo.done).toBe(true);
    expect(out).toBe(1);
  });

  it('los botones que se muestran son acciones de verdad', () => {
    const real: ActionName[] = ['light', 'heavy', 'launcher', 'dodge', 'parry', 'swap'];
    for (const id of IDS) for (const m of movesOf(id)) for (const c of m.combo?.seq ?? []) expect(real).toContain(c);
  });
});

