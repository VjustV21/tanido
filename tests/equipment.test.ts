import { ownerOf } from '../src/sim/characters';
import { describe, expect, it } from 'vitest';
import { NO_INPUT, type ActionName } from '../src/input/actions';
import { Demo } from '../src/render/showroom/demo';
import { BELL_FLOOR } from '../src/render/showroom/bellRoom';
import { WEAPONS } from '../src/sim/combat/arsenal';
import { weaponProfile } from '../src/sim/combat/profile';
import type { WeaponId } from '../src/sim/combat/types';
import { Simulation } from '../src/sim/sim';
import { movesOf } from '../src/ui/moves';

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
      // El golpe de cerca necesita a alguien pegado: se explica, no se enseña.
      const shown = Object.keys(WEAPONS[id].attacks).filter((a) => a !== WEAPONS[id].close?.id);
      expect([...seen].sort(), id).toEqual(shown.sort());
    }
  });
  it('los botones que se muestran son acciones de verdad', () => {
    const real: ActionName[] = ['light', 'heavy', 'launcher', 'dodge', 'parry', 'swap'];
    for (const id of IDS) for (const m of movesOf(id)) for (const c of m.combo?.seq ?? []) expect(real).toContain(c);
  });
});

